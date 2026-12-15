"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download } from "lucide-react";
import { motion } from "motion/react";
import { MarketBriefCard } from "@/components/MarketBriefCard";
import { MarketEventsPreview } from "@/components/MarketEventsPreview";
import {
  CompactFearGreedBlock,
  computeFearGreed,
  FearGreedFactorsBreakdown,
} from "@/components/MarketFearGreedCard";
import {
  AnimatedDisclosure,
  AnimatedTabPanel,
  EASE_OUT_EXPO,
} from "@/components/MotionPrimitives";
import { SlidingTabs } from "@/components/SlidingTabs";
import { MARKET_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";

type IndSortKey = "trade_value_b" | "avg_ret_1d_pct" | "above_ma20_pct" | "active_count";
type MobileTab = "industries" | "hubs";
type MobileIndMetric = "avg_ret_1d_pct" | "above_ma20_pct" | "trade_share";
type MobileHubMetric = "ret_1d" | "pagerank" | "bridge" | "trade_value_m";

const MOBILE_IND_METRICS: { key: MobileIndMetric; label: string }[] = [
  { key: "avg_ret_1d_pct", label: "平均漲跌" },
  { key: "above_ma20_pct", label: "站上月線" },
  { key: "trade_share", label: "成交占比" },
];

const MOBILE_HUB_METRICS: { key: MobileHubMetric; label: string }[] = [
  { key: "ret_1d", label: "漲跌幅" },
  { key: "pagerank", label: "核心位階" },
  { key: "bridge", label: "跨業橋接" },
  { key: "trade_value_m", label: "成交額(M)" },
];

export function ScrollCraftHome() {
  const router = useRouter();
  const { snapshot, stockMap, loading, error, watchlist } = useSnapshot();

  const [indSortKey, setIndSortKey] = useState<IndSortKey>("trade_value_b");
  const [indSortDesc, setIndSortDesc] = useState<boolean>(true);
  const [showAllIndustries, setShowAllIndustries] = useState<boolean>(false);
  const [showFearFactors, setShowFearFactors] = useState<boolean>(false);

  // 跨區塊聯動：點選或鍵盤上下選取產業即刻過濾右側樞紐排行
  const [selectedIndustry, setSelectedIndustry] = useState<string | null>(null);
  const [activeHubIdx, setActiveHubIdx] = useState<number>(-1);

  // 手機專屬狀態：Segmented Control 雙分頁 + 第 3 動態指標欄
  const [mobileTab, setMobileTab] = useState<MobileTab>("industries");
  const [mobileIndIdx, setMobileIndIdx] = useState<number>(0);
  const [mobileHubIdx, setMobileHubIdx] = useState<number>(0);

  const sortedIndustries = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.market_overview.industries.toSorted((a, b) => {
      const diff = b[indSortKey] - a[indSortKey];
      return indSortDesc ? diff : -diff;
    });
  }, [snapshot, indSortKey, indSortDesc]);

  const visibleIndustries = useMemo(
    () => (showAllIndustries ? sortedIndustries : sortedIndustries.slice(0, 12)),
    [sortedIndustries, showAllIndustries],
  );

  const hubStocks = useMemo(() => {
    if (!snapshot) return [];
    if (selectedIndustry) {
      return snapshot.stocks
        .filter((s) => s.industry === selectedIndustry && s.gnn)
        .toSorted(
          (a, b) =>
            (b.gnn?.pagerank_pr ?? 0) - (a.gnn?.pagerank_pr ?? 0) ||
            b.trade_value_m - a.trade_value_m,
        )
        .slice(0, 10);
    }
    return snapshot.graph_meta.top_hub_ids
      .slice(0, 10)
      .map((id) => stockMap.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [snapshot, stockMap, selectedIndustry]);

  const watchedStocks = useMemo(() => {
    if (!snapshot) return [];
    return watchlist
      .map((id) => stockMap.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [snapshot, stockMap, watchlist]);

  const fearGreed = useMemo(() => (snapshot ? computeFearGreed(snapshot) : null), [snapshot]);

  const handleSort = (key: IndSortKey) => {
    if (indSortKey === key) {
      setIndSortDesc((prev) => !prev);
    } else {
      setIndSortKey(key);
      setIndSortDesc(true);
    }
  };

  const exportIndustriesCsv = () => {
    if (!snapshot) return;
    const header = "產業別,成交金額(億),平均漲跌幅(%),站上月線比例(%),家數\n";
    const rows = sortedIndustries
      .map(
        (i) =>
          `${i.industry},${i.trade_value_b.toFixed(2)},${i.avg_ret_1d_pct.toFixed(2)},${i.above_ma20_pct.toFixed(1)},${i.active_count}`,
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PrismTW_Industries_${snapshot.data_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
        <h1 className="sr-only">{MARKET_COPY.pageTitle}</h1>
        <div className="panel grid gap-6 p-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            <span className="skeleton-bar h-3.5 w-32" />
            <span className="skeleton-bar block h-9 w-44" />
          </div>
          <div className="space-y-2.5 lg:col-span-5">
            <span className="skeleton-bar h-3.5 w-48" />
            <span className="skeleton-bar block h-2.5 w-full" />
            <span className="skeleton-bar block h-3 w-64" />
          </div>
          <div className="space-y-2.5 lg:col-span-3">
            <span className="skeleton-bar h-3.5 w-28" />
            <span className="skeleton-bar block h-8 w-36" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="panel h-[420px] p-5 lg:col-span-7">
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <span key={i} className="skeleton-bar block h-8 w-full" />
              ))}
            </div>
          </div>
          <div className="panel h-[420px] p-5 lg:col-span-5">
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <span key={i} className="skeleton-bar block h-8 w-full" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !snapshot || !fearGreed) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-xs" style={{ color: "var(--warn-ink)" }}>
        <h1 className="sr-only">{MARKET_COPY.pageTitle}</h1>
        {MARKET_COPY.loadErrorPrefix}
        {error ?? "未知錯誤"}
      </div>
    );
  }

  const ov = snapshot.market_overview;
  const totalTurnover = Math.max(1, ov.total_turnover_b);
  const totalCount = Math.max(1, ov.total_common_stocks);
  const advPct = (ov.advancing_count / totalCount) * 100;
  const flatPct = (ov.unchanged_count / totalCount) * 100;
  const decPct = (ov.declining_count / totalCount) * 100;

  const currentIndMetric = MOBILE_IND_METRICS[mobileIndIdx];
  const currentHubMetric = MOBILE_HUB_METRICS[mobileHubIdx];

  const renderSortIcon = (key: IndSortKey) => {
    if (indSortKey !== key) return null;
    return indSortDesc ? (
      <ArrowDown className="ml-0.5 inline h-3 w-3" />
    ) : (
      <ArrowUp className="ml-0.5 inline h-3 w-3" />
    );
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-5 sm:px-6 sm:py-6">
      <h1 className="sr-only">{MARKET_COPY.pageTitle}</h1>

      {/* =====================================================================
          第一層主角區：單一整合「今日盤勢總覽」（加權指數 ＋ 漲跌寬度 ＋ 精簡情緒分數）
         ===================================================================== */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
        className="panel p-5 sm:p-6"
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* 1. 加權指數 */}
          <div
            className="lg:col-span-4 lg:border-r lg:pr-6"
            style={{ borderColor: "var(--border-line)" }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: "var(--ink-secondary)" }}>
                {MARKET_COPY.taiexLabel}
              </span>
              <span className="font-mono tabular-nums" style={{ color: "var(--ink-muted)" }}>
                {snapshot.data_date}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
              <span
                className="text-3xl font-bold tracking-tight"
                style={{ color: "var(--ink-primary)" }}
              >
                {ov.taiex.close !== null
                  ? ov.taiex.close.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : "—"}
              </span>
              <span
                className="text-sm font-semibold"
                style={{
                  color:
                    ov.taiex.change_pct === null
                      ? "var(--ink-faint)"
                      : ov.taiex.change_pct > 0
                      ? "var(--pos-ink)"
                      : ov.taiex.change_pct < 0
                      ? "var(--neg-ink)"
                      : "var(--ink-muted)",
                }}
              >
                {fmtSigned(ov.taiex.change, 2)} ({fmtSigned(ov.taiex.change_pct, 2, "%")})
              </span>
            </div>

            <div
              className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums"
              style={{ color: "var(--ink-muted)" }}
            >
              <span>成交額 {fmtNum(ov.total_turnover_b, 1)} 億</span>
              <span>站上月線 {fmtNum(ov.above_ma20_pct, 1, "%")}</span>
            </div>
          </div>

          {/* 2. 全市場普通股漲跌寬度 */}
          <div
            className="lg:col-span-5 lg:border-r lg:pr-6"
            style={{ borderColor: "var(--border-line)" }}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold" style={{ color: "var(--ink-secondary)" }}>
                {MARKET_COPY.breadthLabel}
              </span>
              <span className="font-mono tabular-nums" style={{ color: "var(--ink-muted)" }}>
                共 {ov.total_common_stocks.toLocaleString()} 檔
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-5 gap-y-1 font-mono text-sm tabular-nums">
              <span className="font-bold" style={{ color: "var(--pos-ink)" }}>
                +{ov.advancing_count} 上漲
              </span>
              <span style={{ color: "var(--ink-muted)" }}>{ov.unchanged_count} 平盤</span>
              <span className="font-bold" style={{ color: "var(--neg-ink)" }}>
                -{ov.declining_count} 下跌
              </span>
            </div>

            <div
              className="mt-3 flex h-2.5 w-full overflow-hidden rounded-[2px]"
              style={{ backgroundColor: "var(--bg-hover)" }}
              aria-label={`上漲 ${ov.advancing_count} 檔，平盤 ${ov.unchanged_count} 檔，下跌 ${ov.declining_count} 檔`}
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                style={{ width: `${advPct}%`, backgroundColor: "var(--pos-ink)", transformOrigin: "left" }}
              />
              <div style={{ width: `${flatPct}%`, backgroundColor: "var(--border-strong)" }} />
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                style={{ width: `${decPct}%`, backgroundColor: "var(--neg-ink)", transformOrigin: "right" }}
              />
            </div>
          </div>

          {/* 3. 精簡台股情緒指標（點擊平滑展開五項因子明細） */}
          <div className="lg:col-span-3">
            <CompactFearGreedBlock
              result={fearGreed}
              expanded={showFearFactors}
              onToggle={() => setShowFearFactors((v) => !v)}
            />
          </div>
        </div>

        {/* 預設收合的 5 項情緒因子展開抽屜 */}
        <AnimatedDisclosure open={showFearFactors}>
          <FearGreedFactorsBreakdown result={fearGreed} />
        </AnimatedDisclosure>
      </motion.section>

      {/* 精簡盤後重點摘要條（預設 2 行，點擊展開完整要點） */}
      <MarketBriefCard />

      {/* 最新市場事件與官方重訊預覽條 */}
      <MarketEventsPreview />

      {/* 手機版雙分頁控制（物理彈簧滑動） */}
      <div className="md:hidden">
        <SlidingTabs
          variant="segment"
          fullWidth
          ariaLabel="市場總覽分頁"
          value={mobileTab}
          onChange={setMobileTab}
          items={[
            { id: "industries", label: "產業資金" },
            { id: "hubs", label: "族群樞紐排行" },
          ]}
        />
      </div>

      {/* =====================================================================
          第二層：非對稱雙欄表格（較大閱讀字級 13px + 舒適列高 44px + 去除雜亂進度條）
         ===================================================================== */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* 左欄：產業資金明細 */}
        <section
          className={`panel overflow-hidden lg:col-span-7 ${
            mobileTab === "industries" ? "block" : "hidden md:block"
          }`}
        >
          <div className="module-header px-5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <h2 className="truncate text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
                {MARKET_COPY.industriesTitle}
              </h2>
              {selectedIndustry && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setSelectedIndustry(null)}
                  className="cursor-pointer whitespace-nowrap rounded-[4px] px-2 py-0.5 text-xs font-medium"
                  style={{
                    color: "var(--accent-ink)",
                    backgroundColor: "var(--accent-soft)",
                    border: "1px solid var(--accent-border)",
                  }}
                >
                  已選：{selectedIndustry} ×
                </motion.button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setShowAllIndustries((v) => !v)}
                className="btn-tab-item cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium"
                style={{ color: "var(--ink-secondary)" }}
              >
                {showAllIndustries ? "精簡 12 項" : `全部 ${sortedIndustries.length} 項`}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={exportIndustriesCsv}
                title="匯出產業寬度 CSV"
                className="btn-outline-tactile hidden cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs sm:inline-flex"
                style={{
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-secondary)",
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </motion.button>
            </div>
          </div>

          {/* 桌機 5 欄清爽表格（13px 字級、44px 列高） */}
          <div
            className="hidden md:block"
            tabIndex={0}
            aria-label="產業資金明細表，可用方向鍵上下切換篩選右側樞紐排行"
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const curIdx = visibleIndustries.findIndex((i) => i.industry === selectedIndustry);
              const nextIdx =
                e.key === "ArrowDown"
                  ? Math.min(visibleIndustries.length - 1, curIdx + 1)
                  : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1);
              setSelectedIndustry(visibleIndustries[nextIdx]?.industry ?? null);
            }}
          >
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                  <th className="px-5 py-2.5 font-medium">產業別</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("trade_value_b")}
                      className="cursor-pointer hover:text-[var(--ink-primary)]"
                    >
                      成交額(億){renderSortIcon("trade_value_b")}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("avg_ret_1d_pct")}
                      className="cursor-pointer hover:text-[var(--ink-primary)]"
                    >
                      平均漲跌{renderSortIcon("avg_ret_1d_pct")}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("above_ma20_pct")}
                      className="cursor-pointer hover:text-[var(--ink-primary)]"
                    >
                      站上月線{renderSortIcon("above_ma20_pct")}
                    </button>
                  </th>
                  <th className="px-5 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("active_count")}
                      className="cursor-pointer hover:text-[var(--ink-primary)]"
                    >
                      家數{renderSortIcon("active_count")}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                {visibleIndustries.map((ind) => {
                  const selected = selectedIndustry === ind.industry;
                  return (
                    <tr
                      key={ind.industry}
                      data-selected={selected ? "true" : undefined}
                      onClick={() => {
                        setSelectedIndustry((prev) => (prev === ind.industry ? null : ind.industry));
                      }}
                      className="living-row h-[44px] cursor-pointer"
                      style={{ borderColor: "var(--border-line)" }}
                    >
                      <td
                        className="max-w-[180px] truncate px-5 font-medium"
                        title={ind.industry}
                        style={{
                          color: selected ? "var(--accent-ink)" : "var(--ink-primary)",
                        }}
                      >
                        {ind.industry}
                      </td>
                      <td className="num-cell px-3 font-medium" style={{ color: "var(--ink-primary)" }}>
                        {ind.trade_value_b.toFixed(1)}
                      </td>
                      <td
                        className="num-cell px-3 font-semibold"
                        style={{
                          color:
                            ind.avg_ret_1d_pct > 0
                              ? "var(--pos-ink)"
                              : ind.avg_ret_1d_pct < 0
                              ? "var(--neg-ink)"
                              : "var(--ink-muted)",
                        }}
                      >
                        {fmtSigned(ind.avg_ret_1d_pct, 2, "%")}
                      </td>
                      <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                        {ind.above_ma20_pct.toFixed(0)}%
                      </td>
                      <td className="num-cell px-5" style={{ color: "var(--ink-muted)" }}>
                        {ind.active_count}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 手機 3 欄極簡法 */}
          <div className="md:hidden">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                  <th className="px-4 py-2.5 font-medium">產業 / 家數</th>
                  <th className="px-2 py-2.5 text-right font-medium">成交額(億)</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() =>
                        setMobileIndIdx((i) => (i + 1) % MOBILE_IND_METRICS.length)
                      }
                      className="cursor-pointer font-semibold underline underline-offset-2"
                      style={{ color: "var(--accent-ink)" }}
                    >
                      {currentIndMetric.label} ↻
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                {visibleIndustries.map((ind) => {
                  const sharePct = (ind.trade_value_b / totalTurnover) * 100;
                  return (
                    <tr
                      key={ind.industry}
                      onClick={() => {
                        setSelectedIndustry(ind.industry);
                        setMobileTab("hubs");
                      }}
                      className="h-13 cursor-pointer active:bg-[var(--bg-hover)]"
                      style={{ borderColor: "var(--border-line)" }}
                    >
                      <td className="max-w-[150px] px-4 py-2.5">
                        <div className="truncate font-medium" style={{ color: "var(--ink-primary)" }}>
                          {ind.industry}
                        </div>
                        <div className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
                          {ind.active_count} 檔
                        </div>
                      </td>
                      <td className="num-cell px-2 font-medium" style={{ color: "var(--ink-primary)" }}>
                        {ind.trade_value_b.toFixed(1)}
                      </td>
                      <td className="num-cell px-4 font-semibold">
                        {currentIndMetric.key === "avg_ret_1d_pct" ? (
                          <span
                            style={{
                              color:
                                ind.avg_ret_1d_pct > 0
                                  ? "var(--pos-ink)"
                                  : ind.avg_ret_1d_pct < 0
                                  ? "var(--neg-ink)"
                                  : "var(--ink-muted)",
                            }}
                          >
                            {fmtSigned(ind.avg_ret_1d_pct, 2, "%")}
                          </span>
                        ) : currentIndMetric.key === "above_ma20_pct" ? (
                          <span style={{ color: "var(--ink-secondary)" }}>
                            {ind.above_ma20_pct.toFixed(0)}%
                          </span>
                        ) : (
                          <span style={{ color: "var(--ink-secondary)" }}>
                            {sharePct.toFixed(1)}%
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 右欄：族群樞紐排行（切換產業時平滑淡入更新） */}
        <section
          className={`panel overflow-hidden lg:col-span-5 ${
            mobileTab === "hubs" ? "block" : "hidden md:block"
          }`}
        >
          <div className="module-header px-5 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
                {selectedIndustry ? `${selectedIndustry} · 樞紐排行` : MARKET_COPY.hubsTitle}
              </h2>
              {selectedIndustry && (
                <button
                  type="button"
                  onClick={() => setSelectedIndustry(null)}
                  className="chip-tactile cursor-pointer whitespace-nowrap rounded px-1.5 py-0.5 text-xs md:hidden"
                  style={{ color: "var(--accent-ink)" }}
                >
                  返回全市場
                </button>
              )}
            </div>
            <Link
              href="/graph/"
              className="arrow-link inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium"
              style={{ color: "var(--accent-ink)" }}
            >
              <span>{MARKET_COPY.openGraphLink}</span>
              <span className="arrow-icon" aria-hidden="true">
                →
              </span>
            </Link>
          </div>

          <AnimatedTabPanel activeKey={selectedIndustry ?? "all-market"}>
            {hubStocks.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
                {MARKET_COPY.emptyHubs}
              </div>
            ) : (
              <>
                {/* 桌機 4 欄清爽表（去除過度擁擠的次要欄位） */}
                <div
                  className="hidden md:block"
                  tabIndex={0}
                  aria-label="族群樞紐排行，可用方向鍵上下切換與 Enter 進入個股頁"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveHubIdx((i) => Math.min(hubStocks.length - 1, i + 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActiveHubIdx((i) => Math.max(0, i - 1));
                    } else if (e.key === "Enter" && activeHubIdx >= 0 && hubStocks[activeHubIdx]) {
                      router.push(`/stock/${hubStocks[activeHubIdx].id}/`);
                    }
                  }}
                >
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                        <th className="px-5 py-2.5 font-medium">標的</th>
                        <th className="px-3 py-2.5 text-right font-medium">收盤價</th>
                        <th className="px-3 py-2.5 text-right font-medium">漲跌幅</th>
                        <th className="px-5 py-2.5 text-right font-medium">樞紐 PR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                      {hubStocks.map((s, idx) => {
                        const focused = idx === activeHubIdx;
                        const pr = s.gnn?.pagerank_pr ?? null;
                        return (
                          <tr
                            key={s.id}
                            data-selected={focused ? "true" : undefined}
                            onMouseEnter={() => setActiveHubIdx(idx)}
                            onClick={() => router.push(`/stock/${s.id}/`)}
                            className="living-row h-[44px] cursor-pointer"
                            style={{ borderColor: "var(--border-line)" }}
                          >
                            <td className="max-w-[160px] truncate px-5" title={`${s.id} ${s.name}`}>
                              <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                                {s.id}
                              </span>{" "}
                              <span style={{ color: "var(--ink-secondary)" }}>{s.name}</span>
                            </td>
                            <td className="num-cell px-3" style={{ color: "var(--ink-primary)" }}>
                              {fmtNum(s.close)}
                            </td>
                            <td
                              className="num-cell px-3 font-semibold"
                              style={{
                                color:
                                  s.ret_1d === null
                                    ? "var(--ink-faint)"
                                    : s.ret_1d > 0
                                    ? "var(--pos-ink)"
                                    : s.ret_1d < 0
                                    ? "var(--neg-ink)"
                                    : "var(--ink-muted)",
                              }}
                            >
                              {fmtSigned(s.ret_1d, 2, "%")}
                            </td>
                            <td className="num-cell px-5 font-semibold" style={{ color: "var(--accent-ink)" }}>
                              {pr !== null ? pr.toFixed(0) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 手機 3 欄極簡法 */}
                <div className="md:hidden">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                        <th className="px-4 py-2.5 font-medium">標的</th>
                        <th className="px-2 py-2.5 text-right font-medium">收盤價</th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          <button
                            type="button"
                            onClick={() =>
                              setMobileHubIdx((i) => (i + 1) % MOBILE_HUB_METRICS.length)
                            }
                            className="cursor-pointer font-semibold underline underline-offset-2"
                            style={{ color: "var(--accent-ink)" }}
                          >
                            {currentHubMetric.label} ↻
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                      {hubStocks.map((s) => (
                        <tr
                          key={s.id}
                          onClick={() => router.push(`/stock/${s.id}/`)}
                          className="h-13 cursor-pointer active:bg-[var(--bg-hover)]"
                          style={{ borderColor: "var(--border-line)" }}
                        >
                          <td className="max-w-[150px] px-4 py-2.5">
                            <div className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                              {s.id}
                            </div>
                            <div className="truncate text-xs" style={{ color: "var(--ink-secondary)" }}>
                              {s.name}
                            </div>
                          </td>
                          <td className="num-cell px-2 font-medium" style={{ color: "var(--ink-primary)" }}>
                            {fmtNum(s.close)}
                          </td>
                          <td className="num-cell px-4 font-semibold">
                            {currentHubMetric.key === "ret_1d" ? (
                              <span
                                style={{
                                  color:
                                    s.ret_1d === null
                                      ? "var(--ink-faint)"
                                      : s.ret_1d > 0
                                      ? "var(--pos-ink)"
                                      : s.ret_1d < 0
                                      ? "var(--neg-ink)"
                                      : "var(--ink-muted)",
                                }}
                              >
                                {fmtSigned(s.ret_1d, 2, "%")}
                              </span>
                            ) : currentHubMetric.key === "pagerank" ? (
                              <span style={{ color: "var(--accent-ink)" }}>
                                {s.gnn ? `PR ${s.gnn.pagerank_pr.toFixed(0)}` : "—"}
                              </span>
                            ) : currentHubMetric.key === "bridge" ? (
                              <span style={{ color: "var(--ink-secondary)" }}>
                                {s.gnn ? `${(s.gnn.bridge_ratio * 100).toFixed(0)}%` : "—"}
                              </span>
                            ) : (
                              <span style={{ color: "var(--ink-secondary)" }}>
                                {fmtNum(s.trade_value_m, 1)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </AnimatedTabPanel>
        </section>
      </div>

      {/* 自選觀察條（有追蹤標的才顯示） */}
      {watchedStocks.length > 0 && (
        <section className="deferred-section-sm panel overflow-hidden">
          <div className="module-header px-5 py-3">
            <span className="text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
              {MARKET_COPY.watchlistStripTitle}（{watchedStocks.length} 檔）
            </span>
            <Link
              href="/watchlist/"
              className="arrow-link inline-flex items-center gap-1 text-xs font-medium"
              style={{ color: "var(--accent-ink)" }}
            >
              <span>管理清單</span>
              <span className="arrow-icon" aria-hidden="true">→</span>
            </Link>
          </div>
          <div
            className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
            style={{ borderColor: "var(--border-line)" }}
          >
            {watchedStocks.slice(0, 8).map((s) => (
              <Link
                key={s.id}
                href={`/stock/${s.id}/`}
                className="living-row flex items-center justify-between gap-2 px-5 py-3.5 text-[13px]"
                style={{ borderColor: "var(--border-line)" }}
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                    {s.id}
                  </span>{" "}
                  <span className="truncate" style={{ color: "var(--ink-secondary)" }}>
                    {s.name}
                  </span>
                </div>
                <div className="num-cell shrink-0">
                  <div className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                    {fmtNum(s.close)}
                  </div>
                  <div
                    className="text-xs font-medium"
                    style={{
                      color:
                        s.ret_1d === null
                          ? "var(--ink-muted)"
                          : s.ret_1d > 0
                          ? "var(--pos-ink)"
                          : s.ret_1d < 0
                          ? "var(--neg-ink)"
                          : "var(--ink-muted)",
                    }}
                  >
                    {fmtSigned(s.ret_1d, 2, "%")}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
