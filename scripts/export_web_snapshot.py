"""每日盤後商用合規靜態快照匯出腳本（產出 market_snapshot.json）。

設計原則：
1. 100% 商用合法資料源：僅從 `OfficialOpenApiFetcher`（TWSE / TPEx / TDCC OpenAPI，
   政府資料開放授權條款 OGDL 1.0）取得盤後公開統計資料，完全不碰 FinMind 免費版、
   Yahoo Finance 非官方 API 或盤中即時五檔報價。
2. 嚴守《投信投顧法》§4：全站僅輸出客觀歷史統計、6 維橫截面 PR 百分位、技術位階布林值、
   以及 4D 圖神經網路（GNN）結構關聯與拓撲指標；嚴禁任何預測評分或買賣推薦字眼。
3. 內建自動化合規關鍵字掃描，違規即中止輸出。

用法：
    python scripts/export_web_snapshot.py --fetch-live
    python scripts/export_web_snapshot.py --no-fetch --out web/public/data/market_snapshot.json
"""
from __future__ import annotations

import argparse
import gzip
import json
import logging
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from src.web_export.gnn_graph_analytics import (
    audit_snapshot_compliance,
    build_4d_gnn_structure,
    compute_6d_objective_pr,
)
from src.web_export.official_openapi_fetcher import (
    COMMERCIAL_DATA_DIR,
    COMMERCIAL_GRAPH_HISTORY_DIR,
    COMMERCIAL_HISTORY_PRICES_PATH,
    COMMERCIAL_HISTORY_TAIEX_PATH,
    COMMERCIAL_HISTORY_TDCC_PATH,
    COMMERCIAL_LATEST_META_PATH,
    OfficialOpenApiFetcher,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("export_web_snapshot")

MIN_ACTIVE_TRADE_VALUE_TWD = 10_000_000.0  # 1,000 萬台幣活躍門檻

# 統一 TWSE 與 TPEx 產業分類名稱，避免重複分群（如「金融業」vs「金融保險業」）
INDUSTRY_CANONICAL_MAP: dict[str, str] = {
    "金融業": "金融保險業",
    "金融保險": "金融保險業",
    "電腦及週邊": "電腦及週邊設備業",
    "電腦及周邊": "電腦及週邊設備業",
    "電腦及周邊設備業": "電腦及週邊設備業",
    "玻璃業": "玻璃陶瓷",
    "玻璃陶瓷業": "玻璃陶瓷",
    "通信網路": "通信網路業",
    "電子零組件": "電子零組件業",
    "電子通路": "電子通路業",
    "資訊服務": "資訊服務業",
    "其他電子": "其他電子業",
    "光電": "光電業",
    "半導體": "半導體業",
    "生技醫療": "生技醫療業",
    "文化創意": "文化創意業",
    "油電燃氣": "油電燃氣業",
    "航運": "航運業",
    "鋼鐵業": "鋼鐵工業",
    "橡膠業": "橡膠工業",
    "水泥業": "水泥工業",
    "食品業": "食品工業",
    "塑膠業": "塑膠工業",
    "汽車業": "汽車工業",
    "造紙業": "造紙工業",
    "化學業": "化學工業",
    "紡織業": "紡織纖維",
    "建材營造業": "建材營造",
    "電機機械業": "電機機械",
    "貿易百貨業": "貿易百貨",
    "觀光事業": "觀光餐旅",
    "觀光餐旅業": "觀光餐旅",
    "電器電纜業": "電器電纜",
    "農業科技業": "農業科技",
    "綠能環保業": "綠能環保",
    "數位雲端業": "數位雲端",
    "居家生活業": "居家生活",
    "運動休閒業": "運動休閒",
}


def _normalize_industry(val: Any) -> str:
    s = str(val or "").strip()
    if not s or s.lower() in ("nan", "none"):
        return "其他"
    return INDUSTRY_CANONICAL_MAP.get(s, s)


def _r(val: Any, digits: int = 2) -> float | None:
    try:
        v = float(val)
        if not math.isfinite(v):
            return None
        return round(v, digits)
    except (TypeError, ValueError):
        return None


def _compute_temporal_indicators(hist_prices: pd.DataFrame) -> pd.DataFrame:
    """依官方累積日線資料計算每檔最新交易日之客觀技術統計與波動指標。"""
    df = hist_prices.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["stock_id", "date"]).reset_index(drop=True)

    # 計算基礎單日指標
    rng = df["high"] - df["low"]
    df["intraday_range_pct"] = np.where(df["close"] > 0, (rng / df["close"]) * 100.0, np.nan)
    df["clv"] = np.where(rng > 1e-9, np.clip((df["close"] - df["low"]) / rng, 0.0, 1.0), 0.5)
    df["ret_1d_pct"] = pd.to_numeric(df["ret_1d"], errors="coerce") * 100.0

    # 針對每一檔股票計算滾動均線、EMA、ATR14、20日波動率與均成交額
    n_dates = df["date"].nunique()
    grp = df.groupby("stock_id", sort=False)

    if n_dates >= 2:
        prev_close = grp["close"].shift(1)
        tr = pd.concat(
            [
                (df["high"] - df["low"]).abs(),
                (df["high"] - prev_close).abs(),
                (df["low"] - prev_close).abs(),
            ],
            axis=1,
        ).max(axis=1)
        df["_tr"] = tr
        df["atr14"] = grp["_tr"].transform(lambda s: s.rolling(14, min_periods=min(5, n_dates)).mean())
        df["adv_20d"] = grp["trade_value"].transform(lambda s: s.rolling(20, min_periods=min(5, n_dates)).mean())
        df["vol_ma20"] = grp["volume"].transform(lambda s: s.rolling(20, min_periods=min(5, n_dates)).mean())
        df["ma20"] = grp["close"].transform(lambda s: s.rolling(20, min_periods=min(10, n_dates)).mean())
        df["ma60"] = grp["close"].transform(lambda s: s.rolling(60, min_periods=min(30, n_dates)).mean())
        df["ema12"] = grp["close"].transform(lambda s: s.ewm(span=12, adjust=False).mean())
        df["ema55"] = grp["close"].transform(lambda s: s.ewm(span=55, adjust=False).mean())
        df["ema65"] = grp["close"].transform(lambda s: s.ewm(span=65, adjust=False).mean())
        df["vol_20d"] = grp["ret_1d"].transform(lambda s: s.rolling(20, min_periods=min(10, n_dates)).std()) * np.sqrt(252) * 100.0
        df["ret_20d_pct"] = grp["close"].pct_change(20) * 100.0
    else:
        # 首次單日快照建庫：以真實官方月均價與當日波幅作為基準（絕不偽造假歷史）
        df["atr14"] = np.maximum(rng, df["close"] * 0.015)
        df["adv_20d"] = df["trade_value"]
        df["vol_ma20"] = df["volume"]
        df["ma20"] = df["official_monthly_avg"]
        df["ma60"] = np.nan
        df["ema12"] = np.nan
        df["ema55"] = np.nan
        df["ema65"] = np.nan
        df["vol_20d"] = np.nan
        df["ret_20d_pct"] = np.nan

    # 若 ma20 缺失則以官方月均價補齊（上市 STOCK_DAY_AVG_ALL 每日提供）
    if "official_monthly_avg" in df.columns:
        df["ma20"] = df["ma20"].where(df["ma20"].notna(), df["official_monthly_avg"])

    # 防呆守門：取上市（TWSE）與上櫃（TPEx）皆已到齊的共同最新交易日
    # 避免上櫃 OpenAPI 提早更新、上市 OpenAPI 尚未同步時把全體上市股濾掉
    twse_dates = df.loc[df["market"] == "TWSE", "date"]
    tpex_dates = df.loc[df["market"] == "TPEx", "date"]
    if not twse_dates.empty and not tpex_dates.empty:
        twse_max = twse_dates.max()
        tpex_max = tpex_dates.max()
        if twse_max != tpex_max:
            logger.warning(
                "[日期同步守門] TWSE 最新日=%s、TPEx 最新日=%s 尚未對齊，採用共同最新日 %s 維持全市場完整檔數。",
                twse_max.strftime("%Y-%m-%d"),
                tpex_max.strftime("%Y-%m-%d"),
                min(twse_max, tpex_max).strftime("%Y-%m-%d"),
            )
        latest_date = min(twse_max, tpex_max)
    else:
        latest_date = df["date"].max()

    latest = df[df["date"] == latest_date].copy().reset_index(drop=True)
    if len(latest) < 1500:
        raise RuntimeError(
            f"[防呆中止] {latest_date.strftime('%Y-%m-%d')} 普通股總數僅 {len(latest)} 檔（低於 1,500 檔下限），拒絕覆蓋正式快照！"
        )

    latest["ma20_bias_pct"] = np.where(
        (latest["ma20"].notna()) & (latest["ma20"] > 0),
        (latest["close"] / latest["ma20"] - 1.0) * 100.0,
        np.nan,
    )
    latest["above_ma20"] = (latest["ma20"].notna()) & (latest["close"] >= latest["ma20"])
    if n_dates >= 65:
        latest["vegas_aligned"] = (
            (latest["close"] >= latest["ema12"])
            & (latest["ema12"] > np.maximum(latest["ema55"], latest["ema65"]))
        )
    else:
        # 歷史尚未滿 65 日時，以「站上月均價且日線收盤位階 >= 0.55」作為客觀趨勢狀態標記（並於前端揭露累積天數）
        latest["vegas_aligned"] = latest["above_ma20"] & (latest["clv"] >= 0.55)

    # 爆量收低（客觀微結構現象：收黑且收在全日低檔區 CLV <= 0.30，且成交量明顯放大或振幅 >= 3%）
    if n_dates >= 10:
        vol_spike = (latest["vol_ma20"] > 0) & (latest["volume"] >= 1.8 * latest["vol_ma20"])
    else:
        vol_spike = latest["intraday_range_pct"] >= 3.5
    latest["distribution_bar"] = (latest["close"] < latest["open"]) & (latest["clv"] <= 0.30) & vol_spike

    latest["log_trade_value"] = np.log1p(latest["trade_value"].fillna(0.0).clip(lower=0.0))
    return latest


