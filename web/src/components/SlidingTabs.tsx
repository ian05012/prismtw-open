"use client";

import React, { useId, useState } from "react";
import { motion } from "motion/react";
import { SNAPPY_SPRING } from "@/components/MotionPrimitives";

export interface SlidingTabItem<T extends string = string> {
  id: T;
  label: string;
}

interface SlidingTabsProps<T extends string> {
  items: ReadonlyArray<SlidingTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  variant?: "underline" | "segment";
  ariaLabel?: string;
  className?: string;
  fullWidth?: boolean;
  compact?: boolean;
}

/**
 * 物理彈簧滑動分頁元件（Motion layoutId 驅動）
 * - Underline 模式：滑鼠移到任何分頁時，2px 品牌底線直接以高阻尼彈簧跟隨滑移，移開後滑回當前選中分頁。
 * - Segment 模式：點擊切換時選中底塊以高阻尼彈簧無縫滑動過去，兼具實體按壓回饋。
 */
export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  variant = "underline",
  ariaLabel,
  className = "",
  fullWidth = false,
  compact = false,
}: SlidingTabsProps<T>) {
  const uid = useId();
  const [hoveredId, setHoveredId] = useState<T | null>(null);

  if (variant === "segment") {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`relative inline-flex items-center rounded-[5px] p-0.5 ${fullWidth ? "w-full" : ""} ${className}`}
        style={{
          backgroundColor: "var(--bg-canvas)",
          border: "1px solid var(--border-line)",
        }}
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <motion.button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              whileTap={{ scale: 0.97 }}
              onClick={() => onChange(item.id)}
              className={`relative cursor-pointer whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium outline-none transition-colors duration-150 focus-visible:outline-none ${
                fullWidth ? "flex-1 text-center" : ""
              }`}
              style={{
                color: active ? "var(--ink-primary)" : "var(--ink-muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              {active && (
                <motion.span
                  layoutId={`seg-${uid}`}
                  aria-hidden="true"
                  transition={SNAPPY_SPRING}
                  className="pointer-events-none absolute inset-0 rounded-[3px]"
                  style={{
                    backgroundColor: "var(--bg-panel)",
                    border: "1px solid var(--border-strong)",
                  }}
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    );
  }

  const indicatorTarget = hoveredId !== null ? hoveredId : value;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredId(null)}
      className={`relative inline-flex max-w-full items-center overflow-x-auto ${compact ? "gap-3" : "gap-5"} ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        const hovered = item.id === hoveredId;
        const showLine = item.id === indicatorTarget;
        return (
          <motion.button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            whileTap={{ scale: 0.97 }}
            onMouseEnter={() => setHoveredId(item.id)}
            onFocus={() => setHoveredId(item.id)}
            onBlur={() => setHoveredId(null)}
            onClick={() => onChange(item.id)}
            className={`relative cursor-pointer whitespace-nowrap bg-transparent outline-none transition-colors duration-150 focus-visible:outline-none ${
              compact ? "py-2 font-mono text-xs" : "py-2.5 text-[13px]"
            }`}
            style={{
              color: active || hovered ? "var(--ink-primary)" : "var(--ink-muted)",
              fontWeight: active ? 600 : 500,
            }}
          >
            <span className="relative z-10">{item.label}</span>
            {showLine && (
              <motion.span
                layoutId={`ul-${uid}`}
                aria-hidden="true"
                transition={SNAPPY_SPRING}
                className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px]"
                style={{
                  backgroundColor:
                    hoveredId !== null && hoveredId !== value
                      ? "var(--ink-primary)"
                      : "var(--accent)",
                }}
              />
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
