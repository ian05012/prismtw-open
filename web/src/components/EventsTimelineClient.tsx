"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ExternalLink, Search, X } from "lucide-react";
import { SlidingTabs } from "@/components/SlidingTabs";
import {
  fetchEventsTimeline,
  type EventCategory,
  type EventsTimelinePayload,
  type MarketEventItem,
} from "@/lib/events-loader";

type FilterTab = "all" | EventCategory;

const CATEGORY_LABEL: Record<EventCategory, string> = {
  sector: "族群異動",
  chips: "籌碼大單",
  mops: "官方重訊",
  news: "市場快訊",
};

function fmtRet(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function retColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return "var(--ink-muted)";
  return v > 0 ? "var(--pos-ink)" : "var(--neg-ink)";
}

export function EventsTimelineClient() {
  const [payload, setPayload] = useState<EventsTimelinePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState(50);

  useEffect(() => {
    let alive = true;
    fetchEventsTimeline().then((res) => {
      if (!alive) return;
      setPayload(res);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filtered = useMemo(() => {
    const list = payload?.events ?? [];
    const q = query.trim().toLowerCase();
    return list.filter((ev) => {
      if (tab !== "all" && ev.category !== tab) return false;
      if (!q) return true;
      if (ev.title.toLowerCase().includes(q)) return true;
      if (ev.source_name.toLowerCase().includes(q)) return true;
      return ev.stocks.some(
        (s) => s.id.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
      );
    });
  }, [payload, tab, query]);

  const groupedByDate = useMemo(() => {
    const sliced = filtered.slice(0, visibleLimit);
    const groups: { date: string; items: MarketEventItem[] }[] = [];
    for (const item of sliced) {
      const last = groups[groups.length - 1];
      if (!last || last.date !== item.date) {
        groups.push({ date: item.date, items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [filtered, visibleLimit]);

  const filterTabs = useMemo(
    () => [
      { id: "all" as FilterTab, label: "全部" },
      { id: "sector" as FilterTab, label: "族群異動" },
      { id: "chips" as FilterTab, label: "籌碼大單" },
      { id: "mops" as FilterTab, label: "官方重訊" },
      { id: "news" as FilterTab, label: "市場快訊" },
    ],
    []
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-[1040px] space-y-4 px-4 py-5 sm:px-6">
        <div className="panel space-y-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
              載入市場事件時間軸中...
            </span>
            <div className="h-3 w-28 animate-pulse rounded-[3px]" style={{ backgroundColor: "var(--bg-hover)" }} />
          </div>
          <div className="space-y-3 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2 border-l pl-4" style={{ borderColor: "var(--border-line)" }}>
                <div className="h-3.5 w-3/4 animate-pulse rounded-[3px]" style={{ backgroundColor: "var(--bg-hover)" }} />
                <div className="h-3 w-1/2 animate-pulse rounded-[3px]" style={{ backgroundColor: "var(--bg-hover)" }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] space-y-4 px-4 py-5 sm:px-6">
      {/* 頂部主控面板：標題、資料基準與分段篩選器 */}
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
              市場事件時間軸
            </h1>
            {payload && (
              <span className="font-mono text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                盤後基準 {payload.data_date} · 更新 {payload.generated_at_taipei}
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(50);
              }}
              placeholder="過濾代號、名稱或關鍵字..."
              className="h-8 w-full rounded-[4px] pl-8 pr-7 text-xs outline-none transition-colors"
              style={{
                backgroundColor: "var(--bg-canvas)",
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="清除搜尋"
                className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded"
                style={{ color: "var(--ink-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="hairline-b mt-3.5 overflow-x-auto pb-0.5">
          <SlidingTabs<FilterTab>
            variant="underline"
            ariaLabel="事件分類篩選"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setVisibleLimit(50);
            }}
            items={filterTabs}
          />
        </div>

        {/* 主時間軸區 */}
        {groupedByDate.length === 0 ? (
          <div className="py-12 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
            目前無符合條件的盤後事件或重訊紀錄。
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {groupedByDate.map((group) => (
              <div key={group.date} className="space-y-1">
                {/* 日期分界標頭 */}
                <div className="mb-3 flex items-center gap-3">
                  <span
                    className="font-mono text-xs font-bold tabular-nums"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {group.date}
                  </span>
                  <span className="h-px flex-1" style={{ backgroundColor: "var(--border-line)" }} />
                </div>

                {/* 左側極細垂直時間軸 */}
                <ol className="relative ml-1.5 border-l pl-5 sm:ml-2 sm:pl-6" style={{ borderColor: "var(--border-line)" }}>
                  {group.items.map((ev) => {
                    const isHigh = ev.importance === "high";
                    const hasDetail = Boolean(ev.detail && ev.detail.trim().length > 0);
                    const isMops = ev.category === "mops";
                    const isExpanded = Boolean(expandedIds[ev.id]);

                    return (
                      <li
                        key={ev.id}
                        className="relative pb-5 last:pb-1"
                      >
                        {/* 左側時間節點圓點（高重要度紅點，一般事件中性灰點） */}
                        <span
                          aria-hidden="true"
                          className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full sm:-left-[29px]"
                          style={{
                            backgroundColor: isHigh ? "var(--pos-ink)" : "var(--border-strong)",
                            boxShadow: "0 0 0 3px var(--bg-panel)",
                          }}
                        />

                        {/* 頂部時間與分類文字列 */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                          <span
                            className="font-mono font-semibold tabular-nums"
                            style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-muted)" }}
                          >
                            {ev.time}
                          </span>
                          <span style={{ color: "var(--ink-faint)" }}>·</span>
                          <span
                            className="font-medium"
                            style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-secondary)" }}
                          >
                            {CATEGORY_LABEL[ev.category]}
                          </span>
                        </div>

                        {/* 事件主標題（媒體 RSS 標題可直接外連原文；高重要度紅字粗體） */}
                        <div className="mt-1">
                          {ev.category === "news" && ev.source_url ? (
                            <a
                              href={ev.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`text-[14px] leading-snug hover:underline ${
                                isHigh ? "font-semibold" : "font-medium"
                              }`}
                              style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-primary)" }}
                            >
                              {ev.title}
                            </a>
                          ) : (
                            <p
                              className={`text-[14px] leading-snug ${
                                isHigh ? "font-semibold" : "font-medium"
                              }`}
                              style={{ color: isHigh ? "var(--pos-ink)" : "var(--ink-primary)" }}
                            >
                              {ev.title}
                            </p>
                          )}
                        </div>

                        {/* 系統快訊短評直接顯示；官方重訊預設折疊、點擊展開 */}
                        {hasDetail && !isMops && (
                          <p
                            className="mt-1 text-xs leading-relaxed"
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            {ev.detail}
                          </p>
                        )}
                        {hasDetail && isMops && isExpanded && (
                          <pre
                            className="mt-2 whitespace-pre-wrap rounded-[4px] p-3 font-sans text-xs leading-relaxed"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              border: "1px solid var(--border-line)",
                              color: "var(--ink-secondary)",
                            }}
                          >
                            {ev.detail}
                          </pre>
                        )}

                        {/* 關聯個股 2 欄小卡（純文字漲跌幅，嚴禁膠囊底色與彩色外框） */}
                        {ev.stocks.length > 0 && (
                          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {ev.stocks.map((st) => (
                              <Link
                                key={`${ev.id}-${st.id}`}
                                href={`/stock/${st.id}/`}
                                className="flex items-center justify-between gap-2 rounded-[4px] px-3 py-1.5 text-xs transition-colors bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
                              >
                                <span className="min-w-0 truncate">
                                  <span
                                    className="font-mono font-semibold"
                                    style={{ color: "var(--ink-primary)" }}
                                  >
                                    {st.id}
                                  </span>{" "}
                                  <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                                </span>
                                <span
                                  className="shrink-0 font-mono text-xs font-semibold tabular-nums"
                                  style={{ color: retColor(st.ret_1d) }}
                                >
                                  {fmtRet(st.ret_1d)}
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}

                        {/* 底部操作列：重訊展開鈕 ＋ 右側來源與原文外連 */}
                        <div
                          className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <div>
                            {hasDetail && isMops && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(ev.id)}
                                className="inline-flex cursor-pointer items-center gap-1 font-medium hover:underline"
                                style={{ color: "var(--ink-secondary)" }}
                              >
                                {isExpanded ? (
                                  <>
                                    <span>收合重訊說明</span>
                                    <ChevronUp className="h-3 w-3" />
                                  </>
                                ) : (
                                  <>
                                    <span>展開重訊說明</span>
                                    <ChevronDown className="h-3 w-3" />
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          <div className="ml-auto flex items-center gap-2">
                            <span>{ev.source_name}</span>
                            {ev.source_url && (
                              <a
                                href={ev.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium hover:underline"
                                style={{ color: "var(--ink-secondary)" }}
                              >
                                <span>{isMops ? "公開資訊觀測站" : "原文連結"}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}

        {/* 載入更多 */}
        {filtered.length > visibleLimit && (
          <div className="mt-4 flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + 50)}
              className="btn-outline-tactile cursor-pointer rounded-[4px] px-4 py-1.5 text-xs font-medium"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-secondary)",
              }}
            >
              載入更多
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