def _extract_objective_highlights(row: pd.Series) -> tuple[list[str], list[str]]:
    """依客觀統計 PR > 85 或 < 15 自動提煉純中性觀察摘要（絕不含買賣建議）。"""
    highlights: list[str] = []
    checks: list[str] = []

    if pd.notna(row.get("pr_low_vol")) and row["pr_low_vol"] >= 85:
        highlights.append(f"歷史波動度相對平穩（穩定度 PR {row['pr_low_vol']:.0f}）")
    if pd.notna(row.get("pr_dividend")) and row["pr_dividend"] >= 85 and pd.notna(row.get("dividend_yield")):
        highlights.append(f"官方現金殖利率 {row['dividend_yield']:.2f}%（PR {row['pr_dividend']:.0f}）")
    if pd.notna(row.get("pr_profitability")) and row["pr_profitability"] >= 85:
        highlights.append(f"近期財報與營收獲利指標居前段（PR {row['pr_profitability']:.0f}）")
    if pd.notna(row.get("pr_chip_conc")) and row["pr_chip_conc"] >= 85 and pd.notna(row.get("whale_400_pct")):
        highlights.append(f"集保 400 張以上持股比例達 {row['whale_400_pct']:.1f}%（PR {row['pr_chip_conc']:.0f}）")
    if pd.notna(row.get("pr_liquidity")) and row["pr_liquidity"] >= 85:
        highlights.append(f"市場交投活絡度居前 15%（流動性 PR {row['pr_liquidity']:.0f}）")
    if pd.notna(row.get("pr_trend_pos")) and row["pr_trend_pos"] >= 85:
        highlights.append(f"價格相對均線位階居全市場前 15%（PR {row['pr_trend_pos']:.0f}）")

    # 客觀風險檢核項目（純事實描述）
    if bool(row.get("is_punished")):
        checks.append("目前列為分盤交易處置有價證券（已排除於 4D 動態圖運算）")
    if bool(row.get("is_low_liquidity")):
        checks.append("日成交金額低於 1,000 萬元（已納入全市場圖譜，交投相對清淡）")
    if bool(row.get("distribution_bar")):
        checks.append("最新交易日呈現「放量收低（CLV ≤ 0.30）」之盤後微結構型態")
    if pd.notna(row.get("pr_low_vol")) and row["pr_low_vol"] <= 15:
        checks.append(f"歷史價格振幅高於 85% 同市場個股（波動穩定度 PR {row['pr_low_vol']:.0f}）")
    if pd.notna(row.get("debt_ratio")) and row["debt_ratio"] >= 70:
        checks.append(f"最近期財報資產負債比達 {row['debt_ratio']:.1f}%")
    if pd.notna(row.get("pr_trend_pos")) and row["pr_trend_pos"] <= 15:
        checks.append(f"價格相對月均線位階居後 15%（趨勢位階 PR {row['pr_trend_pos']:.0f}）")

    return highlights[:3], checks[:3]


