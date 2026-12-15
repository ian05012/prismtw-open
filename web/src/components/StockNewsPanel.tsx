"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { StockNewsItem } from "@/lib/events-loader";

export function StockNewsPanel({
  stockId,
  stockName,
  items,
  loading,
}: {
  stockId: string;
  stockName: string;
  items: StockNewsItem[];
  loading: boolean;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (loading) {
    return (
      <section className="panel space-y-2.5 p-5">
        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
          載入 {stockId} {stockName} 相關新聞與重訊中...
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-4 w-3/4 animate-pulse rounded-[3px]"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
        ))}
      </section>
    );
  }

  return (
    <section className="panel p-5">
      <div className="hairline-b flex flex-wrap items-center justify-between gap-2 pb-3">
        <h2 className="text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
          官方重訊與交易所公告（近 14 日）
        </h2>
        <Link
          href="/events/"
          className="text-xs font-medium hover:underline"
          style={{ color: "var(--ink-muted)" }}
        >
          查看全市場時間軸 →
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="py-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          近 14 日尚無收錄到 {stockId} {stockName} 的官方重大訊息或交易所公告。
        </div>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--border-line)" }}>
          {items.map((item) => {
            const isMops = item.kind === "mops";
            const isOpen = Boolean(expanded[item.id]);
            const typeLabel = isMops ? "重訊" : item.source_name;

            return (
              <li
                key={item.id}
                className="py-3 text-xs"
                style={{ borderColor: "var(--border-line)" }}
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2.5">
                  <span
                    className="shrink-0 font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {item.published_at}
                  </span>
                  <span className="hidden sm:inline" style={{ color: "var(--ink-faint)" }}>
                    ｜
                  </span>
                  <span
                    className={`shrink-0 text-[11px] ${isMops ? "font-semibold" : "font-medium"}`}
                    style={{ color: isMops ? "var(--pos-ink)" : "var(--ink-secondary)" }}
                  >
                    {typeLabel}
                  </span>
                  <span className="hidden sm:inline" style={{ color: "var(--ink-faint)" }}>
                    ｜
                  </span>

                  <div className="min-w-0 flex-1">
                    {isMops ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="inline-flex cursor-pointer items-start gap-1 text-left font-medium leading-snug hover:underline"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        <span>{item.title}</span>
                        <span className="mt-0.5 shrink-0" style={{ color: "var(--ink-muted)" }}>
                          {isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                      </button>
                    ) : item.source_url ? (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-baseline gap-1 font-medium leading-snug hover:underline"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        <span>{item.title}</span>
                        <ExternalLink
                          className="inline h-3 w-3 shrink-0"
                          style={{ color: "var(--ink-muted)" }}
                        />
                      </a>
                    ) : (
                      <span className="font-medium leading-snug" style={{ color: "var(--ink-primary)" }}>
                        {item.title}
                      </span>
                    )}
                  </div>
                </div>

                {isMops && isOpen && item.detail && (
                  <div
                    className="mt-2 rounded-[4px] p-3 text-xs leading-relaxed"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    <pre className="whitespace-pre-wrap font-sans">{item.detail}</pre>
                    {item.source_url && (
                      <div className="mt-2 flex justify-end">
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <span>前往公開資訊觀測站查詢</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
