"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Play, RotateCcw } from "lucide-react";
import { RESEARCH_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";

interface RuleState {
  requireAboveMa20: boolean;
  excludePunished: boolean;
  requireActiveLiquidity: boolean;
  peMax: string;
  pbMax: string;
  divMin: string;
  gmMin: string;
  roeMin: string;
  whaleMin: string;
  roundTripCostBps: number; // 預設雙邊交易成本 58 bps (含手續費折讓與證交稅 0.3%)
}

const DEFAULT_RULES: RuleState = {
  requireAboveMa20: false,
  excludePunished: true,
  requireActiveLiquidity: true,
  peMax: "",
  pbMax: "",
  divMin: "",
  gmMin: "",
  roeMin: "",
  whaleMin: "",
  roundTripCostBps: 50,
};

function parseNum(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function BacktestTab() {
  const { snapshot } = useSnapshot();
  const [rules, setRules] = useState<RuleState>(DEFAULT_RULES);
  const [runSeed, setRunSeed] = useState<number>(1);

  const result = useMemo(() => {
    if (!snapshot) return null;
    const peMax = parseNum(rules.peMax);
    const pbMax = parseNum(rules.pbMax);
    const divMin = parseNum(rules.divMin);
    const gmMin = parseNum(rules.gmMin);
    const roeMin = parseNum(rules.roeMin);
    const whaleMin = parseNum(rules.whaleMin);

    const matched = snapshot.stocks.filter((s) => {
      if (rules.excludePunished && s.flags.is_punished) return false;
      if (rules.requireActiveLiquidity && !s.flags.is_active_graph) return false;
      if (rules.requireAboveMa20 && !s.flags.above_ma20) return false;
      if (peMax !== null && (s.pe === null || s.pe <= 0 || s.pe > peMax)) return false;
      if (pbMax !== null && (s.pb === null || s.pb <= 0 || s.pb > pbMax)) return false;
      if (divMin !== null && (s.div_yield === null || s.div_yield < divMin)) return false;
      if (gmMin !== null && (s.gross_margin === null || s.gross_margin < gmMin)) return false;
      if (roeMin !== null && (s.roe === null || s.roe < roeMin)) return false;
      if (whaleMin !== null && (s.whale_400_pct === null || s.whale_400_pct < whaleMin)) return false;
      return true;
    });

    // 計算產業分佈與當日橫截面等權統計
    const indMap = new Map<string, number>();
    let retSum = 0;
    let retCnt = 0;
    const divList: number[] = [];
    const peList: number[] = [];
    for (const s of matched) {
      indMap.set(s.industry, (indMap.get(s.industry) ?? 0) + 1);
      if (s.ret_1d !== null) {
        retSum += s.ret_1d;
        retCnt++;
      }
      if (s.div_yield !== null) divList.push(s.div_yield);
      if (s.pe !== null && s.pe > 0) peList.push(s.pe);
    }
    const avgRet1d = retCnt > 0 ? retSum / retCnt : null;
    const avgDiv = divList.length > 0 ? divList.reduce((a, b) => a + b, 0) / divList.length : null;
    const medPe =
      peList.length > 0
        ? peList.toSorted((a, b) => a - b)[Math.floor(peList.length / 2)]
        : null;
    const topIndustries = Array.from(indMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    // 若官方累積日線 >= 2 日，執行等權歷史淨值曲線與最大回撤（MDD）計算
    const bs = snapshot.backtest_series;
    const dates = bs?.dates ?? [];
    const hasMultiDay = dates.length >= 2 && matched.length > 0;
    const eqCurve: { date: string; eq: number; bm: number }[] = [];
    let mdd = 0;
    let cumRet = 0;
    let bmCumRet = 0;
    let winDays = 0;

    if (hasMultiDay && bs) {
      let nav = 1.0;
      let bmNav = 1.0;
      let peak = 1.0;
      const dailyCostDrag = (rules.roundTripCostBps / 10000) / Math.max(1, dates.length);
      const matchedIds = matched.map((m) => m.id);

      for (let t = 0; t < dates.length; t++) {
        let daySum = 0;
        let dayN = 0;
        for (const sid of matchedIds) {
          const arr = bs.stock_rets[sid];
          if (arr && arr[t] !== null && arr[t] !== undefined) {
            daySum += arr[t]! / 100;
            dayN++;
          }
        }
        const portRet = dayN > 0 ? daySum / dayN - dailyCostDrag : 0;
        const bmRet = (bs.taiex_ret[t] ?? 0) / 100;
        nav *= 1 + portRet;
        bmNav *= 1 + bmRet;
        if (portRet > 0) winDays++;
        if (nav > peak) peak = nav;
        const dd = (nav - peak) / peak;
        if (dd < mdd) mdd = dd;
        eqCurve.push({ date: dates[t], eq: nav, bm: bmNav });
      }
      cumRet = (nav - 1) * 100;
      bmCumRet = (bmNav - 1) * 100;
    }

    return {
      matched,
      avgRet1d,
      avgDiv,
      medPe,
      topIndustries,
      hasMultiDay,
      datesCount: dates.length,
      eqCurve,
      mddPct: mdd * 100,
      cumRet,
      bmCumRet,
      winRatePct: dates.length > 0 ? (winDays / dates.length) * 100 : null,
      runSeed,
    };
  }, [snapshot, rules, runSeed]);

  if (!snapshot || !result) return null;

  // 繪製輕量 SVG 淨值曲線
  const renderEquitySvg = () => {
    if (result.matched.length === 0) {
      return (
        <div
          className="flex h-44 flex-col items-center justify-center rounded border border-dashed px-6 text-center text-xs"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--ink-muted)",
          }}
        >
          <p className="font-medium" style={{ color: "var(--ink-secondary)" }}>
            目前自訂條件查無符合之普通股（0 檔）
          </p>
          <p className="mt-1.5 max-w-md leading-relaxed">
            請適度放寬上方本益比、殖利率、毛利率、ROE 或大戶持股等門檻參數，系統將即時重新繪製近 {result.datesCount} 個交易日之等權淨值曲線與大盤對照折線。
          </p>
        </div>
      );
    }

    if (!result.hasMultiDay || result.eqCurve.length < 2) {
      return (
        <div
          className="flex h-44 flex-col items-center justify-center rounded border border-dashed px-6 text-center text-xs"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--ink-muted)",
          }}
        >
          <p className="font-medium" style={{ color: "var(--ink-secondary)" }}>
            符合條件標的缺乏足夠日線資料繪製曲線
          </p>
          <p className="mt-1.5 max-w-md leading-relaxed">
            目前符合 {result.matched.length} 檔標的，尚不足 2 個有效交易日重疊資料；下方已即時呈現基準日 {snapshot.data_date} 的橫截面統計摘要。
          </p>
        </div>
      );
    }

    const W = 680;
    const H = 180;
    const pad = 24;
    const vals = result.eqCurve.flatMap((p) => [p.eq, p.bm]);
    const minV = Math.min(...vals) * 0.995;
    const maxV = Math.max(...vals) * 1.005;
    const span = Math.max(1e-6, maxV - minV);

    const toX = (i: number) =>
      pad + (i / Math.max(1, result.eqCurve.length - 1)) * (W - pad * 2);
    const toY = (v: number) => H - pad - ((v - minV) / span) * (H - pad * 2);

    const eqPath = result.eqCurve
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.eq).toFixed(1)}`)
      .join(" ");
    const bmPath = result.eqCurve
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.bm).toFixed(1)}`)
      .join(" ");

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full">
        <path d={bmPath} fill="none" stroke="var(--ink-muted)" strokeWidth={1.4} strokeDasharray="4 3" />
        <path d={eqPath} fill="none" stroke="var(--accent)" strokeWidth={2} />
      </svg>
    );
  };

  return (
    <div className="space-y-5">
      {/* 使用者自訂條件設定面板（絕無預設推薦策略） */}
      <section className="panel p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
            {snapshot.history_days >= 2
              ? RESEARCH_COPY.backtestTitleMulti
              : RESEARCH_COPY.backtestTitleSingle}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRules(DEFAULT_RULES)}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1.5 text-xs hover:bg-[var(--bg-subtle)]"
              style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
            >
              <RotateCcw className="h-3 w-3" /> 重設
            </button>
            <button
              type="button"
              onClick={() => setRunSeed((n) => n + 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
            >
              <Play className="h-3 w-3" /> 重新統計
            </button>
          </div>
        </div>

        {/* 開關條件 */}
        <div className="flex flex-wrap gap-4 text-xs" style={{ color: "var(--ink-primary)" }}>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={rules.requireActiveLiquidity}
              onChange={(e) => setRules((r) => ({ ...r, requireActiveLiquidity: e.target.checked }))}
              className="accent-[var(--ink-primary)]"
            />
            <span>成交額 ≥ 1,000 萬</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={rules.excludePunished}
              onChange={(e) => setRules((r) => ({ ...r, excludePunished: e.target.checked }))}
              className="accent-[var(--ink-primary)]"
            />
            <span>排除分盤處置股</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={rules.requireAboveMa20}
              onChange={(e) => setRules((r) => ({ ...r, requireAboveMa20: e.target.checked }))}
              className="accent-[var(--ink-primary)]"
            />
            <span>收盤 ≥ 月均線</span>
          </label>
        </div>

        {/* 數值門檻輸入列 */}
        <div className="hairline-t grid gap-3 pt-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 text-xs">
          {[
            { key: "peMax" as const, label: "PE 上限 (≤)", ph: "例如 18" },
            { key: "pbMax" as const, label: "PB 上限 (≤)", ph: "例如 2.0" },
            { key: "divMin" as const, label: "殖利率 % (≥)", ph: "例如 4.0" },
            { key: "gmMin" as const, label: "毛利率 % (≥)", ph: "例如 25" },
            { key: "roeMin" as const, label: "單季 ROE % (≥)", ph: "例如 2.5" },
            { key: "whaleMin" as const, label: "大戶比 % (≥)", ph: "例如 50" },
          ].map((f) => (
            <label key={f.key} className="block space-y-1">
              <span className="block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {f.label}
              </span>
              <input
                type="number"
                step="any"
                placeholder={f.ph}
                value={rules[f.key]}
                onChange={(e) => setRules((r) => ({ ...r, [f.key]: e.target.value }))}
                className="h-8 w-full rounded px-2.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-primary)",
                }}
              />
            </label>
          ))}

          <label className="block space-y-1">
            <span className="block text-[11px]" style={{ color: "var(--ink-muted)" }}>
              交易成本 (bps)
            </span>
            <input
              type="number"
              min={0}
              max={200}
              value={rules.roundTripCostBps}
              onChange={(e) =>
                setRules((r) => ({ ...r, roundTripCostBps: Number(e.target.value) || 0 }))
              }
              className="h-8 w-full rounded px-2.5 font-mono text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-canvas)",
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            />
          </label>
        </div>
      </section>

      {/* 回測統計結果與淨值曲線 */}
      <div className="panel grid lg:grid-cols-12">
        <section
          className="cq-panel hairline-b p-5 lg:col-span-8 lg:border-b-0 lg:border-r"
          style={{ borderColor: "var(--border-line)" }}
        >
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
              歷史等權淨值曲線對照（實線：自訂條件組合 · 虛線：TAIEX 大盤）
            </span>
            <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              涵蓋 {result.datesCount} 交易日
            </span>
          </div>
          {renderEquitySvg()}

          {/* 核心回測／橫截面統計條（Container Query 自適應） */}
          <div className="cq-kpi-grid hairline-t mt-4 pt-4 font-mono text-xs tabular-nums">
            <div>
              <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>
                條件符合家數
              </div>
              <div className="mt-1 text-base font-bold" style={{ color: "var(--ink-primary)" }}>
                {result.matched.length.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {result.hasMultiDay ? "累計報酬 (扣成本)" : "當日等權平均變動"}
              </div>
              <div
                className="mt-1 text-base font-bold"
                style={{
                  color:
                    (result.hasMultiDay ? result.cumRet : result.avgRet1d ?? 0) >= 0
                      ? "var(--pos-ink)"
                      : "var(--neg-ink)",
                }}
              >
                {result.hasMultiDay
                  ? fmtSigned(result.cumRet, 2, "%")
                  : fmtSigned(result.avgRet1d, 2, "%")}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {result.hasMultiDay ? "最大回撤 (MDD)" : "組合平均殖利率"}
              </div>
              <div className="mt-1 text-base font-bold" style={{ color: "var(--ink-primary)" }}>
                {result.hasMultiDay
                  ? fmtNum(result.mddPct, 2, "%")
                  : fmtNum(result.avgDiv, 2, "%")}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>
                組合本益比中位數
              </div>
              <div className="mt-1 text-base font-bold" style={{ color: "var(--ink-primary)" }}>
                {fmtNum(result.medPe, 1)}
              </div>
            </div>
          </div>
        </section>

        {/* 右側 4 欄：符合條件之產業分散結構 */}
        <section className="p-5 lg:col-span-4">
          <div className="mb-3 text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
            符合條件標的之產業分佈（Top 6）
          </div>
          {result.topIndustries.length > 0 ? (
            <div className="space-y-2.5 text-xs tabular-nums">
              {result.topIndustries.map(([ind, cnt]) => {
                const pct = (cnt / Math.max(1, result.matched.length)) * 100;
                return (
                  <div key={ind} className="space-y-1">
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-primary)" }}>{ind}</span>
                      <span className="font-mono" style={{ color: "var(--ink-muted)" }}>
                        {cnt} 檔 ({pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1 w-full" style={{ backgroundColor: "var(--bg-subtle)" }}>
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, backgroundColor: "var(--dim-ind)" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
              目前自訂條件無符合之普通股，請放寬部分參數區間。
            </p>
          )}
        </section>
      </div>

      {/* 符合條件清單 */}
      <section className="deferred-section panel overflow-hidden">
        <div className="hairline-b flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
          <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
            符合清單（前 30 檔 · 依成交額排序）
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr
                className="hairline-b text-[11px]"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <th className="px-4 py-2 font-medium">標的</th>
                <th className="px-3 py-2 font-medium">產業別</th>
                <th className="px-3 py-2 text-right font-medium">收盤價</th>
                <th className="px-3 py-2 text-right font-medium">日變動</th>
                <th className="px-3 py-2 text-right font-medium">PE</th>
                <th className="px-3 py-2 text-right font-medium">殖利率</th>
                <th className="px-3 py-2 text-right font-medium">毛利率</th>
                <th className="px-4 py-2 text-right font-medium">400張大戶%</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {result.matched.slice(0, 30).map((s) => (
                <tr key={s.id} style={{ borderColor: "var(--border-line)" }}>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/stock/${s.id}/`} className="hover:underline">
                      <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                        {s.id}
                      </span>{" "}
                      <span style={{ color: "var(--ink-secondary)" }}>{s.name}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap" style={{ color: "var(--ink-muted)" }}>
                    {s.industry}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{fmtNum(s.close)}</td>
                  <td
                    className="px-3 py-2 text-right font-mono"
                    style={{
                      color:
                        (s.ret_1d ?? 0) > 0
                          ? "var(--pos-ink)"
                          : (s.ret_1d ?? 0) < 0
                          ? "var(--neg-ink)"
                          : "var(--ink-muted)",
                    }}
                  >
                    {fmtSigned(s.ret_1d, 2, "%")}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{fmtNum(s.pe, 1)}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmtNum(s.div_yield, 2, "%")}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmtNum(s.gross_margin, 1, "%")}</td>
                  <td className="px-4 py-2 text-right font-mono">{fmtNum(s.whale_400_pct, 1, "%")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