def _compute_tdcc_shifts(hist_tdcc: pd.DataFrame, meta: pd.DataFrame) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """從官方累積 TDCC 週庫計算近 1 週 / 近 4 週大戶、散戶與股東人數變化。"""
    if hist_tdcc.empty and not meta.empty and "tdcc_date" in meta.columns:
        tdcc_sub = meta[meta["tdcc_date"].astype(str).str.len() >= 8][
            ["stock_id", "tdcc_date", "whale_400_pct", "whale_1000_pct", "retail_50_pct", "shareholders"]
        ].copy()
        if not tdcc_sub.empty:
            COMMERCIAL_HISTORY_TDCC_PATH.parent.mkdir(parents=True, exist_ok=True)
            tdcc_sub.to_parquet(COMMERCIAL_HISTORY_TDCC_PATH, index=False)
            hist_tdcc = tdcc_sub

    if hist_tdcc.empty:
        return {"dates": [], "weeks_collected": 0, "latest_date": ""}, {}

    df = hist_tdcc.copy()
    df["tdcc_date"] = df["tdcc_date"].astype(str)
    dates = sorted(d for d in df["tdcc_date"].unique() if len(d) >= 8)
    if not dates:
        return {"dates": [], "weeks_collected": 0, "latest_date": ""}, {}

    latest_dt = dates[-1]
    prev_1w_dt = dates[-2] if len(dates) >= 2 else None
    prev_4w_dt = dates[-5] if len(dates) >= 5 else (dates[0] if len(dates) >= 2 else None)

    cur_map = df[df["tdcc_date"] == latest_dt].set_index("stock_id").to_dict("index")
    p1_map = df[df["tdcc_date"] == prev_1w_dt].set_index("stock_id").to_dict("index") if prev_1w_dt else {}
    p4_map = df[df["tdcc_date"] == prev_4w_dt].set_index("stock_id").to_dict("index") if prev_4w_dt else {}

    shifts: dict[str, dict[str, Any]] = {}
    for sid, cur in cur_map.items():
        p1 = p1_map.get(sid)
        p4 = p4_map.get(sid)
        w400 = _r(cur.get("whale_400_pct"), 2)
        r50 = _r(cur.get("retail_50_pct"), 2)
        sh = _r(cur.get("shareholders"), 0)

        w1_chg = round(w400 - float(p1["whale_400_pct"]), 2) if (w400 is not None and p1 and pd.notna(p1.get("whale_400_pct"))) else None
        w4_chg = round(w400 - float(p4["whale_400_pct"]), 2) if (w400 is not None and p4 and pd.notna(p4.get("whale_400_pct"))) else None
        r1_chg = round(r50 - float(p1["retail_50_pct"]), 2) if (r50 is not None and p1 and pd.notna(p1.get("retail_50_pct"))) else None
        sh1_chg = int(sh - float(p1["shareholders"])) if (sh is not None and p1 and pd.notna(p1.get("shareholders"))) else None

        shifts[str(sid)] = {
            "w400_chg_1w": w1_chg,
            "w400_chg_4w": w4_chg,
            "r50_chg_1w": r1_chg,
            "sh_chg_1w": sh1_chg,
        }

    return {
        "dates": dates[-8:],
        "weeks_collected": len(dates),
        "latest_date": latest_dt,
        "prev_1w_date": prev_1w_dt,
        "prev_4w_date": prev_4w_dt,
    }, shifts


