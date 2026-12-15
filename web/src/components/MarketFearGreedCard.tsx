"use client";

import React, { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { EASE_OUT_EXPO } from "@/components/MotionPrimitives";
import type { MarketSnapshot } from "@/lib/types";

export interface FearGreedSubScore {
  key: string;
  label: string;
  weight: string;
  reading: string;
  score: number;
}

export interface FearGreedResult {
  score: number;
  regime: { label: string; color: string };
  items: FearGreedSubScore[];
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, v));
}

function getRegime(score: number): { label: string; color: string } {
  if (score <= 20) return { label: "極度恐懼", color: "var(--neg-ink)" };
  if (score <= 40) return { label: "偏恐懼", color: "var(--neg-ink)" };
  if (score <= 59) return { label: "中性觀望", color: "var(--ink-secondary)" };
  if (score <= 79) return { label: "偏樂觀", color: "var(--pos-ink)" };
  return { label: "極度貪婪", color: "var(--pos-ink)" };
}

export function computeFearGreed(snapshot: MarketSnapshot): FearGreedResult {
  const ov = snapshot.market_overview;
  const stocks = snapshot.stocks;

  const advDecTotal = ov.advancing_count + ov.declining_count;
  const breadthPct = advDecTotal > 0 ? (ov.advancing_count / advDecTotal) * 100 : 50;
  const breadthScore = clamp(breadthPct);

  const ma20Pct = ov.above_ma20_pct ?? 50;
  const ma20Score = clamp(((ma20Pct - 15) / 70) * 100);

  let instBuy = 0;
  let instSell = 0;
  let limitUp = 0;
  let limitDown = 0;
  const vols: number[] = [];

  for (const s of stocks) {
    if (s.chips) {
      if (s.chips.tot_k > 0) instBuy += 1;
      else if (s.chips.tot_k < 0) instSell += 1;
    }
    if (s.ret_1d !== null && s.ret_1d !== undefined) {
      if (s.ret_1d >= 9.4) limitUp += 1;
      else if (s.ret_1d <= -9.4) limitDown += 1;
    }
    if (s.vol_20d !== null && s.vol_20d !== undefined && s.vol_20d > 0) {
      vols.push(s.vol_20d);
    }
  }

  const instActive = instBuy + instSell;
  const instBuyPct = instActive > 0 ? (instBuy / instActive) * 100 : 50;
  const instScore = clamp(instBuyPct);

  const limTotal = limitUp + limitDown;
  const limScore = limTotal >= 3 ? clamp((limitUp / limTotal) * 100) : 50;

  vols.sort((a, b) => a - b);
  const rawMedVol = vols.length > 0 ? vols[Math.floor(vols.length / 2)] : 0.35;
  const medVolPct = rawMedVol <= 3 ? rawMedVol * 100 : rawMedVol;
  const volScore = clamp(100 - ((medVolPct - 18) / 45) * 100);

  const composite = Math.round(
    breadthScore * 0.25 +
      ma20Score * 0.25 +
      instScore * 0.2 +
      limScore * 0.15 +
      volScore * 0.15,
  );

  const items: FearGreedSubScore[] = [
    {
      key: "breadth",
      label: "漲跌家數寬度",
      weight: "25%",
      reading: `上漲 ${breadthPct.toFixed(1)}%`,
      score: Math.round(breadthScore),
    },
    {
      key: "ma20",
      label: "月線多頭廣度",
      weight: "25%",
      reading: `站上月線 ${ma20Pct.toFixed(1)}%`,
      score: Math.round(ma20Score),
    },
    {
      key: "inst",
      label: "法人買超廣度",
      weight: "20%",
      reading: `${instBuy} 買 / ${instSell} 賣`,
      score: Math.round(instScore),
    },
    {
      key: "limit",
      label: "漲跌停極端比",
      weight: "15%",
      reading: `漲停 ${limitUp} / 跌停 ${limitDown}`,
      score: Math.round(limScore),
    },
    {
      key: "vol",
      label: "波動平穩度",
      weight: "15%",
      reading: `中位波動 ${medVolPct.toFixed(1)}%`,
      score: Math.round(volScore),
    },
  ];

  return {
    score: clamp(composite),
    regime: getRegime(composite),
    items,
  };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (deg: number) => ((deg - 180) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * 精簡半圓指針儀表板版情緒指標（嵌入市場總覽第一層，點擊平滑展開五項因子明細）
 */
export function CompactFearGreedBlock({
  result,
  expanded,
  onToggle,
}: {
  result: FearGreedResult;
  expanded: boolean;
  onToggle: () => void;
}) {
  // 0 → -90°（最左極度恐懼），50 → 0°（正上中性），100 → +90°（最右極度貪婪）
  const needleDeg = -90 + (result.score / 100) * 180;

  return (
    <div className="flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold" style={{ color: "var(--ink-secondary)" }}>
          市場情緒指標
        </span>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--accent-ink)" }}
        >
          <span>{expanded ? "收合明細" : "5 項因子"}</span>
          <motion.span
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            className="inline-flex"
          >
            <ChevronDown className="h-3 w-3" />
          </motion.span>
        </motion.button>
      </div>

      <div className="flex items-center gap-3.5">
        {/* 半圓五段式指針儀表盤 */}
        <svg
          viewBox="0 0 160 94"
          className="h-[74px] w-[126px] shrink-0 select-none"
          role="img"
          aria-label={`台股市場情緒指針 ${result.score} 分，${result.regime.label}`}
        >
          {/* 五段刻度弧（留細微間隙，台股綠恐懼 → 灰中性 → 紅貪婪） */}
          <path
            d={arcPath(80, 78, 60, 2, 34)}
            fill="none"
            stroke="var(--neg-ink)"
            strokeWidth="10"
            strokeLinecap="butt"
            opacity={0.85}
          />
          <path
            d={arcPath(80, 78, 60, 38, 70)}
            fill="none"
            stroke="var(--neg-ink)"
            strokeWidth="10"
            strokeLinecap="butt"
            opacity={0.38}
          />
          <path
            d={arcPath(80, 78, 60, 74, 106)}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="10"
            strokeLinecap="butt"
          />
          <path
            d={arcPath(80, 78, 60, 110, 142)}
            fill="none"
            stroke="var(--pos-ink)"
            strokeWidth="10"
            strokeLinecap="butt"
            opacity={0.38}
          />
          <path
            d={arcPath(80, 78, 60, 146, 178)}
            fill="none"
            stroke="var(--pos-ink)"
            strokeWidth="10"
            strokeLinecap="butt"
            opacity={0.85}
          />

          {/* 兩側極端標記 */}
          <text x="14" y="92" fontSize="9.5" fill="var(--ink-muted)" textAnchor="start">
            恐懼
          </text>
          <text x="146" y="92" fontSize="9.5" fill="var(--ink-muted)" textAnchor="end">
            貪婪
          </text>

          {/* 阻尼動態指針（以對稱不可見外框鎖死圓心 80,78，跨 Chrome / Safari / iOS 零偏移） */}
          <g transform="translate(80, 78)">
            <motion.g
              initial={{ rotate: 0 }}
              animate={{ rotate: needleDeg }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}
            >
              <rect x="-60" y="-60" width="120" height="120" fill="none" pointerEvents="none" />
              <polygon
                points="-2.5,0 2.5,0 0,-52"
                fill="var(--ink-primary)"
              />
            </motion.g>
          </g>
          <circle cx="80" cy="78" r="5" fill="var(--ink-primary)" />
          <circle cx="80" cy="78" r="2" fill="var(--bg-panel)" />
        </svg>

        {/* 右側純文字分數與狀態（零膠囊） */}
        <div className="min-w-0 font-mono tabular-nums">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold leading-none" style={{ color: "var(--ink-primary)" }}>
              {result.score}
            </span>
            <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              /100
            </span>
          </div>
          <div className="mt-1.5 font-sans text-xs font-bold" style={{ color: result.regime.color }}>
            {result.regime.label}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 五項情緒因子展開明細列表（配合 AnimatedDisclosure 使用）
 */
export function FearGreedFactorsBreakdown({ result }: { result: FearGreedResult }) {
  return (
    <div className="hairline-t mt-5 pt-4">
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="font-semibold" style={{ color: "var(--ink-secondary)" }}>
          五項組成因子明細
        </span>
        <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
          0 恐懼 — 100 貪婪
        </span>
      </div>
      <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
        {result.items.map((item) => (
          <div key={item.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
                {item.label}
              </span>
              <span className="font-mono font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                {item.score}
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-[2px]"
              style={{ backgroundColor: "var(--bg-hover)" }}
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: item.score / 100 }}
                transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
                style={{
                  transformOrigin: "left center",
                  backgroundColor:
                    item.score >= 60
                      ? "var(--pos-ink)"
                      : item.score <= 40
                      ? "var(--neg-ink)"
                      : "var(--accent)",
                }}
                className="h-full w-full"
              />
            </div>
            <div className="flex justify-between font-mono text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
              <span>{item.reading}</span>
              <span>{item.weight}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 保留既有單獨引用介面相容性 */
export function MarketFearGreedCard({ snapshot }: { snapshot: MarketSnapshot }) {
  const result = useMemo(() => computeFearGreed(snapshot), [snapshot]);
  return (
    <section aria-label="台股市場情緒指標" className="panel p-5">
      <FearGreedFactorsBreakdown result={result} />
    </section>
  );
}
