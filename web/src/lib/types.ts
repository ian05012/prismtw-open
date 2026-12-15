export interface StockPR {
  low_vol: number | null;
  dividend: number | null;
  profitability: number | null;
  trend_pos: number | null;
  chip_conc: number | null;
  liquidity: number | null;
}

export interface StockFlags {
  above_ma20: boolean;
  vegas_aligned: boolean;
  low_vol_top25: boolean;
  high_div_top25: boolean;
  high_prof_top25: boolean;
  high_chip_top25: boolean;
  gnn_hub_top20: boolean;
  is_punished: boolean;
  is_active_graph: boolean;
  distribution_bar: boolean;
}

export interface StockGNNMetrics {
  pagerank_pr: number;
  pagerank_score?: number;
  bridge_ratio: number;
  degree: number;
  community_id: number;
  community_size: number;
}

export interface PunishInfo {
  period: string;
  reason: string;
  measure: string;
}

export interface TdccShift {
  w400_chg_1w: number | null;
  w400_chg_4w: number | null;
  r50_chg_1w: number | null;
  sh_chg_1w: number | null;
}

export interface StockChipsSummary {
  f_k: number;
  t_k: number;
  d_k: number;
  tot_k: number;
  f_5d_k: number;
  t_5d_k: number;
  f_streak: number;
  t_streak: number;
  m_chg: number;
  m_util: number | null;
  s_ratio: number | null;
  sbl_k: number;
  flip: "turn_buy" | "turn_sell" | null;
}

export interface StockChipDetail {
  summary: StockChipsSummary & {
    d_5d_k: number;
    f_cost_20: number | null;
    t_cost_20: number | null;
    m_bal: number;
    m_avg_20: number | null;
    s_bal: number;
    s_chg: number;
    sbl_chg: number;
  };
  /** [date, foreign_lots, trust_lots, dealer_lots, close] */
  inst: Array<[string, number, number, number, number]>;
  /** [date, margin_bal, margin_chg, short_bal, short_chg, sbl_lots] */
  margin: Array<[string, number, number, number, number, number]>;
  /** [ym, rev_m, yoy_pct, mom_pct] */
  rev: Array<[string, number, number | null, number | null]>;
  /** [date, amount, kind] */
  div: Array<[string, number, string]>;
}

export interface FlowSectorStock {
  id: string;
  name: string;
  close: number;
  ret_1d: number;
  f_k: number;
  t_k: number;
  d_k: number;
  tot_k: number;
  tot_b: number;
  f_5d_k: number | null;
  t_5d_k: number | null;
  streak_f: number | null;
  streak_t: number | null;
}

export interface FlowSector {
  industry: string;
  foreign_b: number;
  trust_b: number;
  dealer_b: number;
  total_b: number;
  total_5d_b: number;
  foreign_5d_b: number;
  trust_5d_b: number;
  momentum_5d_b: number;
  turnover_b: number;
  avg_ret_pct: number;
  stock_count: number;
  zone: "inflow" | "rotation" | "neutral" | "outflow";
  /** [date, total_b, momentum_b] */
  trail: Array<[string, number, number]>;
  top_stocks: FlowSectorStock[];
}

export interface FlowRankItem {
  id: string;
  name: string;
  industry: string;
  close: number | null;
  ret_1d: number | null;
  turnover_m: number | null;
  f_k: number;
  t_k: number;
  d_k: number;
  tot_k: number;
  tot_m: number;
  f_5d_k: number;
  t_5d_k: number;
  f_streak: number;
  t_streak: number;
  m_chg: number;
  m_util: number | null;
  s_ratio: number | null;
  sbl_k: number;
}

export interface FlowData {
  latest_date: string;
  dates: string[];
  by_date: Record<
    string,
    {
      totals: {
        foreign_b: number;
        trust_b: number;
        dealer_b: number;
        total_b: number;
      };
      sectors: FlowSector[];
    }
  >;
  daily_rankings: {
    foreign_buy: FlowRankItem[];
    foreign_sell: FlowRankItem[];
    trust_buy: FlowRankItem[];
    trust_sell: FlowRankItem[];
    foreign_streak: FlowRankItem[];
    trust_streak: FlowRankItem[];
    turnover: FlowRankItem[];
    ret_up: FlowRankItem[];
    margin_dec: FlowRankItem[];
    margin_inc: FlowRankItem[];
  };
}

