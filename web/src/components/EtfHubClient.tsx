"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calculator, Search } from "lucide-react";
import { SlidingTabs } from "@/components/SlidingTabs";
import { ETF_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned } from "@/lib/snapshot-context";

export interface EtfRecord {
  id: string;
  market?: "TWSE" | "TPEx";
  name: string;
  full_name: string;
  category: string;
  fund_type: string;
  index_name: string;
  is_foreign: boolean;
  inception_date: string;
  listed_date: string;
  manager: string;
  custodian: string;
  units_m: number | null;
  aum_b: number | null;
  close: number;
  open: number;
  high: number;
  low: number;
  monthly_avg?: number | null;
  ma_bias_pct?: number | null;
  change: number;
  ret_1d: number;
  ret_60d: number | null;
  turnover_m: number;
  volume_lots: number;
  holders?: number | null;
  whale_400_pct?: number | null;
  retail_10_pct?: number | null;
  dca_rank?: number | null;
  dca_accounts?: number | null;
  upcoming_ex_div?: { date: string; cash: number } | null;
  div_12m: number | null;
  div_yield_est: number | null;
  recent_divs: Array<[string, number]>;
}

export interface EtfPayload {
  data_date: string;
  tdcc_date?: string;
  generated_at_taipei: string;
  source: string;
  total_count: number;
  twse_count?: number;
  tpex_count?: number;
  etfs: EtfRecord[];
  history_60d: Record<string, Array<[string, number]>>;
}

type EtfTab = "browse" | "compare" | "calc";
type CalcMode = "dca" | "dividend" | "lifecycle" | "goal";
type SortField = "aum_b" | "holders" | "turnover_m" | "ret_1d" | "dca_accounts";

