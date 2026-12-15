"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useSnapshot } from "@/lib/snapshot-context";
import type { StockRecord } from "@/lib/types";

type MarketFilter = "ALL" | "TWSE" | "TPEx";
type SizeMetric = "turnover" | "adv20";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LayoutItem<T> extends Rect {
  data: T;
  value: number;
}

/**
 * Bruls–Huizing–van Wijk Squarified Treemap layout
 * 確保每個產業區塊與個股方塊都盡可能接近正方形，畫面緊湊且字體清晰不變形。
 */
function squarify<T>(items: Array<{ data: T; value: number }>, bounds: Rect): LayoutItem<T>[] {
  const valid = items
    .filter((it) => Number.isFinite(it.value) && it.value > 0)
    .sort((a, b) => b.value - a.value);
  if (valid.length === 0 || bounds.w <= 0 || bounds.h <= 0) return [];

  const totalValue = valid.reduce((acc, it) => acc + it.value, 0);
  const totalArea = bounds.w * bounds.h;
  const scaled = valid.map((it) => ({
    ...it,
    area: (it.value / totalValue) * totalArea,
  }));

  const results: LayoutItem<T>[] = [];
  let cur: Rect = { ...bounds };
  let idx = 0;

  const worstRatio = (row: typeof scaled, shortSide: number): number => {
    if (row.length === 0 || shortSide <= 0) return Infinity;
    let sum = 0;
    let minA = Infinity;
    let maxA = 0;
    for (const r of row) {
      sum += r.area;
      if (r.area < minA) minA = r.area;
      if (r.area > maxA) maxA = r.area;
    }
    if (minA <= 0) return Infinity;
    const s2 = shortSide * shortSide;
    const sum2 = sum * sum;
    return Math.max((s2 * maxA) / sum2, sum2 / (s2 * minA));
  };

  const layoutRow = (row: typeof scaled) => {
    const rowSum = row.reduce((acc, it) => acc + it.area, 0);
    if (rowSum <= 0 || cur.w <= 0 || cur.h <= 0) return;

    if (cur.w >= cur.h) {
      // 垂直切出一欄（左側）
      const colW = rowSum / cur.h;
      let y = cur.y;
      for (const it of row) {
        const h = colW > 0 ? it.area / colW : 0;
        results.push({ data: it.data, value: it.value, x: cur.x, y, w: colW, h });
        y += h;
      }
      cur = { x: cur.x + colW, y: cur.y, w: Math.max(0, cur.w - colW), h: cur.h };
    } else {
      // 水平切出一列（上方）
      const rowH = rowSum / cur.w;
      let x = cur.x;
      for (const it of row) {
        const w = rowH > 0 ? it.area / rowH : 0;
        results.push({ data: it.data, value: it.value, x, y: cur.y, w, h: rowH });
        x += w;
      }
      cur = { x: cur.x, y: cur.y + rowH, w: cur.w, h: Math.max(0, cur.h - rowH) };
    }
  };

  let row: typeof scaled = [];
  while (idx < scaled.length) {
    const shortSide = Math.min(cur.w, cur.h);
    const next = scaled[idx];
    if (row.length === 0) {
      row.push(next);
      idx++;
    } else {
      const curWorst = worstRatio(row, shortSide);
      const nextWorst = worstRatio([...row, next], shortSide);
      if (nextWorst <= curWorst) {
        row.push(next);
        idx++;
      } else {
        layoutRow(row);
        row = [];
      }
    }
  }
  if (row.length > 0) {
    layoutRow(row);
  }

  return results;
}

/** 台股紅漲綠跌階梯色階（對齊經典熱力圖清晰可讀的飽和度） */
function getTileColor(ret: number | null | undefined): string {
  if (ret === null || ret === undefined || !Number.isFinite(ret)) return "#94A3B8";
  if (Math.abs(ret) < 0.005) return "#B8BFC9"; // 0.00% 中性灰
  if (ret >= 9.0) return "#B91C1C";
  if (ret >= 6.0) return "#DC2626";
  if (ret >= 3.5) return "#E53E3E";
  if (ret >= 1.5) return "#EC6268";
  if (ret > 0) return "#F27980";
  if (ret <= -9.0) return "#065F46";
  if (ret <= -6.0) return "#047857";
  if (ret <= -3.5) return "#118A56";
  if (ret <= -1.5) return "#2FA36B";
  return "#47B57E";
}

