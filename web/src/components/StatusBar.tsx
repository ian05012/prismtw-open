"use client";

import React from "react";
import Link from "next/link";
import { FOOTER_COPY, SITE_INFO } from "@/config/siteCopy";
import { useSnapshot } from "@/lib/snapshot-context";

/**
 * 工作台底部超薄狀態列（全站單一免責聲明集中處）
 */
export function StatusBar() {
  const { snapshot } = useSnapshot();
  const total = snapshot?.market_overview.total_common_stocks ?? 0;

  return (
    <footer
      className="hairline-t w-full text-[11px]"
      style={{
        backgroundColor: "var(--bg-panel)",
        color: "var(--ink-muted)",
      }}
    >
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums">
          {snapshot ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: "var(--dim-chip)" }}
              />
              <span>
                基準日 {snapshot.data_date} · 普通股 {total.toLocaleString()} 檔 · {SITE_INFO.updateSchedule}
              </span>
            </span>
          ) : (
            <span className="whitespace-nowrap">{FOOTER_COPY.syncingText}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span>{FOOTER_COPY.disclaimer}</span>
          <a
            href={FOOTER_COPY.licenseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap font-mono underline underline-offset-2 hover:text-[var(--ink-primary)]"
          >
            {FOOTER_COPY.licenseLabel}
          </a>
          {FOOTER_COPY.links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap underline underline-offset-2 transition-colors hover:text-[var(--ink-primary)]"
              style={{ color: "var(--ink-secondary)" }}
            >
              {item.label}
            </Link>
          ))}
          <span className="whitespace-nowrap font-medium" style={{ color: "var(--ink-secondary)" }}>
            {SITE_INFO.copyright}
          </span>
        </div>
      </div>
    </footer>
  );
}
