"""100% 官方開放資料商用抓取模組（TWSE / TPEx / TDCC OpenAPI）。

法律與商用授權保證：
- 本模組僅串接臺灣證券交易所 OpenAPI (`openapi.twse.com.tw`)、證券櫃檯買賣中心 OpenAPI
  (`www.tpex.org.tw/openapi`) 及臺灣集中保管結算所 OpenAPI (`openapi.tdcc.com.tw`) 之
  盤後公開統計資料。
- 以上端點均依行政院「政府資料開放授權條款－第 1 版 (OGDL 1.0)」釋出，允許商業利用與加值呈現
  （使用時須依法明確標示資料來源）。
- 本模組完全不使用 FinMind 免費版、Yahoo Finance 非官方 API 或盤中即時五檔報價。
- 所有下載資料獨立存放於 `data/official_commercial/`，與個人研究資料湖完全實體隔離。
"""
from __future__ import annotations

import logging
import os
import re
import time
from datetime import date
from pathlib import Path
from typing import Any, Optional

import numpy as np
import pandas as pd
import requests

from config import settings

logger = logging.getLogger(__name__)

# 獨立商用合規資料目錄（與個人研究用 data/raw 完全實體隔離）
COMMERCIAL_DATA_DIR = settings.DATA_DIR / "official_commercial"
COMMERCIAL_HISTORY_PRICES_PATH = COMMERCIAL_DATA_DIR / "history_prices.parquet"
COMMERCIAL_HISTORY_TAIEX_PATH = COMMERCIAL_DATA_DIR / "history_taiex.parquet"
COMMERCIAL_HISTORY_TDCC_PATH = COMMERCIAL_DATA_DIR / "history_tdcc.parquet"
COMMERCIAL_GRAPH_HISTORY_DIR = COMMERCIAL_DATA_DIR / "graph_history"
COMMERCIAL_LATEST_META_PATH = COMMERCIAL_DATA_DIR / "latest_meta.parquet"

# ------------------------------------------------------------------------------
# 官方 OpenAPI 端點清單（100% 政府資料開放授權條款範圍）
# ------------------------------------------------------------------------------
TWSE_OPENAPI_ENDPOINTS = {
    "price": "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL",
    "avg": "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_AVG_ALL",
    "bwibbu": "https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL",
    "margin": "https://openapi.twse.com.tw/v1/exchangeReport/MI_MARGN",
    "index": "https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX",
    "punish": "https://openapi.twse.com.tw/v1/announcement/punish",
    "info": "https://openapi.twse.com.tw/v1/opendata/t187ap03_L",
    "revenue": "https://openapi.twse.com.tw/v1/opendata/t187ap05_L",
    "income_ci": "https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci",
    "income_fh": "https://openapi.twse.com.tw/v1/opendata/t187ap06_L_fh",
    "income_basi": "https://openapi.twse.com.tw/v1/opendata/t187ap06_L_basi",
    "income_bd": "https://openapi.twse.com.tw/v1/opendata/t187ap06_L_bd",
    "income_ins": "https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ins",
    "balance_ci": "https://openapi.twse.com.tw/v1/opendata/t187ap07_L_ci",
    "balance_fh": "https://openapi.twse.com.tw/v1/opendata/t187ap07_L_fh",
    "balance_basi": "https://openapi.twse.com.tw/v1/opendata/t187ap07_L_basi",
    "balance_bd": "https://openapi.twse.com.tw/v1/opendata/t187ap07_L_bd",
    "balance_ins": "https://openapi.twse.com.tw/v1/opendata/t187ap07_L_ins",
}

TPEX_OPENAPI_ENDPOINTS = {
    "price": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes",
    "inst": "https://www.tpex.org.tw/openapi/v1/tpex_3insti_daily_trading",
    "per": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis",
    "disposal": "https://www.tpex.org.tw/openapi/v1/tpex_disposal_information",
    "info": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O",
    "revenue": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O",
    "income_ci": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap06_O_ci",
    "income_bd": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap06_O_bd",
    "balance_ci": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap07_O_ci",
    "balance_bd": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap07_O_bd",
}

