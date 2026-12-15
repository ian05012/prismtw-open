"""將使用者自備的台股歷史日線 CSV 匯入為 PrismTW 前端可直接載入的 K 線分片與圖譜快照。

支援兩種輸入格式：
1. 單一合併 CSV 檔（必要欄位：date, stock_id, open, high, low, close, volume；選用：name, market, industry）
2. 含多檔 <stock_id>.csv 的資料夾（必要欄位：date, open, high, low, close, volume，檔名即為 stock_id）

用法：
    python scripts/import_local_csv.py --input ./my_csvs --out-data-dir web/public/data
    python scripts/import_local_csv.py --input ./all_prices.csv --out-data-dir web/public/data --max-bars 260
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from src.web_export.gnn_graph_analytics import build_4d_gnn_structure, compute_6d_objective_pr


def _load_csv_input(input_path: Path) -> pd.DataFrame:
    frames: list[pd.DataFrame] = []
    if input_path.is_file():
        df = pd.read_csv(input_path, dtype={"stock_id": str})
        frames.append(df)
    elif input_path.is_dir():
        for fp in sorted(input_path.glob("*.csv")):
            df = pd.read_csv(fp)
            if "stock_id" not in df.columns:
                df["stock_id"] = fp.stem.strip()
            df["stock_id"] = df["stock_id"].astype(str).str.strip()
            frames.append(df)
    else:
        raise FileNotFoundError(f"找不到輸入路徑：{input_path}")

    if not frames:
        raise RuntimeError(f"在 {input_path} 找不到任何 CSV 檔案。")

    raw = pd.concat(frames, ignore_index=True)
    raw.columns = [str(c).strip().lower() for c in raw.columns]

    required = {"date", "stock_id", "open", "high", "low", "close", "volume"}
    missing = required - set(raw.columns)
    if missing:
        raise ValueError(f"CSV 缺少必要欄位：{sorted(missing)}")

    raw["date"] = pd.to_datetime(raw["date"], errors="coerce").dt.strftime("%Y-%m-%d")
    raw = raw.dropna(subset=["date", "stock_id", "close"]).copy()
    for col in ["open", "high", "low", "close", "volume"]:
        raw[col] = pd.to_numeric(raw[col], errors="coerce")
    raw = raw[raw["close"] > 0].copy()

    if "name" not in raw.columns:
        raw["name"] = raw["stock_id"]
    if "market" not in raw.columns:
        raw["market"] = "TWSE"
    if "industry" not in raw.columns:
        raw["industry"] = "其他"

    raw = raw.sort_values(["stock_id", "date"]).drop_duplicates(["stock_id", "date"], keep="last").reset_index(drop=True)
    return raw


def _write_kline_shards(df: pd.DataFrame, kline_dir: Path, max_bars: int) -> int:
    kline_dir.mkdir(parents=True, exist_ok=True)
    shards: dict[str, dict[str, list[list[Any]]]] = {}
    for sid, grp in df.groupby("stock_id", sort=False):
        sid_s = str(sid).strip()
        tail = grp.tail(max_bars)
        bars: list[list[Any]] = []
        for r in tail.itertuples(index=False):
            c = round(float(r.close), 2)
            o = round(float(r.open), 2) if pd.notna(r.open) and r.open > 0 else c
            h = round(float(r.high), 2) if pd.notna(r.high) and r.high > 0 else max(o, c)
            l = round(float(r.low), 2) if pd.notna(r.low) and r.low > 0 else min(o, c)
            vol = float(r.volume) if pd.notna(r.volume) and r.volume >= 0 else 0.0
            # 若數值大於 50,000 視為股數，換算成張數；否則保留張數
            vol_lots = int(round(vol / 1000.0)) if vol >= 50_000 else int(round(vol))
            bars.append([str(r.date), o, h, l, c, max(0, vol_lots)])
        prefix = sid_s[:2] if len(sid_s) >= 2 else "00"
        shards.setdefault(prefix, {})[sid_s] = bars

    for prefix, payload in shards.items():
        (kline_dir / f"{prefix}.json").write_bytes(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        )
    return len(shards)


def main() -> None:
    parser = argparse.ArgumentParser(description="匯入本地歷史日線 CSV 並重建 PrismTW 前端資料")
    parser.add_argument("--input", required=True, help="CSV 檔案或包含多個 <stock_id>.csv 的資料夾")
    parser.add_argument("--out-data-dir", default="web/public/data", help="輸出資料目錄（預設 web/public/data）")
    parser.add_argument("--max-bars", type=int, default=260, help="每檔保留最大日 K 根數（預設 260）")
    args = parser.parse_args()

    out_dir = Path(args.out_data_dir)
    df = _load_csv_input(Path(args.input))
    shard_cnt = _write_kline_shards(df, out_dir / "kline", args.max_bars)

    # 計算基礎日報酬、均線、波動度與 60 日關聯圖譜
    grp = df.groupby("stock_id", sort=False)
    prev_c = grp["close"].shift(1)
    df["change"] = df["close"] - prev_c
    df["ret_1d"] = np.where((prev_c.notna()) & (prev_c > 0), df["close"] / prev_c - 1.0, 0.0)
    df["ret_1d_pct"] = df["ret_1d"] * 100.0
    rng = df["high"] - df["low"]
    df["intraday_range_pct"] = np.where(df["close"] > 0, (rng / df["close"]) * 100.0, 0.0)
    df["clv"] = np.where(rng > 1e-9, np.clip((df["close"] - df["low"]) / rng, 0.0, 1.0), 0.5)
    df["trade_value"] = df["close"] * df["volume"]
    df["adv_20d"] = grp["trade_value"].transform(lambda s: s.rolling(20, min_periods=1).mean())
    df["ma20"] = grp["close"].transform(lambda s: s.rolling(20, min_periods=1).mean())
    df["vol_20d"] = grp["ret_1d"].transform(lambda s: s.rolling(20, min_periods=5).std()) * np.sqrt(252) * 100.0
    df["atr14"] = grp["intraday_range_pct"].transform(lambda s: s.rolling(14, min_periods=1).mean()) * df["close"] / 100.0
    df["log_trade_value"] = np.log1p(df["trade_value"].clip(lower=0.0))

    latest_date = str(df["date"].max())
    latest = df[df["date"] == latest_date].copy().reset_index(drop=True)
    latest["ma20_bias_pct"] = np.where(latest["ma20"] > 0, (latest["close"] / latest["ma20"] - 1.0) * 100.0, 0.0)
    latest["above_ma20"] = latest["close"] >= latest["ma20"]

    pr_df = compute_6d_objective_pr(latest)
    for c in pr_df.columns:
        latest[c] = pr_df[c]

    gnn = build_4d_gnn_structure(latest, df)
    node_metrics = gnn["node_metrics"]

    stocks_out = []
    for _, r in latest.sort_values("trade_value", ascending=False).iterrows():
        sid = str(r["stock_id"])
        nm = node_metrics.get(sid)
        stocks_out.append(
            {
                "id": sid,
                "name": str(r["name"]),
                "market": str(r["market"]),
                "industry": str(r["industry"]),
                "close": round(float(r["close"]), 2),
                "change": round(float(r["change"]), 2) if pd.notna(r["change"]) else 0.0,
                "ret_1d": round(float(r["ret_1d_pct"]), 2),
                "open": round(float(r["open"]), 2),
                "high": round(float(r["high"]), 2),
                "low": round(float(r["low"]), 2),
                "volume": int(r["volume"]),
                "trade_value_m": round(float(r["trade_value"]) / 1e6, 2),
                "adv_20d_m": round(float(r["adv_20d"]) / 1e6, 2),
                "ma20": round(float(r["ma20"]), 2),
                "ma20_bias": round(float(r["ma20_bias_pct"]), 2),
                "atr14": round(float(r["atr14"]), 2) if pd.notna(r["atr14"]) else None,
                "vol_20d": round(float(r["vol_20d"]), 1) if pd.notna(r["vol_20d"]) else None,
                "clv": round(float(r["clv"]), 2),
                "pe": None,
                "pb": None,
                "div_yield": None,
                "rev_ym": "",
                "rev_yoy": None,
                "rev_mom": None,
                "fin_period": "",
                "gross_margin": None,
                "op_margin": None,
                "roe": None,
                "debt_ratio": None,
                "eps": None,
                "whale_400_pct": None,
                "whale_1000_pct": None,
                "retail_50_pct": None,
                "shareholders": None,
                "tdcc_shift": None,
                "margin_util_pct": None,
                "pr": {
                    "low_vol": round(float(r["pr_low_vol"]), 1) if pd.notna(r["pr_low_vol"]) else 50.0,
                    "dividend": 50.0,
                    "profitability": 50.0,
                    "trend_pos": round(float(r["pr_trend_pos"]), 1) if pd.notna(r["pr_trend_pos"]) else 50.0,
                    "chip_conc": 50.0,
                    "liquidity": round(float(r["pr_liquidity"]), 1) if pd.notna(r["pr_liquidity"]) else 50.0,
                },
                "flags": {
                    "above_ma20": bool(r["above_ma20"]),
                    "vegas_aligned": bool(r["above_ma20"]),
                    "low_vol_top25": bool(pd.notna(r["pr_low_vol"]) and r["pr_low_vol"] >= 75),
                    "high_div_top25": False,
                    "high_prof_top25": False,
                    "high_chip_top25": False,
                    "gnn_hub_top20": bool(nm is not None and nm["pagerank_pr"] >= 80),
                    "is_punished": False,
                    "is_active_graph": True,
                    "distribution_bar": False,
                },
                "punish_info": None,
                "highlights": [],
                "checks": [],
                "gnn": nm,
            }
        )

    ind_stats = []
    for ind, gdf in latest.groupby("industry"):
        ind_stats.append(
            {
                "industry": str(ind),
                "count": int(len(gdf)),
                "active_count": int(len(gdf)),
                "above_ma20_pct": round(float(gdf["above_ma20"].mean() * 100.0), 1),
                "avg_ret_1d_pct": round(float(gdf["ret_1d_pct"].mean()), 2),
                "trade_value_b": round(float(gdf["trade_value"].sum()) / 1e8, 2),
            }
        )
    ind_stats.sort(key=lambda x: x["trade_value_b"], reverse=True)

    snapshot = {
        "schema_version": "1.0.0",
        "generated_at_utc": pd.Timestamp.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "data_date": latest_date,
        "history_days": int(df["date"].nunique()),
        "history_mode": gnn["mode"],
        "compliance": {
            "scope": "使用者本地匯入之歷史日線資料（Local CSV Import）。",
            "disclaimer": "本工具僅供客觀量化統計與結構研究，不構成任何投資建議。",
            "data_license": "User-supplied local dataset",
            "data_sources": ["Local CSV"],
        },
        "market_overview": {
            "taiex": {"id": "TAIEX", "name": "本地資料均值", "close": 0, "change": 0, "change_pct": 0},
            "indices": [],
            "total_common_stocks": len(stocks_out),
            "active_graph_stocks": len(stocks_out),
            "punished_count": 0,
            "advancing_count": int((latest["change"] > 0).sum()),
            "declining_count": int((latest["change"] < 0).sum()),
            "unchanged_count": int((latest["change"] == 0).sum()),
            "limit_up_count": int((latest["ret_1d_pct"] >= 9.5).sum()),
            "limit_down_count": int((latest["ret_1d_pct"] <= -9.5).sum()),
            "limit_up_samples": [],
            "above_ma20_pct": round(float(latest["above_ma20"].mean() * 100.0), 1),
            "vegas_aligned_pct": round(float(latest["above_ma20"].mean() * 100.0), 1),
            "total_turnover_b": round(float(latest["trade_value"].sum()) / 1e8, 1),
            "industries": ind_stats,
        },
        "graph_meta": {
            "mode": gnn["mode"],
            "history_days": gnn["history_days"],
            "has_leadlag": gnn["has_leadlag"],
            "active_nodes": gnn["active_nodes"],
            "total_directed_edges": gnn["total_directed_edges"],
            "top_hub_ids": gnn["top_hub_ids"],
            "communities": gnn["communities"],
            "global_edges": gnn["global_edges"],
        },
        "tdcc_meta": {"dates": [], "weeks_collected": 0, "latest_date": ""},
        "graph_drift": {"dates": [], "pairs": []},
        "backtest_series": {"dates": [], "taiex_ret": [], "stock_rets": {}},
        "ohlcv_history": {},
        "stocks": stocks_out,
        "graph_neighbors": gnn["neighbors"],
        "gnn_twins": gnn["structural_twins"],
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    snap_path = out_dir / "market_snapshot.json"
    snap_path.write_bytes(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    print(
        f"Imported {len(stocks_out)} stocks ({int(df['date'].nunique())} trading days, "
        f"has_leadlag={gnn['has_leadlag']}) -> {snap_path} & {shard_cnt} kline shards."
    )


if __name__ == "__main__":
    main()