function fmtHolders(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n <= 0) return "—";
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 萬`;
  return n.toLocaleString("zh-TW");
}

const CATEGORIES = ["全部", "市值型", "高股息", "主題型", "國際型", "債券型", "主動與槓反"] as const;
const COMPARE_COLORS = ["#1E3A8A", "#C8373B", "#0D9488"];

function signedColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return "var(--ink-muted)";
  return v > 0 ? "var(--pos-ink)" : "var(--neg-ink)";
}

/** 定期定額未來值：PMT × [((1 + r/12)^(12n) - 1) / (r/12)] */
function dcaFutureValue(monthly: number, annualRatePct: number, years: number): number {
  const n = Math.max(1, Math.round(years * 12));
  const r = annualRatePct / 100 / 12;
  if (Math.abs(r) < 1e-8) return monthly * n;
  return monthly * ((Math.pow(1 + r, n) - 1) / r);
}

/** 目標金額反推每月投入：FV × (r/12) / ((1 + r/12)^(12n) - 1) */
function goalMonthlyPayment(target: number, annualRatePct: number, years: number): number {
  const n = Math.max(1, Math.round(years * 12));
  const r = annualRatePct / 100 / 12;
  if (Math.abs(r) < 1e-8) return target / n;
  return (target * r) / (Math.pow(1 + r, n) - 1);
}

/** 年金現值反推退休後每月可提領金額 */
function retirementMonthlyDraw(principal: number, realRatePct: number, drawYears: number): number {
  const n = Math.max(1, Math.round(drawYears * 12));
  const r = realRatePct / 100 / 12;
  if (Math.abs(r) < 1e-8) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function EtfHubClient() {
  const [data, setData] = useState<EtfPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<EtfTab>("browse");

  // 瀏覽與排行狀態
  const [category, setCategory] = useState<string>("全部");
  const [keyword, setKeyword] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortField>("aum_b");
  const [selectedId, setSelectedId] = useState<string>("0050");

  // 3 檔比較狀態
  const [compareIds, setCompareIds] = useState<string[]>(["0050", "0056", "00878"]);
  const [compareAdd, setCompareAdd] = useState<string>("");

  // 四大試算器狀態
  const [calcMode, setCalcMode] = useState<CalcMode>("dca");
  // 1. 定期定額
  const [dcaMonthly, setDcaMonthly] = useState<number>(10000);
  const [dcaYears, setDcaYears] = useState<number>(10);
  const [dcaBaseRate, setDcaBaseRate] = useState<number>(8);
  // 2. 股息試算
  const [divDirMode, setDivDirMode] = useState<"byCapital" | "byTarget">("byCapital");
  const [divCapital, setDivCapital] = useState<number>(1000000);
  const [divTargetMonthly, setDivTargetMonthly] = useState<number>(20000);
  const [divYieldPct, setDivYieldPct] = useState<number>(6.0);
  // 3. 生命週期
  const [lifeStartAge, setLifeStartAge] = useState<number>(30);
  const [lifeRetireAge, setLifeRetireAge] = useState<number>(60);
  const [lifeDrawYears, setLifeDrawYears] = useState<number>(25);
  const [lifeMonthly, setLifeMonthly] = useState<number>(15000);
  const [lifeRate, setLifeRate] = useState<number>(7.0);
  const [lifeInflation, setLifeInflation] = useState<number>(2.0);
  // 4. 目標反推
  const [goalTarget, setGoalTarget] = useState<number>(5000000);
  const [goalYears, setGoalYears] = useState<number>(15);
  const [goalRate, setGoalRate] = useState<number>(7.5);

  useEffect(() => {
    let alive = true;
    fetch("/data/etf_data.json", { cache: "no-cache" })
      .then((res) => (res.ok ? (res.json() as Promise<EtfPayload>) : null))
      .then((res) => {
        if (!alive) return;
        setData(res);
        if (res?.etfs?.length) {
          const ids = new Set(res.etfs.map((e) => e.id));
          if (!ids.has("0050")) setSelectedId(res.etfs[0].id);
          const defaults = ["0050", "0056", "00878"].filter((x) => ids.has(x));
          if (defaults.length >= 2) {
            setCompareIds(defaults);
          } else {
            setCompareIds(res.etfs.slice(0, 3).map((e) => e.id));
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const etfMap = useMemo(() => {
    const m = new Map<string, EtfRecord>();
    data?.etfs.forEach((e) => m.set(e.id, e));
    return m;
  }, [data]);

  const filteredList = useMemo(() => {
    if (!data) return [];
    const kw = keyword.trim().toLowerCase();
    return data.etfs
      .filter((e) => {
        if (category !== "全部" && e.category !== category) return false;
        if (
          kw &&
          !e.id.toLowerCase().includes(kw) &&
          !e.name.toLowerCase().includes(kw) &&
          !e.index_name.toLowerCase().includes(kw)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b[sortBy] ?? -999999) - (a[sortBy] ?? -999999));
  }, [data, category, keyword, sortBy]);

  const selectedEtf = useMemo(() => {
    if (!data) return null;
    return etfMap.get(selectedId) ?? filteredList[0] ?? data.etfs[0] ?? null;
  }, [data, etfMap, selectedId, filteredList]);

  const selectedHistory = useMemo(() => {
    if (!data || !selectedEtf) return [];
    return data.history_60d[selectedEtf.id] ?? [];
  }, [data, selectedEtf]);

  // 3 檔比較折線資料（起始日歸零為 0%）
  const compareSeries = useMemo(() => {
    if (!data) return { dates: [] as string[], lines: [] as Array<{ etf: EtfRecord; pts: Array<number | null>; color: string }> };
    const picked = compareIds
      .map((id) => etfMap.get(id))
      .filter((e): e is EtfRecord => Boolean(e));
    const dateSet = new Set<string>();
    picked.forEach((e) => (data.history_60d[e.id] ?? []).forEach(([d]) => dateSet.add(d)));
    const dates = [...dateSet].sort();
    const lines = picked.map((etf, idx) => {
      const m = new Map((data.history_60d[etf.id] ?? []).map(([d, c]) => [d, c]));
      let base: number | null = null;
      const pts = dates.map((d) => {
        const c = m.get(d);
        if (c === undefined) return null;
        if (base === null) base = c;
        return base > 0 ? Number((((c - base) / base) * 100).toFixed(2)) : 0;
      });
      return { etf, pts, color: COMPARE_COLORS[idx % COMPARE_COLORS.length] };
    });
    return { dates, lines };
  }, [data, compareIds, etfMap]);

  // 試算器計算結果
  const dcaCalc = useMemo(() => {
    const invested = dcaMonthly * 12 * dcaYears;
    const base = dcaFutureValue(dcaMonthly, dcaBaseRate, dcaYears);
    const steady = dcaFutureValue(dcaMonthly, Math.max(0, dcaBaseRate - 2), dcaYears);
    const conservative = dcaFutureValue(dcaMonthly, Math.max(0, dcaBaseRate - 5), dcaYears);
    const yearly = Array.from({ length: dcaYears + 1 }, (_, yr) => ({
      yr,
      inv: dcaMonthly * 12 * yr,
      base: yr === 0 ? 0 : dcaFutureValue(dcaMonthly, dcaBaseRate, yr),
      steady: yr === 0 ? 0 : dcaFutureValue(dcaMonthly, Math.max(0, dcaBaseRate - 2), yr),
      low: yr === 0 ? 0 : dcaFutureValue(dcaMonthly, Math.max(0, dcaBaseRate - 5), yr),
    }));
    return { invested, base, steady, conservative, yearly };
  }, [dcaMonthly, dcaYears, dcaBaseRate]);

  const lifeCalc = useMemo(() => {
    const accumYears = Math.max(1, lifeRetireAge - lifeStartAge);
    const realRate = lifeRate - lifeInflation;
    const nominalEnd = dcaFutureValue(lifeMonthly, lifeRate, accumYears);
    const realEnd = dcaFutureValue(lifeMonthly, realRate, accumYears);
    const monthlyNominalDraw = retirementMonthlyDraw(nominalEnd, Math.max(0, lifeRate - 2), lifeDrawYears);
    const monthlyRealDraw = retirementMonthlyDraw(realEnd, Math.max(0, realRate - 1), lifeDrawYears);
    return {
      accumYears,
      invested: lifeMonthly * 12 * accumYears,
      nominalEnd,
      realEnd,
      monthlyNominalDraw,
      monthlyRealDraw,
    };
  }, [lifeStartAge, lifeRetireAge, lifeDrawYears, lifeMonthly, lifeRate, lifeInflation]);

  const goalMonthly = useMemo(
    () => goalMonthlyPayment(goalTarget, goalRate, goalYears),
    [goalTarget, goalRate, goalYears],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
        <section className="panel space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
              {ETF_COPY.pageTitle}
            </h1>
            <span className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
              載入全市場 ETF 盤後資料中...
            </span>
          </div>
          <div className="h-8 w-64 animate-pulse rounded-[4px]" style={{ backgroundColor: "var(--bg-hover)" }} />
        </section>
        <section className="panel space-y-2.5 p-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-9 animate-pulse rounded-[4px]"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
          ))}
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      {/* 頁首與主分頁 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
              {ETF_COPY.pageTitle}
            </h1>
            {data && (
              <span className="font-mono text-xs tabular-nums" style={{ color: "var(--ink-muted)" }}>
                共 {data.total_count} 檔（上市 {data.twse_count} · 上櫃 {data.tpex_count}）
              </span>
            )}
          </div>
          {data && (
            <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              基準日 {data.data_date}
            </span>
          )}
        </div>

        <div className="mt-3">
          <SlidingTabs<EtfTab>
            items={[
              { id: "browse", label: ETF_COPY.tabs.browse },
              { id: "compare", label: ETF_COPY.tabs.compare },
              { id: "calc", label: ETF_COPY.tabs.calc },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
      </section>

      {/* === 分頁 1：ETF 分類與排行 + 右側詳情面板 === */}
      {tab === "browse" && data && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          <div className="panel min-w-0 overflow-hidden lg:col-span-8">
            {/* 分類與搜尋工具列 */}
            <div
              className="hairline-b space-y-2.5 px-4 py-3"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => {
                    const active = category === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className="cursor-pointer whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: active ? "var(--ink-primary)" : "var(--bg-panel)",
                          color: active ? "var(--bg-panel)" : "var(--ink-secondary)",
                          border: `1px solid ${active ? "var(--ink-primary)" : "var(--border-line)"}`,
                        }}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-auto">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5"
                    style={{ color: "var(--ink-muted)" }}
                  />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜代號、名稱或指數..."
                    className="h-7 w-full rounded-[4px] pl-7 pr-2.5 text-xs outline-none sm:w-52"
                    style={{
                      backgroundColor: "var(--bg-panel)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span style={{ color: "var(--ink-muted)" }}>{ETF_COPY.sortLabel}</span>
                  {(
                    [
                      { k: "aum_b", t: "估算規模" },
                      { k: "holders", t: "受益人數" },
                      { k: "turnover_m", t: "當日成交額" },
                      { k: "ret_1d", t: "當日漲幅" },
                      { k: "dca_accounts", t: "定期定額" },
                    ] as Array<{ k: SortField; t: string }>
                  ).map((s) => (
                    <button
                      key={s.k}
                      type="button"
                      onClick={() => setSortBy(s.k)}
                      className="cursor-pointer rounded-[3px] px-2 py-0.5 font-medium"
                      style={{
                        backgroundColor: sortBy === s.k ? "var(--accent-soft)" : "transparent",
                        color: sortBy === s.k ? "var(--accent-ink)" : "var(--ink-secondary)",
                        border: `1px solid ${sortBy === s.k ? "var(--accent)" : "var(--border-line)"}`,
                      }}
                    >
                      {s.t}
                    </button>
                  ))}
                </div>
                <span className="font-mono" style={{ color: "var(--ink-muted)" }}>
                  符合 {filteredList.length} 檔
                </span>
              </div>
            </div>

            <div className="max-h-[560px] overflow-y-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead
                  className="hairline-b sticky top-0 z-10 text-[11px]"
                  style={{ backgroundColor: "var(--bg-panel)", color: "var(--ink-muted)" }}
                >
                  <tr>
                    <th className="px-3.5 py-2 font-medium">ETF 代號 / 名稱</th>
                    <th className="hidden px-2 py-2 font-medium sm:table-cell">分類</th>
                    <th className="px-2 py-2 text-right font-medium">收盤 / 漲跌</th>
                    <th className="px-2 py-2 text-right font-medium">估算規模</th>
                    <th className="hidden px-2 py-2 text-right font-medium md:table-cell">受益人數</th>
                    <th className="hidden px-3.5 py-2 text-right font-medium md:table-cell">成交額(M)</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                  {filteredList.slice(0, 150).map((e) => {
                    const active = selectedEtf?.id === e.id;
                    return (
                      <tr
                        key={e.id}
                        onClick={() => setSelectedId(e.id)}
                        className="living-row h-10 cursor-pointer"
                        style={{
                          borderColor: "var(--border-line)",
                          backgroundColor: active ? "var(--accent-soft)" : undefined,
                          boxShadow: active ? "inset 2px 0 0 var(--accent)" : undefined,
                        }}
                      >
                        <td className="px-3.5">
                          <Link
                            href={`/etf/${e.id}/`}
                            onClick={(ev) => ev.stopPropagation()}
                            className="hover:underline"
                          >
                            <span className="font-mono font-bold" style={{ color: "var(--ink-primary)" }}>
                              {e.id}
                            </span>{" "}
                            <span style={{ color: "var(--ink-secondary)" }}>{e.name}</span>
                          </Link>
                        </td>
                        <td className="hidden px-2 text-[11px] sm:table-cell" style={{ color: "var(--ink-muted)" }}>
                          {e.category}
                        </td>
                        <td className="num-cell px-2 font-mono">
                          <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                            {fmtNum(e.close)}
                          </span>{" "}
                          <span className="text-[11px]" style={{ color: signedColor(e.ret_1d) }}>
                            {fmtSigned(e.ret_1d, 2, "%")}
                          </span>
                        </td>
                        <td className="num-cell px-2 font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {e.aum_b !== null ? `${e.aum_b.toFixed(1)} 億` : "—"}
                        </td>
                        <td
                          className="num-cell hidden px-2 font-mono md:table-cell"
                          style={{ color: "var(--ink-secondary)" }}
                          title={e.holders ? `集保精確受益人數：${e.holders.toLocaleString("zh-TW")} 人` : undefined}
                        >
                          {fmtHolders(e.holders)}
                        </td>
                        <td className="num-cell hidden px-3.5 font-mono md:table-cell" style={{ color: "var(--ink-secondary)" }}>
                          {fmtNum(e.turnover_m, 1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 右側 ETF 詳情面板 */}
          <aside className="panel flex min-w-0 flex-col justify-between p-4 lg:col-span-4">
            {selectedEtf ? (
              <div className="space-y-4">
                <div className="hairline-b pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-lg font-bold" style={{ color: "var(--ink-primary)" }}>
                          {selectedEtf.id}
                        </span>
                        <span className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                          {selectedEtf.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {selectedEtf.full_name}
                      </p>
                    </div>
                    <span
                      className="shrink-0 rounded-[3px] px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        border: "1px solid var(--border-line)",
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--accent-ink)",
                      }}
                    >
                      {selectedEtf.category}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-2.5 font-mono tabular-nums">
                    <span className="text-2xl font-bold" style={{ color: "var(--ink-primary)" }}>
                      {fmtNum(selectedEtf.close)}
                    </span>
                    <span className="text-sm font-semibold" style={{ color: signedColor(selectedEtf.ret_1d) }}>
                      {selectedEtf.change > 0 ? "+" : ""}
                      {selectedEtf.change.toFixed(2)} ({fmtSigned(selectedEtf.ret_1d, 2, "%")})
                    </span>
                  </div>
                </div>

                {/* 近 60 日走勢迷你折線圖 */}
                {selectedHistory.length >= 2 && (
                  <div
                    className="rounded-[4px] p-3"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  >
                    <div className="mb-1 flex justify-between text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      <span>近 {selectedHistory.length} 交易日收盤走勢</span>
                      <span className="font-mono font-semibold" style={{ color: signedColor(selectedEtf.ret_60d) }}>
                        區間 {fmtSigned(selectedEtf.ret_60d, 2, "%")}
                      </span>
                    </div>
                    {(() => {
                      const vals = selectedHistory.map((p) => p[1]);
                      const minV = Math.min(...vals);
                      const maxV = Math.max(...vals);
                      const span = Math.max(0.01, maxV - minV);
                      const pts = vals
                        .map((v, i) => {
                          const x = (i / Math.max(1, vals.length - 1)) * 300;
                          const y = 78 - ((v - minV) / span) * 66;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ");
                      return (
                        <svg viewBox="0 0 300 84" className="h-20 w-full">
                          <polyline
                            fill="none"
                            stroke="var(--accent)"
                            strokeWidth="1.8"
                            points={pts}
                          />
                        </svg>
                      );
                    })()}
                  </div>
                )}

                {/* 官方基本規格表 */}
                <dl className="divide-y text-xs" style={{ borderColor: "var(--border-line)" }}>
                  {[
                    ["市場別", selectedEtf.market === "TPEx" ? "上櫃 TPEx" : "上市 TWSE"],
                    ["追蹤指數", selectedEtf.index_name || "主動式或未設特定指數"],
                    ["估算基金規模", selectedEtf.aum_b !== null ? `${selectedEtf.aum_b.toFixed(1)} 億元` : "—"],
                    [
                      "集保受益人數",
                      selectedEtf.holders
                        ? `${selectedEtf.holders.toLocaleString("zh-TW")} 人`
                        : "—",
                    ],
                    [
                      "大戶 / 散戶占比",
                      selectedEtf.whale_400_pct !== null && selectedEtf.whale_400_pct !== undefined
                        ? `400張+ ${selectedEtf.whale_400_pct.toFixed(1)}% · 10張↓ ${(selectedEtf.retail_10_pct ?? 0).toFixed(1)}%`
                        : "—",
                    ],
                    [
                      "定期定額交易戶數",
                      selectedEtf.dca_accounts
                        ? `${selectedEtf.dca_accounts.toLocaleString("zh-TW")} 戶 · 全市場第 ${selectedEtf.dca_rank} 名`
                        : "未列證交所月報前 20 名",
                    ],
                    [
                      "官方月均價",
                      selectedEtf.monthly_avg
                        ? `${selectedEtf.monthly_avg.toFixed(2)}（乖離 ${fmtSigned(selectedEtf.ma_bias_pct, 2, "%")}）`
                        : "—",
                    ],
                    [
                      "最近除息預告",
                      selectedEtf.upcoming_ex_div
                        ? `${selectedEtf.upcoming_ex_div.date} · 每股 ${selectedEtf.upcoming_ex_div.cash.toFixed(3)} 元`
                        : "近期無除息預告公告",
                    ],
                    ["成立 / 上市日期", `${selectedEtf.inception_date || "—"} / ${selectedEtf.listed_date || "—"}`],
                    ["基金經理人", selectedEtf.manager || "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 py-2" style={{ borderColor: "var(--border-line)" }}>
                      <dt className="shrink-0" style={{ color: "var(--ink-muted)" }}>{k}</dt>
                      <dd className="text-right font-medium tabular-nums" style={{ color: "var(--ink-primary)" }}>{v}</dd>
                    </div>
                  ))}
                </dl>

                {/* 近期配息紀錄 */}
                {selectedEtf.recent_divs.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      近期除息紀錄
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                      {[...selectedEtf.recent_divs].reverse().map(([d, amt]) => (
                        <span
                          key={d}
                          className="rounded-[3px] px-2 py-0.5"
                          style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-line)" }}
                        >
                          {d} · {amt.toFixed(2)}元
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/etf/${selectedEtf.id}/`}
                    className="btn-tactile inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[4px] px-3 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--ink-primary)",
                      color: "var(--bg-panel)",
                    }}
                  >
                    完整專頁
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (!compareIds.includes(selectedEtf.id)) {
                        setCompareIds((prev) => [...prev.slice(0, 2), selectedEtf.id]);
                      }
                      setTab("compare");
                    }}
                    className="btn-outline-tactile flex-1 cursor-pointer rounded-[4px] py-1.5 text-center text-xs font-medium"
                    style={{ border: "1px solid var(--border-strong)", color: "var(--ink-primary)" }}
                  >
                    加入三檔對比
                  </button>
                  <a
                    href={`https://mops.twse.com.tw/mops/web/t05st01?co_id=${encodeURIComponent(selectedEtf.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-[4px] px-3 py-1.5 text-xs font-medium"
                    style={{ border: "1px solid var(--border-line)", color: "var(--accent-ink)" }}
                  >
                    <span>公開資訊</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      )}

      {/* === 分頁 2：最多 3 檔 ETF 報酬率對比 === */}
      {tab === "compare" && data && (
        <section className="panel space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {compareIds.map((id, idx) => {
                const e = etfMap.get(id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      border: `1px solid ${COMPARE_COLORS[idx % COMPARE_COLORS.length]}`,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                    />
                    <span className="font-mono font-bold">{id}</span>
                    <span>{e?.name ?? ""}</span>
                    {compareIds.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCompareIds((prev) => prev.filter((x) => x !== id))}
                        className="ml-1 cursor-pointer text-[11px] opacity-60 hover:opacity-100"
                      >
                        ×
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            {compareIds.length < 3 && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={compareAdd}
                  onChange={(e) => setCompareAdd(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const code = compareAdd.trim().toUpperCase();
                      if (etfMap.has(code) && !compareIds.includes(code)) {
                        setCompareIds((prev) => [...prev, code].slice(0, 3));
                        setCompareAdd("");
                      }
                    }
                  }}
                  placeholder="輸入 ETF 代號加入，如 00919"
                  className="h-8 w-48 rounded-[4px] px-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    border: "1px solid var(--border-line)",
                    color: "var(--ink-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const code = compareAdd.trim().toUpperCase();
                    if (etfMap.has(code) && !compareIds.includes(code)) {
                      setCompareIds((prev) => [...prev, code].slice(0, 3));
                      setCompareAdd("");
                    }
                  }}
                  className="h-8 cursor-pointer rounded-[4px] px-3 text-xs font-semibold"
                  style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
                >
                  加入對比
                </button>
              </div>
            )}
          </div>

          {/* 歸零百分比對比折線圖 */}
          <div
            className="rounded-[4px] p-4"
            style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
          >
            <div className="mb-2 flex justify-between text-xs">
              <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                近 60 交易日累積價格變動對比（起始日歸零為 0%）
              </span>
              <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
                不含配息再投入，僅呈歷史收盤價變化
              </span>
            </div>
            {compareSeries.dates.length < 2 ? (
              <div className="py-12 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
                所選標的尚無 60 日歷史序列可供繪圖（建議挑選前 60 大熱門 ETF 如 0050、0056、00878、00919）。
              </div>
            ) : (
              (() => {
                const allVals = compareSeries.lines.flatMap((l) => l.pts.filter((x): x is number => x !== null));
                const minV = Math.min(0, ...allVals) - 1;
                const maxV = Math.max(0, ...allVals) + 1;
                const span = Math.max(1, maxV - minV);
                const W = 820;
                const H = 240;
                const toY = (v: number) => 20 + ((maxV - v) / span) * (H - 42);
                const zeroY = toY(0);
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="h-[220px] w-full">
                    <line x1="40" y1={zeroY} x2={W - 16} y2={zeroY} stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="3 3" />
                    <text x="34" y={zeroY + 3} textAnchor="end" fontSize="10" fontFamily="monospace" fill="var(--ink-muted)">
                      0%
                    </text>
                    <text x="34" y="24" textAnchor="end" fontSize="10" fontFamily="monospace" fill="var(--ink-muted)">
                      {maxV.toFixed(0)}%
                    </text>
                    <text x="34" y={H - 18} textAnchor="end" fontSize="10" fontFamily="monospace" fill="var(--ink-muted)">
                      {minV.toFixed(0)}%
                    </text>
                    {compareSeries.lines.map((line) => {
                      const dStr = line.pts
                        .map((v, i) => {
                          if (v === null) return null;
                          const x = 44 + (i / Math.max(1, compareSeries.dates.length - 1)) * (W - 64);
                          return `${x.toFixed(1)},${toY(v).toFixed(1)}`;
                        })
                        .filter(Boolean)
                        .join(" ");
                      if (!dStr) return null;
                      return (
                        <polyline
                          key={line.etf.id}
                          fill="none"
                          stroke={line.color}
                          strokeWidth="2.2"
                          points={dStr}
                        />
                      );
                    })}
                  </svg>
                );
              })()
            )}
          </div>

          {/* 並排規格對照表 */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                <tr>
                  <th className="py-2 font-medium">對比項目</th>
                  {compareSeries.lines.map((l) => (
                    <th key={l.etf.id} className="px-3 py-2 text-right font-mono font-bold" style={{ color: l.color }}>
                      {l.etf.id} {l.etf.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                {[
                  ["分類", (e: EtfRecord) => e.category],
                  ["收盤價", (e: EtfRecord) => fmtNum(e.close)],
                  ["估算規模", (e: EtfRecord) => (e.aum_b !== null ? `${e.aum_b.toFixed(1)} 億` : "—")],
                  ["近 60 日價格變動", (e: EtfRecord) => (e.ret_60d !== null ? fmtSigned(e.ret_60d, 2, "%") : "—")],
                  ["近 12 個月估殖利率", (e: EtfRecord) => (e.div_yield_est !== null ? `${e.div_yield_est.toFixed(2)}%` : "—")],
                  ["追蹤指數", (e: EtfRecord) => e.index_name || "—"],
                  ["保管機構", (e: EtfRecord) => e.custodian || "—"],
                ].map(([label, fn]) => (
                  <tr key={label as string} className="h-9" style={{ borderColor: "var(--border-line)" }}>
                    <td style={{ color: "var(--ink-muted)" }}>{label as string}</td>
                    {compareSeries.lines.map((l) => (
                      <td key={l.etf.id} className="px-3 text-right font-mono font-medium" style={{ color: "var(--ink-primary)" }}>
                        {(fn as (e: EtfRecord) => string)(l.etf)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* === 分頁 3：純前端存股試算器四件套 === */}
      {tab === "calc" && (
        <section className="panel space-y-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { k: "dca", t: "定期定額三情境" },
                  { k: "dividend", t: "股息月領試算" },
                  { k: "lifecycle", t: "退休生命週期" },
                  { k: "goal", t: "目標金額反推" },
                ] as Array<{ k: CalcMode; t: string }>
              ).map((c) => (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => setCalcMode(c.k)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: calcMode === c.k ? "var(--ink-primary)" : "var(--bg-canvas)",
                    color: calcMode === c.k ? "var(--bg-panel)" : "var(--ink-secondary)",
                    border: `1px solid ${calcMode === c.k ? "var(--ink-primary)" : "var(--border-line)"}`,
                  }}
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>{c.t}</span>
                </button>
              ))}
            </div>
            <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              所有公式完全公開 · 純前端數學推估
            </span>
          </div>

          {/* 1. 定期定額三情境 */}
          {calcMode === "dca" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-4">
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>每月投入金額（元）</span>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={dcaMonthly}
                    onChange={(e) => setDcaMonthly(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>持續投入年數（年）</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={dcaYears}
                    onChange={(e) => setDcaYears(Math.max(1, Math.min(50, Number(e.target.value))))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>基準假設年化報酬率（%）</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={dcaBaseRate}
                    onChange={(e) => setDcaBaseRate(Math.max(0, Math.min(25, Number(e.target.value))))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <p className="text-[11px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                  公式：未來值 = 每月投入 × [((1 + r/12)^(12n) − 1) ÷ (r/12)]，未扣除手續費與稅負。穩定情境為基準減 2%，較差情境為基準減 5%。
                </p>
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div
                  className="grid grid-cols-2 gap-px sm:grid-cols-4"
                  style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
                >
                  {[
                    { label: "累積投入本金", val: dcaCalc.invested, col: "var(--ink-secondary)" },
                    { label: `基準 (${dcaBaseRate}%)`, val: dcaCalc.base, col: "var(--accent-ink)" },
                    { label: `穩定 (${Math.max(0, dcaBaseRate - 2)}%)`, val: dcaCalc.steady, col: "var(--ink-primary)" },
                    { label: `較差 (${Math.max(0, dcaBaseRate - 5)}%)`, val: dcaCalc.conservative, col: "var(--ink-muted)" },
                  ].map((k) => (
                    <div key={k.label} className="p-3" style={{ backgroundColor: "var(--bg-panel)" }}>
                      <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>{k.label}</div>
                      <div className="mt-1 font-mono text-sm font-bold tabular-nums" style={{ color: k.col }}>
                        {Math.round(k.val).toLocaleString("en-US")} 元
                      </div>
                    </div>
                  ))}
                </div>

                {/* 三情境複利曲線 */}
                <div
                  className="rounded-[4px] p-3"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  {(() => {
                    const maxV = Math.max(1, dcaCalc.base);
                    const W = 640;
                    const H = 180;
                    const pts = (key: "base" | "steady" | "low" | "inv") =>
                      dcaCalc.yearly
                        .map((p, i) => {
                          const x = 16 + (i / Math.max(1, dcaCalc.yearly.length - 1)) * (W - 32);
                          const y = H - 16 - (p[key] / maxV) * (H - 32);
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ");
                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full">
                        <polyline fill="none" stroke="var(--border-strong)" strokeWidth="1.4" strokeDasharray="4 3" points={pts("inv")} />
                        <polyline fill="none" stroke="var(--ink-muted)" strokeWidth="1.6" points={pts("low")} />
                        <polyline fill="none" stroke="var(--ink-primary)" strokeWidth="1.8" points={pts("steady")} />
                        <polyline fill="none" stroke="var(--accent)" strokeWidth="2.4" points={pts("base")} />
                      </svg>
                    );
                  })()}
                  <div className="mt-1 flex flex-wrap gap-4 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    <span style={{ color: "var(--accent-ink)" }}>— 基準情境</span>
                    <span style={{ color: "var(--ink-primary)" }}>— 穩定情境</span>
                    <span>— 較差情境</span>
                    <span>┄ 投入本金</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. 股息月領試算 */}
          {calcMode === "dividend" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="flex gap-2">
                  {(
                    [
                      { k: "byCapital", t: "輸入本金算月領息" },
                      { k: "byTarget", t: "輸入月領目標算本金" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.k}
                      type="button"
                      onClick={() => setDivDirMode(m.k)}
                      className="flex-1 cursor-pointer rounded-[4px] py-1.5 text-xs font-medium"
                      style={{
                        backgroundColor: divDirMode === m.k ? "var(--accent-soft)" : "var(--bg-canvas)",
                        color: divDirMode === m.k ? "var(--accent-ink)" : "var(--ink-secondary)",
                        border: `1px solid ${divDirMode === m.k ? "var(--accent)" : "var(--border-line)"}`,
                      }}
                    >
                      {m.t}
                    </button>
                  ))}
                </div>

                {divDirMode === "byCapital" ? (
                  <label className="block text-xs">
                    <span style={{ color: "var(--ink-muted)" }}>投入資金（元）</span>
                    <input
                      type="number"
                      step={50000}
                      value={divCapital}
                      onChange={(e) => setDivCapital(Math.max(0, Number(e.target.value)))}
                      className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                      style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                    />
                  </label>
                ) : (
                  <label className="block text-xs">
                    <span style={{ color: "var(--ink-muted)" }}>目標平均每月領息（元）</span>
                    <input
                      type="number"
                      step={1000}
                      value={divTargetMonthly}
                      onChange={(e) => setDivTargetMonthly(Math.max(0, Number(e.target.value)))}
                      className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                      style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                    />
                  </label>
                )}

                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>假設年化配息率（%）</span>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.1}
                    value={divYieldPct}
                    onChange={(e) => setDivYieldPct(Math.max(0.1, Number(e.target.value)))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  公式：平均月領息 = 投入資金 × 年化配息率 ÷ 12。過去配息紀錄不代表未來配息水準。
                </p>
              </div>

              <div className="flex flex-col justify-center lg:col-span-7">
                <div
                  className="grid grid-cols-1 gap-px sm:grid-cols-2"
                  style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
                >
                  {divDirMode === "byCapital" ? (
                    <>
                      <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>推估平均每月領息</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--accent-ink)" }}>
                          {Math.round((divCapital * (divYieldPct / 100)) / 12).toLocaleString("en-US")} 元
                        </div>
                      </div>
                      <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>推估每年總配息</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                          {Math.round(divCapital * (divYieldPct / 100)).toLocaleString("en-US")} 元
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>達成目標所需本金</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--accent-ink)" }}>
                          {Math.round((divTargetMonthly * 12) / (divYieldPct / 100)).toLocaleString("en-US")} 元
                        </div>
                      </div>
                      <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>年度目標總配息</div>
                        <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                          {Math.round(divTargetMonthly * 12).toLocaleString("en-US")} 元
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. 退休生命週期 */}
          {calcMode === "lifecycle" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                {[
                  { label: "開始年齡", val: lifeStartAge, set: setLifeStartAge },
                  { label: "預計退休年齡", val: lifeRetireAge, set: setLifeRetireAge },
                  { label: "退休後提領年數", val: lifeDrawYears, set: setLifeDrawYears },
                  { label: "每月投入金額", val: lifeMonthly, set: setLifeMonthly },
                  { label: "假設年化報酬 %", val: lifeRate, set: setLifeRate },
                  { label: "假設年通膨率 %", val: lifeInflation, set: setLifeInflation },
                ].map((f) => (
                  <label key={f.label} className="block text-xs">
                    <span style={{ color: "var(--ink-muted)" }}>{f.label}</span>
                    <input
                      type="number"
                      step="any"
                      value={f.val}
                      onChange={(e) => f.set(Number(e.target.value))}
                      className="mt-1 h-9 w-full rounded-[4px] px-2.5 font-mono text-sm outline-none"
                      style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-col justify-center space-y-3 lg:col-span-7">
                <div
                  className="grid grid-cols-2 gap-px"
                  style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
                >
                  <div className="p-4" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      累積 {lifeCalc.accumYears} 年名目終值
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                      {Math.round(lifeCalc.nominalEnd).toLocaleString("en-US")} 元
                    </div>
                  </div>
                  <div className="p-4" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      扣除通膨後實質購買力
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: "var(--accent-ink)" }}>
                      {Math.round(lifeCalc.realEnd).toLocaleString("en-US")} 元
                    </div>
                  </div>
                  <div className="p-4" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      退休後每月可提領名目金額
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                      {Math.round(lifeCalc.monthlyNominalDraw).toLocaleString("en-US")} 元 / 月
                    </div>
                  </div>
                  <div className="p-4" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      退休後每月實質購買力
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: "var(--accent-ink)" }}>
                      {Math.round(lifeCalc.monthlyRealDraw).toLocaleString("en-US")} 元 / 月
                    </div>
                  </div>
                </div>
                <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  累積期採定期定額複利公式，提領期以年金現值公式反推每月可領金額；所有報酬率與通膨假設皆由使用者自訂。
                </p>
              </div>
            </div>
          )}

          {/* 4. 目標金額反推 */}
          {calcMode === "goal" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>目標資產總額（元）</span>
                  <input
                    type="number"
                    step={100000}
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>預計達成年數（年）</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={goalYears}
                    onChange={(e) => setGoalYears(Math.max(1, Math.min(50, Number(e.target.value))))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
                <label className="block text-xs">
                  <span style={{ color: "var(--ink-muted)" }}>假設年化報酬率（%）</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={goalRate}
                    onChange={(e) => setGoalRate(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-9 w-full rounded-[4px] px-3 font-mono text-sm outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                  />
                </label>
              </div>
              <div className="flex flex-col justify-center lg:col-span-7">
                <div
                  className="grid grid-cols-1 gap-px sm:grid-cols-2"
                  style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
                >
                  <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>反推每月需投入金額</div>
                    <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--accent-ink)" }}>
                      {Math.round(goalMonthly).toLocaleString("en-US")} 元 / 月
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>期間累積投入總本金</div>
                    <div className="mt-2 font-mono text-2xl font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                      {Math.round(goalMonthly * 12 * goalYears).toLocaleString("en-US")} 元
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