TDCC_OPENAPI_URL = "https://openapi.tdcc.com.tw/v1/opendata/1-5"

# 台灣證交所/櫃買中心標準產業代碼對照（備援用，優先取官方月營收中文產業別）
INDUSTRY_CODE_MAP: dict[str, str] = {
    "01": "水泥工業",
    "02": "食品工業",
    "03": "塑膠工業",
    "04": "紡織纖維",
    "05": "電機機械",
    "06": "電器電纜",
    "08": "玻璃陶瓷",
    "09": "造紙工業",
    "10": "鋼鐵工業",
    "11": "橡膠工業",
    "12": "汽車工業",
    "14": "建材營造",
    "15": "航運業",
    "16": "觀光餐旅",
    "17": "金融保險業",
    "18": "貿易百貨",
    "19": "綜合",
    "20": "其他",
    "21": "化學工業",
    "22": "生技醫療業",
    "23": "油電燃氣業",
    "24": "半導體業",
    "25": "電腦及週邊設備業",
    "26": "光電業",
    "27": "通信網路業",
    "28": "電子零組件業",
    "29": "電子通路業",
    "30": "資訊服務業",
    "31": "其他電子業",
    "32": "文化創意業",
    "33": "農業科技",
    "34": "電子商務",
    "35": "綠能環保",
    "36": "數位雲端",
    "37": "運動休閒",
    "38": "居家生活",
    "80": "管理股票",
    "91": "存託憑證",
}

COMMON_STOCK_RE = re.compile(settings.COMMON_STOCK_REGEX)


def _clean_num(val: Any) -> float:
    if val is None:
        return float("nan")
    s = str(val).replace(",", "").replace("+", "").replace("%", "").strip()
    if s in ("", "--", "---", "X", "None", "nan", "-", "N/A"):
        return float("nan")
    try:
        v = float(s)
        return v if np.isfinite(v) else float("nan")
    except ValueError:
        return float("nan")


def _roc_to_iso(val: Any) -> Optional[str]:
    if val is None:
        return None
    digits = re.sub(r"\D", "", str(val))
    if len(digits) == 7:
        y = int(digits[:3]) + 1911
        return f"{y:04d}-{int(digits[3:5]):02d}-{int(digits[5:7]):02d}"
    if len(digits) == 8:
        return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"
    return None


def _atomic_write_parquet(df: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".parquet.tmp.{os.getpid()}")
    try:
        df.to_parquet(tmp, index=False, engine="pyarrow", compression="snappy")
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)


def _merge_parquet(path: Path, new_df: pd.DataFrame, dedup_keys: list[str], sort_cols: list[str]) -> pd.DataFrame:
    if new_df.empty:
        return pd.read_parquet(path) if path.exists() else new_df
    if path.exists():
        try:
            old_df = pd.read_parquet(path)
            combined = pd.concat([old_df, new_df], ignore_index=True)
        except Exception as exc:
            logger.warning("讀取歷史 Parquet 失敗 (%s)，改以新資料建立：%s", path, exc)
            combined = new_df.copy()
    else:
        combined = new_df.copy()
    combined = combined.drop_duplicates(subset=dedup_keys, keep="last")
    combined = combined.sort_values(sort_cols).reset_index(drop=True)
    _atomic_write_parquet(combined, path)
    return combined


