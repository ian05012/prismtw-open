"use client";

import React, { Suspense, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, HelpCircle, SlidersHorizontal, X } from "lucide-react";
import {
  Interactive4DGraph,
  type GraphLayerConfig,
} from "@/components/Interactive4DGraph";
import { SlidingTabs } from "@/components/SlidingTabs";
import { GRAPH_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import { useAnimatedMount } from "@/lib/use-animated-mount";

type SideTab = "overview" | "peers" | "matrix";

function GraphWorkbenchInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { snapshot, stockMap, loading } = useSnapshot();

  const [viewMode, setViewMode] = useState<"ego" | "global">("ego");
  const [globalLimit, setGlobalLimit] = useState<number>(2500);
  const [globalIndustry, setGlobalIndustry] = useState<string>("ALL");
  const [centerId, setCenterId] = useState<string>("2330");
  const [selectedId, setSelectedId] = useState<string>("2330");
  const [sideTab, setSideTab] = useState<SideTab>("overview");
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const { mounted: sheetMounted, phase: sheetPhase } = useAnimatedMount(mobileSheetOpen, 210);
  const sheetDragStartY = useRef<number | null>(null);
  const methodDialogRef = useRef<HTMLDialogElement>(null);
  const methodTitleId = useId();
  const filterPopoverId = useId();

  // Safari <dialog closedby="any"> 漸進增強回退：於按下與放開皆在對話框外時關閉
  useEffect(() => {
    const dialog = methodDialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const [config, setConfig] = useState<GraphLayerConfig>({
    showInd: true,
    showCorr: true,
    showChip: true,
    showLeadLag: true,
    showTwins: true,
    twoHop: false,
    minWeight: 0.35,
  });

  useEffect(() => {
    const q = searchParams.get("stock");
    if (q && /^[1-9]\d{3}$/.test(q) && stockMap.has(q)) {
      setCenterId(q);
      setSelectedId(q);
      setViewMode("ego");
    } else if (snapshot && !stockMap.has(centerId)) {
      const fallback = snapshot.graph_meta.top_hub_ids[0] ?? "2330";
      setCenterId(fallback);
      setSelectedId(fallback);
    }
  }, [searchParams, stockMap, snapshot, centerId]);

  const switchCenter = (id: string) => {
    setCenterId(id);
    setSelectedId(id);
    setViewMode("ego");
    router.replace(`/graph/?stock=${id}`, { scroll: false });
  };

  const handleModeSwitch = (nextMode: "ego" | "global") => {
    setViewMode(nextMode);
  };

  if (loading || !snapshot) {
    return (
      <div
        className="flex h-[calc(100vh-80px)] flex-col items-center justify-center gap-2 font-mono text-xs"
        style={{ color: "var(--ink-muted)" }}
      >
        <h1 className="sr-only">{GRAPH_COPY.pageTitle}</h1>
        載入{GRAPH_COPY.pageTitle}...
      </div>
    );
  }

  const gm = snapshot.graph_meta;
  const centerStock = stockMap.get(centerId);
  const selectedStock = stockMap.get(selectedId) ?? centerStock;
  const neighbors = snapshot.graph_neighbors[centerId] ?? [];
  const peers = snapshot.gnn_twins[centerId] ?? [];
  const isNonActiveCenter = centerStock && !centerStock.flags.is_active_graph;

  const quickTabs = ["2330", "2317", "2454", "2382", "2881", ...gm.top_hub_ids.slice(0, 4)]
    .filter(
      (v, idx, arr) =>
        arr.indexOf(v) === idx && stockMap.get(v)?.flags.is_active_graph
    )
    .slice(0, 6);

  const activeIndustries = Array.from(
    new Set(
      snapshot.stocks
        .filter((s) => s.flags.is_active_graph)
        .map((s) => s.industry)
    )
  ).sort();

  return (
    <div
      className="flex h-[calc(100dvh-48px-56px-env(safe-area-inset-bottom))] flex-col overflow-hidden md:h-[calc(100dvh-70px)]"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <h1 className="sr-only">{GRAPH_COPY.pageTitle}</h1>
      {/* 極簡一體成型工具列：手機版單行橫滑＋「篩選」按鈕，桌機完整顯示 */}
      <div
        className="hairline-b flex shrink-0 items-center justify-between gap-3 px-3 md:flex-wrap md:px-4"
        style={{ backgroundColor: "var(--bg-panel)" }}
      >
        {/* 左側：底線式模式切換 + 熱門標的/規模切換（在 768px–1279px 絕不擠壓截斷） */}
        <div className="scroller flex min-w-0 flex-1 items-center gap-3 overflow-x-auto xl:flex-initial xl:gap-4">
          <div className="shrink-0">
            <SlidingTabs
              variant="underline"
              ariaLabel="關聯圖譜模式切換"
              value={viewMode}
              onChange={(next) => handleModeSwitch(next)}
              items={[
                { id: "ego", label: "個股關聯網路" },
                { id: "global", label: "全市場關聯圖譜" },
              ]}
            />
          </div>

          <span
            className="h-4 w-px shrink-0"
            style={{ backgroundColor: "var(--border-line)" }}
          />

          {viewMode === "ego" ? (
            <div className="shrink-0">
              <SlidingTabs
                variant="underline"
                compact
                ariaLabel="熱門指標股快速切換"
                value={centerId}
                onChange={(id) => switchCenter(id)}
                items={quickTabs.map((id) => ({
                  id,
                  label: `${id} ${stockMap.get(id)?.name ?? ""}`.trim(),
                }))}
              />
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-3">
              <SlidingTabs
                variant="underline"
                compact
                ariaLabel="全市場節點規模"
                value={String(globalLimit)}
                onChange={(val) => setGlobalLimit(Number(val))}
                items={[
                  { id: "150", label: "Top 150" },
                  { id: "400", label: "Top 400" },
                  { id: "2500", label: `全市場 ${gm.active_nodes}` },
                ]}
              />

              <select
                value={globalIndustry}
                onChange={(e) => setGlobalIndustry(e.target.value)}
                aria-label="產業聚落篩選"
                className="select-aligned hidden bg-transparent text-xs outline-none md:inline-block"
                style={{
                  borderBottom: "1px solid var(--border-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                <option value="ALL">全部產業聚落</option>
                {activeIndustries.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 手機與中型視窗（< 1280px）精簡「篩選」按鈕，避免 786px–1024px 擠壓左側按鈕 */}
        <div className="flex shrink-0 items-center gap-1.5 py-1 xl:hidden">
          <button
            type="button"
            popoverTarget={filterPopoverId}
            className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium"
            style={{
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>篩選</span>
          </button>
          <button
            type="button"
            onClick={() => methodDialogRef.current?.showModal()}
            aria-label="模型與方法論說明"
            className="flex h-8 w-8 cursor-pointer items-center justify-center"
            style={{ color: "var(--ink-muted)" }}
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <div
            id={filterPopoverId}
            popover="auto"
            className="anchored-popover w-[min(21rem,calc(100vw-2rem))] rounded-[4px] p-4 text-xs"
          >
            <div className="hairline-b mb-3 flex items-center justify-between pb-2">
              <strong className="text-xs font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
                圖層開關與關聯門檻
              </strong>
              <button
                type="button"
                popoverTarget={filterPopoverId}
                popoverTargetAction="hide"
                aria-label="關閉篩選"
                className="btn-icon-soft btn-icon-close flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px]"
                style={{ color: "var(--ink-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: "showInd" as const, label: "同產業", dot: "var(--dim-ind)" },
                { key: "showCorr" as const, label: "價格連動", dot: "var(--dim-corr)" },
                { key: "showChip" as const, label: "籌碼共現", dot: "var(--dim-chip)" },
                { key: "showLeadLag" as const, label: "先後連動", dot: "var(--dim-ll)" },
                { key: "showTwins" as const, label: "相似標的", dot: "var(--dim-twin)" },
                { key: "twoHop" as const, label: "二階延伸", dot: "var(--ink-secondary)" },
              ].map((item) => {
                const on = config[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className="chip-tactile flex h-9 cursor-pointer items-center justify-between gap-1.5 rounded-[4px] px-2.5 text-left text-xs"
                    style={{
                      border: on
                        ? "1.5px solid var(--ink-primary)"
                        : "1px dashed var(--border-strong)",
                      backgroundColor: on ? "var(--accent-soft)" : "transparent",
                      color: on ? "var(--ink-primary)" : "var(--ink-muted)",
                      fontWeight: on ? 600 : 400,
                      opacity: on ? 1 : 0.62,
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: on ? item.dot : "transparent",
                          border: on ? "none" : "1.5px solid var(--ink-faint)",
                        }}
                      />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className="font-mono text-[10px]"
                      style={{ color: on ? "var(--accent-ink)" : "var(--ink-faint)" }}
                    >
                      {on ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>
            <label className="hairline-t mt-3.5 block space-y-1.5 pt-3">
              <div className="flex justify-between text-[11px]" style={{ color: "var(--ink-muted)" }}>
                <span>最低關聯門檻</span>
                <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                  {config.minWeight.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.85}
                step={0.05}
                value={config.minWeight}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, minWeight: parseFloat(e.target.value) }))
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>
        </div>

        {/* 寬螢幕（>= 1280px）右側：全中文圖層開關 + 門檻微調 + ? 方法論說明 */}
        <div className="hidden flex-wrap items-center gap-3 py-1.5 xl:flex">
          {[
            { key: "showInd" as const, label: "同產業", dot: "var(--dim-ind)" },
            { key: "showCorr" as const, label: "價格連動", dot: "var(--dim-corr)" },
            { key: "showChip" as const, label: "籌碼共現", dot: "var(--dim-chip)" },
            { key: "showLeadLag" as const, label: "先後連動", dot: "var(--dim-ll)" },
            { key: "showTwins" as const, label: "相似標的", dot: "var(--dim-twin)" },
            { key: "twoHop" as const, label: "二階延伸", dot: "var(--ink-secondary)" },
          ].map((item) => {
            const on = config[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11px] font-medium transition-opacity"
                style={{
                  color: on ? "var(--ink-primary)" : "var(--ink-muted)",
                  opacity: on ? 1 : 0.45,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: on ? item.dot : "var(--border-strong)",
                  }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          <span
            className="hidden h-3.5 w-px sm:inline-block"
            style={{ backgroundColor: "var(--border-line)" }}
          />

          <label
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px]"
            style={{ color: "var(--ink-muted)" }}
          >
            <span>門檻</span>
            <input
              type="range"
              min={0.1}
              max={0.85}
              step={0.05}
              value={config.minWeight}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  minWeight: parseFloat(e.target.value),
                }))
              }
              className="w-16 accent-[var(--ink-primary)]"
              aria-label="關聯邊最低門檻"
            />
            <span
              className="w-7 text-right font-mono"
              style={{ color: "var(--ink-primary)" }}
            >
              {config.minWeight.toFixed(2)}
            </span>
          </label>

          <button
            type="button"
            onClick={() => methodDialogRef.current?.showModal()}
            aria-label="模型與方法論說明"
            title="模型與方法論說明"
            className="cursor-pointer p-1 transition-colors hover:text-[var(--ink-primary)]"
            style={{ color: "var(--ink-muted)" }}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 主工作區：左側 ≥76% 滿版畫布 + 桌機右側純平面欄 / 手機單擊彈出 Bottom Sheet */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {isNonActiveCenter && viewMode === "ego" ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <p
                className="text-sm font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                {centerStock.id} {centerStock.name} 未納入當日結構關聯運算
              </p>
              <p className="mt-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                {centerStock.flags.is_punished
                  ? "分盤處置有價證券排除於圖譜運算。"
                  : "日成交額低於 1,000 萬流動性門檻。"}
              </p>
              <Link
                href={`/stock/${centerStock.id}/`}
                className="mt-3 text-xs font-medium underline underline-offset-4"
                style={{ color: "var(--ink-primary)" }}
              >
                前往個股 6 維統計報表 →
              </Link>
            </div>
          ) : (
            <Interactive4DGraph
              mode={viewMode}
              centerId={centerId}
              stockMap={stockMap}
              neighborsMap={snapshot.graph_neighbors}
              twinsMap={snapshot.gnn_twins}
              globalEdges={gm.global_edges}
              topHubIds={gm.top_hub_ids}
              config={config}
              onSelectNode={(id) => {
                setSelectedId(id);
                setMobileSheetOpen(true);
              }}
              onFocusCenter={(id) => switchCenter(id)}
              fillParent
              globalLimit={globalLimit}
              globalIndustry={globalIndustry}
            />
          )}
        </div>

        {/* 桌機右側純平面投研欄：Container Query 自適應，全以 1px hairline 分隔 */}
        <aside
          className="cq-panel hidden w-full shrink-0 flex-col lg:flex lg:w-[308px] xl:w-[332px] lg:border-l"
          style={{
            backgroundColor: "var(--bg-panel)",
            borderColor: "var(--border-line)",
          }}
        >
          {/* 底線式三頁籤（滑動指示條 + 內容 160ms 微幅上移淡入） */}
          <div className="hairline-b px-2 pt-1">
            <SlidingTabs
              variant="underline"
              ariaLabel="節點檢視分頁"
              value={sideTab}
              onChange={setSideTab}
              items={[
                { id: "overview", label: "節點概況" },
                { id: "peers", label: "相似標的" },
                { id: "matrix", label: "關聯明細" },
              ]}
            />
          </div>

          <div key={sideTab} className="tab-panel-enter scroller flex-1 overflow-y-auto px-4 py-4">
            {sideTab === "overview" && selectedStock && (
              <div className="space-y-5">
                {/* 標的標頭 */}
                <div className="hairline-b flex items-start justify-between gap-2 pb-3.5">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className="font-mono text-base font-bold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        {selectedStock.id}
                      </span>
                      <span
                        className="text-base font-bold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        {selectedStock.name}
                      </span>
                    </div>
                    <div
                      className="mt-0.5 text-[11px]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {selectedStock.market} · {selectedStock.industry}
                    </div>
                  </div>

                  <Link
                    href={`/stock/${selectedStock.id}/`}
                    className="arrow-link inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-medium"
                    style={{ color: "var(--accent-ink)" }}
                  >
                    <span>個股報表</span>
                    <ArrowUpRight className="arrow-icon h-3.5 w-3.5" />
                  </Link>
                </div>

                {/* 關鍵指標 2x2 純平面細線矩陣（隨側欄容器寬度自適應） */}
                <div
                  className="cq-inspector-stats border-b text-xs tabular-nums"
                  style={{ borderColor: "var(--border-line)" }}
                >
                  <div
                    className="hairline-r hairline-b pb-3 pr-3"
                  >
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      盤後收盤
                    </div>
                    <div
                      className="mt-1 font-mono text-base font-bold"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {fmtNum(selectedStock.close)}
                    </div>
                    <div
                      className="font-mono text-[11px]"
                      style={{
                        color:
                          selectedStock.ret_1d === null
                            ? "var(--ink-muted)"
                            : selectedStock.ret_1d > 0
                            ? "var(--pos-ink)"
                            : selectedStock.ret_1d < 0
                            ? "var(--neg-ink)"
                            : "var(--ink-muted)",
                      }}
                    >
                      {fmtSigned(selectedStock.ret_1d, 2, "%")}
                    </div>
                  </div>

                  <div className="hairline-b pb-3 pl-3">
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      網路核心位階
                    </div>
                    <div
                      className="mt-1 font-mono text-base font-bold"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {selectedStock.gnn
                        ? `${selectedStock.gnn.pagerank_pr.toFixed(0)}%`
                        : "—"}
                    </div>
                    <div
                      className="font-mono text-[11px]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      連結數 {selectedStock.gnn?.degree ?? 0}
                    </div>
                  </div>

                  <div className="hairline-r pt-3 pb-3 pr-3">
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      跨產業橋接
                    </div>
                    <div
                      className="mt-1 font-mono text-sm font-semibold"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {selectedStock.gnn
                        ? `${(selectedStock.gnn.bridge_ratio * 100).toFixed(0)}%`
                        : "—"}
                    </div>
                  </div>

                  <div className="pt-3 pb-3 pl-3">
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      動態社群
                    </div>
                    <div
                      className="mt-1 font-mono text-sm font-semibold"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      #{selectedStock.gnn?.community_id ?? "—"}
                      <span
                        className="ml-1 text-[11px] font-normal"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        ({selectedStock.gnn?.community_size ?? 0})
                      </span>
                    </div>
                  </div>
                </div>

                {selectedStock.id !== centerId &&
                  selectedStock.flags.is_active_graph && (
                    <button
                      type="button"
                      onClick={() => switchCenter(selectedStock.id)}
                      className="w-full cursor-pointer rounded py-1.5 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: "var(--ink-primary)",
                        color: "var(--bg-panel)",
                      }}
                    >
                      設 {selectedStock.id} {selectedStock.name} 為中心
                    </button>
                  )}

                {/* 6 維全市場統計分位（明確非評分） */}
                <div>
                  <div
                    className="mb-2.5 text-[11px] font-semibold"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {GRAPH_COPY.prSectionTitle}
                  </div>
                  <div className="space-y-2.5 text-xs tabular-nums">
                    {[
                      ["波動穩定", selectedStock.pr.low_vol],
                      ["現金殖利率", selectedStock.pr.dividend],
                      ["營運獲利", selectedStock.pr.profitability],
                      ["均線位階", selectedStock.pr.trend_pos],
                      ["籌碼集中", selectedStock.pr.chip_conc],
                      ["市場流動性", selectedStock.pr.liquidity],
                    ].map(([lbl, val]) => {
                      const num = typeof val === "number" ? val : null;
                      return (
                        <div key={String(lbl)} className="flex items-center gap-2.5">
                          <span
                            className="w-16 shrink-0 text-[11px]"
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            {lbl}
                          </span>
                          <div
                            className="h-1 flex-1 overflow-hidden"
                            style={{ backgroundColor: "var(--border-line)" }}
                          >
                            <div
                              className="h-full"
                              style={{
                                width: `${num ?? 0}%`,
                                backgroundColor: "var(--dim-ind)",
                              }}
                            />
                          </div>
                          <span
                            className="w-7 text-right font-mono text-[11px] font-medium"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {num !== null ? num.toFixed(0) : "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 核心財務與籌碼明細（純 1px 底線列表） */}
                <div className="hairline-t pt-4">
                  <div
                    className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    盤後關鍵指標
                  </div>
                  <div
                    className="divide-y text-[11px] tabular-nums"
                    style={{ borderColor: "var(--border-line)" }}
                  >
                    {[
                      ["成交金額", `${fmtNum(selectedStock.trade_value_m, 1)}M`],
                      ["本益比 PE", fmtNum(selectedStock.pe, 1)],
                      ["現金殖利率", fmtNum(selectedStock.div_yield, 2, "%")],
                      ["月營收 YoY", fmtSigned(selectedStock.rev_yoy, 1, "%")],
                      ["毛利率", fmtNum(selectedStock.gross_margin, 1, "%")],
                      ["400張大戶比", fmtNum(selectedStock.whale_400_pct, 1, "%")],
                    ].map(([k, v]) => (
                      <div
                        key={k}
                        className="flex justify-between py-1.5"
                        style={{ borderColor: "var(--border-line)" }}
                      >
                        <span style={{ color: "var(--ink-muted)" }}>{k}</span>
                        <span
                          className="font-mono font-medium"
                          style={{ color: "var(--ink-primary)" }}
                        >
                          {v}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {sideTab === "peers" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className="font-semibold"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    結構相似標的 · {centerId}
                  </span>
                  <span style={{ color: "var(--ink-muted)" }}>結構相似度</span>
                </div>

                <div
                  className="divide-y"
                  style={{ borderColor: "var(--border-line)" }}
                >
                  {peers.map((tw) => {
                    const st = stockMap.get(tw.id);
                    if (!st) return null;
                    return (
                      <div
                        key={tw.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                        style={{ borderColor: "var(--border-line)" }}
                      >
                        <button
                          type="button"
                          onClick={() => switchCenter(st.id)}
                          className="min-w-0 flex-1 cursor-pointer text-left hover:underline"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono font-semibold"
                              style={{ color: "var(--ink-primary)" }}
                            >
                              {st.id}
                            </span>
                            <span
                              className="truncate"
                              style={{ color: "var(--ink-secondary)" }}
                            >
                              {st.name}
                            </span>
                          </div>
                          <div
                            className="text-[11px]"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {st.industry} · {fmtNum(st.close)}
                          </div>
                        </button>
                        <span
                          className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
                          style={{ color: "var(--accent)" }}
                        >
                          {(tw.sim * 100).toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="hairline-t pt-4">
                  <div
                    className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    動態社群分群
                  </div>
                  <div
                    className="divide-y"
                    style={{ borderColor: "var(--border-line)" }}
                  >
                    {gm.communities.slice(0, 6).map((c) => (
                      <div
                        key={c.id}
                        className="py-2 text-[11px]"
                        style={{ borderColor: "var(--border-line)" }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="font-medium"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {c.label}
                          </span>
                          <span
                            className="font-mono"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {c.size}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                          {c.hub_ids.map((hid) => (
                            <button
                              key={hid}
                              type="button"
                              onClick={() => switchCenter(hid)}
                              className="cursor-pointer font-mono text-[10px] hover:underline"
                              style={{ color: "var(--accent)" }}
                            >
                              {hid} {stockMap.get(hid)?.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {sideTab === "matrix" && (
              <div>
                <div
                  className="mb-2.5 text-[11px] font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  多維關聯明細 · {centerId} {centerStock?.name}
                </div>
                <table className="w-full text-left text-[11px] tabular-nums">
                  <thead>
                    <tr
                      className="hairline-b"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      <th className="pb-1.5 font-medium">標的</th>
                      <th className="pb-1.5 text-right font-medium">同業</th>
                      <th className="pb-1.5 text-right font-medium">連動</th>
                      <th className="pb-1.5 text-right font-medium">籌碼</th>
                      <th className="pb-1.5 text-right font-medium">先後</th>
                    </tr>
                  </thead>
                  <tbody
                    className="divide-y"
                    style={{ borderColor: "var(--border-line)" }}
                  >
                    {neighbors.map((nb) => {
                      const st = stockMap.get(nb.id);
                      if (!st) return null;
                      return (
                        <tr
                          key={nb.id}
                          style={{ borderColor: "var(--border-line)" }}
                          className="hover:bg-[var(--bg-subtle)]"
                        >
                          <td className="py-1.5">
                            <button
                              type="button"
                              onClick={() => switchCenter(st.id)}
                              className="cursor-pointer text-left hover:underline"
                            >
                              <span
                                className="font-mono font-semibold"
                                style={{ color: "var(--ink-primary)" }}
                              >
                                {st.id}
                              </span>{" "}
                              <span style={{ color: "var(--ink-secondary)" }}>
                                {st.name}
                              </span>
                            </button>
                          </td>
                          <td
                            className="py-1.5 text-right font-mono"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {nb.ind >= 0.5 ? "Y" : "—"}
                          </td>
                          <td
                            className="py-1.5 text-right font-mono"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {nb.corr.toFixed(2)}
                          </td>
                          <td
                            className="py-1.5 text-right font-mono"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {nb.chip.toFixed(2)}
                          </td>
                          <td
                            className="py-1.5 text-right font-mono"
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            {gm.has_leadlag
                              ? Math.max(nb.ll_out, nb.ll_in).toFixed(2)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </aside>

        {/* 手機／平板專屬 Bottom Sheet（雙幀延遲卸載：平滑上滑進場＋平滑下滑收合） */}
        {sheetMounted && selectedStock && (
          <div
            data-phase={sheetPhase}
            className="anim-sheet-bottom hairline-t absolute inset-x-0 bottom-0 z-30 flex max-h-[58dvh] flex-col lg:hidden"
            style={{
              backgroundColor: "var(--bg-panel)",
              borderColor: "var(--border-strong)",
            }}
            onTouchStart={(e) => {
              sheetDragStartY.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = sheetDragStartY.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              if (startY !== null && endY !== null && endY - startY > 56) {
                setMobileSheetOpen(false);
              }
              sheetDragStartY.current = null;
            }}
          >
            {/* 拖曳把手 */}
            <div className="flex justify-center pt-2 pb-1">
              <span className="h-1 w-10 rounded-full" style={{ backgroundColor: "var(--border-strong)" }} />
            </div>

            <div className="hairline-b flex items-center justify-between px-4 pb-2.5">
              <div className="min-w-0 truncate">
                <span className="font-mono text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                  {selectedStock.id}
                </span>{" "}
                <span className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                  {selectedStock.name}
                </span>
                <span className="ml-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {selectedStock.industry}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="關閉節點資訊抽屜"
                className="btn-icon-soft btn-icon-close flex h-9 w-9 cursor-pointer items-center justify-center rounded"
                style={{ color: "var(--ink-muted)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="scroller flex-1 space-y-3 overflow-y-auto px-4 py-3 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>收盤價</div>
                  <div className="font-bold" style={{ color: "var(--ink-primary)" }}>
                    {fmtNum(selectedStock.close)}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>漲跌幅</div>
                  <div
                    className="font-bold"
                    style={{
                      color:
                        selectedStock.ret_1d === null
                          ? "var(--ink-faint)"
                          : selectedStock.ret_1d > 0
                          ? "var(--pos-ink)"
                          : selectedStock.ret_1d < 0
                          ? "var(--neg-ink)"
                          : "var(--ink-muted)",
                    }}
                  >
                    {fmtSigned(selectedStock.ret_1d, 2, "%")}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[11px]" style={{ color: "var(--ink-muted)" }}>核心位階</div>
                  <div className="font-bold" style={{ color: "var(--accent-ink)" }}>
                    {selectedStock.gnn ? `PR ${selectedStock.gnn.pagerank_pr.toFixed(0)}` : "—"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    switchCenter(selectedStock.id);
                    setMobileSheetOpen(false);
                  }}
                  className="btn-outline-tactile flex h-11 cursor-pointer items-center justify-center rounded-[4px] text-xs font-semibold"
                  style={{
                    border: "1px solid var(--border-strong)",
                    color: "var(--ink-primary)",
                  }}
                >
                  設為探索中心
                </button>
                <Link
                  href={`/stock/${selectedStock.id}/`}
                  className="btn-tactile arrow-link flex h-11 items-center justify-center gap-1 rounded-[4px] text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--ink-primary)",
                    color: "var(--bg-panel)",
                  }}
                >
                  <span>進入個股頁</span>
                  <ArrowUpRight className="arrow-icon h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 原生 Top-Layer <dialog> 方法論說明（精簡版） */}
      <dialog
        ref={methodDialogRef}
        aria-labelledby={methodTitleId}
        className="native-dialog w-full"
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="p-5">
          <div className="hairline-b flex items-center justify-between pb-3">
            <h2
              id={methodTitleId}
              className="text-sm font-bold"
              style={{ color: "var(--ink-primary)" }}
            >
              {GRAPH_COPY.helpDialog.title}
            </h2>
            <form method="dialog">
              <button
                type="submit"
                autoFocus
                className="cursor-pointer p-1 transition-colors hover:text-[var(--ink-primary)]"
                style={{ color: "var(--ink-muted)" }}
                aria-label="關閉說明"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          </div>
          <div
            className="mt-3 space-y-3 text-xs leading-relaxed"
            style={{ color: "var(--ink-secondary)" }}
          >
            <div>
              <p className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                {GRAPH_COPY.helpDialog.edgesLabel}
              </p>
              <p className="mt-1">{GRAPH_COPY.helpDialog.edgesBody}</p>
              <ul className="mt-2 space-y-2 border-l pl-3" style={{ borderColor: "var(--border-line)" }}>
                {GRAPH_COPY.helpDialog.edgeDetails.map((ed) => (
                  <li key={ed.key} className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--ink-primary)" }}>
                      <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: ed.colorVar }}
                      />
                      <span>{ed.name}</span>
                    </div>
                    <p>{ed.desc}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="hairline-t space-y-2 pt-2.5">
              <p>
                <strong style={{ color: "var(--ink-primary)" }}>{GRAPH_COPY.helpDialog.peersLabel}</strong>
                {GRAPH_COPY.helpDialog.peersBody}
              </p>
              <p>
                <strong style={{ color: "var(--ink-primary)" }}>{GRAPH_COPY.helpDialog.visualLabel}</strong>
                {GRAPH_COPY.helpDialog.visualBody}
              </p>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export default function GraphPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex h-[60vh] items-center justify-center font-mono text-xs"
          style={{ color: "var(--ink-muted)" }}
        >
          <h1 className="sr-only">{GRAPH_COPY.pageTitle}</h1>
          載入{GRAPH_COPY.pageTitle}...
        </div>
      }
    >
      <GraphWorkbenchInner />
    </Suspense>
  );
}
