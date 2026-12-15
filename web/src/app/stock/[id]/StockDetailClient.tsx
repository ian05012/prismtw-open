"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, HelpCircle, Network, X } from "lucide-react";
import { motion } from "motion/react";
import { AnimatedTabPanel, EASE_OUT_EXPO } from "@/components/MotionPrimitives";
import { RadarChart6D } from "@/components/RadarChart6D";
import { ShareCardButton } from "@/components/ShareCardButton";
import { SlidingTabs } from "@/components/SlidingTabs";
import { StockChipTabs } from "@/components/StockChipTabs";
import { StockNewsPanel } from "@/components/StockNewsPanel";
import { StockPriceChart } from "@/components/StockPriceChart";
import { STOCK_DETAIL_COPY } from "@/config/siteCopy";
import { fetchStockChipDetail } from "@/lib/chip-loader";
import { fetchStockNewsIndex, type StockNewsItem } from "@/lib/events-loader";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import type { StockChipDetail } from "@/lib/types";

export interface InitialStockMeta {
  id: string;
  name: string;
  market: string;
  industry: string;
  close: number | null;
  change: number | null;
  ret_1d: number | null;
  trade_value_m: number;
  data_date: string;
}

type StockSectionTab = "chips" | "fundamentals" | "relations" | "news";

