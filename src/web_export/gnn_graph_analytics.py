"""純客觀 4D 異質動態圖 + 2 層殘差圖神經網路（GNN）結構分析與合規稽核引擎。

核心合規原則（嚴格遵守《證券投資信託及顧問法》§4）：
1. 本模組不預測未來報酬、不產出買賣訊號、不產出選股推薦排序、不提供目標價或停損建議。
2. 4D 異質動態圖與 2 層圖神經網路訊息傳遞（Graph Diffusion / Structural Embedding）僅用於：
   - 揭露全市場上市櫃普通股的 4 維客觀歷史關聯（同產業、價格連動、籌碼結構共現、非對稱 Lead-Lag）。
   - 計算每檔普通股在動態網路中的圖拓撲中心性（PageRank 樞紐度、跨產業橋接度、動態社群）。
   - 計算「GNN 結構孿生股（Structural Twins）」：透過圖神經網路聚合多維體質與網路鄰居表徵，
     找出結構特徵與族群位置最相似的普通股。
3. 內建 `audit_snapshot_compliance()` 強制檢查所有輸出鍵名與文案，發現任何推薦/買賣字詞立即中止。
"""
from __future__ import annotations

import logging
import math
from typing import Any

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

# 嚴格禁止出現在公開網站快照 JSON 的關鍵字（含中英文）
FORBIDDEN_COMPLIANCE_TERMS: tuple[str, ...] = (
    "建議買進",
    "建議賣出",
    "買進訊號",
    "賣出訊號",
    "買進名單",
    "推薦股票",
    "推薦買",
    "強烈看多",
    "強烈看空",
    "目標價",
    "停損價",
    "停利價",
    "必漲",
    "明牌",
    "跟單",
    "pred_score",
    "buy_signal",
    "sell_signal",
    "target_price",
    "stop_loss_price",
    "top_pick",
    "recommend_buy",
)


def _safe_float(val: Any, digits: int = 2) -> float | None:
    try:
        v = float(val)
        if not math.isfinite(v):
            return None
        return round(v, digits)
    except (TypeError, ValueError):
        return None


def _percentile_rank(series: pd.Series, ascending: bool = True) -> pd.Series:
    """橫截面百分位排名 (0 ~ 100)，缺失值回傳 NaN。"""
    s = pd.to_numeric(series, errors="coerce")
    if s.notna().sum() < 2:
        return pd.Series(np.nan, index=series.index)
    pct = s.rank(pct=True, ascending=ascending, na_option="keep") * 100.0
    return pct.clip(0.0, 100.0)


def _zscore_matrix(mat: np.ndarray) -> np.ndarray:
    """逐欄橫截面去極值並標準化，NaN 補 0。"""
    out = np.zeros_like(mat, dtype=np.float64)
    for j in range(mat.shape[1]):
        col = mat[:, j]
        valid = np.isfinite(col)
        if valid.sum() < 5:
            continue
        vals = col[valid]
        q02, q98 = np.percentile(vals, [2, 98])
        clipped = np.clip(col, q02, q98)
        mu = float(np.nanmean(clipped))
        sd = float(np.nanstd(clipped))
        if sd > 1e-9:
            out[:, j] = np.where(valid, np.clip((clipped - mu) / sd, -3.5, 3.5), 0.0)
    return out


