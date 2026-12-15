"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { fetchEventsTimeline, type MarketEventItem } from "@/lib/events-loader";

const CAT_TEXT: Record<MarketEventItem["category"], string> = {
  sector: "族群異動",
  chips: "籌碼大單",
  mops: "官方重訊",
  news: "市場快訊",
};

export function MarketEventsPreview() {
  const [items, setItems] = useState<MarketEventItem[]>([]);

  useEffect(() => {
    let alive = true;
    fetchEventsTimeline().then((res) => {
      if (!alive || !res) return;
      const prioritized = [
        ...res.events.filter((e) => e.category === "sector" || e.category === "chips").slice(0, 2),
        ...res.events.filter((e) => e.category === "mops" || e.category === "news").slice(0, 2),
      ];
      setItems(prioritized.length > 0 ? prioritized : res.events.slice(0, 4));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="panel px-4 py-3.5 sm:px-5">
      <div className="hairline-b flex items-center justify-between gap-2 pb-2.5">
        <h2 className="text-[13px] font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          最新市場事件與官方重訊
        </h2>
        <Link
          href="/events/"
          className="arrow-link inline-flex items-center gap-1 text-xs font-medium hover:underline"
          style={{ color: "var(--ink-secondary)" }}
        >
          <span>完整時間軸</span>
          <ArrowRight className="arrow-icon h-3.5 w-3.5" />
        </Link>
      </div>

      <ul className="divide-y" style={{ borderColor: "var(--border-line)" }}>
        {items.map((ev) => {
          const isHigh = ev.importance === "high";
          return (
            <li
              key={ev.id}
              className="flex flex-col gap-1 py-2 text-xs sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
              style={{ borderColor: "var(--border-line)" }}
            >
              <div className="flex min-w-0 flex-1 items-baseline gap-2">
                <span
                  className="shrink-0 font-mono text-[11px] tabular-nums"
                  style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-muted)" }}
                >
                  {ev.time}
                </span>
                <span
                  className="shrink-0 text-[11px]"
                  style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-secondary)" }}
                >
                  {CAT_TEXT[ev.category]}
                </span>
                {ev.category === "news" && ev.source_url ? (
                  <a
                    href={ev.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`min-w-0 truncate hover:underline ${isHigh ? "font-semibold" : "font-medium"}`}
                    style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-primary)" }}
                    title={ev.title}
                  >
                    {ev.title}
                  </a>
                ) : (
                  <Link
                    href="/events/"
                    className={`min-w-0 truncate hover:underline ${isHigh ? "font-semibold" : "font-medium"}`}
                    style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-primary)" }}
                    title={ev.title}
                  >
                    {ev.title}
                  </Link>
                )}
              </div>

              {ev.stocks.length > 0 && (
                <div className="flex shrink-0 items-center gap-2.5 text-[11px]">
                  {ev.stocks.slice(0, 2).map((st) => (
                    <Link
                      key={`${ev.id}-${st.id}`}
                      href={`/stock/${st.id}/`}
                      className="inline-flex items-baseline gap-1 hover:underline"
                    >
                      <span className="font-mono" style={{ color: "var(--ink-secondary)" }}>
                        {st.id} {st.name}
                      </span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        style={{
                          color:
                            st.ret_1d === null
                              ? "var(--ink-muted)"
                              : st.ret_1d > 0
                              ? "var(--pos-ink)"
                              : st.ret_1d < 0
                              ? "var(--neg-ink)"
                              : "var(--ink-muted)",
                        }}
                      >
                        {st.ret_1d !== null ? `${st.ret_1d > 0 ? "+" : ""}${st.ret_1d.toFixed(2)}%` : "—"}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
