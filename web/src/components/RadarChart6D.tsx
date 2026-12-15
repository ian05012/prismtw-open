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

export function RadarChart6D({
  pr,
  comparePr,
}: {
  pr: StockPR;
  comparePr?: StockPR | null;
  size?: number;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const gridStroke = isDark ? "#2A2E39" : "#CBD5E1";
  const mainStroke = isDark ? "#3B82F6" : "#1E3A8A";
  const mainFill = isDark ? "rgba(59, 130, 246, 0.16)" : "rgba(30, 58, 138, 0.11)";
  const cmpStroke = isDark ? "#E1AC69" : "#995B12";
  const cmpFill = isDark ? "rgba(225, 172, 105, 0.12)" : "rgba(153, 91, 18, 0.08)";
  const dotBg = isDark ? "#131722" : "#FFFFFF";
  const lblInk = isDark ? "#A9B4C2" : "#475569";
  const valInk = isDark ? "#F1F5F9" : "#0F172A";

  // 寬裕 440x292 視窗搭配方位感知 textAnchor，確保單行「標籤 (PR)」永遠向外伸展、零重疊
  const W = 440;
  const H = 292;
  const cx = W / 2;
  const cy = H / 2;
  const radius = 92;
  const labelPad = 18;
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
    <div className="flex w-full justify-center">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-[420px] select-none"
        role="img"
        aria-label="6 維橫截面百分位雷達圖"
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

        {comparePr && (
          <polygon
            points={makePolygon(comparePr)}
            fill={cmpFill}
            stroke={cmpStroke}
            strokeWidth={1.6}
            strokeDasharray="4 3"
          />
        )}

        <polygon
          points={makePolygon(pr)}
          fill={mainFill}
          stroke={mainStroke}
          strokeWidth={2}
        />

        {AXES.map((axis, i) => {
          const val = pr[axis.key];
          const pt = getPoint(i, val ?? 0);
          const lblPt = getPoint(i, 100, labelPad);

          // 依六邊形六個方位精準對齊，讓文字永遠朝外延伸、絕不壓到任何頂點
          let anchor: "start" | "middle" | "end" = "middle";
          let dy = 4;
          if (Math.abs(lblPt.cos) > 0.25) {
            anchor = lblPt.cos > 0 ? "start" : "end";
            dy = 4;
          } else {
            anchor = "middle";
            dy = lblPt.sin < 0 ? -2 : 11;
          }

          return (
            <g key={axis.key}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={3.5}
                fill={dotBg}
                stroke={mainStroke}
                strokeWidth={2}
              />
              <text
                x={lblPt.x}
                y={lblPt.y + dy}
                textAnchor={anchor}
                style={{ fontSize: "11.5px" }}
              >
                <tspan fill={lblInk} fontWeight={500}>
                  {axis.label}
                </tspan>
                <tspan
                  fill={valInk}
                  fontWeight={700}
                  style={{ fontFamily: "JetBrains Mono, monospace" }}
                >
                  {val !== null ? ` (${val.toFixed(0)})` : " (—)"}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