class OfficialOpenApiFetcher:
    """純官方開放資料抓取器（100% TWSE / TPEx / TDCC OpenAPI）。"""

    def __init__(self, timeout: int = 25) -> None:
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": "Mozilla/5.0 (compatible; TWQuantOpenDataWeb/1.0)",
                "Accept": "application/json",
            }
        )

    def _get_json(self, url: str, retries: int = 3, optional: bool = False) -> list[dict[str, Any]]:
        last_err: Optional[Exception] = None
        for attempt in range(1, retries + 1):
            try:
                resp = self.session.get(url, timeout=self.timeout)
                resp.raise_for_status()
                data = resp.json()
                if isinstance(data, list):
                    return data
                return []
            except Exception as exc:
                last_err = exc
                if attempt < retries:
                    time.sleep(1.5 * attempt)
        if optional:
            logger.warning("[Official OpenAPI 略過可選端點] %s 失敗：%s", url, last_err)
            return []
        raise RuntimeError(f"抓取官方 OpenAPI 失敗 ({url}): {last_err}") from last_err

    # ------------------------------------------------------------------
    # 1. 上市 + 上櫃 盤後價量 + 上市月均價
    # ------------------------------------------------------------------
    def fetch_daily_prices(self) -> pd.DataFrame:
        twse_rows = self._get_json(TWSE_OPENAPI_ENDPOINTS["price"])
        twse_avg_rows = self._get_json(TWSE_OPENAPI_ENDPOINTS["avg"], optional=True)
        tpex_rows = self._get_json(TPEX_OPENAPI_ENDPOINTS["price"])

        avg_map: dict[str, float] = {}
        for item in twse_avg_rows:
            code = str(item.get("Code", "")).strip()
            if COMMON_STOCK_RE.match(code):
                val = _clean_num(item.get("MonthlyAveragePrice"))
                if np.isfinite(val) and val > 0:
                    avg_map[code] = val

        records: list[dict[str, Any]] = []
        today_iso = date.today().isoformat()

        for item in twse_rows:
            code = str(item.get("Code", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            close_p = _clean_num(item.get("ClosingPrice"))
            if not np.isfinite(close_p) or close_p <= 0:
                continue
            dt = _roc_to_iso(item.get("Date")) or today_iso
            open_p = _clean_num(item.get("OpeningPrice"))
            high_p = _clean_num(item.get("HighestPrice"))
            low_p = _clean_num(item.get("LowestPrice"))
            chg = _clean_num(item.get("Change"))
            prev_close = close_p - chg if np.isfinite(chg) else np.nan
            ret_1d = (chg / prev_close) if (np.isfinite(chg) and np.isfinite(prev_close) and prev_close > 0) else np.nan
            records.append(
                {
                    "date": dt,
                    "stock_id": code,
                    "name": str(item.get("Name", "")).strip(),
                    "market": "TWSE",
                    "open": open_p if np.isfinite(open_p) else close_p,
                    "high": high_p if np.isfinite(high_p) else close_p,
                    "low": low_p if np.isfinite(low_p) else close_p,
                    "close": close_p,
                    "change": chg if np.isfinite(chg) else 0.0,
                    "ret_1d": ret_1d,
                    "volume": _clean_num(item.get("TradeVolume")),
                    "trade_value": _clean_num(item.get("TradeValue")),
                    "transactions": _clean_num(item.get("Transaction")),
                    "official_monthly_avg": avg_map.get(code, np.nan),
                }
            )

        for item in tpex_rows:
            code = str(item.get("SecuritiesCompanyCode", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            close_p = _clean_num(item.get("Close"))
            if not np.isfinite(close_p) or close_p <= 0:
                continue
            dt = _roc_to_iso(item.get("Date")) or today_iso
            open_p = _clean_num(item.get("Open"))
            high_p = _clean_num(item.get("High"))
            low_p = _clean_num(item.get("Low"))
            chg = _clean_num(item.get("Change"))
            prev_close = close_p - chg if np.isfinite(chg) else np.nan
            ret_1d = (chg / prev_close) if (np.isfinite(chg) and np.isfinite(prev_close) and prev_close > 0) else np.nan
            records.append(
                {
                    "date": dt,
                    "stock_id": code,
                    "name": str(item.get("CompanyName", "")).strip(),
                    "market": "TPEx",
                    "open": open_p if np.isfinite(open_p) else close_p,
                    "high": high_p if np.isfinite(high_p) else close_p,
                    "low": low_p if np.isfinite(low_p) else close_p,
                    "close": close_p,
                    "change": chg if np.isfinite(chg) else 0.0,
                    "ret_1d": ret_1d,
                    "volume": _clean_num(item.get("TradingShares")),
                    "trade_value": _clean_num(item.get("TransactionAmount")),
                    "transactions": _clean_num(item.get("TransactionNumber")),
                    "official_monthly_avg": np.nan,
                }
            )

        df = pd.DataFrame(records)
        if not df.empty:
            df = df.drop_duplicates(subset=["stock_id", "date"], keep="last").reset_index(drop=True)
        logger.info("[Official OpenAPI] 取得上市櫃普通股盤後價量：%d 檔（最新日=%s）", len(df), df["date"].max() if not df.empty else "N/A")
        return df

    # ------------------------------------------------------------------
    # 2. 官方大盤指數（TWSE MI_INDEX OpenAPI）
    # ------------------------------------------------------------------
    def fetch_market_indices(self) -> pd.DataFrame:
        rows = self._get_json(TWSE_OPENAPI_ENDPOINTS["index"], optional=True)
        if not rows:
            return pd.DataFrame()
        wanted = {
            "發行量加權股價指數": "TAIEX",
            "臺灣50指數": "TW50",
            "電子類指數": "ELEC",
            "半導體類指數": "SEMI",
            "金融保險類指數": "FIN",
            "未含金融電子股指數": "NON_FIN_ELEC",
            "寶島股價指數": "FORMOSA",
        }
        records = []
        for item in rows:
            name = str(item.get("指數", "")).strip()
            if name not in wanted:
                continue
            dt = _roc_to_iso(item.get("日期")) or date.today().isoformat()
            close_v = _clean_num(item.get("收盤指數"))
            if not np.isfinite(close_v) or close_v <= 0:
                continue
            direction = str(item.get("漲跌", "")).strip()
            pts = _clean_num(item.get("漲跌點數"))
            pct = _clean_num(item.get("漲跌百分比"))
            sign = -1.0 if "-" in direction else 1.0
            records.append(
                {
                    "date": dt,
                    "index_id": wanted[name],
                    "index_name": name,
                    "close": close_v,
                    "change": sign * abs(pts) if np.isfinite(pts) else 0.0,
                    "change_pct": sign * abs(pct) if np.isfinite(pct) else 0.0,
                }
            )
        return pd.DataFrame(records)

    # ------------------------------------------------------------------
    # 3. 估值（PE / PB / 現金殖利率）
    # ------------------------------------------------------------------
    def fetch_valuation(self) -> pd.DataFrame:
        twse_rows = self._get_json(TWSE_OPENAPI_ENDPOINTS["bwibbu"], optional=True)
        tpex_rows = self._get_json(TPEX_OPENAPI_ENDPOINTS["per"], optional=True)

        records = []
        for item in twse_rows:
            code = str(item.get("Code", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            records.append(
                {
                    "stock_id": code,
                    "pe": _clean_num(item.get("PEratio")),
                    "pb": _clean_num(item.get("PBratio")),
                    "dividend_yield": _clean_num(item.get("DividendYield")),
                }
            )
        for item in tpex_rows:
            code = str(item.get("SecuritiesCompanyCode", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            records.append(
                {
                    "stock_id": code,
                    "pe": _clean_num(item.get("PriceEarningRatio")),
                    "pb": _clean_num(item.get("PriceBookRatio")),
                    "dividend_yield": _clean_num(item.get("YieldRatio")),
                }
            )
        df = pd.DataFrame(records)
        return df.drop_duplicates(subset=["stock_id"], keep="last") if not df.empty else df

    # ------------------------------------------------------------------
    # 4. 公司基本資料與中文產業別 + 月營收（YoY / MoM）
    # ------------------------------------------------------------------
    def fetch_company_and_revenue(self) -> pd.DataFrame:
        info_map: dict[str, dict[str, str]] = {}

        for item in self._get_json(TWSE_OPENAPI_ENDPOINTS["info"], optional=True):
            code = str(item.get("公司代號", "")).strip()
            if COMMON_STOCK_RE.match(code):
                ind_raw = str(item.get("產業別", "")).strip()
                ind_name = INDUSTRY_CODE_MAP.get(ind_raw.zfill(2), ind_raw or "其他")
                info_map[code] = {
                    "short_name": str(item.get("公司簡稱", "")).strip(),
                    "industry": ind_name,
                }

        for item in self._get_json(TPEX_OPENAPI_ENDPOINTS["info"], optional=True):
            code = str(item.get("SecuritiesCompanyCode", "")).strip()
            if COMMON_STOCK_RE.match(code):
                ind_raw = str(item.get("SecuritiesIndustryCode", "")).strip()
                ind_name = INDUSTRY_CODE_MAP.get(ind_raw.zfill(2), ind_raw or "其他")
                info_map[code] = {
                    "short_name": str(item.get("CompanyAbbreviation", "")).strip(),
                    "industry": ind_name,
                }

        rev_records: dict[str, dict[str, Any]] = {}
        for url in [TWSE_OPENAPI_ENDPOINTS["revenue"], TPEX_OPENAPI_ENDPOINTS["revenue"]]:
            for item in self._get_json(url, optional=True):
                code = str(item.get("公司代號", "")).strip()
                if not COMMON_STOCK_RE.match(code):
                    continue
                ind = str(item.get("產業別", "")).strip()
                if ind:
                    info_map.setdefault(code, {})["industry"] = ind
                rev_records[code] = {
                    "rev_ym": str(item.get("資料年月", "")).strip(),
                    "rev_current": _clean_num(item.get("營業收入-當月營收")),
                    "rev_mom": _clean_num(item.get("營業收入-上月比較增減(%)")),
                    "rev_yoy": _clean_num(item.get("營業收入-去年同月增減(%)")),
                    "rev_cum_yoy": _clean_num(item.get("累計營業收入-前期比較增減(%)")),
                }

        all_codes = sorted(set(info_map.keys()) | set(rev_records.keys()))
        rows = []
        for code in all_codes:
            meta = info_map.get(code, {})
            rev = rev_records.get(code, {})
            rows.append(
                {
                    "stock_id": code,
                    "short_name": meta.get("short_name", ""),
                    "industry": meta.get("industry", "其他") or "其他",
                    "rev_ym": rev.get("rev_ym", ""),
                    "rev_current": rev.get("rev_current", np.nan),
                    "rev_mom": rev.get("rev_mom", np.nan),
                    "rev_yoy": rev.get("rev_yoy", np.nan),
                    "rev_cum_yoy": rev.get("rev_cum_yoy", np.nan),
                }
            )
        return pd.DataFrame(rows)

    # ------------------------------------------------------------------
    # 5. 季財報（綜合損益表 + 資產負債表 -> 毛利率 / 營益率 / ROE / 負債比 / EPS）
    # ------------------------------------------------------------------
    def fetch_financial_ratios(self) -> pd.DataFrame:
        inc_urls = [
            TWSE_OPENAPI_ENDPOINTS["income_ci"],
            TWSE_OPENAPI_ENDPOINTS["income_fh"],
            TWSE_OPENAPI_ENDPOINTS["income_basi"],
            TWSE_OPENAPI_ENDPOINTS["income_bd"],
            TWSE_OPENAPI_ENDPOINTS["income_ins"],
            TPEX_OPENAPI_ENDPOINTS["income_ci"],
            TPEX_OPENAPI_ENDPOINTS["income_bd"],
        ]
        bal_urls = [
            TWSE_OPENAPI_ENDPOINTS["balance_ci"],
            TWSE_OPENAPI_ENDPOINTS["balance_fh"],
            TWSE_OPENAPI_ENDPOINTS["balance_basi"],
            TWSE_OPENAPI_ENDPOINTS["balance_bd"],
            TWSE_OPENAPI_ENDPOINTS["balance_ins"],
            TPEX_OPENAPI_ENDPOINTS["balance_ci"],
            TPEX_OPENAPI_ENDPOINTS["balance_bd"],
        ]

        inc_map: dict[str, dict[str, Any]] = {}
        for url in inc_urls:
            for item in self._get_json(url, optional=True):
                code = str(item.get("公司代號") or item.get("SecuritiesCompanyCode") or "").strip()
                if not COMMON_STOCK_RE.match(code):
                    continue
                rev = _clean_num(item.get("營業收入") or item.get("收益") or item.get("淨收益"))
                gp = _clean_num(item.get("營業毛利（毛損）淨額") or item.get("營業毛利（毛損）"))
                op = _clean_num(item.get("營業利益（損失）"))
                net = _clean_num(
                    item.get("淨利（淨損）歸屬於母公司業主")
                    or item.get("本期淨利（淨損）")
                    or item.get("繼續營業單位稅後淨利（淨損）")
                )
                eps = _clean_num(item.get("基本每股盈餘（元）"))
                yr = str(item.get("年度") or item.get("Year") or "").strip()
                qtr = str(item.get("季別") or item.get("Season") or "").strip()
                inc_map[code] = {
                    "fin_period": f"{yr}Q{qtr}" if yr and qtr else "",
                    "fin_revenue": rev,
                    "fin_gross_profit": gp,
                    "fin_op_income": op,
                    "fin_net_income": net,
                    "eps": eps,
                    "gross_margin": (gp / rev * 100.0) if (np.isfinite(gp) and np.isfinite(rev) and rev > 0) else np.nan,
                    "op_margin": (op / rev * 100.0) if (np.isfinite(op) and np.isfinite(rev) and rev > 0) else np.nan,
                }

        bal_map: dict[str, dict[str, Any]] = {}
        for url in bal_urls:
            for item in self._get_json(url, optional=True):
                code = str(item.get("公司代號") or item.get("SecuritiesCompanyCode") or "").strip()
                if not COMMON_STOCK_RE.match(code):
                    continue
                assets = _clean_num(item.get("資產總計") or item.get("資產總額"))
                liab = _clean_num(item.get("負債總計") or item.get("負債總額"))
                eq = _clean_num(item.get("歸屬於母公司業主之權益合計") or item.get("權益總計") or item.get("權益總額"))
                nav = _clean_num(item.get("每股參考淨值"))
                bal_map[code] = {
                    "total_assets": assets,
                    "total_equity": eq,
                    "debt_ratio": (liab / assets * 100.0) if (np.isfinite(liab) and np.isfinite(assets) and assets > 0) else np.nan,
                    "nav": nav,
                }

        codes = sorted(set(inc_map.keys()) | set(bal_map.keys()))
        rows = []
        for code in codes:
            im = inc_map.get(code, {})
            bm = bal_map.get(code, {})
            net = im.get("fin_net_income", np.nan)
            gp = im.get("fin_gross_profit", np.nan)
            eq = bm.get("total_equity", np.nan)
            assets = bm.get("total_assets", np.nan)
            roe = (net / eq * 100.0) if (np.isfinite(net) and np.isfinite(eq) and eq > 0) else np.nan
            gp_assets = (gp / assets * 100.0) if (np.isfinite(gp) and np.isfinite(assets) and assets > 0) else np.nan
            rows.append(
                {
                    "stock_id": code,
                    "fin_period": im.get("fin_period", ""),
                    "gross_margin": im.get("gross_margin", np.nan),
                    "op_margin": im.get("op_margin", np.nan),
                    "roe": roe,
                    "gross_profitability": gp_assets,
                    "debt_ratio": bm.get("debt_ratio", np.nan),
                    "eps": im.get("eps", np.nan),
                    "nav": bm.get("nav", np.nan),
                }
            )
        return pd.DataFrame(rows)

    # ------------------------------------------------------------------
    # 6. 處置股黑名單（上市 + 上櫃官方 OpenAPI）
    # ------------------------------------------------------------------
    def fetch_punished_stocks(self) -> dict[str, dict[str, str]]:
        punished: dict[str, dict[str, str]] = {}
        for item in self._get_json(TWSE_OPENAPI_ENDPOINTS["punish"], optional=True):
            code = str(item.get("Code", "")).strip()
            if COMMON_STOCK_RE.match(code):
                punished[code] = {
                    "period": str(item.get("DispositionPeriod", "")).strip(),
                    "reason": str(item.get("ReasonsOfDisposition", "")).strip(),
                    "measure": str(item.get("DispositionMeasures", "")).strip(),
                }
        for item in self._get_json(TPEX_OPENAPI_ENDPOINTS["disposal"], optional=True):
            code = str(item.get("SecuritiesCompanyCode", "")).strip()
            if COMMON_STOCK_RE.match(code):
                punished[code] = {
                    "period": str(item.get("DispositionPeriod", "")).strip(),
                    "reason": str(item.get("DispositionReasons", "")).strip(),
                    "measure": str(item.get("DisposalCondition", "")).strip(),
                }
        return punished

    # ------------------------------------------------------------------
    # 7. 籌碼結構：TDCC 集保股權分散 + 上市融資 + 上櫃三大法人
    # ------------------------------------------------------------------
    def fetch_chip_structure(self) -> pd.DataFrame:
        tdcc_rows = self._get_json(TDCC_OPENAPI_URL, optional=True)
        tdcc_agg: dict[str, dict[str, float]] = {}
        tdcc_date = ""

        for item in tdcc_rows:
            code = str(item.get("證券代號", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            if not tdcc_date:
                for k in item.keys():
                    if "資料日期" in k:
                        tdcc_date = str(item[k]).strip()
                        break
            lvl = int(_clean_num(item.get("持股分級")) or 0)
            pct = _clean_num(item.get("占集保庫存數比例%"))
            holders = _clean_num(item.get("人數"))
            if not np.isfinite(pct):
                pct = 0.0
            if not np.isfinite(holders):
                holders = 0.0
            rec = tdcc_agg.setdefault(
                code,
                {"whale_400_pct": 0.0, "whale_1000_pct": 0.0, "retail_50_pct": 0.0, "shareholders": 0.0},
            )
            if lvl in (12, 13, 14, 15):
                rec["whale_400_pct"] += pct
            if lvl == 15:
                rec["whale_1000_pct"] += pct
            if lvl in (1, 2, 3, 4, 5, 6, 7):
                rec["retail_50_pct"] += pct
            if lvl == 17:
                rec["shareholders"] = holders

        # 上市融資餘額與使用率
        margin_map: dict[str, dict[str, float]] = {}
        for item in self._get_json(TWSE_OPENAPI_ENDPOINTS["margin"], optional=True):
            code = str(item.get("股票代號", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            bal = _clean_num(item.get("融資今日餘額"))
            lim = _clean_num(item.get("融資限額"))
            prev = _clean_num(item.get("融資前日餘額"))
            util = (bal / lim * 100.0) if (np.isfinite(bal) and np.isfinite(lim) and lim > 0) else np.nan
            chg = (bal - prev) if (np.isfinite(bal) and np.isfinite(prev)) else np.nan
            margin_map[code] = {"margin_util_pct": util, "margin_chg_lots": chg}

        # 上櫃三大法人
        tpex_inst_map: dict[str, float] = {}
        for item in self._get_json(TPEX_OPENAPI_ENDPOINTS["inst"], optional=True):
            code = str(item.get("SecuritiesCompanyCode", "")).strip()
            if not COMMON_STOCK_RE.match(code):
                continue
            total_net = _clean_num(item.get("Total(Difference)"))
            if not np.isfinite(total_net):
                f_net = _clean_num(item.get("Foreign Investors include Mainland Area Investors (Foreign Dealers excluded)-Difference"))
                t_net = _clean_num(item.get("Securities Investment Trust Companies-Difference"))
                total_net = (f_net if np.isfinite(f_net) else 0.0) + (t_net if np.isfinite(t_net) else 0.0)
            tpex_inst_map[code] = total_net

        codes = sorted(set(tdcc_agg.keys()) | set(margin_map.keys()) | set(tpex_inst_map.keys()))
        rows = []
        for code in codes:
            td = tdcc_agg.get(code, {})
            mg = margin_map.get(code, {})
            rows.append(
                {
                    "stock_id": code,
                    "tdcc_date": tdcc_date,
                    "whale_400_pct": td.get("whale_400_pct", np.nan),
                    "whale_1000_pct": td.get("whale_1000_pct", np.nan),
                    "retail_50_pct": td.get("retail_50_pct", np.nan),
                    "shareholders": td.get("shareholders", np.nan),
                    "margin_util_pct": mg.get("margin_util_pct", np.nan),
                    "margin_chg_lots": mg.get("margin_chg_lots", np.nan),
                    "inst_net_shares": tpex_inst_map.get(code, np.nan),
                }
            )
        return pd.DataFrame(rows)

    # ------------------------------------------------------------------
    # 8. 一鍵拉取所有官方開放資料並累積至商用純淨庫
    # ------------------------------------------------------------------
    def sync_all_official_data(self) -> dict[str, Any]:
        COMMERCIAL_DATA_DIR.mkdir(parents=True, exist_ok=True)
        prices_today = self.fetch_daily_prices()
        indices_today = self.fetch_market_indices()
        valuation = self.fetch_valuation()
        company_rev = self.fetch_company_and_revenue()
        financials = self.fetch_financial_ratios()
        punished = self.fetch_punished_stocks()
        chip = self.fetch_chip_structure()

        # 累積官方歷史日線與指數（逐日累積，100% 合法可商用）
        hist_prices = _merge_parquet(
            COMMERCIAL_HISTORY_PRICES_PATH,
            prices_today,
            dedup_keys=["stock_id", "date"],
            sort_cols=["stock_id", "date"],
        )
        hist_taiex = _merge_parquet(
            COMMERCIAL_HISTORY_TAIEX_PATH,
            indices_today,
            dedup_keys=["index_id", "date"],
            sort_cols=["index_id", "date"],
        )

        # 累積官方每週 TDCC 集保股權分散歷史（供「集保大戶與散戶籌碼結構週變化榜」使用）
        hist_tdcc = pd.DataFrame()
        if not chip.empty and "tdcc_date" in chip.columns:
            tdcc_sub = chip[chip["tdcc_date"].astype(str).str.len() >= 8][
                ["stock_id", "tdcc_date", "whale_400_pct", "whale_1000_pct", "retail_50_pct", "shareholders"]
            ].copy()
            if not tdcc_sub.empty:
                hist_tdcc = _merge_parquet(
                    COMMERCIAL_HISTORY_TDCC_PATH,
                    tdcc_sub,
                    dedup_keys=["stock_id", "tdcc_date"],
                    sort_cols=["stock_id", "tdcc_date"],
                )

        # 整合最新橫截面靜態中繼表
        meta = prices_today[["stock_id", "name", "market"]].drop_duplicates(subset=["stock_id"])
        for extra in [company_rev, valuation, financials, chip]:
            if not extra.empty:
                meta = meta.merge(extra, on="stock_id", how="left")
        _atomic_write_parquet(meta, COMMERCIAL_LATEST_META_PATH)

        return {
            "prices_today": prices_today,
            "hist_prices": hist_prices,
            "hist_taiex": hist_taiex,
            "hist_tdcc": hist_tdcc,
            "indices_today": indices_today,
            "meta": meta,
            "punished": punished,
        }