def compute_6d_objective_pr(df: pd.DataFrame) -> pd.DataFrame:
    """計算 6 維純客觀橫截面 PR 百分位（0 ~ 100，無任何主觀投資評等）。

    六大客觀維度：
    1. low_vol       : 波動穩定度（20 日波動率或當日振幅越低，PR 越高）
    2. dividend      : 股息殖利率水準（官方現金殖利率 PR）
    3. profitability : 營運獲利結構（毛利率、營益率、ROE、月營收年增綜合 PR）
    4. trend_pos     : 均線與價格位階（收盤相對月均價 / MA20 乖離與 20 日報酬 PR）
    5. chip_conc     : 籌碼集中度（TDCC 400 張大戶持股比、低散戶比、低融資使用率 PR）
    6. liquidity     : 市場交易流動性（20 日均成交額或當日成交額 PR）
    """
    out = pd.DataFrame(index=df.index)

    # 1. 波動穩定度（越低越穩定 -> ascending=False）
    vol_proxy = df["vol_20d"].where(df["vol_20d"].notna(), df["intraday_range_pct"])
    out["pr_low_vol"] = _percentile_rank(vol_proxy, ascending=False)

    # 2. 股息殖利率
    out["pr_dividend"] = _percentile_rank(df["dividend_yield"], ascending=True)

    # 3. 營運獲利品質（四項等權平均 PR）
    prof_parts = pd.concat(
        [
            _percentile_rank(df["gross_margin"], ascending=True),
            _percentile_rank(df["op_margin"], ascending=True),
            _percentile_rank(df["roe"], ascending=True),
            _percentile_rank(df["rev_yoy"], ascending=True),
        ],
        axis=1,
    )
    out["pr_profitability"] = _percentile_rank(prof_parts.mean(axis=1, skipna=True), ascending=True)

    # 4. 趨勢與均線位階
    trend_parts = pd.concat(
        [
            _percentile_rank(df["ma20_bias_pct"], ascending=True),
            _percentile_rank(df["ret_20d_pct"].where(df["ret_20d_pct"].notna(), df["ret_1d_pct"]), ascending=True),
            _percentile_rank(df["clv"], ascending=True),
        ],
        axis=1,
    )
    out["pr_trend_pos"] = _percentile_rank(trend_parts.mean(axis=1, skipna=True), ascending=True)

    # 5. 籌碼集中結構
    chip_parts = pd.concat(
        [
            _percentile_rank(df["whale_400_pct"], ascending=True),
            _percentile_rank(df["retail_50_pct"], ascending=False),
            _percentile_rank(df["margin_util_pct"], ascending=False),
        ],
        axis=1,
    )
    out["pr_chip_conc"] = _percentile_rank(chip_parts.mean(axis=1, skipna=True), ascending=True)

    # 6. 市場流動性
    liq_proxy = df["adv_20d"].where(df["adv_20d"].notna(), df["trade_value"])
    out["pr_liquidity"] = _percentile_rank(liq_proxy, ascending=True)

    return out.round(1)


