"use client";

import React from "react";
import type { StockPR } from "@/lib/types";
import { useTheme } from "@/lib/theme-context";

const AXES: { key: keyof StockPR; label: string }[] = [
  { key: "low_vol", label: "波動穩定" },
  { key: "dividend", label: "現金殖利率" },
  { key: "profitability", label: "營運獲利" },
  { key: "trend_pos", label: "均線位階" },
  { key: "chip_conc", label: "籌碼集中" },
  { key: "liquidity", label: "市場流動性" },
];

export const COMPARE_SERIES_COLORS_LIGHT = [
  "#1E3A5F",
  "#4D8570",
  "#A97843",
  "#7C5C8E",
];

export const COMPARE_SERIES_COLORS_DARK = [
  "#6EA0BF",
  "#6CA690",
  "#C99A63",
  "#B18CC2",
];

export function MultiRadarChart({
  items,
}: {
  items: { id: string; name: string; pr: StockPR }[];
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const palette = isDark ? COMPARE_SERIES_COLORS_DARK : COMPARE_SERIES_COLORS_LIGHT;
  const gridStroke = isDark ? "#232836" : "#CBD5E1";
  const lblInk = isDark ? "#94A3B8" : "#334155";

  const W = 420;
  const H = 290;
  const cx = W / 2;
  const cy = H / 2;
  const radius = 96;
  const levels = [25, 50, 75, 100];

  const getPoint = (axisIdx: number, pct: number, extraR = 0) => {
    const angle = (Math.PI * 2 * axisIdx) / AXES.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius + extraR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
    };
  };

  const makePolygon = (data: StockPR) =>
    AXES.map((a, i) => {
      const val = data[a.key] ?? 0;
      const pt = getPoint(i, val);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(" ");

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-[420px] select-none"
        role="img"
        aria-label="多股 6 維全市場統計分位疊加雷達圖"
      >
        {levels.map((lv) => {
          const pts = AXES.map((_, i) => {
            const p = getPoint(i, lv);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(" ");
          return (
            <polygon
              key={lv}
              points={pts}
              fill="none"
              stroke={gridStroke}
              strokeWidth={lv === 100 ? 1.1 : 0.75}
              strokeDasharray={lv === 50 ? "3 3" : undefined}
            />
          );
        })}

        {AXES.map((_, i) => {
          const end = getPoint(i, 100);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke={gridStroke}
              strokeWidth={0.8}
            />
          );
        })}

        {items.map((item, idx) => {
          const color = palette[idx % palette.length];
          return (
            <polygon
              key={item.id}
              points={makePolygon(item.pr)}
              fill={color}
              fillOpacity={0.09}
              stroke={color}
              strokeWidth={2}
              strokeDasharray={idx >= 2 ? "5 3" : undefined}
            />
          );
        })}

        {AXES.map((axis, i) => {
          const lblPt = getPoint(i, 100, 16);
          let anchor: "start" | "middle" | "end" = "middle";
          let dy = 4;
          if (Math.abs(lblPt.cos) > 0.25) {
            anchor = lblPt.cos > 0 ? "start" : "end";
          } else {
            dy = lblPt.sin < 0 ? -3 : 12;
          }
          return (
            <text
              key={axis.key}
              x={lblPt.x}
              y={lblPt.y + dy}
              textAnchor={anchor}
              fill={lblInk}
              style={{ fontSize: "11.5px", fontWeight: 500 }}
            >
              {axis.label}
            </text>
          );
        })}
      </svg>

      {/* 圖例列 */}
      <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs">
        {items.map((item, idx) => {
          const color = palette[idx % palette.length];
          return (
            <span key={item.id} className="inline-flex items-center gap-1.5 font-mono">
              <span
                className="inline-block h-2 w-4"
                style={{
                  backgroundColor: color,
                  opacity: 0.9,
                }}
              />
              <span style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
                {item.id}
              </span>
              <span className="font-sans" style={{ color: "var(--ink-secondary)" }}>
                {item.name}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
