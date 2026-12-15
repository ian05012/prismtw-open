"""PrismTW 市場事件與個股新聞共用資料管線（高訊噪比白名單＋農場標題過濾版）。

單次執行同時產出兩份靜態 JSON：
1. web/public/data/events_timeline.json   — 全市場事件時間軸（系統盤後異動 > 官方重訊 > 專業財經標題）
2. web/public/data/stock_news_index.json  — 依股票代號索引之個股官方重訊與專業財經標題清單

合規與訊噪比紀律：
- 官方來源：TWSE / TPEx OpenAPI 重大訊息、官方新聞稿與注意交易資訊（OGDL 1.0）。
- 專業財經媒體白名單：僅允許中央社產經、經濟日報、工商時報、鉅亨網；全面封鎖 Yahoo 奇摩股市與內容農場。
- 嚴守著作權：媒體新聞僅保存「標題、時間、來源名稱、原文外連網址（source_url）」，絕不爬取或儲存內文。
- 內建來源黑名單與農場標題關鍵字／正則過濾器，剔除聳動與投顧話術標題。
"""
from __future__ import annotations

import argparse
import email.utils
import hashlib
import html
import json
import re
import time
import tracemalloc
import urllib.parse
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

TZ_TAIPEI = timezone(timedelta(hours=8))

TWSE_MOPS_URL = "https://openapi.twse.com.tw/v1/opendata/t187ap04_L"
TPEX_MOPS_URL = "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O"
TWSE_NEWS_URL = "https://openapi.twse.com.tw/v1/news/newsList"
TWSE_NOTICE_URL = "https://openapi.twse.com.tw/v1/announcement/notice"
TPEX_NOTICE_URL = "https://www.tpex.org.tw/openapi/v1/tpex_trading_warning_information"
MOPS_WEB_URL = "https://mops.twse.com.tw/mops/web/t05st01"

# 高訊噪比專業財經 RSS 白名單（移除 Yahoo 奇摩股市等內容農場聚合源）
_GNEWS_QUERY = urllib.parse.quote(
    "台股 (site:money.udn.com OR site:ctee.com.tw OR site:news.cnyes.com OR site:cna.com.tw)"
)
PRO_RSS_FEEDS: list[tuple[str, str, bool]] = [
    ("中央社產經", "https://feeds.feedburner.com/rsscna/finance", False),
    ("經濟日報", "https://money.udn.com/rssfeed/news/1001/5590?ch=money", False),
    (
        "GoogleNews白名單",
        f"https://news.google.com/rss/search?q={_GNEWS_QUERY}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant",
        True,
    ),
]

# 允許之專業媒體來源白名單（名稱與網域雙重驗證）
ALLOWED_MEDIA_DOMAINS: tuple[str, ...] = (
    "cna.com.tw",
    "money.udn.com",
    "ctee.com.tw",
    "news.cnyes.com",
    "cnyes.com",
)
ALLOWED_MEDIA_NAMES: dict[str, str] = {
    "中央社": "中央社產經",
    "中央社 cna": "中央社產經",
    "中央社產經": "中央社產經",
    "經濟日報": "經濟日報",
    "工商時報": "工商時報",
    "鉅亨網": "鉅亨網",
    "anue鉅亨": "鉅亨網",
    "anue 鉅亨": "鉅亨網",
}

# 來源／網域黑名單（徹底封鎖 Yahoo 股市與常見農場／娛樂新聞轉載源）
BLOCKED_DOMAINS_OR_SOURCES: tuple[str, ...] = (
    "yahoo",
    "tw.stock.yahoo.com",
    "ftnn",
    "ctwant",
    "setn",
    "三立",
    "ettoday",
    "東森",
    "tvbs",
    "ftvnews",
    "民視",
    "nownews",
    "storm.mg",
    "風傳媒",
    "cmoney",
    "理財寶",
    "line today",
    "鏡週刊",
    "今周刊",
    "商周",
    "財訊",
)

# 農場／聳動／投顧話術標題關鍵字黑名單（命中直接捨棄）
CLICKBAIT_KEYWORDS: tuple[str, ...] = (
    "飆股", "專家點名", "分析師", "達人", "存股族", "小資族", "必看",
    "曝光", "驚人", "後悔", "退休", "財富自由", "月領", "他靠", "懶人包",
    "一表看", "掀熱議", "網驚", "這幾檔", "黑馬", "必買", "撿便宜",
    "甜甜價", "神操作", "大公開", "快逃", "發大財", "搶先看", "一次看",
    "怎麼買", "能買嗎", "進場時機", "行事曆", "盤中速報", "早盤速報", "午盤速報",
)
CLICKBAIT_REGEX = re.compile(r"這\s*[0-9０-９一二兩三四五六七八九十]+\s*檔")