export function StockDetailClient({
  stockId,
  initialStockMeta = null,
}: {
  stockId: string;
  initialStockMeta?: InitialStockMeta | null;
}) {
  const { snapshot, stockMap, loading, toggleWatchlist, isWatched } = useSnapshot();
  const [sectionTab, setSectionTab] = useState<StockSectionTab>("chips");
  const [compareTwinId, setCompareTwinId] = useState<string | null>(null);
  const [showStickyQuote, setShowStickyQuote] = useState(false);
  const [chipDetail, setChipDetail] = useState<StockChipDetail | null>(null);
  const [loadingChip, setLoadingChip] = useState(true);
  const [stockNews, setStockNews] = useState<StockNewsItem[]>([]);
  const [loadingNews, setLoadingNews] = useState(true);
  const headerRef = useRef<HTMLElement>(null);
  const prPopoverId = useId();

  useEffect(() => {
    if (!stockId) return;
    let alive = true;
    setLoadingChip(true);
    setLoadingNews(true);
    setCompareTwinId(null);
    fetchStockChipDetail(stockId).then((res) => {
      if (!alive) return;
      setChipDetail(res);
      setLoadingChip(false);
    });
    fetchStockNewsIndex().then((idx) => {
      if (!alive) return;
      setStockNews(idx?.by_stock?.[stockId] ?? []);
      setLoadingNews(false);
    });
    try {
      const raw = localStorage.getItem("prismtw_recent_stocks_v1");
      const prev: string[] = raw ? JSON.parse(raw) : [];
      const next = [stockId, ...prev.filter((x) => x !== stockId)].slice(0, 12);
      localStorage.setItem("prismtw_recent_stocks_v1", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    return () => {
      alive = false;
    };
  }, [stockId]);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        setShowStickyQuote(!entries[0]?.isIntersecting);
      },
      { rootMargin: "-48px 0px 0px 0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [loading, stockId]);

  if (loading || !snapshot) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
        <div className="hairline-b space-y-2 pb-4">
          {initialStockMeta ? (
            <>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-2xl font-bold" style={{ color: "var(--ink-primary)" }}>
                  <span className="font-mono">{initialStockMeta.id}</span> {initialStockMeta.name}
                </h1>
                <span className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
                  {initialStockMeta.market} · {initialStockMeta.industry}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
                <span className="text-3xl font-bold" style={{ color: "var(--ink-primary)" }}>
                  {fmtNum(initialStockMeta.close)}
                </span>
                <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  基準日 {initialStockMeta.data_date} · 成交額 {fmtNum(initialStockMeta.trade_value_m, 1)}M
                </span>
              </div>
            </>
          ) : (
            <>
              <h1 className="font-mono text-2xl font-bold" style={{ color: "var(--ink-primary)" }}>
                {stockId}
              </h1>
              <span className="skeleton-bar block h-8 w-56" />
            </>
          )}
        </div>
        <div className="panel h-[380px] p-5">
          <span className="skeleton-bar block h-full w-full" />
        </div>
      </div>
    );
  }

  const stock = stockMap.get(stockId);
  if (!stock) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="panel p-6">
          <h1 className="text-base font-bold" style={{ color: "var(--ink-primary)" }}>
            查無普通股代號 {stockId}
          </h1>
          <p className="mt-2 text-xs" style={{ color: "var(--ink-muted)" }}>
            {STOCK_DETAIL_COPY.notFoundHint}
          </p>
          <Link
            href="/market/"
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4"
            style={{ color: "var(--accent-ink)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {STOCK_DETAIL_COPY.backToMarket}
          </Link>
        </div>
      </div>
    );
  }

  const neighbors = snapshot.graph_neighbors[stock.id] ?? [];
  const twins = snapshot.gnn_twins[stock.id] ?? [];
  const compareStock = compareTwinId ? stockMap.get(compareTwinId) : null;
  const watched = isWatched(stock.id);
  const fStreak = stock.chips?.f_streak ?? 0;

  const sectionTabs: Array<{ id: StockSectionTab; label: string }> = [
    { id: "chips", label: "籌碼與法人" },
    { id: "fundamentals", label: "財務與 6 維體質" },
    ...(stock.flags.is_active_graph
      ? [{ id: "relations" as const, label: "族群關聯與相似股" }]
      : []),
    { id: "news", label: "公告與重訊" },
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-5 sm:px-6 sm:py-6">
      {/* 手機版捲動後頂部 Sticky 精簡報價列 */}
      {showStickyQuote && (
        <div
          className="hairline-b sticky top-12 z-30 -mx-4 flex items-center justify-between px-4 py-2 text-xs md:hidden"
          style={{ backgroundColor: "var(--bg-panel)" }}
        >
          <div className="min-w-0 truncate">
            <span className="font-mono font-bold" style={{ color: "var(--ink-primary)" }}>
              {stock.id}
            </span>{" "}
            <span className="font-medium" style={{ color: "var(--ink-secondary)" }}>
              {stock.name}
            </span>
          </div>
          <div className="num-cell flex shrink-0 items-baseline gap-2">
            <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
              {fmtNum(stock.close)}
            </span>
            <span
              className="text-[11px] font-semibold"
              style={{
                color:
                  stock.ret_1d === null
                    ? "var(--ink-faint)"
                    : stock.ret_1d > 0
                    ? "var(--pos-ink)"
                    : stock.ret_1d < 0
                    ? "var(--neg-ink)"
                    : "var(--ink-muted)",
              }}
            >
              {fmtSigned(stock.ret_1d, 2, "%")}
            </span>
          </div>
        </div>
      )}

      {/* 麵包屑 */}
      <div className="flex items-center gap-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
        <Link href="/market/" className="hover:underline">
          市場總覽
        </Link>
        <span>/</span>
        <span className="truncate">{stock.industry}</span>
        <span>/</span>
        <span className="font-mono" style={{ color: "var(--ink-primary)" }}>
          {stock.id} {stock.name}
        </span>
      </div>

      {/* 處置股／低流動性提示條 */}
      {(stock.flags.is_punished || !stock.flags.is_active_graph) && (
        <div
          className="rounded-[4px] px-4 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--warn-bg)",
            borderLeft: "3px solid var(--warn-ink)",
            color: "var(--warn-ink)",
          }}
        >
          {stock.flags.is_punished ? (
            <span>
              處置標記：分盤交易處置有價證券
              {stock.punish_info?.period ? `（${stock.punish_info.period}）` : ""}
              {stock.punish_info?.measure ? ` · ${stock.punish_info.measure}` : ""}
            </span>
          ) : (
            <span>成交額 {fmtNum(stock.trade_value_m, 2)}M，交投相對清淡。</span>
          )}
        </div>
      )}

      {/* =====================================================================
          第一層固定主角區：報價標頭 ＋ 4 格核心速覽條 ＋ 日 K 線圖
         ===================================================================== */}
      <motion.section
        ref={headerRef}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
        className="space-y-4"
      >
        <div className="hairline-b flex flex-col justify-between gap-4 pb-5 md:flex-row md:items-end">
          <div>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
                <span className="font-mono">{stock.id}</span> {stock.name}
              </h1>
              <span className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
                {stock.market} · {stock.industry}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-4 font-mono tabular-nums">
              <span className="text-3xl font-bold" style={{ color: "var(--ink-primary)" }}>
                {fmtNum(stock.close)}
              </span>
              <span
                className="text-sm font-semibold"
                style={{
                  color:
                    stock.ret_1d === null
                      ? "var(--ink-muted)"
                      : stock.ret_1d > 0
                      ? "var(--pos-ink)"
                      : stock.ret_1d < 0
                      ? "var(--neg-ink)"
                      : "var(--ink-muted)",
                }}
              >
                {fmtSigned(stock.change, 2)} ({fmtSigned(stock.ret_1d, 2, "%")})
              </span>
              <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                基準日 {snapshot.data_date} · 成交額 {fmtNum(stock.trade_value_m, 1)}M
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => toggleWatchlist(stock.id)}
              className="btn-outline-tactile inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 text-xs font-medium"
              style={{
                backgroundColor: "var(--bg-panel)",
                border: "1px solid var(--border-line)",
                color: watched ? "var(--warn-ink)" : "var(--ink-primary)",
              }}
            >
              <Bookmark className="h-3.5 w-3.5" fill={watched ? "currentColor" : "none"} />
              <span>{watched ? "已追蹤" : "加入自選"}</span>
            </motion.button>

            <ShareCardButton stock={stock} dataDate={snapshot.data_date} />

            <Link
              href={`/research/?tab=compare&ids=${stock.id},${
                twins[0]?.id && twins[0].id !== stock.id
                  ? twins[0].id
                  : stock.id === "2330"
                  ? "2303"
                  : "2330"
              }`}
              className="btn-outline-tactile inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 text-xs font-medium"
              style={{
                backgroundColor: "var(--bg-panel)",
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            >
              <span>多股對照</span>
            </Link>

            {stock.flags.is_active_graph && (
              <Link
                href={`/graph/?stock=${stock.id}`}
                className="btn-tactile inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--ink-primary)",
                  color: "var(--bg-panel)",
                }}
              >
                <Network className="h-3.5 w-3.5" />
                <span>族群關聯圖譜</span>
              </Link>
            )}
          </div>
        </div>

        {/* 4 格核心指標速覽條（3 秒掃完最重要四個數字） */}
        <div
          className="grid grid-cols-2 gap-px overflow-hidden rounded-[4px] sm:grid-cols-4"
          style={{
            backgroundColor: "var(--border-line)",
            border: "1px solid var(--border-line)",
          }}
        >
          {[
            {
              label: "本益比 PE",
              value: fmtNum(stock.pe, 2),
              sub: `股價淨值比 ${fmtNum(stock.pb, 2)}`,
            },
            {
              label: "現金殖利率",
              value: fmtNum(stock.div_yield, 2, "%"),
              sub: `月均線乖離 ${fmtSigned(stock.ma20_bias, 1, "%")}`,
            },
            {
              label: "外資近況",
              value:
                fStreak !== 0
                  ? `${fStreak > 0 ? "連買" : "連賣"} ${Math.abs(fStreak)} 日`
                  : stock.chips
                  ? `${stock.chips.f_k >= 0 ? "+" : ""}${Math.round(stock.chips.f_k).toLocaleString()} 張`
                  : "—",
              sub: stock.chips
                ? `投信 ${stock.chips.t_k >= 0 ? "+" : ""}${Math.round(stock.chips.t_k).toLocaleString()} 張`
                : "盤後籌碼",
              color:
                fStreak > 0
                  ? "var(--pos-ink)"
                  : fStreak < 0
                  ? "var(--neg-ink)"
                  : "var(--ink-primary)",
            },
            {
              label: "400 張大戶比",
              value: fmtNum(stock.whale_400_pct, 1, "%"),
              sub: `50 張以下 ${fmtNum(stock.retail_50_pct, 1, "%")}`,
            },
          ].map((kpi) => (
            <div key={kpi.label} className="px-4 py-3" style={{ backgroundColor: "var(--bg-panel)" }}>
              <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                {kpi.label}
              </div>
              <div
                className="mt-1 font-mono text-base font-bold tabular-nums"
                style={{ color: kpi.color ?? "var(--ink-primary)" }}
              >
                {kpi.value}
              </div>
              <div className="mt-0.5 font-mono text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* 互動日 K 線圖（頂部工具列已收斂減噪） */}
      <StockPriceChart
        stockId={stock.id}
        stockName={stock.name}
        market={stock.market}
        stock={stock}
        dataDate={snapshot.data_date}
        chipDetail={chipDetail}
        ohlcv={(snapshot.ohlcv_history?.[stock.id] ?? []).map(([t, o, h, l, c, v]) => ({
          time: t,
          open: o,
          high: h,
          low: l,
          close: c,
          volume: v,
        }))}
      />

      {/* =====================================================================
          第二層分頁閱讀區：一次只專注一個主題（籌碼 / 財務體質 / 族群關聯）
         ===================================================================== */}
      <section className="space-y-4">
        <div className="hairline-b overflow-x-auto">
          <SlidingTabs<StockSectionTab>
            variant="underline"
            ariaLabel="個股深度資訊分頁"
            value={sectionTab}
            onChange={setSectionTab}
            items={sectionTabs}
          />
        </div>

        <AnimatedTabPanel activeKey={sectionTab}>
          {/* 分頁 1：籌碼與法人 */}
          {sectionTab === "chips" && (
            <StockChipTabs stock={stock} chipDetail={chipDetail} loading={loadingChip} />
          )}

          {/* 分頁 4：官方重訊與市場公告 */}
          {sectionTab === "news" && (
            <StockNewsPanel
              stockId={stock.id}
              stockName={stock.name}
              items={stockNews}
              loading={loadingNews}
            />
          )}

          {/* 分頁 2：財務與 6 維體質 */}
          {sectionTab === "fundamentals" && (
            <div className="panel grid lg:grid-cols-12">
              <section
                className="hairline-b p-5 lg:col-span-5 lg:border-b-0 lg:border-r"
                style={{ borderColor: "var(--border-line)" }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
                      {STOCK_DETAIL_COPY.radarTitle}
                    </h2>
                    <button
                      type="button"
                      popoverTarget={prPopoverId}
                      aria-label="檢視 6 維百分位說明"
                      title="檢視 6 維百分位說明"
                      className="anchor-trigger inline-flex cursor-pointer items-center justify-center rounded p-0.5 transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                    </button>
                    <div
                      id={prPopoverId}
                      popover="auto"
                      className="anchored-popover anchored-popover-start w-[min(22rem,calc(100vw-2rem))] p-3.5 text-xs"
                    >
                      <div className="hairline-b mb-2 flex items-center justify-between pb-1.5">
                        <strong style={{ color: "var(--ink-primary)" }}>{STOCK_DETAIL_COPY.radarHelpTitle}</strong>
                        <button
                          type="button"
                          popoverTarget={prPopoverId}
                          popoverTargetAction="hide"
                          aria-label="關閉說明"
                          className="cursor-pointer p-0.5"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <ul className="space-y-1 text-[11px] leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
                        <li>· <strong>波動穩定</strong>：日真實波幅比例由低至高排名</li>
                        <li>· <strong>現金殖利率</strong>：現金殖利率全市場排名</li>
                        <li>· <strong>營運獲利</strong>：單季毛利率與 ROE 全市場排名</li>
                        <li>· <strong>均線位階</strong>：收盤價相對月均線乖離排名</li>
                        <li>· <strong>籌碼集中</strong>：集保 400 張以上大戶持股排名</li>
                        <li>· <strong>市場流動性</strong>：日成交金額全市場排名</li>
                      </ul>
                      <p className="hairline-t mt-2 pt-1.5 text-[10px]" style={{ color: "var(--ink-muted)" }}>
                        {STOCK_DETAIL_COPY.radarHelpFooter}
                      </p>
                    </div>
                  </div>
                  {compareStock && (
                    <button
                      type="button"
                      onClick={() => setCompareTwinId(null)}
                      className="cursor-pointer text-xs underline"
                      style={{ color: "var(--warn-ink)" }}
                    >
                      取消對照 {compareStock.id}
                    </button>
                  )}
                </div>

                <RadarChart6D pr={stock.pr} comparePr={compareStock?.pr ?? null} />

                {compareStock && (
                  <div className="mt-2 text-center font-mono text-xs" style={{ color: "var(--warn-ink)" }}>
                    虛線對照：{compareStock.id} {compareStock.name}
                  </div>
                )}
              </section>

              <section className="cq-panel flex flex-col lg:col-span-7">
                <div className="hairline-b flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13px]">
                  <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
                    {STOCK_DETAIL_COPY.metricsTitle}
                  </span>
                </div>
                <div
                  className="cq-metrics-grid border-b text-[13px] tabular-nums"
                  style={{ borderColor: "var(--border-line)" }}
                >
                  {(
                    [
                      ["開盤 / 日區間", `開 ${fmtNum(stock.open)}`, `${fmtNum(stock.low)} – ${fmtNum(stock.high)}`],
                      ["月均價 / 乖離", fmtNum(stock.ma20), `乖離 ${fmtSigned(stock.ma20_bias, 1, "%")}`],
                      ["ATR14 波動", fmtNum(stock.atr14, 2), "日真實波幅"],
                      ["收盤位階 CLV", fmtNum(stock.clv, 2), "0 低檔 – 1 高檔"],
                      ["本益比 PE", fmtNum(stock.pe, 2), "近四季 TTM"],
                      ["股價淨值比 PB", fmtNum(stock.pb, 2), null],
                      ["現金殖利率", fmtNum(stock.div_yield, 2, "%"), null],
                      [`累計 EPS ${stock.fin_period ? `(${stock.fin_period})` : ""}`, fmtNum(stock.eps, 2), "當期累計"],
                      [`月營收 YoY ${stock.rev_ym ? `(${stock.rev_ym})` : ""}`, fmtSigned(stock.rev_yoy, 1, "%"), null],
                      ["月營收 MoM", fmtSigned(stock.rev_mom, 1, "%"), null],
                      [`毛利率 ${stock.fin_period ? `(${stock.fin_period})` : ""}`, fmtNum(stock.gross_margin, 1, "%"), null],
                      ["營業利益率", fmtNum(stock.op_margin, 1, "%"), null],
                      [`累計 ROE ${stock.fin_period ? `(${stock.fin_period})` : ""}`, fmtNum(stock.roe, 1, "%"), null],
                      ["資產負債比", fmtNum(stock.debt_ratio, 1, "%"), null],
                      ["400張大戶比", fmtNum(stock.whale_400_pct, 1, "%"), null],
                      ["50張以下比", fmtNum(stock.retail_50_pct, 1, "%"), null],
                    ] as [string, string, string | null][]
                  ).map(([k, v, sub]) => (
                    <div key={k} className="hairline-r hairline-b px-4 py-3">
                      <div className="truncate text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {k}
                      </div>
                      <div
                        className="mt-1 whitespace-nowrap font-mono text-[13px] font-semibold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        {v}
                      </div>
                      {sub && (
                        <div className="mt-0.5 whitespace-nowrap font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
                          {sub}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* 下半：高分位與異動檢核 */}
                <div className="grid flex-1 sm:grid-cols-2">
                  <div
                    className="hairline-b p-5 sm:border-b-0 sm:border-r"
                    style={{ borderColor: "var(--border-line)" }}
                  >
                    <div className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      {STOCK_DETAIL_COPY.highlightsTitle}
                    </div>
                    {stock.highlights.length > 0 ? (
                      <ul className="space-y-1.5 text-[13px]" style={{ color: "var(--ink-primary)" }}>
                        {stock.highlights.map((item, idx) => (
                          <li key={idx}>· {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                        {STOCK_DETAIL_COPY.highlightsEmpty}
                      </p>
                    )}
                  </div>

                  <div className="p-5">
                    <div className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      {STOCK_DETAIL_COPY.microstructureTitle}
                    </div>
                    {stock.checks.length > 0 ? (
                      <ul className="space-y-1.5 text-[13px]" style={{ color: "var(--warn-ink)" }}>
                        {stock.checks.map((item, idx) => (
                          <li key={idx}>· {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                        無處置、低流動性、放量收低或極端振幅標記。
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* 分頁 3：族群關聯與相似股 */}
          {sectionTab === "relations" && stock.flags.is_active_graph && (
            <div className="panel grid lg:grid-cols-2">
              <section
                className="hairline-b p-5 lg:border-b-0 lg:border-r"
                style={{ borderColor: "var(--border-line)" }}
              >
                <div className="mb-3 flex items-center justify-between text-[13px]">
                  <h2 className="font-bold" style={{ color: "var(--ink-primary)" }}>
                    結構相似標的
                  </h2>
                  <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                    點選「對比」疊加 6 維雷達
                  </span>
                </div>
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead>
                    <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                      <th className="pb-2 font-medium">標的</th>
                      <th className="pb-2 font-medium">產業</th>
                      <th className="pb-2 text-right font-medium">相似度</th>
                      <th className="pb-2 text-right font-medium">雷達對比</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                    {twins.slice(0, 6).map((tw) => {
                      const ts = stockMap.get(tw.id);
                      if (!ts) return null;
                      const active = compareTwinId === tw.id;
                      return (
                        <tr key={tw.id} className="living-row h-11" style={{ borderColor: "var(--border-line)" }}>
                          <td className="py-2">
                            <Link href={`/stock/${ts.id}/`} className="hover:underline">
                              <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                                {ts.id}
                              </span>{" "}
                              <span style={{ color: "var(--ink-secondary)" }}>{ts.name}</span>
                            </Link>
                          </td>
                          <td className="py-2 text-xs" style={{ color: "var(--ink-muted)" }}>
                            {ts.industry}
                          </td>
                          <td className="py-2 text-right font-mono font-semibold" style={{ color: "var(--accent)" }}>
                            {(tw.sim * 100).toFixed(1)}%
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCompareTwinId(active ? null : tw.id);
                                if (!active) setSectionTab("fundamentals");
                              }}
                              className="cursor-pointer text-xs font-medium underline underline-offset-2"
                              style={{ color: active ? "var(--warn-ink)" : "var(--accent)" }}
                            >
                              {active ? "取消" : "對比"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>

              <section className="p-5">
                <div className="mb-3 flex items-center justify-between text-[13px]">
                  <h2 className="font-bold" style={{ color: "var(--ink-primary)" }}>
                    關聯鄰居明細（前 6 檔）
                  </h2>
                  <Link
                    href={`/graph/?stock=${stock.id}`}
                    className="arrow-link inline-flex items-center gap-1 text-xs font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    <span>滿版圖譜</span>
                    <span className="arrow-icon" aria-hidden="true">→</span>
                  </Link>
                </div>
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead>
                    <tr className="hairline-b text-xs" style={{ color: "var(--ink-muted)" }}>
                      <th className="pb-2 font-medium">標的</th>
                      <th className="pb-2 text-right font-medium">同業</th>
                      <th className="pb-2 text-right font-medium">連動</th>
                      <th className="pb-2 text-right font-medium">籌碼</th>
                      <th className="pb-2 text-right font-medium">收盤</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                    {neighbors.slice(0, 6).map((nb) => {
                      const ns = stockMap.get(nb.id);
                      if (!ns) return null;
                      return (
                        <tr key={nb.id} className="living-row h-11" style={{ borderColor: "var(--border-line)" }}>
                          <td className="py-2">
                            <Link href={`/stock/${ns.id}/`} className="hover:underline">
                              <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                                {ns.id}
                              </span>{" "}
                              <span style={{ color: "var(--ink-secondary)" }}>{ns.name}</span>
                            </Link>
                          </td>
                          <td className="py-2 text-right font-mono" style={{ color: "var(--ink-muted)" }}>
                            {nb.ind >= 0.5 ? "Y" : "—"}
                          </td>
                          <td className="py-2 text-right font-mono">{nb.corr.toFixed(2)}</td>
                          <td className="py-2 text-right font-mono">{nb.chip.toFixed(2)}</td>
                          <td className="py-2 text-right font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                            {fmtNum(ns.close)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            </div>
          )}
        </AnimatedTabPanel>
      </section>
    </div>
  );
}