const LEGEND_STEPS = [
  { label: "-10%", color: "#065F46" },
  { label: "-6%", color: "#047857" },
  { label: "-3%", color: "#118A56" },
  { label: "-1%", color: "#47B57E" },
  { label: "0%", color: "#B8BFC9" },
  { label: "+1%", color: "#F27980" },
  { label: "+3%", color: "#EC6268" },
  { label: "+6%", color: "#DC2626" },
  { label: "+10%", color: "#B91C1C" },
];

function shortIndustryName(ind: string): string {
  return ind
    .replace(/工業$/, "")
    .replace(/設備業$/, "")
    .replace(/保險業$/, "")
    .replace(/業$/, "");
}

interface SectorGroup {
  industry: string;
  totalValue: number;
  stocks: Array<{ stock: StockRecord; value: number }>;
}

export function MarketTreemapHeatmap() {
  const router = useRouter();
  const { snapshot, loading } = useSnapshot();
  const containerRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(1120);
  const [market, setMarket] = useState<MarketFilter>("ALL");
  const [sizeMetric, setSizeMetric] = useState<SizeMetric>("turnover");
  const [zoomIndustry, setZoomIndustry] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{
    stock: StockRecord;
    clientX: number;
    clientY: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 120) setBoxWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isMobile = boxWidth < 640;
  const chartHeight = isMobile ? 540 : Math.max(540, Math.min(680, Math.round(boxWidth * 0.54)));

  const sectorGroups = useMemo<SectorGroup[]>(() => {
    if (!snapshot) return [];
    const byInd = new Map<string, Array<{ stock: StockRecord; value: number }>>();

    for (const s of snapshot.stocks) {
      if (market !== "ALL" && s.market !== market) continue;
      const val =
        sizeMetric === "adv20"
          ? Number(s.adv_20d_m ?? s.trade_value_m ?? 0)
          : Number(s.trade_value_m ?? 0);
      if (!Number.isFinite(val) || val <= 0) continue;
      const ind = s.industry || "其他";
      const list = byInd.get(ind);
      if (list) list.push({ stock: s, value: val });
      else byInd.set(ind, [{ stock: s, value: val }]);
    }

    const groups: SectorGroup[] = [];
    for (const [industry, list] of byInd.entries()) {
      list.sort((a, b) => b.value - a.value);
      const totalValue = list.reduce((acc, x) => acc + x.value, 0);
      if (totalValue <= 0) continue;
      groups.push({ industry, totalValue, stocks: list });
    }
    groups.sort((a, b) => b.totalValue - a.totalValue);

    if (zoomIndustry) {
      const found = groups.find((g) => g.industry === zoomIndustry);
      return found ? [{ ...found, stocks: found.stocks.slice(0, 80) }] : [];
    }

    // 保留前 18 大主要產業，其餘歸入「其他」以維持整齊比例
    const maxSectors = isMobile ? 12 : 18;
    const top = groups.slice(0, maxSectors).map((g, idx) => ({
      ...g,
      stocks: g.stocks.slice(0, idx < 4 ? 22 : idx < 10 ? 14 : 8),
    }));
    const rest = groups.slice(maxSectors);
    if (rest.length > 0) {
      const restStocks = rest
        .flatMap((g) => g.stocks)
        .sort((a, b) => b.value - a.value)
        .slice(0, 12);
      const restVal = rest.reduce((acc, g) => acc + g.totalValue, 0);
      if (restStocks.length > 0 && restVal > 0) {
        top.push({ industry: "其他", totalValue: restVal, stocks: restStocks });
      }
    }
    return top;
  }, [snapshot, market, sizeMetric, zoomIndustry, isMobile]);

  const layout = useMemo(() => {
    const sectorRects = squarify(
      sectorGroups.map((g) => ({ data: g, value: g.totalValue })),
      { x: 0, y: 0, w: boxWidth, h: chartHeight }
    );

    const HEADER_H = 19;
    const PAD = 2;

    return sectorRects.map((sr) => {
      const innerX = sr.x + PAD;
      const innerY = sr.y + HEADER_H;
      const innerW = Math.max(0, sr.w - PAD * 2);
      const innerH = Math.max(0, sr.h - HEADER_H - PAD);
      const stockRects = squarify(
        sr.data.stocks.map((st) => ({ data: st.stock, value: st.value })),
        { x: innerX, y: innerY, w: innerW, h: innerH }
      );
      return {
        sector: sr.data,
        rect: sr,
        stocks: stockRects,
      };
    });
  }, [sectorGroups, boxWidth, chartHeight]);

  if (loading || !snapshot) {
    return (
      <div className="panel space-y-3 p-5">
        <div className="text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
          載入全市場樹狀熱力圖中...
        </div>
        <div
          className="h-[480px] w-full animate-pulse rounded-[4px]"
          style={{ backgroundColor: "var(--bg-hover)" }}
        />
      </div>
    );
  }

  return (
    <section className="panel overflow-hidden p-3 sm:p-4">
      {/* 頂部控制列：面積條件 + 市／櫃切換 + 單一產業返回鈕 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {zoomIndustry ? (
            <button
              type="button"
              onClick={() => setZoomIndustry(null)}
              className="btn-outline-tactile inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] px-2.5 text-xs font-semibold"
              style={{
                border: "1px solid var(--border-strong)",
                color: "var(--ink-primary)",
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回全市場</span>
            </button>
          ) : null}

          <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
            {zoomIndustry ? `${zoomIndustry} 個股熱力圖` : "台股產業熱力圖"}
          </span>

          <div
            className="inline-flex overflow-hidden rounded-[4px] text-[11px]"
            style={{ border: "1px solid var(--border-line)" }}
          >
            {(
              [
                { id: "turnover", label: "面積：當日成交額" },
                { id: "adv20", label: "20 日均量" },
              ] as const
            ).map((opt) => {
              const active = sizeMetric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSizeMetric(opt.id)}
                  className="cursor-pointer px-2.5 py-1 font-medium transition-colors"
                  style={{
                    backgroundColor: active ? "var(--bg-subtle)" : "transparent",
                    color: active ? "var(--ink-primary)" : "var(--ink-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex overflow-hidden rounded-[4px] text-[11px]"
            style={{ border: "1px solid var(--border-line)" }}
          >
            {(
              [
                { id: "ALL", label: "全" },
                { id: "TWSE", label: "市" },
                { id: "TPEx", label: "櫃" },
              ] as const
            ).map((opt) => {
              const active = market === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMarket(opt.id);
                    setZoomIndustry(null);
                  }}
                  className="cursor-pointer px-2.5 py-1 font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? "var(--bg-subtle)" : "transparent",
                    color: active ? "var(--pos-ink)" : "var(--ink-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {snapshot.data_date} · 點擊產業名稱放大、點擊個股進入分析
        </span>
      </div>

      {/* 主樹狀熱力圖畫布 */}
      <div
        ref={containerRef}
        className="relative w-full select-none overflow-hidden rounded-[3px]"
        style={{
          height: chartHeight,
          backgroundColor: "var(--bg-panel)",
        }}
        onMouseLeave={() => setHovered(null)}
      >
        {layout.map(({ sector, rect, stocks }) => {
          const labelW = Math.max(0, rect.w - 6);
          const showHeader = rect.w >= 34 && rect.h >= 24;
          const displayInd = shortIndustryName(sector.industry);

          return (
            <div
              key={sector.industry}
              className="absolute overflow-hidden"
              style={{
                left: rect.x,
                top: rect.y,
                width: rect.w,
                height: rect.h,
              }}
            >
              {/* 產業群組標題列 */}
              {showHeader && (
                <button
                  type="button"
                  onClick={() =>
                    setZoomIndustry((prev) =>
                      prev === sector.industry ? null : sector.industry
                    )
                  }
                  title={`點擊聚焦「${sector.industry}」（成交 ${(sector.totalValue / 100).toFixed(1)} 億）`}
                  className="flex h-[19px] w-full cursor-pointer items-center px-1 text-left text-[11px] font-semibold transition-colors hover:underline"
                  style={{
                    color: "var(--ink-secondary)",
                    maxWidth: labelW,
                  }}
                >
                  <span className="truncate">{displayInd}</span>
                </button>
              )}

              {/* 產業內個股方塊 */}
              {stocks.map((tile) => {
                const st = tile.data;
                const bg = getTileColor(st.ret_1d);
                const innerW = Math.max(0, tile.w - 1);
                const innerH = Math.max(0, tile.h - 1);
                const relX = tile.x - rect.x;
                const relY = tile.y - rect.y;

                // 動態字級：大權值股顯示醒目大字，小格自動縮放或僅保留色塊
                const nameChars = Math.max(2, st.name.length);
                const nameSize = Math.floor(
                  Math.max(9, Math.min(38, Math.min((innerW - 6) / (nameChars * 0.95), innerH * 0.27)))
                );
                const retSize = Math.floor(Math.max(8.5, Math.min(28, nameSize * 0.78)));
                const canShowName = innerW >= 28 && innerH >= 18;
                const canShowRet = innerW >= 36 && innerH >= 32;
                const retStr =
                  st.ret_1d !== null && Number.isFinite(st.ret_1d)
                    ? `${st.ret_1d > 0 ? "+" : ""}${st.ret_1d.toFixed(2)}%`
                    : "0.00%";

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => router.push(`/stock/${st.id}/`)}
                    onMouseEnter={(e) =>
                      setHovered({ stock: st, clientX: e.clientX, clientY: e.clientY })
                    }
                    onMouseMove={(e) =>
                      setHovered({ stock: st, clientX: e.clientX, clientY: e.clientY })
                    }
                    className="absolute flex cursor-pointer flex-col items-center justify-center overflow-hidden px-0.5 text-center leading-tight text-white transition-[filter,outline] duration-100 hover:z-10 hover:brightness-110 hover:outline hover:outline-2 hover:outline-white"
                    style={{
                      left: relX,
                      top: relY,
                      width: innerW,
                      height: innerH,
                      backgroundColor: bg,
                    }}
                    aria-label={`${st.id} ${st.name} ${retStr}`}
                  >
                    {canShowName && (
                      <span
                        className="max-w-full truncate font-semibold tracking-tight"
                        style={{ fontSize: `${nameSize}px` }}
                      >
                        {st.name}
                      </span>
                    )}
                    {canShowRet && (
                      <span
                        className="mt-0.5 max-w-full truncate font-mono font-medium tabular-nums opacity-95"
                        style={{ fontSize: `${retSize}px` }}
                      >
                        {retStr}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* 底部漲跌幅色階圖例 */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <span style={{ color: "var(--ink-muted)" }}>
          方塊面積依{sizeMetric === "adv20" ? "近 20 日均成交額" : "當日成交金額"}比例配置
        </span>
        <div className="flex items-center overflow-hidden rounded-[2px]">
          {LEGEND_STEPS.map((step) => (
            <span
              key={step.label}
              className="px-2 py-0.5 font-mono font-semibold text-white tabular-nums"
              style={{ backgroundColor: step.color }}
            >
              {step.label}
            </span>
          ))}
        </div>
      </div>

      {/* 懸停懸浮明細卡片 */}
      {hovered && (
        <div
          className="pointer-events-none fixed z-50 w-52 rounded-[4px] p-2.5 text-xs shadow-lg"
          style={{
            left: Math.min(
              typeof window !== "undefined" ? window.innerWidth - 224 : hovered.clientX + 14,
              hovered.clientX + 14
            ),
            top: Math.max(12, hovered.clientY - 88),
            backgroundColor: "var(--bg-panel)",
            border: "1px solid var(--border-strong)",
            color: "var(--ink-primary)",
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold">
              <span className="font-mono">{hovered.stock.id}</span> {hovered.stock.name}
            </span>
            <span
              className="font-mono font-bold tabular-nums"
              style={{
                color:
                  (hovered.stock.ret_1d ?? 0) > 0
                    ? "var(--pos-ink)"
                    : (hovered.stock.ret_1d ?? 0) < 0
                    ? "var(--neg-ink)"
                    : "var(--ink-muted)",
              }}
            >
              {hovered.stock.ret_1d !== null
                ? `${hovered.stock.ret_1d > 0 ? "+" : ""}${hovered.stock.ret_1d.toFixed(2)}%`
                : "—"}
            </span>
          </div>
          <div className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {hovered.stock.market} · {hovered.stock.industry}
          </div>
          <div className="hairline-t mt-1.5 grid grid-cols-2 gap-1 pt-1.5 font-mono text-[11px] tabular-nums">
            <div>
              <span style={{ color: "var(--ink-muted)" }}>收盤 </span>
              <span>{hovered.stock.close !== null ? hovered.stock.close.toFixed(2) : "—"}</span>
            </div>
            <div className="text-right">
              <span style={{ color: "var(--ink-muted)" }}>成交 </span>
              <span>{(hovered.stock.trade_value_m / 100).toFixed(2)} 億</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