AMBIGUOUS_NAMES: set[str] = {
    "統一", "中華", "大成", "世界", "第一", "大眾", "開發", "台灣", "遠東",
    "中美", "環球", "安心", "建國", "幸福", "冠軍", "信義", "世紀", "精英",
    "全國", "鳳凰", "上海", "巨大", "永大", "中興", "和平", "光明", "前進",
    "希望", "美德", "太極", "全新", "大田", "大展", "日勝", "中化", "中工",
    "大統", "和大", "高力", "台火", "新光", "國泰", "玉山", "聯邦", "六福",
    "寒舍", "雄獅", "山富", "五福", "遠百", "三商", "味全", "黑松", "愛之味",
    "南亞", "台化", "台塑", "中鋼", "長榮", "陽明", "萬海", "華航", "大亞",
    "正隆", "大立", "晶華", "富邦", "中信", "元大", "台新", "永豐", "兆豐",
    "合庫", "彰銀", "凱基", "東森", "中保", "寶成", "三陽", "裕隆", "和泰",
    "美時", "皇翔", "全漢", "亞航", "雷虎", "至上", "文曄", "中租", "寶島",
    "力士", "大力", "大中", "大世科", "台光", "中美晶",
}

FINANCE_CONTEXT_WORDS: tuple[str, ...] = (
    "股", "營收", "財報", "法說", "除息", "配息", "股利", "買超", "賣超",
    "漲停", "跌停", "漲幅", "跌幅", "股價", "EPS", "獲利", "毛利", "訂單",
    "出貨", "董事", "股東", "重訊", "外資", "投信", "自營商", "權值", "集團",
    "半導體", "晶圓", "AI", "ETF", "併購", "增資", "減資", "庫藏股", "市值",
    "上市", "上櫃", "金控", "電信", "航運", "鋼鐵", "違約金", "創新板",
)

# 嚴格稀缺原則：僅實質重大重訊才標紅並觸發個股「重訊」提示
MATERIAL_MOPS_KEYWORDS: tuple[str, ...] = (
    "自結", "財務報告", "股利", "除息", "除權", "現金增資", "庫藏股",
    "併購", "公開收購", "合併", "私募", "停工", "火災", "重大災害",
    "重編", "減資", "澄清", "注意交易", "暫停交易", "恢復交易",
    "新藥", "藥證", "解盲", "臨床", "訴訟", "仲裁", "終止上市", "終止上櫃",
    "可轉換公司債", "處分利益",
)

ROUTINE_MOPS_NOISE_WORDS: tuple[str, ...] = (
    "機器設備", "營業用設備", "生產設備", "使用權資產", "背書保證", "資金貸與",
    "理財", "基金", "受益憑證", "衍生性商品", "租賃", "銀行借款", "授信額度",
    "會計師", "發言人", "內部稽核", "公司治理主管", "薪酬委員會", "審計委員會",
    "獨立董事", "法人說明會", "召開董事會", "股東會召開", "更正", "辦公處所",
    "股務代理", "取得有價證券", "處分有價證券", "限制員工權利新股", "變更登記",
    "代子公司",
)

# 媒體／交易所新聞僅在重大總經或劇烈波動事件時才標紅（維持 ~10-15% 低紅字比例）
HIGH_IMPORTANCE_NEWS_WORDS: tuple[str, ...] = (
    "違反重大訊息", "違約金", "終止上市", "停止買賣", "聯準會", "Fed",
    "升息", "降息", "CPI", "關稅", "重挫", "暴跌", "崩跌", "歷史新高", "熔斷",
)


