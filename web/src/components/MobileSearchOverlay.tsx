"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, ArrowUpRight, Clock, Search, X } from "lucide-react";
import { useSnapshot } from "@/lib/snapshot-context";
import { useAnimatedMount } from "@/lib/use-animated-mount";
import { useWorkspace } from "@/lib/workspace-context";

const POPULAR_IDS = ["2330", "2454", "2317", "2308", "2881", "2603"];

const QUICK_ROUTES = [
  { href: "/market/", label: "市場總覽" },
  { href: "/events/", label: "事件快訊" },
  { href: "/flow/", label: "資金流向" },
  { href: "/etf/", label: "ETF 專區" },
  { href: "/graph/", label: "關聯圖譜" },
  { href: "/screener/", label: "多因子篩選" },
  { href: "/watchlist/", label: "自選庫存" },
];

export function MobileSearchOverlay() {
  const pathname = usePathname();
  const router = useRouter();
  const { snapshot, stockMap } = useSnapshot();
  const { mobileSearchOpen, closeMobileSearch, recentSearches, addRecentSearch } = useWorkspace();

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const isGraphPage = pathname?.startsWith("/graph");

  useEffect(() => {
    if (mobileSearchOpen) {
      setQuery("");
      const timer = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
  }, [mobileSearchOpen]);

  const trimmed = query.trim();

  const nonCommonHint = useMemo(() => {
    if (!trimmed) return null;
    if (/^00\d{2,4}[A-Za-z]?$/i.test(trimmed)) {
      return `「${trimmed.toUpperCase()}」屬於 ETF 標的，請點選下方「ETF 專區」查看完整報價與受益人數。`;
    }
    if (/^\d{5,6}$/.test(trimmed) || /^[0-9]{4}[A-Za-z]$/.test(trimmed)) {
      return `「${trimmed.toUpperCase()}」非四碼普通股代號，普通股搜尋僅支援四碼上市櫃代號。`;
    }
    return null;
  }, [trimmed]);

  const matches = useMemo(() => {
    if (!snapshot || !trimmed || nonCommonHint) return [];
    const q = trimmed.toLowerCase();
    return snapshot.stocks
      .filter(
        (s) =>
          s.id.startsWith(q) ||
          s.name.toLowerCase().includes(q) ||
          s.industry.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [snapshot, trimmed, nonCommonHint]);

  const { mounted, phase } = useAnimatedMount(mobileSearchOpen, 190);
  if (!mounted) return null;

  const navigateStock = (id: string, isActiveGraph: boolean) => {
    closeMobileSearch();
    addRecentSearch(id);
    if (isGraphPage && isActiveGraph) {
      router.push(`/graph/?stock=${id}`);
    } else {
      router.push(`/stock/${id}/`);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="全域搜尋"
      data-phase={phase}
      className="anim-overlay fixed inset-0 z-[70] flex flex-col h-dvh-safe"
      style={{ backgroundColor: "var(--bg-panel)" }}
    >
      {/* 頂部搜尋列（輸入框強制 >= 16px 防止 iOS 自動放大） */}
      <div
        className="hairline-b flex items-center gap-2 px-3 py-2"
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
      >
        <div className="relative flex flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4"
            style={{ color: "var(--ink-muted)" }}
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                closeMobileSearch();
                return;
              }
              if (e.key === "Enter") {
                e.preventDefault();
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (matches.length > 0) {
                  navigateStock(matches[0].id, matches[0].flags.is_active_graph);
                }
              }
            }}
            placeholder="搜尋股票代號或名稱（如 2330）"
            className="h-11 w-full rounded pl-9 pr-3 text-base outline-none"
            style={{
              fontSize: "16px",
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-strong)",
              color: "var(--ink-primary)",
            }}
          />
        </div>
        <button
          type="button"
          onClick={closeMobileSearch}
          className="flex h-11 min-w-11 cursor-pointer items-center justify-center rounded px-2 text-sm font-medium"
          style={{ color: "var(--ink-secondary)" }}
        >
          取消
        </button>
      </div>

      {/* 搜尋結果或近期／熱門標的 */}
      <div className="scroller flex-1 overflow-y-auto px-4 py-4">
        {trimmed ? (
          nonCommonHint ? (
            <div
              className="flex items-start gap-2 rounded p-3 text-xs"
              style={{ backgroundColor: "var(--warn-bg)", color: "var(--warn-ink)" }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-relaxed">{nonCommonHint}</p>
            </div>
          ) : matches.length > 0 ? (
            <ul className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {matches.map((s) => (
                <li key={s.id} style={{ borderColor: "var(--border-line)" }}>
                  <button
                    type="button"
                    onClick={() => navigateStock(s.id, s.flags.is_active_graph)}
                    className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {s.id}
                        </span>
                        <span className="truncate text-sm" style={{ color: "var(--ink-secondary)" }}>
                          {s.name}
                        </span>
                      </div>
                      <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                        {s.market} · {s.industry}
                      </div>
                    </div>
                    <div className="num-cell shrink-0">
                      <div className="text-sm font-medium" style={{ color: "var(--ink-primary)" }}>
                        {s.close !== null ? s.close.toFixed(2) : "—"}
                      </div>
                      <div
                        className="text-xs"
                        style={{
                          color:
                            s.ret_1d === null
                              ? "var(--ink-faint)"
                              : s.ret_1d > 0
                              ? "var(--pos-ink)"
                              : s.ret_1d < 0
                              ? "var(--neg-ink)"
                              : "var(--ink-muted)",
                        }}
                      >
                        {s.ret_1d !== null
                          ? `${s.ret_1d > 0 ? "+" : ""}${s.ret_1d.toFixed(2)}%`
                          : "—"}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
              查無符合「{trimmed}」之普通股。
            </p>
          )
        ) : (
          <div className="space-y-6">
            {recentSearches.length > 0 && (
              <section>
                <h2
                  className="mb-2 flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>近期搜尋</span>
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {recentSearches.map((id) => {
                    const st = stockMap.get(id);
                    if (!st) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => navigateStock(st.id, st.flags.is_active_graph)}
                        className="flex min-h-11 cursor-pointer items-center justify-between rounded px-3 py-2 text-left text-xs"
                        style={{
                          border: "1px solid var(--border-line)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <span className="truncate">
                          <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                            {st.id}
                          </span>{" "}
                          <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-muted)" }}>
                熱門普通股
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {POPULAR_IDS.map((id) => {
                  const st = stockMap.get(id);
                  if (!st) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigateStock(st.id, st.flags.is_active_graph)}
                      className="flex min-h-11 cursor-pointer items-center justify-between rounded px-3 py-2 text-left text-xs"
                      style={{
                        border: "1px solid var(--border-line)",
                        backgroundColor: "var(--bg-panel)",
                      }}
                    >
                      <span className="truncate">
                        <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {st.id}
                        </span>{" "}
                        <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                      </span>
                      <span className="num-cell text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {st.close !== null ? st.close.toFixed(2) : "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-muted)" }}>
                功能頁面
              </h2>
              <div className="divide-y rounded" style={{ border: "1px solid var(--border-line)" }}>
                {QUICK_ROUTES.map((r) => (
                  <button
                    key={r.href}
                    type="button"
                    onClick={() => {
                      closeMobileSearch();
                      router.push(r.href);
                    }}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between px-3 text-left text-xs"
                    style={{ borderColor: "var(--border-line)", color: "var(--ink-primary)" }}
                  >
                    <span>{r.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" style={{ color: "var(--ink-muted)" }} />
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* 輔助關閉提示 */}
      <button
        type="button"
        onClick={closeMobileSearch}
        aria-label="關閉搜尋"
        className="sr-only"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