def build_4d_gnn_structure(
    active_df: pd.DataFrame,
    hist_prices: pd.DataFrame,
    top_k_ind: int = 6,
    top_k_corr: int = 6,
    top_k_chip: int = 5,
    top_k_leadlag: int = 5,
    corr_threshold: float = 0.42,
    chip_threshold: float = 0.55,
    leadlag_threshold: float = 0.22,
) -> dict[str, Any]:
    """針對活躍上市櫃普通股建構 4D 異質圖 + 2 層殘差 GNN 結構嵌入與拓撲中心性。

    Returns:
        包含以下純客觀圖譜結構：
        - `mode`: `"full_60d_temporal"`（歷史 >= 15 交易日）或 `"cross_sectional_bootstrap"`（首次建庫）
        - `history_days`: 實際用於時序相關性運算的交易日數
        - `node_metrics`: dict[stock_id -> {pagerank_pr, bridge_ratio, degree, community_id, community_size}]
        - `neighbors`: dict[stock_id -> list[{id, w_ind, w_corr, w_chip, w_ll_in, w_ll_out, score}]]
        - `structural_twins`: dict[stock_id -> list[{id, sim}]]（2 層 GNN 訊息傳遞結構孿生）
        - `communities`: list[{id, label, size, hub_ids}]
        - `global_edges`: Top 強關聯邊清單（供全市場 4D 圖總覽視圖）
    """
    stock_ids = active_df["stock_id"].astype(str).tolist()
    industries = active_df["industry"].fillna("其他").astype(str).tolist()
    n = len(stock_ids)
    if n < 3:
        return {
            "mode": "insufficient",
            "history_days": 0,
            "node_metrics": {},
            "neighbors": {},
            "structural_twins": {},
            "communities": [],
            "global_edges": [],
        }

    # 1. 整理歷史報酬率矩陣 (T, N)
    uniq_dates = sorted(hist_prices["date"].astype(str).unique()) if not hist_prices.empty else []
    history_days = len(uniq_dates)
    has_temporal = history_days >= 15

    ret_mat = np.zeros((max(history_days, 1), n), dtype=np.float64)
    if has_temporal:
        recent_dates = uniq_dates[-60:]
        sub_h = hist_prices[hist_prices["date"].astype(str).isin(recent_dates)].copy()
        piv = sub_h.pivot_table(index="date", columns="stock_id", values="ret_1d", aggfunc="last")
        piv = piv.reindex(columns=stock_ids).fillna(0.0)
        ret_mat = piv.to_numpy(dtype=np.float64)
        history_days = ret_mat.shape[0]

    # 2. 準備個股客觀特徵矩陣 X（用於 GNN 訊息傳遞與啟動期體質結構相關性）
    feat_cols = [
        "ret_1d_pct",
        "intraday_range_pct",
        "clv",
        "ma20_bias_pct",
        "pe",
        "pb",
        "dividend_yield",
        "rev_mom",
        "rev_yoy",
        "gross_margin",
        "op_margin",
        "roe",
        "debt_ratio",
        "whale_400_pct",
        "whale_1000_pct",
        "retail_50_pct",
        "margin_util_pct",
        "log_trade_value",
    ]
    raw_feat = np.column_stack(
        [pd.to_numeric(active_df[c], errors="coerce").to_numpy(dtype=np.float64) if c in active_df.columns else np.full(n, np.nan) for c in feat_cols]
    )
    x_norm = _zscore_matrix(raw_feat)

    # 3. 維度 B：價格連動矩陣 corr_mat（歷史 >= 15 日用滾動報酬相關性；否則用多維營運/量價體質餘弦相似度並標示模式）
    if has_temporal and ret_mat.shape[0] >= 15:
        rc = ret_mat - ret_mat.mean(axis=0, keepdims=True)
        norms = np.linalg.norm(rc, axis=0, keepdims=True)
        rn = np.where(norms > 1e-10, rc / np.where(norms > 1e-10, norms, 1.0), 0.0)
        corr_mat = np.clip(rn.T @ rn, -1.0, 1.0)
        graph_mode = "full_60d_temporal"
    else:
        # 啟動期（尚在累積 60 日官方日線）：以真實當日基本面/估值/動能客觀特徵向量計算跨產業結構連動
        x_norms = np.linalg.norm(x_norm, axis=1, keepdims=True)
        xn = np.where(x_norms > 1e-10, x_norm / np.where(x_norms > 1e-10, x_norms, 1.0), 0.0)
        corr_mat = np.clip(xn @ xn.T, -1.0, 1.0)
        corr_threshold = 0.62
        graph_mode = "cross_sectional_bootstrap"
    np.fill_diagonal(corr_mat, -2.0)

    # 4. 維度 C：籌碼結構共現矩陣 chip_mat（TDCC 大戶/散戶結構 + 融資使用率 + 流動性規模）
    chip_cols = ["whale_400_pct", "whale_1000_pct", "retail_50_pct", "margin_util_pct", "log_trade_value"]
    raw_chip = np.column_stack(
        [pd.to_numeric(active_df[c], errors="coerce").to_numpy(dtype=np.float64) if c in active_df.columns else np.full(n, np.nan) for c in chip_cols]
    )
    chip_z = _zscore_matrix(raw_chip)
    c_norms = np.linalg.norm(chip_z, axis=1, keepdims=True)
    cn = np.where(c_norms > 1e-10, chip_z / np.where(c_norms > 1e-10, c_norms, 1.0), 0.0)
    chip_mat = np.clip(cn @ cn.T, -1.0, 1.0)
    np.fill_diagonal(chip_mat, -2.0)

    # 5. 維度 D：非對稱有向 Lead-Lag 矩陣 leadlag_mat[i, j] = corr(r_i(t-1), r_j(t))
    leadlag_mat = np.zeros((n, n), dtype=np.float64)
    has_leadlag = has_temporal and ret_mat.shape[0] >= 15
    if has_leadlag:
        r_prev = ret_mat[:-1]
        r_curr = ret_mat[1:]
        rp = r_prev - r_prev.mean(axis=0, keepdims=True)
        rc = r_curr - r_curr.mean(axis=0, keepdims=True)
        npv = np.linalg.norm(rp, axis=0, keepdims=True)
        ncv = np.linalg.norm(rc, axis=0, keepdims=True)
        rpn = np.where(npv > 1e-10, rp / np.where(npv > 1e-10, npv, 1.0), 0.0)
        rcn = np.where(ncv > 1e-10, rc / np.where(ncv > 1e-10, ncv, 1.0), 0.0)
        leadlag_mat = np.clip(rpn.T @ rcn, -1.0, 1.0)
    np.fill_diagonal(leadlag_mat, -2.0)

    # 6. 建構 4D 稀疏異質圖邊集 edges[(u, v)] = [w_ind, w_corr, w_chip, w_ll]
    edge_dict: dict[tuple[int, int], list[float]] = {}

    def _upsert(u: int, v: int, ind_v: float | None = None, corr_v: float | None = None, chip_v: float | None = None, ll_v: float | None = None) -> None:
        if u == v:
            return
        cur = edge_dict.get((u, v))
        if cur is None:
            cur = [
                1.0 if industries[u] == industries[v] and industries[u] not in ("其他", "", "nan") else 0.0,
                max(0.0, float(corr_mat[u, v])),
                max(0.0, float(chip_mat[u, v])),
                max(0.0, float(leadlag_mat[u, v])) if has_leadlag else 0.0,
            ]
        if ind_v is not None:
            cur[0] = max(cur[0], ind_v)
        if corr_v is not None:
            cur[1] = max(cur[1], corr_v)
        if chip_v is not None:
            cur[2] = max(cur[2], chip_v)
        if ll_v is not None:
            cur[3] = max(cur[3], ll_v)
        edge_dict[(u, v)] = cur

    # A. 同產業聚落邊
    ind_groups: dict[str, list[int]] = {}
    for idx, ind in enumerate(industries):
        if ind and ind not in ("其他", "nan", "None"):
            ind_groups.setdefault(ind, []).append(idx)

    for members in ind_groups.values():
        if len(members) < 2:
            continue
        m_arr = np.asarray(members, dtype=np.int64)
        sub_c = corr_mat[np.ix_(m_arr, m_arr)]
        k = min(top_k_ind, len(members) - 1)
        for li, ni in enumerate(members):
            top_l = np.argpartition(sub_c[li], -k)[-k:]
            for lj in top_l:
                nj = members[int(lj)]
                if ni != nj:
                    _upsert(ni, nj, ind_v=1.0)
                    _upsert(nj, ni, ind_v=1.0)

    # B. 跨產業 / 同期連動邊
    k_c = min(top_k_corr, n - 1)
    for i in range(n):
        row = corr_mat[i]
        top_idx = np.argpartition(row, -k_c)[-k_c:]
        for j_raw in top_idx:
            j = int(j_raw)
            if i != j and row[j] >= corr_threshold:
                _upsert(i, j, corr_v=float(row[j]))
                _upsert(j, i, corr_v=float(row[j]))

    # C. 籌碼結構共現邊
    k_ch = min(top_k_chip, n - 1)
    for i in range(n):
        row = chip_mat[i]
        top_idx = np.argpartition(row, -k_ch)[-k_ch:]
        for j_raw in top_idx:
            j = int(j_raw)
            if i != j and row[j] >= chip_threshold:
                _upsert(i, j, chip_v=float(row[j]))
                _upsert(j, i, chip_v=float(row[j]))

    # D. 非對稱有向 Lead-Lag 領先邊（僅歷史 >= 15 交易日）
    if has_leadlag:
        k_ll = min(top_k_leadlag, n - 1)
        for j in range(n):
            col = leadlag_mat[:, j]
            top_leaders = np.argpartition(col, -k_ll)[-k_ll:]
            for i_raw in top_leaders:
                i = int(i_raw)
                if i != j and col[i] >= leadlag_threshold:
                    _upsert(i, j, ll_v=float(col[i]))

    # 7. 建構加權鄰接矩陣 A（融合 4 維邊權重，純無監督結構傳遞）
    adj = np.zeros((n, n), dtype=np.float64)
    for (u, v), w in edge_dict.items():
        combined_w = 0.30 * w[0] + 0.35 * w[1] + 0.20 * w[2] + 0.15 * w[3]
        if combined_w > 0:
            adj[u, v] = combined_w

    # 8. 2 層殘差圖神經網路訊息傳遞（Residual Multi-Relation Graph Diffusion Encoder）
    #    對齊 GATv2 / GCN 的多跳鄰居特徵聚合，但不套用任何漲跌預測頭，僅產出結構嵌入向量！
    a_sym = 0.5 * (adj + adj.T) + np.eye(n, dtype=np.float64)
    deg = a_sym.sum(axis=1)
    inv_sqrt_deg = np.where(deg > 1e-12, 1.0 / np.sqrt(deg), 0.0)
    a_hat = (inv_sqrt_deg[:, None] * a_sym) * inv_sqrt_deg[None, :]

    def _layer_norm(m: np.ndarray) -> np.ndarray:
        mu = m.mean(axis=1, keepdims=True)
        sd = m.std(axis=1, keepdims=True)
        return (m - mu) / np.where(sd > 1e-8, sd, 1.0)

    # Layer 1 + GELU-like smooth activation + residual gate (sigmoid(0)=0.5)
    g1 = np.tanh(a_hat @ x_norm)
    h1 = _layer_norm(x_norm + 0.50 * g1)
    # Layer 2 + residual gate
    g2 = np.tanh(a_hat @ h1)
    h2 = _layer_norm(h1 + 0.45 * g2)

    # 拼接「自身特徵 X」+「2 層圖神經網路鄰域表徵 H2」計算結構孿生餘弦相似度
    z_embed = np.concatenate([0.55 * x_norm, 0.45 * h2], axis=1)
    z_norms = np.linalg.norm(z_embed, axis=1, keepdims=True)
    zn = np.where(z_norms > 1e-10, z_embed / np.where(z_norms > 1e-10, z_norms, 1.0), 0.0)
    twin_sim = np.clip(zn @ zn.T, -1.0, 1.0)
    np.fill_diagonal(twin_sim, -2.0)

    # 9. 圖拓撲指標：流動性平衡加權 PageRank（族群樞紐度）& 跨產業橋接度 & 動態社群
    col_sums = adj.sum(axis=0)
    trans = np.where(col_sums > 1e-12, adj / np.where(col_sums > 1e-12, col_sums, 1.0), 1.0 / n)
    # 結合均勻分布與對數成交規模個人化向量，避免低流動性小股因單日邊密而過度佔據榜首
    liq_raw = np.log1p(pd.to_numeric(active_df.get("trade_value", 0.0), errors="coerce").fillna(0.0).clip(lower=0.0).to_numpy(dtype=np.float64))
    liq_sum = float(liq_raw.sum())
    liq_dist = (liq_raw / liq_sum) if liq_sum > 1e-12 else np.full(n, 1.0 / n, dtype=np.float64)
    personalization = 0.65 * (1.0 / n) + 0.35 * liq_dist
    pr_vec = personalization.copy()
    damping = 0.85
    for _ in range(30):
        pr_vec = (1.0 - damping) * personalization + damping * (trans @ pr_vec)
    pr_ranks = pd.Series(pr_vec).rank(pct=True, method="min").to_numpy() * 100.0
    # 原始樞紐分數（以全市場平均 = 10.00 標準化，方便使用者直覺比對排序依據）
    pr_raw_scores = pr_vec * n * 10.0

    # 簡易確定性標籤傳播（Label Propagation）辨識動態社群
    comm = np.arange(n, dtype=np.int64)
    sym_no_self = 0.5 * (adj + adj.T)
    for _ in range(8):
        changed = 0
        for i in range(n):
            nbrs = np.nonzero(sym_no_self[i] > 0.15)[0]
            if len(nbrs) == 0:
                continue
            weights_by_lbl: dict[int, float] = {}
            for nb in nbrs:
                lbl = int(comm[nb])
                weights_by_lbl[lbl] = weights_by_lbl.get(lbl, 0.0) + float(sym_no_self[i, nb])
            best_lbl = max(weights_by_lbl.items(), key=lambda kv: (kv[1], -kv[0]))[0]
            if best_lbl != comm[i]:
                comm[i] = best_lbl
                changed += 1
        if changed == 0:
            break

    # 重新編號社群並依規模排序
    comm_members: dict[int, list[int]] = {}
    for i, c_id in enumerate(comm):
        comm_members.setdefault(int(c_id), []).append(i)
    sorted_comms = sorted(comm_members.values(), key=len, reverse=True)
    node_to_comm: dict[int, int] = {}
    node_to_comm_size: dict[int, int] = {}
    communities_out: list[dict[str, Any]] = []
    for new_cid, members in enumerate(sorted_comms, start=1):
        for m in members:
            node_to_comm[m] = new_cid
            node_to_comm_size[m] = len(members)
        if len(members) >= 3 and len(communities_out) < 24:
            # 找出該社群最主要的產業與核心樞紐股
            ind_counts: dict[str, int] = {}
            for m in members:
                ind_counts[industries[m]] = ind_counts.get(industries[m], 0) + 1
            top_ind = max(ind_counts.items(), key=lambda kv: kv[1])[0]
            hubs = sorted(members, key=lambda m: pr_vec[m], reverse=True)[:4]
            communities_out.append(
                {
                    "id": new_cid,
                    "label": f"{top_ind}連動群 #{new_cid}",
                    "dominant_industry": top_ind,
                    "size": len(members),
                    "hub_ids": [stock_ids[h] for h in hubs],
                }
            )

    # 10. 彙整每檔股票的輕量鄰居表（每檔最多 12 個強鄰居，保持 JSON 輕量化）
    neighbors_out: dict[str, list[dict[str, Any]]] = {}
    twins_out: dict[str, list[dict[str, Any]]] = {}
    node_metrics_out: dict[str, dict[str, Any]] = {}

    # 預先索引雙向鄰居
    adj_pairs: dict[int, set[int]] = {i: set() for i in range(n)}
    for u, v in edge_dict:
        adj_pairs[u].add(v)
        adj_pairs[v].add(u)

    for i in range(n):
        sid = stock_ids[i]
        nbr_candidates = []
        cross_ind_cnt = 0
        total_nbr_cnt = len(adj_pairs[i])
        for j in adj_pairs[i]:
            w_out = edge_dict.get((i, j), [0.0, 0.0, 0.0, 0.0])
            w_in = edge_dict.get((j, i), [0.0, 0.0, 0.0, 0.0])
            w_ind = max(w_out[0], w_in[0])
            w_corr = max(w_out[1], w_in[1])
            w_chip = max(w_out[2], w_in[2])
            w_ll_out = w_out[3]  # i 領先 j
            w_ll_in = w_in[3]    # j 領先 i
            if w_ind < 0.5:
                cross_ind_cnt += 1
            score = 0.25 * w_ind + 0.35 * w_corr + 0.22 * w_chip + 0.18 * max(w_ll_out, w_ll_in)
            nbr_candidates.append(
                {
                    "id": stock_ids[j],
                    "ind": round(w_ind, 2),
                    "corr": round(w_corr, 3),
                    "chip": round(w_chip, 3),
                    "ll_out": round(w_ll_out, 3),
                    "ll_in": round(w_ll_in, 3),
                    "s": round(score, 3),
                }
            )
        nbr_candidates.sort(key=lambda x: x["s"], reverse=True)
        picked = nbr_candidates[:10]
        picked_ids = {x["id"] for x in picked}
        # 確保有明顯先後連動（Lead-Lag）的關聯邊不會被同產業或高權重邊擠出前 12 名
        ll_extras = sorted(
            (x for x in nbr_candidates if x["id"] not in picked_ids and max(x["ll_out"], x["ll_in"]) >= 0.25),
            key=lambda x: max(x["ll_out"], x["ll_in"]),
            reverse=True,
        )[:2]
        picked.extend(ll_extras)
        if len(picked) < 12:
            for x in nbr_candidates:
                if x["id"] not in {p["id"] for p in picked}:
                    picked.append(x)
                    if len(picked) >= 12:
                        break
        neighbors_out[sid] = picked

        # GNN 結構孿生 Top-8
        t_row = twin_sim[i]
        top_t = np.argpartition(t_row, -min(8, n - 1))[-min(8, n - 1):]
        top_t_sorted = sorted(top_t, key=lambda idx: t_row[int(idx)], reverse=True)
        twins_out[sid] = [
            {"id": stock_ids[int(idx)], "sim": round(float(max(0.0, t_row[int(idx)])), 3)}
            for idx in top_t_sorted
            if int(idx) != i
        ]

        node_metrics_out[sid] = {
            "pagerank_pr": round(float(pr_ranks[i]), 1),
            "pagerank_score": round(float(pr_raw_scores[i]), 2),
            "bridge_ratio": round(cross_ind_cnt / total_nbr_cnt, 2) if total_nbr_cnt > 0 else 0.0,
            "degree": total_nbr_cnt,
            "community_id": node_to_comm[i],
            "community_size": node_to_comm_size[i],
        }

    # 全市場核心樞紐清單（保留前 250 檔樞紐順序，其餘活躍節點前端可直接由 graph_neighbors 即時組裝全市場 900+ 檔）
    top_hub_indices = sorted(range(n), key=lambda idx: pr_vec[idx], reverse=True)[:250]
    hub_set = set(top_hub_indices[:80])
    global_edges = []
    seen_undir: set[tuple[int, int]] = set()
    for (u, v), w in edge_dict.items():
        if u in hub_set and v in hub_set:
            key = (min(u, v), max(u, v))
            if key in seen_undir:
                continue
            seen_undir.add(key)
            w_rev = edge_dict.get((v, u), [0.0, 0.0, 0.0, 0.0])
            s = 0.25 * max(w[0], w_rev[0]) + 0.35 * max(w[1], w_rev[1]) + 0.22 * max(w[2], w_rev[2]) + 0.18 * max(w[3], w_rev[3])
            if s >= 0.32:
                global_edges.append(
                    {
                        "source": stock_ids[u],
                        "target": stock_ids[v],
                        "ind": round(max(w[0], w_rev[0]), 2),
                        "corr": round(max(w[1], w_rev[1]), 3),
                        "chip": round(max(w[2], w_rev[2]), 3),
                        "ll_out": round(w[3], 3),
                        "ll_in": round(w_rev[3], 3),
                        "s": round(s, 3),
                    }
                )
    global_edges.sort(key=lambda e: e["s"], reverse=True)

    return {
        "mode": graph_mode,
        "history_days": history_days,
        "has_leadlag": has_leadlag,
        "active_nodes": n,
        "total_directed_edges": len(edge_dict),
        "top_hub_ids": [stock_ids[i] for i in top_hub_indices],
        "node_metrics": node_metrics_out,
        "neighbors": neighbors_out,
        "structural_twins": twins_out,
        "communities": communities_out,
        "global_edges": global_edges[:320],
    }


def audit_snapshot_compliance(payload: Any) -> list[str]:
    """遞迴掃描整個快照 JSON，確保零違規投資建議字眼與零預測評分欄位。"""
    violations: list[str] = []

    def _walk(obj: Any, path: str) -> None:
        if isinstance(obj, dict):
            for k, v in obj.items():
                k_low = str(k).lower()
                for term in FORBIDDEN_COMPLIANCE_TERMS:
                    if term.lower() in k_low:
                        violations.append(f"違規欄位名 {path}.{k} 命中 '{term}'")
                _walk(v, f"{path}.{k}")
        elif isinstance(obj, list):
            for idx, item in enumerate(obj):
                _walk(item, f"{path}[{idx}]")
        elif isinstance(obj, str):
            val_low = obj.lower()
            for term in FORBIDDEN_COMPLIANCE_TERMS:
                if term.lower() in val_low:
                    violations.append(f"違規文字 {path} 命中 '{term}': {obj[:60]}")

    _walk(payload, "$")
    return violations