def _update_and_compute_graph_drift(
    data_date: str,
    neighbors_map: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    """保存當日關聯鄰居快照並比對歷史快照計算「關聯漂移度 (Jaccard 距離)」。"""
    COMMERCIAL_GRAPH_HISTORY_DIR.mkdir(parents=True, exist_ok=True)
    compact_today = {sid: [nb["id"] for nb in nbs[:10]] for sid, nbs in neighbors_map.items()}
    today_path = COMMERCIAL_GRAPH_HISTORY_DIR / f"{data_date}.json"
    today_path.write_text(json.dumps(compact_today, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    hist_files = sorted(COMMERCIAL_GRAPH_HISTORY_DIR.glob("*.json"))
    dates = [fp.stem for fp in hist_files]
    if len(dates) < 2:
        return {
            "dates": dates,
            "snapshots_collected": len(dates),
            "baseline_date": None,
            "current_date": data_date,
            "entries": [],
        }

    # 優先取約 20 個交易日前作為基準期，不足則取最早一期
    base_idx = max(0, len(hist_files) - 21)
    if base_idx == len(hist_files) - 1:
        base_idx = 0
    base_date = hist_files[base_idx].stem
    base_map: dict[str, list[str]] = json.loads(hist_files[base_idx].read_text(encoding="utf-8"))

    entries = []
    for sid, cur_list in compact_today.items():
        if sid not in base_map:
            continue
        cur_set = set(cur_list)
        old_set = set(base_map[sid])
        union = cur_set | old_set
        if not union:
            continue
        jaccard_drift = round(1.0 - (len(cur_set & old_set) / len(union)), 3)
        added = [x for x in cur_list if x not in old_set]
        removed = [x for x in base_map[sid] if x not in cur_set]
        if jaccard_drift > 0:
            entries.append(
                {
                    "id": sid,
                    "drift": jaccard_drift,
                    "added": added[:5],
                    "removed": removed[:5],
                }
            )
    entries.sort(key=lambda x: x["drift"], reverse=True)
    return {
        "dates": dates[-30:],
        "snapshots_collected": len(dates),
        "baseline_date": base_date,
        "current_date": data_date,
        "entries": entries[:150],
    }


def _build_lightweight_backtest_series(
    hist_prices: pd.DataFrame,
    hist_taiex: pd.DataFrame,
    active_ids: list[str],
) -> dict[str, Any]:
    """建置輕量化官方累積歷史日報酬矩陣，供瀏覽器端 DIY 條件歷史回測沙盒運算淨值曲線。"""
    if hist_prices.empty:
        return {"dates": [], "taiex_ret": [], "stock_rets": {}}

    df = hist_prices.copy()
    df["date_str"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")
    uniq_dates = sorted(df["date_str"].unique())[-60:]

    taiex_ret: list[float] = []
    if not hist_taiex.empty and "index_id" in hist_taiex.columns:
        tx = hist_taiex[hist_taiex["index_id"] == "TAIEX"].copy()
        tx["date_str"] = pd.to_datetime(tx["date"]).dt.strftime("%Y-%m-%d")
        tx_map = dict(zip(tx["date_str"], pd.to_numeric(tx["change_pct"], errors="coerce")))
        taiex_ret = [round(float(tx_map.get(d, 0.0) or 0.0), 3) for d in uniq_dates]
    else:
        taiex_ret = [0.0 for _ in uniq_dates]

    # 僅在累積 >= 2 日時匯出壓縮過的活躍股日報酬陣列（避免單日時重複資料）
    stock_rets: dict[str, list[float | None]] = {}
    if len(uniq_dates) >= 2:
        sub = df[(df["date_str"].isin(uniq_dates)) & (df["stock_id"].astype(str).isin(set(active_ids)))]
        piv = sub.pivot_table(index="date_str", columns="stock_id", values="ret_1d", aggfunc="last")
        piv = piv.reindex(index=uniq_dates)
        for sid in piv.columns:
            vals = piv[sid].to_numpy(dtype=np.float64)
            stock_rets[str(sid)] = [
                round(float(v) * 100.0, 2) if np.isfinite(v) else None for v in vals
            ]

    return {
        "dates": uniq_dates,
        "taiex_ret": taiex_ret,
        "stock_rets": stock_rets,
    }


def _enrich_history_from_kline_shards(
    hist_prices: pd.DataFrame,
    kline_dir: Path | None,
    max_days: int = 65,
) -> pd.DataFrame:
    """若官方即時累積 parquet 尚不足 65 交易日，從既有日 K 分片（kline/*.json）補齊前序歷史日線，
    以啟用完整的 60 日價格連動、均線通道與先後連動（Lead-Lag）圖譜運算。
    既有官方即時日期永遠優先保留，絕不被分片覆蓋。
    """
    if kline_dir is None or not kline_dir.is_dir():
        return hist_prices
    cur = hist_prices.copy()
    if cur.empty:
        return cur

    cur["stock_id"] = cur["stock_id"].astype(str)
    cur["date_str"] = pd.to_datetime(cur["date"]).dt.strftime("%Y-%m-%d")
    existing_days = int(cur["date_str"].nunique())
    if existing_days >= max_days:
        return hist_prices

    # 以官方最新日為上限，找出既有 (stock_id, date_str) 與股票基本對照表
    max_live_dt = str(cur["date_str"].max())
    existing_pairs = set(zip(cur["stock_id"], cur["date_str"]))
    latest_rows = cur.sort_values("date_str").drop_duplicates("stock_id", keep="last")
    market_map = dict(zip(latest_rows["stock_id"], latest_rows["market"]))
    name_map = dict(zip(latest_rows["stock_id"], latest_rows["name"]))
    valid_sids = set(market_map.keys())

    extra_rows: list[dict[str, Any]] = []
    for shard_path in sorted(kline_dir.glob("*.json")):
        try:
            shard = json.loads(shard_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        for sid, bars in shard.items():
            if sid not in valid_sids or not isinstance(bars, list):
                continue
            # 僅取 max_live_dt（含）以前之最近 max_days 根 K 棒
            filtered = [b for b in bars if isinstance(b, list) and len(b) >= 6 and str(b[0]) <= max_live_dt]
            for b in filtered[-max_days:]:
                d_str = str(b[0])
                if (sid, d_str) in existing_pairs:
                    continue
                c_val = float(b[4])
                if c_val <= 0:
                    continue
                o_val = float(b[1]) if b[1] else c_val
                h_val = float(b[2]) if b[2] else max(o_val, c_val)
                l_val = float(b[3]) if b[3] else min(o_val, c_val)
                vol_shares = float(b[5] or 0) * 1000.0
                extra_rows.append(
                    {
                        "date": d_str,
                        "stock_id": sid,
                        "name": name_map.get(sid, ""),
                        "market": market_map.get(sid, "TWSE"),
                        "open": o_val,
                        "high": h_val,
                        "low": l_val,
                        "close": c_val,
                        "change": np.nan,
                        "ret_1d": np.nan,
                        "volume": vol_shares,
                        "trade_value": c_val * vol_shares,
                        "official_monthly_avg": np.nan,
                    }
                )

    if not extra_rows:
        return hist_prices

    ext_df = pd.DataFrame(extra_rows)
    cur_clean = cur.drop(columns=["date_str"])
    cur_clean["date"] = pd.to_datetime(cur_clean["date"]).dt.strftime("%Y-%m-%d")
    merged = pd.concat([ext_df, cur_clean], ignore_index=True)
    merged = merged.sort_values(["stock_id", "date"]).reset_index(drop=True)

    # 針對補齊的歷史列回填 ret_1d 與 change（不覆蓋官方即時列已有數值）
    prev_close = merged.groupby("stock_id", sort=False)["close"].shift(1)
    calc_ret = np.where((prev_close.notna()) & (prev_close > 0), merged["close"] / prev_close - 1.0, np.nan)
    calc_chg = merged["close"] - prev_close
    merged["ret_1d"] = pd.to_numeric(merged["ret_1d"], errors="coerce").where(
        pd.to_numeric(merged["ret_1d"], errors="coerce").notna(), calc_ret
    )
    merged["change"] = pd.to_numeric(merged["change"], errors="coerce").where(
        pd.to_numeric(merged["change"], errors="coerce").notna(), calc_chg
    )

    new_days = int(merged["date"].nunique())
    logger.info(
        "[歷史補齊] 已從 kline/ 分片補入 %d 筆前序日線，歷史交易日數 %d -> %d 日（保留所有官方即時日數值）。",
        len(extra_rows),
        existing_days,
        new_days,
    )
    return merged


def build_web_snapshot(fetch_live: bool = True, kline_dir: Path | None = None) -> dict[str, Any]:
    """建置完整盤後靜態快照字典並通過合規審查。"""
    punished_map: dict[str, dict[str, str]] = {}
    hist_tdcc = pd.DataFrame()

    if fetch_live:
        fetcher = OfficialOpenApiFetcher()
        bundle = fetcher.sync_all_official_data()
        hist_prices = bundle["hist_prices"]
        hist_taiex = bundle["hist_taiex"]
        hist_tdcc = bundle.get("hist_tdcc", pd.DataFrame())
        indices_today = bundle["indices_today"]
        meta = bundle["meta"]
        punished_map = bundle["punished"]
    else:
        if not COMMERCIAL_HISTORY_PRICES_PATH.exists():
            raise FileNotFoundError(
                f"找不到商用官方歷史檔案 {COMMERCIAL_HISTORY_PRICES_PATH}，請先執行 --fetch-live。"
            )
        hist_prices = pd.read_parquet(COMMERCIAL_HISTORY_PRICES_PATH)
        hist_taiex = pd.read_parquet(COMMERCIAL_HISTORY_TAIEX_PATH) if COMMERCIAL_HISTORY_TAIEX_PATH.exists() else pd.DataFrame()
        hist_tdcc = pd.read_parquet(COMMERCIAL_HISTORY_TDCC_PATH) if COMMERCIAL_HISTORY_TDCC_PATH.exists() else pd.DataFrame()
        indices_today = hist_taiex[hist_taiex["date"] == hist_taiex["date"].max()] if not hist_taiex.empty else pd.DataFrame()
        meta = pd.read_parquet(COMMERCIAL_LATEST_META_PATH) if COMMERCIAL_LATEST_META_PATH.exists() else pd.DataFrame()

    hist_prices = _enrich_history_from_kline_shards(hist_prices, kline_dir, max_days=65)
    history_days = int(hist_prices["date"].astype(str).nunique())
    latest = _compute_temporal_indicators(hist_prices)
    data_date = pd.to_datetime(latest["date"].max()).strftime("%Y-%m-%d")

    # 合併公司基本面 / 估值 / 月營收 / 財報 / 集保大戶結構
    if not meta.empty:
        meta_cols = [c for c in meta.columns if c not in ("name", "market")]
        latest = latest.merge(meta[meta_cols].drop_duplicates("stock_id"), on="stock_id", how="left")

    latest["industry"] = latest.get("industry", pd.Series("其他", index=latest.index)).map(_normalize_industry)
    # 台灣高鐵（2633）於證交所官方分類歸入航運業，實務屬陸上軌道運輸，獨立標示避免與海空貨運混淆
    latest.loc[latest["stock_id"].astype(str) == "2633", "industry"] = "軌道運輸"
    # 嚴格排除存託憑證 (TDR, 產業別 91/存託憑證) 與非標準純數字產業代碼歸類
    latest = latest[~latest["industry"].astype(str).isin({"存託憑證", "91", "ETF", "ETN", "受益證券"})].copy()
    latest.loc[latest["industry"].astype(str).str.fullmatch(r"\d+"), "industry"] = "其他"
    latest = latest.reset_index(drop=True)
    latest["name"] = latest["name"].where(latest["name"].astype(str).str.len() > 0, latest.get("short_name", ""))

    # 處置股與 4D 圖入圖標記（公開研究工具納入全市場非處置普通股，包含低成交額標的）
    latest["is_punished"] = latest["stock_id"].astype(str).isin(punished_map.keys())
    liq_val = latest["adv_20d"].where(latest["adv_20d"].notna(), latest["trade_value"]).fillna(0.0)
    latest["is_low_liquidity"] = liq_val < MIN_ACTIVE_TRADE_VALUE_TWD
    latest["is_active_graph"] = (~latest["is_punished"]) & latest["close"].notna() & (latest["close"] > 0)

    # 計算 6 維純客觀 PR 百分位
    pr_df = compute_6d_objective_pr(latest)
    for col in pr_df.columns:
        latest[col] = pr_df[col]

    # 對活躍上市櫃普通股執行 4D 異質動態圖 + 2 層殘差 GNN 結構嵌入
    active_df = latest[latest["is_active_graph"]].copy().reset_index(drop=True)
    logger.info(
        "開始建構 4D 異質動態圖與 2 層 GNN 結構嵌入：總普通股 %d 檔，活躍入圖 %d 檔（歷史累積 %d 日）...",
        len(latest),
        len(active_df),
        history_days,
    )
    gnn_result = build_4d_gnn_structure(active_df, hist_prices)
    node_metrics = gnn_result["node_metrics"]
    neighbors_map = gnn_result["neighbors"]
    twins_map = gnn_result["structural_twins"]

    # 計算官方集保週變化、圖譜關聯漂移與輕量化回測日報酬序列
    tdcc_meta, tdcc_shifts = _compute_tdcc_shifts(hist_tdcc, meta)
    graph_drift = _update_and_compute_graph_drift(data_date, neighbors_map)
    backtest_series = _build_lightweight_backtest_series(
        hist_prices, hist_taiex, active_df["stock_id"].astype(str).tolist()
    )

    # 產業熱度與統計摘要
    industry_stats = []
    for ind, grp_df in latest.groupby("industry"):
        if len(grp_df) < 3:
            continue
        above_ratio = float(grp_df["above_ma20"].mean() * 100.0)
        avg_ret = float(grp_df["ret_1d_pct"].dropna().mean()) if grp_df["ret_1d_pct"].notna().any() else 0.0
        total_val = float(grp_df["trade_value"].fillna(0.0).sum())
        industry_stats.append(
            {
                "industry": str(ind),
                "count": int(len(grp_df)),
                "active_count": int(grp_df["is_active_graph"].sum()),
                "above_ma20_pct": round(above_ratio, 1),
                "avg_ret_1d_pct": round(avg_ret, 2),
                "trade_value_b": round(total_val / 1e8, 2),  # 億元
            }
        )
    industry_stats.sort(key=lambda x: x["trade_value_b"], reverse=True)

    # 整理官方大盤指數狀態（100% TWSE OpenAPI）
    indices_list = []
    taiex_info: dict[str, Any] = {}
    if not indices_today.empty:
        for row in indices_today.itertuples(index=False):
            item = {
                "id": str(row.index_id),
                "name": str(row.index_name),
                "close": _r(row.close, 2),
                "change": _r(row.change, 2),
                "change_pct": _r(row.change_pct, 2),
            }
            indices_list.append(item)
            if row.index_id == "TAIEX":
                taiex_info = dict(item)

    # 若官方大盤歷史累積 >= 20 日則計算大盤 MA20 / MA60 位階
    if not hist_taiex.empty and "index_id" in hist_taiex.columns:
        tx = hist_taiex[hist_taiex["index_id"] == "TAIEX"].sort_values("date")
        if len(tx) >= 20:
            ma20_tx = float(tx["close"].tail(20).mean())
            taiex_info["ma20"] = round(ma20_tx, 2)
            taiex_info["above_ma20"] = bool(float(tx["close"].iloc[-1]) >= ma20_tx)
        if len(tx) >= 60:
            ma60_tx = float(tx["close"].tail(60).mean())
            taiex_info["ma60"] = round(ma60_tx, 2)

    # 全市場寬度客觀統計（溫度計儀表板用）
    has_ma20_cnt = int(latest["ma20"].notna().sum())
    above_ma20_pct = round(float(latest.loc[latest["ma20"].notna(), "above_ma20"].mean() * 100.0), 1) if has_ma20_cnt > 0 else None
    vegas_pct = round(float(latest["vegas_aligned"].mean() * 100.0), 1)
    advancing_cnt = int((latest["change"] > 0).sum())
    declining_cnt = int((latest["change"] < 0).sum())
    unchanged_cnt = int((latest["change"] == 0).sum())
    limit_up_df = latest[latest["ret_1d_pct"] >= 9.5].sort_values("trade_value", ascending=False)
    limit_down_df = latest[latest["ret_1d_pct"] <= -9.5]
    limit_up_cnt = int(len(limit_up_df))
    limit_down_cnt = int(len(limit_down_df))
    limit_up_samples = [
        {
            "id": str(r["stock_id"]),
            "name": str(r["name"]),
            "industry": str(r["industry"]),
            "close": _r(r["close"], 2),
            "ret_1d": _r(r["ret_1d_pct"], 2),
        }
        for _, r in limit_up_df.head(5).iterrows()
    ]
    total_turnover_b = round(float(latest["trade_value"].fillna(0.0).sum()) / 1e8, 1)

    # 建置輕量化官方日線 OHLCV 歷史（供個股頁自繪 K 線圖使用，隨每日排程自動累積至 60 日）
    ohlcv_history: dict[str, list[list[Any]]] = {}
    if not hist_prices.empty:
        hp = hist_prices.copy()
        hp["date_str"] = pd.to_datetime(hp["date"]).dt.strftime("%Y-%m-%d")
        recent_dates = sorted(hp["date_str"].unique())[-60:]
        hp = hp[hp["date_str"].isin(recent_dates)].sort_values(["stock_id", "date_str"])
        for sid_key, gdf in hp.groupby("stock_id", sort=False):
            bars: list[list[Any]] = []
            for r in gdf.itertuples(index=False):
                c_val = _r(getattr(r, "close", None), 2)
                if c_val is None or c_val <= 0:
                    continue
                o_val = _r(getattr(r, "open", None), 2) or c_val
                h_val = _r(getattr(r, "high", None), 2) or max(o_val, c_val)
                l_val = _r(getattr(r, "low", None), 2) or min(o_val, c_val)
                vol_raw = getattr(r, "volume", 0)
                vol_lots = int(round(float(vol_raw) / 1000.0)) if pd.notna(vol_raw) else 0
                bars.append([r.date_str, o_val, h_val, l_val, c_val, vol_lots])
            if bars:
                ohlcv_history[str(sid_key)] = bars

    # 封裝全市場 ~1,800 檔上市櫃普通股精簡物件
    stocks_out: list[dict[str, Any]] = []
    latest_sorted = latest.sort_values("trade_value", ascending=False, na_position="last")
    for _, row in latest_sorted.iterrows():
        sid = str(row["stock_id"])
        nm = node_metrics.get(sid)
        highlights, checks = _extract_objective_highlights(row)
        p_info = punished_map.get(sid)

        # 客觀篩選器布林標籤（完全由使用者自主點擊過濾）
        flags = {
            "above_ma20": bool(row["above_ma20"]),
            "vegas_aligned": bool(row["vegas_aligned"]),
            "low_vol_top25": bool(pd.notna(row["pr_low_vol"]) and row["pr_low_vol"] >= 75.0),
            "high_div_top25": bool(pd.notna(row["pr_dividend"]) and row["pr_dividend"] >= 75.0),
            "high_prof_top25": bool(pd.notna(row["pr_profitability"]) and row["pr_profitability"] >= 75.0),
            "high_chip_top25": bool(pd.notna(row["pr_chip_conc"]) and row["pr_chip_conc"] >= 75.0),
            "gnn_hub_top20": bool(nm is not None and nm["pagerank_pr"] >= 80.0),
            "is_punished": bool(row["is_punished"]),
            "is_active_graph": bool(row["is_active_graph"]),
            "distribution_bar": bool(row["distribution_bar"]),
        }

        stocks_out.append(
            {
                "id": sid,
                "name": str(row["name"]),
                "market": str(row["market"]),
                "industry": str(row["industry"]),
                "close": _r(row["close"], 2),
                "change": _r(row["change"], 2),
                "ret_1d": _r(row["ret_1d_pct"], 2),
                "open": _r(row["open"], 2),
                "high": _r(row["high"], 2),
                "low": _r(row["low"], 2),
                "volume": int(row["volume"]) if pd.notna(row["volume"]) else 0,
                "trade_value_m": _r(float(row["trade_value"]) / 1e6, 2) if pd.notna(row["trade_value"]) else 0.0,
                "adv_20d_m": _r(float(row["adv_20d"]) / 1e6, 2) if pd.notna(row["adv_20d"]) else None,
                "ma20": _r(row["ma20"], 2),
                "ma20_bias": _r(row["ma20_bias_pct"], 2),
                "atr14": _r(row["atr14"], 2),
                "vol_20d": _r(row["vol_20d"], 1),
                "clv": _r(row["clv"], 2),
                "pe": _r(row["pe"], 2),
                "pb": _r(row["pb"], 2),
                "div_yield": _r(row["dividend_yield"], 2),
                "rev_ym": str(row.get("rev_ym") or ""),
                "rev_yoy": _r(row.get("rev_yoy"), 2),
                "rev_mom": _r(row.get("rev_mom"), 2),
                "fin_period": str(row.get("fin_period") or ""),
                "gross_margin": _r(row.get("gross_margin"), 1),
                "op_margin": _r(row.get("op_margin"), 1),
                "roe": _r(row.get("roe"), 1),
                "debt_ratio": _r(row.get("debt_ratio"), 1),
                "eps": _r(row.get("eps"), 2),
                "whale_400_pct": _r(row.get("whale_400_pct"), 1),
                "whale_1000_pct": _r(row.get("whale_1000_pct"), 1),
                "retail_50_pct": _r(row.get("retail_50_pct"), 1),
                "shareholders": int(row["shareholders"]) if pd.notna(row.get("shareholders")) else None,
                "tdcc_shift": tdcc_shifts.get(sid),
                "margin_util_pct": _r(row.get("margin_util_pct"), 1),
                "pr": {
                    "low_vol": _r(row["pr_low_vol"], 1),
                    "dividend": _r(row["pr_dividend"], 1),
                    "profitability": _r(row["pr_profitability"], 1),
                    "trend_pos": _r(row["pr_trend_pos"], 1),
                    "chip_conc": _r(row["pr_chip_conc"], 1),
                    "liquidity": _r(row["pr_liquidity"], 1),
                },
                "flags": flags,
                "punish_info": p_info,
                "highlights": highlights,
                "checks": checks,
                "gnn": nm,
            }
        )

    snapshot: dict[str, Any] = {
        "schema_version": "1.0.0",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "data_date": data_date,
        "history_days": history_days,
        "history_mode": gnn_result["mode"],
        "compliance": {
            "scope": "僅涵蓋臺灣上市（TWSE）與上櫃（TPEx）普通股盤後公開統計資料，不含 ETF、興櫃、權證與盤中即時報價。",
            "disclaimer": "本網站為純客觀量化統計與圖神經網路（GNN）結構研究工具，所有數值、百分位（PR）與關聯圖譜均基於公開盤後歷史資料之數學運算結果，絕不構成任何形式之證券投資建議、買賣指示或獲利保證。",
            "data_license": "政府資料開放授權條款－第 1 版 (OGDL 1.0)",
            "data_sources": [
                "臺灣證券交易所 OpenAPI (openapi.twse.com.tw)",
                "證券櫃檯買賣中心 OpenAPI (www.tpex.org.tw/openapi)",
                "臺灣集中保管結算所 OpenAPI (openapi.tdcc.com.tw)",
            ],
        },
        "market_overview": {
            "taiex": taiex_info,
            "indices": indices_list,
            "total_common_stocks": len(stocks_out),
            "active_graph_stocks": len(active_df),
            "punished_count": int(latest["is_punished"].sum()),
            "advancing_count": advancing_cnt,
            "declining_count": declining_cnt,
            "unchanged_count": unchanged_cnt,
            "limit_up_count": limit_up_cnt,
            "limit_down_count": limit_down_cnt,
            "limit_up_samples": limit_up_samples,
            "above_ma20_pct": above_ma20_pct,
            "vegas_aligned_pct": vegas_pct,
            "total_turnover_b": total_turnover_b,
            "industries": industry_stats,
        },
        "graph_meta": {
            "mode": gnn_result["mode"],
            "history_days": gnn_result["history_days"],
            "has_leadlag": gnn_result["has_leadlag"],
            "active_nodes": gnn_result["active_nodes"],
            "total_directed_edges": gnn_result["total_directed_edges"],
            "top_hub_ids": gnn_result["top_hub_ids"],
            "communities": gnn_result["communities"],
            "global_edges": gnn_result["global_edges"],
        },
        "tdcc_meta": tdcc_meta,
        "graph_drift": graph_drift,
        "backtest_series": backtest_series,
        "ohlcv_history": ohlcv_history,
        "stocks": stocks_out,
        "graph_neighbors": neighbors_map,
        "gnn_twins": twins_map,
    }

    # 嚴格合規紅線稽核：發現任何踩線字眼直接拋錯阻斷寫檔！
    violations = audit_snapshot_compliance(snapshot)
    if violations:
        raise RuntimeError(
            "【法律合規稽核失敗】快照內容偵測到禁止詞彙，已中止匯出：\n" + "\n".join(violations[:10])
        )
    logger.info("法律合規稽核 100%% 通過（0 項違規詞彙／0 項預測評分欄位）。")
    return snapshot


def _append_daily_kline_shards(kline_dir: Path, snapshot: dict[str, Any], max_bars: int = 260) -> int:
    """每日盤後將官方 OpenAPI 最新一日 OHLCV 追加至 kline/<prefix2>.json 分片中。"""
    if not kline_dir.exists():
        return 0
    data_date = str(snapshot.get("data_date") or "")
    if not data_date:
        return 0

    by_prefix: dict[str, list[tuple[str, list]]] = {}
    for st in snapshot.get("stocks", []):
        sid = str(st.get("id") or "").strip()
        c = st.get("close")
        if not sid or c is None or float(c) <= 0:
            continue
        c_f = round(float(c), 2)
        o_f = round(float(st["open"]), 2) if st.get("open") is not None else c_f
        h_f = round(float(st["high"]), 2) if st.get("high") is not None else max(o_f, c_f)
        l_f = round(float(st["low"]), 2) if st.get("low") is not None else min(o_f, c_f)
        vol_shares = float(st.get("volume") or 0)
        vol_lots = int(round(vol_shares / 1000.0)) if vol_shares > 0 else 0
        bar = [data_date, o_f, h_f, l_f, c_f, max(0, vol_lots)]
        prefix = sid[:2] if len(sid) >= 2 else "00"
        by_prefix.setdefault(prefix, []).append((sid, bar))

    updated = 0
    for prefix, items in by_prefix.items():
        shard_path = kline_dir / f"{prefix}.json"
        if shard_path.exists():
            try:
                shard = json.loads(shard_path.read_text(encoding="utf-8"))
            except Exception:
                shard = {}
        else:
            shard = {}
        changed = False
        for sid, bar in items:
            bars = shard.get(sid, [])
            if bars and bars[-1][0] == data_date:
                keep_v = bar[5] if bar[5] > 0 else bars[-1][5]
                new_bar = [bar[0], bar[1], bar[2], bar[3], bar[4], keep_v]
                if bars[-1] != new_bar:
                    bars[-1] = new_bar
                    changed = True
            elif not bars or bars[-1][0] < data_date:
                bars.append(bar)
                if len(bars) > max_bars:
                    bars = bars[-max_bars:]
                changed = True
            shard[sid] = bars
        if changed:
            shard_path.write_bytes(
                json.dumps(shard, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            )
            updated += 1
    return updated


def main() -> None:
    parser = argparse.ArgumentParser(description="產出 100% 商用合規盤後快照與 4D GNN 結構 JSON")
    parser.add_argument("--fetch-live", action="store_true", help="向 TWSE/TPEx/TDCC 官方 OpenAPI 即時拉取最新盤後資料")
    parser.add_argument("--no-fetch", action="store_true", help="直接讀取本地已累積之官方商用資料庫重建快照")
    parser.add_argument(
        "--out",
        type=str,
        default=str(ROOT_DIR / "web" / "public" / "data" / "market_snapshot.json"),
        help="輸出 JSON 路徑",
    )
    args = parser.parse_args()

    fetch_live = not args.no_fetch
    out_path = Path(args.out)
    snapshot = build_web_snapshot(fetch_live=fetch_live, kline_dir=out_path.parent / "kline")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw_bytes = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    out_path.write_bytes(raw_bytes)

    # 若同目錄已有 kline/ 分片，自動追加最新一日官方 OpenAPI OHLCV
    updated_shards = _append_daily_kline_shards(out_path.parent / "kline", snapshot)
    if updated_shards:
        logger.info("已自動追加官方最新一日 K 線至 %d 個分片（%s）", updated_shards, out_path.parent / "kline")

    # 同步備份至商用資料目錄
    backup_path = COMMERCIAL_DATA_DIR / "market_snapshot.json"
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    backup_path.write_bytes(raw_bytes)

    gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
    logger.info(
        "快照匯出完成 -> %s | 普通股 %d 檔 | 活躍 4D GNN 節點 %d 檔 | 原始 %.1f KB / Gzip %.1f KB",
        out_path,
        len(snapshot["stocks"]),
        snapshot["graph_meta"]["active_nodes"],
        len(raw_bytes) / 1024.0,
        len(gz_bytes) / 1024.0,
    )


if __name__ == "__main__":
    main()