export interface StockRecord {
  id: string;
  name: string;
  market: "TWSE" | "TPEx" | string;
  industry: string;
  close: number | null;
  change: number | null;
  ret_1d: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number;
  trade_value_m: number;
  adv_20d_m: number | null;
  ma20: number | null;
  ma20_bias: number | null;
  atr14: number | null;
  vol_20d: number | null;
  clv: number | null;
  pe: number | null;
  pb: number | null;
  div_yield: number | null;
  rev_ym: string;
  rev_yoy: number | null;
  rev_mom: number | null;
  fin_period: string;
  gross_margin: number | null;
  op_margin: number | null;
  roe: number | null;
  debt_ratio: number | null;
  eps: number | null;
  whale_400_pct: number | null;
  whale_1000_pct?: number | null;
  retail_50_pct: number | null;
  shareholders?: number | null;
  tdcc_shift?: TdccShift | null;
  margin_util_pct: number | null;
  pr: StockPR;
  flags: StockFlags;
  punish_info: PunishInfo | null;
  highlights: string[];
  checks: string[];
  gnn: StockGNNMetrics | null;
  chips?: StockChipsSummary;
}

export interface GraphNeighbor {
  id: string;
  ind: number;
  corr: number;
  chip: number;
  ll_out: number;
  ll_in: number;
  s: number;
}

export interface StructuralTwin {
  id: string;
  sim: number;
}

export interface MarketIndexInfo {
  id: string;
  name: string;
  close: number | null;
  change: number | null;
  change_pct: number | null;
  ma20?: number;
  ma60?: number;
  above_ma20?: boolean;
}

export interface IndustryStat {
  industry: string;
  count: number;
  active_count: number;
  above_ma20_pct: number;
  avg_ret_1d_pct: number;
  trade_value_b: number;
}

export interface CommunityInfo {
  id: number;
  label: string;
  dominant_industry: string;
  size: number;
  hub_ids: string[];
}

export interface GlobalEdge {
  source: string;
  target: string;
  ind: number;
  corr: number;
  chip: number;
  ll_out: number;
  ll_in: number;
  s: number;
}

export interface TdccMeta {
  dates: string[];
  weeks_collected: number;
  latest_date: string;
  prev_1w_date?: string | null;
  prev_4w_date?: string | null;
}

export interface GraphDriftEntry {
  id: string;
  drift: number;
  added: string[];
  removed: string[];
}

export interface GraphDriftMeta {
  dates: string[];
  snapshots_collected: number;
  baseline_date: string | null;
  current_date: string;
  entries: GraphDriftEntry[];
}

export interface BacktestSeries {
  dates: string[];
  taiex_ret: number[];
  stock_rets: Record<string, (number | null)[]>;
}

export interface MarketSnapshot {
  schema_version: string;
  generated_at_utc: string;
  data_date: string;
  history_days: number;
  history_mode: "full_60d_temporal" | "cross_sectional_bootstrap" | string;
  compliance: {
    scope: string;
    disclaimer: string;
    data_license: string;
    data_sources: string[];
  };
  market_overview: {
    taiex: MarketIndexInfo;
    indices: MarketIndexInfo[];
    total_common_stocks: number;
    active_graph_stocks: number;
    punished_count: number;
    advancing_count: number;
    declining_count: number;
    unchanged_count: number;
    limit_up_count?: number;
    limit_down_count?: number;
    limit_up_samples?: Array<{
      id: string;
      name: string;
      industry: string;
      close: number | null;
      ret_1d: number | null;
    }>;
    above_ma20_pct: number | null;
    vegas_aligned_pct: number;
    total_turnover_b: number;
    industries: IndustryStat[];
  };
  graph_meta: {
    mode: string;
    history_days: number;
    has_leadlag: boolean;
    active_nodes: number;
    total_directed_edges: number;
    top_hub_ids: string[];
    communities: CommunityInfo[];
    global_edges: GlobalEdge[];
  };
  tdcc_meta?: TdccMeta;
  graph_drift?: GraphDriftMeta;
  backtest_series?: BacktestSeries;
  ohlcv_history?: Record<string, [string, number, number, number, number, number][]>;
  stocks: StockRecord[];
  graph_neighbors: Record<string, GraphNeighbor[]>;
  gnn_twins: Record<string, StructuralTwin[]>;
}