def _clean_text(val: Any) -> str:
    s = html.unescape(str(val or ""))
    s = re.sub(r"[\r\n\t]+", " ", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def _is_blocked_source(source_name: str, url: str) -> bool:
    hay = f"{source_name} {url}".lower()
    return any(b in hay for b in BLOCKED_DOMAINS_OR_SOURCES)


def _is_clickbait_title(title: str) -> bool:
    if any(kw in title for kw in CLICKBAIT_KEYWORDS):
        return True
    if CLICKBAIT_REGEX.search(title):
        return True
    return False


def _classify_mops_materiality(subject: str) -> tuple[str, bool]:
    is_routine = any(w in subject for w in ROUTINE_MOPS_NOISE_WORDS)
    is_material = any(w in subject for w in MATERIAL_MOPS_KEYWORDS)
    if is_material and not is_routine:
        return "high", False
    return "normal", is_routine


def _roc_to_iso(val: Any) -> str:
    digits = re.sub(r"\D", "", str(val or ""))
    if len(digits) == 7:
        return f"{int(digits[:3]) + 1911:04d}-{int(digits[3:5]):02d}-{int(digits[5:7]):02d}"
    if len(digits) == 8:
        return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"
    return ""


def _fmt_hms(val: Any) -> str:
    digits = re.sub(r"\D", "", str(val or ""))
    if not digits:
        return "00:00"
    d = digits.zfill(6)
    return f"{d[:2]}:{d[2:4]}"


def _title_fingerprint(title: str) -> str:
    norm = re.sub(r"[\s\W_]+", "", title.lower())
    return norm[:48]


def _make_id(prefix: str, key: str) -> str:
    h = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
    return f"{prefix}_{h}"


def _build_stock_lookup(snapshot: dict[str, Any]) -> tuple[dict[str, dict[str, Any]], list[tuple[str, str]]]:
    by_id: dict[str, dict[str, Any]] = {}
    name_pairs: list[tuple[str, str]] = []
    for st in snapshot.get("stocks", []):
        sid = str(st.get("id") or "").strip()
        name = str(st.get("name") or "").strip()
        if not sid:
            continue
        by_id[sid] = {
            "id": sid,
            "name": name,
            "industry": str(st.get("industry") or ""),
            "close": st.get("close"),
            "ret_1d": st.get("ret_1d"),
            "trade_value_m": float(st.get("trade_value_m") or 0.0),
        }
        clean_name = name.replace("*", "").strip()
        if len(clean_name) >= 2:
            name_pairs.append((clean_name, sid))
            if clean_name.endswith("-KY") and len(clean_name) >= 5:
                name_pairs.append((clean_name[:-3], sid))

    name_pairs.sort(key=lambda x: len(x[0]), reverse=True)
    return by_id, name_pairs


def _pack_stock_ref(by_id: dict[str, dict[str, Any]], sid: str) -> dict[str, Any] | None:
    st = by_id.get(sid)
    if not st:
        return None
    return {
        "id": st["id"],
        "name": st["name"],
        "close": st["close"],
        "ret_1d": st["ret_1d"],
    }


def _match_stocks_in_title(
    title: str,
    by_id: dict[str, dict[str, Any]],
    name_pairs: list[tuple[str, str]],
    explicit_ids: list[str] | None = None,
    max_stocks: int = 4,
) -> list[dict[str, Any]]:
    matched_ids: list[str] = []
    seen: set[str] = set()

    for sid in (explicit_ids or []):
        s = str(sid).strip()
        if s in by_id and s not in seen:
            seen.add(s)
            matched_ids.append(s)

    for m in re.finditer(r"(?<![0-9])([1-9]\d{3})(?![0-9])", title):
        cand = m.group(1)
        if cand in {"2024", "2025", "2026", "2027", "2028", "1999", "2000"}:
            continue
        if cand in by_id and cand not in seen:
            seen.add(cand)
            matched_ids.append(cand)

    has_fin_ctx = any(w in title for w in FINANCE_CONTEXT_WORDS)
    occupied_spans: list[tuple[int, int]] = []
    for name, sid in name_pairs:
        if len(matched_ids) >= max_stocks:
            break
        if sid in seen:
            continue
        idx = title.find(name)
        if idx < 0:
            continue
        end = idx + len(name)
        if any(not (end <= s0 or idx >= e0) for s0, e0 in occupied_spans):
            continue
        if name in AMBIGUOUS_NAMES and not has_fin_ctx:
            continue
        occupied_spans.append((idx, end))
        seen.add(sid)
        matched_ids.append(sid)

    out: list[dict[str, Any]] = []
    for sid in matched_ids[:max_stocks]:
        ref = _pack_stock_ref(by_id, sid)
        if ref:
            out.append(ref)
    return out


def _generate_system_flashes(
    snapshot: dict[str, Any],
    flow_data: dict[str, Any] | None,
    by_id: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    data_date = str(snapshot.get("data_date") or "")
    if not data_date:
        return []

    ov = snapshot.get("market_overview", {})
    taiex = ov.get("taiex") or {}
    stocks = snapshot.get("stocks", [])
    inds = ov.get("industries") or []
    events: list[dict[str, Any]] = []

    def _add_sys(
        seq_time: str,
        category: str,
        importance: str,
        title: str,
        detail: str,
        stock_ids: list[str],
    ) -> None:
        refs = [r for sid in stock_ids[:4] if (r := _pack_stock_ref(by_id, sid)) is not None]
        events.append(
            {
                "id": _make_id("sys", f"{data_date}|{category}|{title}"),
                "published_at": f"{data_date} {seq_time}",
                "date": data_date,
                "time": seq_time,
                "category": category,
                "importance": importance,
                "title": title,
                "detail": detail,
                "source_name": "系統盤後彙整",
                "source_url": None,
                "stocks": refs,
            }
        )

    t_close = taiex.get("close")
    t_chg = taiex.get("change")
    t_pct = taiex.get("change_pct")
    if t_close is not None and t_pct is not None:
        sign = "+" if float(t_pct) > 0 else ""
        chg_s = f"{'+' if float(t_chg or 0) > 0 else ''}{float(t_chg or 0):.2f}"
        top_turn_ids = [str(s["id"]) for s in stocks[:4]]
        _add_sys(
            seq_time="14:35",
            category="sector",
            importance="high" if abs(float(t_pct)) >= 1.8 else "normal",
            title=(
                f"加權指數收 {float(t_close):,.2f} 點（{chg_s} / {sign}{float(t_pct):.2f}%），"
                f"普通股成交 {float(ov.get('total_turnover_b') or 0):,.1f} 億元"
            ),
            detail=(
                f"全市場普通股上漲 {ov.get('advancing_count', 0)} 檔、下跌 {ov.get('declining_count', 0)} 檔、"
                f"漲停 {ov.get('limit_up_count', 0)} 檔、跌停 {ov.get('limit_down_count', 0)} 檔，"
                f"站上月線比例 {ov.get('above_ma20_pct', 0):.1f}%。"
            ),
            stock_ids=top_turn_ids,
        )

    lu_by_ind: dict[str, list[dict[str, Any]]] = defaultdict(list)
    ld_by_ind: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for st in stocks:
        ret = st.get("ret_1d")
        if ret is None:
            continue
        if float(ret) >= 9.5:
            lu_by_ind[str(st.get("industry") or "其他")].append(st)
        elif float(ret) <= -9.5:
            ld_by_ind[str(st.get("industry") or "其他")].append(st)

    for ind, grp in sorted(lu_by_ind.items(), key=lambda kv: len(kv[1]), reverse=True):
        if len(grp) >= 3:
            grp_sorted = sorted(grp, key=lambda x: float(x.get("trade_value_m") or 0), reverse=True)
            names_str = "、".join(f"{x['id']} {x['name']}" for x in grp_sorted[:4])
            _add_sys(
                seq_time="14:34",
                category="sector",
                importance="high" if len(grp) >= 5 else "normal",
                title=f"{ind}盤面集中走強，單日達 {len(grp)} 檔個股收盤漲停",
                detail=f"成交額居前漲停個股包括 {names_str}。",
                stock_ids=[str(x["id"]) for x in grp_sorted[:4]],
            )

    for ind, grp in sorted(ld_by_ind.items(), key=lambda kv: len(kv[1]), reverse=True):
        if len(grp) >= 3:
            grp_sorted = sorted(grp, key=lambda x: float(x.get("trade_value_m") or 0), reverse=True)
            names_str = "、".join(f"{x['id']} {x['name']}" for x in grp_sorted[:4])
            _add_sys(
                seq_time="14:33",
                category="sector",
                importance="high" if len(grp) >= 5 else "normal",
                title=f"{ind}賣壓集中，單日達 {len(grp)} 檔個股收盤跌停",
                detail=f"成交額居前跌停個股包括 {names_str}。",
                stock_ids=[str(x["id"]) for x in grp_sorted[:4]],
            )

    stocks_by_ind: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for st in stocks:
        stocks_by_ind[str(st.get("industry") or "其他")].append(st)

    seen_inds: set[str] = set()
    for idx, ind_obj in enumerate(inds[:3]):
        ind_name = str(ind_obj["industry"])
        seen_inds.add(ind_name)
        avg_r = float(ind_obj.get("avg_ret_1d_pct") or 0.0)
        val_b = float(ind_obj.get("trade_value_b") or 0.0)
        sign = "+" if avg_r > 0 else ""
        leaders = sorted(
            stocks_by_ind.get(ind_name, []),
            key=lambda x: float(x.get("trade_value_m") or 0),
            reverse=True,
        )[:4]
        _add_sys(
            seq_time=f"14:{32 - idx:02d}",
            category="sector",
            importance="high" if abs(avg_r) >= 3.5 else "normal",
            title=f"成交額第 {idx + 1} 大族群：{ind_name}成交 {val_b:,.1f} 億元，族群均幅 {sign}{avg_r:.2f}%",
            detail=f"板塊站上月線比例 {ind_obj.get('above_ma20_pct', 0):.1f}%，共 {ind_obj.get('count', 0)} 檔普通股。",
            stock_ids=[str(x["id"]) for x in leaders],
        )

    big_move_inds = [
        x for x in inds
        if str(x["industry"]) not in seen_inds and abs(float(x.get("avg_ret_1d_pct") or 0.0)) >= 3.0
    ]
    big_move_inds.sort(key=lambda x: abs(float(x.get("avg_ret_1d_pct") or 0.0)), reverse=True)
    for ind_obj in big_move_inds[:3]:
        ind_name = str(ind_obj["industry"])
        avg_r = float(ind_obj.get("avg_ret_1d_pct") or 0.0)
        val_b = float(ind_obj.get("trade_value_b") or 0.0)
        sign = "+" if avg_r > 0 else ""
        direction = "顯著走強" if avg_r > 0 else "顯著回檔"
        leaders = sorted(
            stocks_by_ind.get(ind_name, []),
            key=lambda x: abs(float(x.get("ret_1d") or 0)) * (1 if float(x.get("trade_value_m") or 0) >= 10 else 0.1),
            reverse=True,
        )[:4]
        _add_sys(
            seq_time="14:29",
            category="sector",
            importance="high" if abs(avg_r) >= 3.5 else "normal",
            title=f"{ind_name}板塊{direction}，單日平均 {sign}{avg_r:.2f}%（成交 {val_b:,.1f} 億元）",
            detail=f"板塊站上月線比例 {ind_obj.get('above_ma20_pct', 0):.1f}%，共 {ind_obj.get('count', 0)} 檔普通股。",
            stock_ids=[str(x["id"]) for x in leaders],
        )

    if flow_data:
        day_block = (flow_data.get("by_date") or {}).get(data_date)
        if not day_block and flow_data.get("dates"):
            last_fd = flow_data["dates"][-1]
            day_block = (flow_data.get("by_date") or {}).get(last_fd)
        if day_block:
            totals = day_block.get("totals") or {}
            fb = float(totals.get("foreign_b") or 0.0)
            tb = float(totals.get("trust_b") or 0.0)
            db = float(totals.get("dealer_b") or 0.0)
            tot = float(totals.get("total_b") or 0.0)

            def _s(v: float) -> str:
                return f"{'+' if v > 0 else ''}{v:.2f} 億"

            ranks = flow_data.get("daily_rankings") or day_block.get("daily_ranks") or {}
            f_buy = ranks.get("foreign_buy") or []
            f_sell = ranks.get("foreign_sell") or []
            t_buy = ranks.get("trust_buy") or []
            t_sell = ranks.get("trust_sell") or []

            _add_sys(
                seq_time="16:15",
                category="chips",
                importance="high" if abs(tot) >= 250 else "normal",
                title=f"三大法人盤後合計淨買賣 {_s(tot)}：外資 {_s(fb)}、投信 {_s(tb)}、自營商 {_s(db)}",
                detail="彙整全市場上市櫃普通股盤後三大法人買賣超金額。",
                stock_ids=[str(x["id"]) for x in (f_buy[:2] + t_buy[:2])],
            )

            if f_buy:
                top4 = f_buy[:4]
                summary_str = "、".join(
                    f"{x['id']} {x['name']} (+{int(round(float(x.get('f_k') or 0))):,}張)"
                    for x in top4
                )
                _add_sys(
                    seq_time="16:14",
                    category="chips",
                    importance="normal",
                    title=f"外資盤後買超前 4 名：{'、'.join(x['name'] for x in top4)}",
                    detail=summary_str,
                    stock_ids=[str(x["id"]) for x in top4],
                )
            if f_sell:
                top4 = f_sell[:4]
                summary_str = "、".join(
                    f"{x['id']} {x['name']} ({int(round(float(x.get('f_k') or 0))):,}張)"
                    for x in top4
                )
                _add_sys(
                    seq_time="16:13",
                    category="chips",
                    importance="normal",
                    title=f"外資盤後賣超前 4 名：{'、'.join(x['name'] for x in top4)}",
                    detail=summary_str,
                    stock_ids=[str(x["id"]) for x in top4],
                )
            if t_buy:
                top4 = t_buy[:4]
                summary_str = "、".join(
                    f"{x['id']} {x['name']} (+{int(round(float(x.get('t_k') or 0))):,}張)"
                    for x in top4
                )
                _add_sys(
                    seq_time="16:12",
                    category="chips",
                    importance="normal",
                    title=f"投信盤後買超前 4 名：{'、'.join(x['name'] for x in top4)}",
                    detail=summary_str,
                    stock_ids=[str(x["id"]) for x in top4],
                )
            if t_sell:
                top4 = t_sell[:4]
                summary_str = "、".join(
                    f"{x['id']} {x['name']} ({int(round(float(x.get('t_k') or 0))):,}張)"
                    for x in top4
                )
                _add_sys(
                    seq_time="16:11",
                    category="chips",
                    importance="normal",
                    title=f"投信盤後賣超前 4 名：{'、'.join(x['name'] for x in top4)}",
                    detail=summary_str,
                    stock_ids=[str(x["id"]) for x in top4],
                )

    return events


def _fetch_official_mops(
    by_id: dict[str, dict[str, Any]],
    name_pairs: list[tuple[str, str]],
) -> list[dict[str, Any]]:
    headers = {"User-Agent": "PrismTW-Events/1.0"}
    out: list[dict[str, Any]] = []

    sources = [
        ("TWSE 重大訊息", TWSE_MOPS_URL, "公司代號", "公司名稱"),
        ("TPEx 重大訊息", TPEX_MOPS_URL, "SecuritiesCompanyCode", "CompanyName"),
    ]
    for src_name, url, code_key, name_key in sources:
        try:
            resp = requests.get(url, timeout=15, headers=headers)
            if resp.status_code != 200:
                continue
            rows = resp.json()
            if not isinstance(rows, list):
                continue
        except Exception:
            continue

        for row in rows:
            if not isinstance(row, dict):
                continue
            sid = str(row.get(code_key) or "").strip()
            if sid not in by_id:
                continue
            cname = _clean_text(row.get(name_key) or by_id[sid]["name"])
            subject = _clean_text(row.get("主旨 ") or row.get("主旨") or "")
            if not subject:
                continue
            desc_raw = _clean_text(row.get("說明") or "")
            if len(desc_raw) > 500:
                desc_raw = desc_raw[:500] + "..."
            iso_date = _roc_to_iso(row.get("發言日期") or row.get("出表日期") or row.get("Date"))
            if not iso_date:
                continue
            hm = _fmt_hms(row.get("發言時間"))
            clause = _clean_text(row.get("符合條款") or "")
            imp, is_routine = _classify_mops_materiality(subject)
            title = f"【{sid} {cname}】{subject}"
            stocks = _match_stocks_in_title(subject, by_id, name_pairs, explicit_ids=[sid], max_stocks=4)
            detail_parts = []
            if clause:
                detail_parts.append(f"條款：{clause}")
            if desc_raw:
                detail_parts.append(desc_raw)
            out.append(
                {
                    "id": _make_id("mops", f"{iso_date}|{hm}|{sid}|{subject[:40]}"),
                    "published_at": f"{iso_date} {hm}",
                    "date": iso_date,
                    "time": hm,
                    "category": "mops",
                    "importance": imp,
                    "routine": is_routine,
                    "title": title,
                    "detail": "\n".join(detail_parts) if detail_parts else subject,
                    "source_name": src_name,
                    "source_url": MOPS_WEB_URL,
                    "stocks": stocks,
                }
            )
    return out


def _fetch_official_exchange_news_and_notices(
    by_id: dict[str, dict[str, Any]],
    name_pairs: list[tuple[str, str]],
    cutoff_date: str,
) -> list[dict[str, Any]]:
    headers = {"User-Agent": "PrismTW-Events/1.0"}
    out: list[dict[str, Any]] = []

    try:
        r = requests.get(TWSE_NEWS_URL, timeout=15, headers=headers)
        if r.status_code == 200:
            rows = r.json()
            if isinstance(rows, list):
                for idx, row in enumerate(rows[:40]):
                    iso_date = _roc_to_iso(row.get("Date"))
                    if not iso_date or iso_date < cutoff_date:
                        continue
                    title = _clean_text(row.get("Title") or "")
                    url = _clean_text(row.get("Url") or "")
                    if not title:
                        continue
                    hm = f"17:{max(0, 50 - (idx % 50)):02d}"
                    stocks = _match_stocks_in_title(title, by_id, name_pairs, max_stocks=4)
                    imp = "high" if any(w in title for w in HIGH_IMPORTANCE_NEWS_WORDS) else "normal"
                    out.append(
                        {
                            "id": _make_id("twse_news", f"{iso_date}|{title[:48]}"),
                            "published_at": f"{iso_date} {hm}",
                            "date": iso_date,
                            "time": hm,
                            "category": "news",
                            "importance": imp,
                            "title": title,
                            "detail": None,
                            "source_name": "TWSE 官方新聞稿",
                            "source_url": url if url.startswith("http") else "https://www.twse.com.tw/zh/about/news/news/list.html",
                            "stocks": stocks,
                        }
                    )
    except Exception:
        pass

    try:
        r = requests.get(TPEX_NOTICE_URL, timeout=15, headers=headers)
        if r.status_code == 200:
            rows = r.json()
            if isinstance(rows, list):
                valid_tpex = [row for row in rows if str(row.get("SecuritiesCompanyCode") or "").strip() in by_id]
                valid_tpex.sort(
                    key=lambda row: by_id[str(row["SecuritiesCompanyCode"]).strip()]["trade_value_m"],
                    reverse=True,
                )
                for row in valid_tpex[:10]:
                    sid = str(row.get("SecuritiesCompanyCode") or "").strip()
                    iso_date = _roc_to_iso(row.get("Date"))
                    info = _clean_text(row.get("TradingInformation") or "")
                    if not iso_date or not info:
                        continue
                    cname = _clean_text(row.get("CompanyName") or by_id[sid]["name"])
                    out.append(
                        {
                            "id": _make_id("tpex_notice", f"{iso_date}|{sid}"),
                            "published_at": f"{iso_date} 18:05",
                            "date": iso_date,
                            "time": "18:05",
                            "category": "news",
                            "importance": "normal",
                            "title": f"【注意股】{sid} {cname} 列入上櫃注意交易資訊",
                            "detail": info,
                            "source_name": "TPEx 注意交易公告",
                            "source_url": "https://www.tpex.org.tw/zh-tw/announce/market/attention.html",
                            "stocks": [r_s for r_s in [_pack_stock_ref(by_id, sid)] if r_s],
                        }
                    )
    except Exception:
        pass

    return out


def _parse_rss_pubdate(raw_dt: str) -> tuple[str, str]:
    if not raw_dt:
        now = datetime.now(TZ_TAIPEI)
        return now.strftime("%Y-%m-%d"), now.strftime("%H:%M")
    try:
        dt = email.utils.parsedate_to_datetime(raw_dt)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=TZ_TAIPEI)
        dt_tp = dt.astimezone(TZ_TAIPEI)
        return dt_tp.strftime("%Y-%m-%d"), dt_tp.strftime("%H:%M")
    except Exception:
        try:
            dt = datetime.fromisoformat(raw_dt.replace("Z", "+00:00")).astimezone(TZ_TAIPEI)
            return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M")
        except Exception:
            now = datetime.now(TZ_TAIPEI)
            return now.strftime("%Y-%m-%d"), now.strftime("%H:%M")


def _fetch_pro_financial_rss(
    by_id: dict[str, dict[str, Any]],
    name_pairs: list[tuple[str, str]],
    cutoff_date: str,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """抓取高訊噪比專業財經白名單 RSS（僅保留標題、時間、來源、原文連結，嚴禁內文與農場標題）。"""
    headers = {"User-Agent": "Mozilla/5.0 (compatible; PrismTW-Research/1.0)"}
    out: list[dict[str, Any]] = []
    stats = {"dropped_blocked_source": 0, "dropped_not_whitelisted": 0, "dropped_clickbait": 0}

    for feed_label, url, is_gnews in PRO_RSS_FEEDS:
        try:
            resp = requests.get(url, timeout=15, headers=headers)
            if resp.status_code != 200:
                continue
            root = ET.fromstring(resp.content)
        except Exception:
            continue

        for item in root.findall(".//item")[:60]:
            raw_title = _clean_text(item.findtext("title") or "")
            link = _clean_text(item.findtext("link") or "")
            pub_raw = _clean_text(item.findtext("pubDate") or "")
            if not raw_title or not link or not link.startswith(("http://", "https://")):
                continue

            src_el = item.find("source")
            src_name_raw = _clean_text(src_el.text) if (src_el is not None and src_el.text) else feed_label
            src_url_attr = _clean_text(src_el.attrib.get("url", "")) if src_el is not None else link

            # 黑名單檢查（來源名稱與網域雙檢）
            if _is_blocked_source(src_name_raw, f"{link} {src_url_attr}"):
                stats["dropped_blocked_source"] += 1
                continue

            # 白名單核對（Google News 僅接受四大專業財經媒體）
            canonical_source = ALLOWED_MEDIA_NAMES.get(src_name_raw.lower())
            if not canonical_source:
                domain_hay = f"{link} {src_url_attr}".lower()
                if "cna.com.tw" in domain_hay:
                    canonical_source = "中央社產經"
                elif "money.udn.com" in domain_hay:
                    canonical_source = "經濟日報"
                elif "ctee.com.tw" in domain_hay:
                    canonical_source = "工商時報"
                elif "cnyes.com" in domain_hay:
                    canonical_source = "鉅亨網"

            if not canonical_source:
                stats["dropped_not_whitelisted"] += 1
                continue

            # Google News 標題尾端會附上 " - 經濟日報"、" | 證券"、"- 理財" 等後綴，清除保持乾淨並利於跨源去重
            title = raw_title
            if is_gnews and " - " in title:
                title = title.rsplit(" - ", 1)[0].strip()
            title = re.sub(r"\s*[\|\-–—]\s*(證券|理財|財經|產業|國際|金融|股市|焦點)\s*$", "", title).strip()

            # 農場／聳動標題過濾器
            if _is_clickbait_title(title):
                stats["dropped_clickbait"] += 1
                continue

            iso_date, hm = _parse_rss_pubdate(pub_raw)
            if iso_date < cutoff_date:
                continue

            stocks = _match_stocks_in_title(title, by_id, name_pairs, max_stocks=4)
            imp = "high" if any(w in title for w in HIGH_IMPORTANCE_NEWS_WORDS) else "normal"
            out.append(
                {
                    "id": _make_id("rss", f"{canonical_source}|{title[:48]}"),
                    "published_at": f"{iso_date} {hm}",
                    "date": iso_date,
                    "time": hm,
                    "category": "news",
                    "importance": imp,
                    "title": title,
                    "detail": None,  # 嚴守著作權：絕不保存新聞內文
                    "source_name": canonical_source,
                    "source_url": link,
                    "stocks": stocks,
                }
            )
    return out, stats


def _priority_tier(ev: dict[str, Any]) -> int:
    """同日期區間優先權重：系統盤後異動快訊 (3) > 官方重大訊息 (2) > 交易所／專業財經標題 (1)。"""
    cat = ev.get("category")
    if cat in ("sector", "chips"):
        return 3
    if cat == "mops":
        return 2
    return 1


def main() -> None:
    t0 = time.perf_counter()
    tracemalloc.start()

    parser = argparse.ArgumentParser(description="產出 PrismTW 高訊噪比全市場事件時間軸與個股新聞索引 JSON")
    parser.add_argument("--snapshot-json", default="web/public/data/market_snapshot.json")
    parser.add_argument("--flow-json", default="web/public/data/flow_data.json")
    parser.add_argument("--history-store", default="data/official_commercial/events_history_store.json")
    parser.add_argument("--out-timeline", default="web/public/data/events_timeline.json")
    parser.add_argument("--out-stock-index", default="web/public/data/stock_news_index.json")
    parser.add_argument("--retention-days", type=int, default=14)
    parser.add_argument("--no-network", action="store_true")
    parser.add_argument("--reset-store", action="store_true")
    args = parser.parse_args()

    snap = json.loads(Path(args.snapshot_json).read_text(encoding="utf-8"))
    flow_path = Path(args.flow_json)
    flow_data = json.loads(flow_path.read_text(encoding="utf-8")) if flow_path.exists() else None
    data_date = str(snap.get("data_date") or datetime.now(TZ_TAIPEI).strftime("%Y-%m-%d"))

    by_id, name_pairs = _build_stock_lookup(snap)
    cutoff_date = (datetime.now(TZ_TAIPEI) - timedelta(days=args.retention_days)).strftime("%Y-%m-%d")

    allowed_stored_sources = {
        "系統盤後彙整",
        "TWSE 重大訊息",
        "TPEx 重大訊息",
        "TWSE 官方新聞稿",
        "TWSE 注意交易公告",
        "TPEx 注意交易公告",
        "中央社產經",
        "經濟日報",
        "工商時報",
        "鉅亨網",
    }

    store_path = Path(args.history_store)
    existing_events: list[dict[str, Any]] = []
    if store_path.exists() and not args.reset_store:
        try:
            raw_existing = json.loads(store_path.read_text(encoding="utf-8"))
            if isinstance(raw_existing, list):
                existing_events = [
                    e
                    for e in raw_existing
                    if e.get("source_name") in allowed_stored_sources
                    and not _is_blocked_source(str(e.get("source_name") or ""), str(e.get("source_url") or ""))
                    and not (e.get("category") == "news" and _is_clickbait_title(str(e.get("title") or "")))
                ]
        except Exception:
            existing_events = []

    fresh_sys = _generate_system_flashes(snap, flow_data, by_id)
    fresh_mops = [] if args.no_network else _fetch_official_mops(by_id, name_pairs)
    fresh_exchange = [] if args.no_network else _fetch_official_exchange_news_and_notices(by_id, name_pairs, cutoff_date)
    fresh_rss, rss_stats = ([], {}) if args.no_network else _fetch_pro_financial_rss(by_id, name_pairs, cutoff_date)

    # 跨來源標題去重（同日相同正規化標題保留權重較高者）
    merged_by_fp: dict[str, dict[str, Any]] = {}
    for ev in existing_events + fresh_rss + fresh_exchange + fresh_mops + fresh_sys:
        d = str(ev.get("date") or "")
        if not d or d < cutoff_date:
            continue
        title = str(ev.get("title") or "").strip()
        if not title:
            continue
        fp = f"{d}|{_title_fingerprint(title)}"
        refreshed_stocks: list[dict[str, Any]] = []
        seen_s: set[str] = set()
        for s in (ev.get("stocks") or []):
            sid = str(s.get("id") or "")
            if sid and sid not in seen_s:
                seen_s.add(sid)
                ref = _pack_stock_ref(by_id, sid)
                if ref:
                    refreshed_stocks.append(ref)
        candidate = {**ev, "stocks": refreshed_stocks}
        prev = merged_by_fp.get(fp)
        if prev is None or _priority_tier(candidate) >= _priority_tier(prev):
            merged_by_fp[fp] = candidate

    # 排序規則：最新日期優先；同日期內 系統盤後異動 (3) > 官方重大訊息 (2) > 專業財經媒體標題 (1)，同層依時間由新到舊
    all_events = sorted(
        merged_by_fp.values(),
        key=lambda e: (
            str(e.get("date") or ""),
            _priority_tier(e),
            str(e.get("published_at") or ""),
            1 if e.get("importance") == "high" else 0,
        ),
        reverse=True,
    )

    store_path.parent.mkdir(parents=True, exist_ok=True)
    store_path.write_bytes(json.dumps(all_events, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))

    timeline_events = [
        {k: v for k, v in e.items() if k != "routine"}
        for e in all_events
        if not (e.get("category") == "mops" and e.get("routine"))
    ][:180]
    counts = {
        "all": len(timeline_events),
        "sector": sum(1 for e in timeline_events if e["category"] == "sector"),
        "chips": sum(1 for e in timeline_events if e["category"] == "chips"),
        "mops": sum(1 for e in timeline_events if e["category"] == "mops"),
        "news": sum(1 for e in timeline_events if e["category"] == "news"),
    }
    high_cnt = sum(1 for e in timeline_events if e["importance"] == "high")
    now_tp = datetime.now(TZ_TAIPEI).strftime("%Y-%m-%d %H:%M")
    timeline_payload = {
        "generated_at_taipei": now_tp,
        "data_date": data_date,
        "counts": counts,
        "events": timeline_events,
    }

    by_stock: dict[str, list[dict[str, Any]]] = defaultdict(list)
    recent_cutoff = (datetime.now(TZ_TAIPEI) - timedelta(hours=48)).strftime("%Y-%m-%d %H:%M")
    recent_mops_ids: set[str] = set()

    for ev in all_events:
        cat = ev.get("category")
        if cat not in ("mops", "news"):
            continue
        for s in (ev.get("stocks") or []):
            sid = s["id"]
            if len(by_stock[sid]) >= 20:
                continue
            by_stock[sid].append(
                {
                    "id": ev["id"],
                    "published_at": ev["published_at"],
                    "date": ev["date"],
                    "time": ev["time"],
                    "kind": cat,
                    "source_name": ev["source_name"],
                    "title": ev["title"],
                    "detail": ev["detail"] if cat == "mops" else None,
                    "source_url": ev["source_url"],
                    "importance": ev["importance"],
                }
            )
            if (
                cat == "mops"
                and ev.get("importance") == "high"
                and (str(ev.get("published_at") or "") >= recent_cutoff or str(ev.get("date") or "") >= data_date)
            ):
                recent_mops_ids.add(sid)

    stock_index_payload = {
        "generated_at_taipei": now_tp,
        "data_date": data_date,
        "recent_mops_ids": sorted(recent_mops_ids),
        "by_stock": dict(by_stock),
    }

    out_timeline = Path(args.out_timeline)
    out_stock = Path(args.out_stock_index)
    out_timeline.parent.mkdir(parents=True, exist_ok=True)
    out_stock.parent.mkdir(parents=True, exist_ok=True)

    tl_bytes = json.dumps(timeline_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    si_bytes = json.dumps(stock_index_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    out_timeline.write_bytes(tl_bytes)
    out_stock.write_bytes(si_bytes)

    _, peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    elapsed = time.perf_counter() - t0
    print(
        f"DONE in {elapsed:.2f}s (peak RAM {peak_mem / (1024 * 1024):.1f} MB) | "
        f"timeline={len(timeline_events)} (high={high_cnt}, {high_cnt / max(1, len(timeline_events)) * 100:.1f}%) "
        f"{counts} | rss_filter={rss_stats} | stock_index={len(by_stock)} stocks, recent_mops={len(recent_mops_ids)}"
    )


if __name__ == "__main__":
    main()
