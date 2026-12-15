"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { AnimatedDisclosure, EASE_OUT_EXPO } from "@/components/MotionPrimitives";

interface MarketBrief {
  data_date: string;
  generated_at_taipei: string;
  engine: string;
  model: string;
  headline: string;
  summary: string;
  bullets: string[];
}

/**
 * 每日盤後市場摘要（精簡收合式，點擊流暢展開重點條列）
 */
export function MarketBriefCard() {
  const [brief, setBrief] = useState<MarketBrief | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/data/market_brief.json", { cache: "no-cache" })
      .then((res) => (res.ok ? (res.json() as Promise<MarketBrief>) : null))
      .then((d) => {
        if (alive && d?.summary) setBrief(d);
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, []);

  if (!brief) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
      className="panel px-5 py-4"
      aria-label="盤後市場摘要"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
            {brief.headline}
          </h2>
          <span
            className="font-mono text-xs tabular-nums"
            style={{ color: "var(--ink-muted)" }}
          >
            {brief.data_date}
          </span>
        </div>

        {brief.bullets.length > 0 && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="btn-outline-tactile inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] px-2.5 text-xs font-medium"
            style={{
              border: "1px solid var(--border-line)",
              color: "var(--ink-secondary)",
            }}
          >
            <span>{expanded ? "收合重點" : `展開重點 (${brief.bullets.length})`}</span>
            <motion.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              className="inline-flex"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.span>
          </motion.button>
        )}
      </div>

      <p
        className={`mt-2 text-[13px] leading-relaxed ${expanded ? "" : "line-clamp-2"}`}
        style={{ color: "var(--ink-secondary)" }}
      >
        {brief.summary}
      </p>

      {brief.bullets.length > 0 && (
        <AnimatedDisclosure open={expanded}>
          <ul
            className="hairline-t mt-3 space-y-2 pt-3 text-[13px] leading-relaxed"
            style={{ color: "var(--ink-secondary)" }}
          >
            {brief.bullets.map((b, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="font-mono text-xs font-semibold" style={{ color: "var(--accent-ink)" }}>
                  0{i + 1}
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </AnimatedDisclosure>
      )}
    </motion.section>
  );
}
