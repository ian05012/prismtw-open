"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, ArrowUpRight, Search, X } from "lucide-react";
import { useSnapshot } from "@/lib/snapshot-context";
import { useAnimatedMount } from "@/lib/use-animated-mount";
import { useWorkspace } from "@/lib/workspace-context";

interface CommandShortcut {
  kind: "route";
  href: string;
  label: string;
  keywords: string;
}

const FEATURE_COMMANDS: CommandShortcut[] = [
  { kind: "route", href: "/market/", label: "市場總覽", keywords: "market overview 大盤 寬度 產業 市場總覽" },
  { kind: "route", href: "/events/", label: "事件快訊", keywords: "events news mops timeline 事件 快訊 重訊 新聞 時間軸" },
  { kind: "route", href: "/flow/", label: "資金流向", keywords: "flow tide chips 資金流向 分光 熱力 氣泡 籌碼日報" },
  { kind: "route", href: "/etf/", label: "ETF 專區", keywords: "etf 0050 0056 00878 00919 006208 高股息 定期定額 存股 試算" },
  { kind: "route", href: "/graph/", label: "關聯圖譜", keywords: "graph gnn network 圖譜 關聯 樞紐" },
  { kind: "route", href: "/screener/", label: "多因子篩選", keywords: "screener filter 篩選 多因子 條件" },
  { kind: "route", href: "/research/", label: "進階研究", keywords: "research compare drift tdcc backtest 對照 漂移 集保 回測" },
  { kind: "route", href: "/watchlist/", label: "自選庫存", keywords: "watchlist 自選 追蹤 庫存" },
  { kind: "route", href: "/guide/", label: "使用教學", keywords: "guide tutorial 使用教學 指標 名詞" },
  { kind: "route", href: "/legal/", label: "合規與資料源", keywords: "legal ogdl license 合規 免責 資料來源" },
];

type ResultItem =
  | { kind: "route"; href: string; label: string }
  | {
      kind: "stock";
      id: string;
      name: string;
      market: string;
      industry: string;
      close: number | null;
      ret_1d: number | null;
      isActiveGraph: boolean;
    };

export function CommandBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { snapshot } = useSnapshot();
  const { addRecentSearch } = useWorkspace();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isGraphPage = pathname?.startsWith("/graph");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if ((e.target as HTMLElement | null)?.isContentEditable) return;
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const trimmed = query.trim();

  const nonCommonHint = useMemo(() => {
    if (!trimmed) return null;
    if (/^00\d{2,4}[A-Za-z]?$/i.test(trimmed)) {
      return `「${trimmed.toUpperCase()}」屬於 ETF 標的，請點選下方「ETF 專區」查詢與比較。`;
    }
    if (/^\d{5,6}$/.test(trimmed) || /^[0-9]{4}[A-Za-z]$/.test(trimmed)) {
      return `「${trimmed.toUpperCase()}」非四碼普通股代號。PrismTW 僅收錄上市櫃普通股。`;
    }
    return null;
  }, [trimmed]);

  const items = useMemo<ResultItem[]>(() => {
    if (!trimmed) {
      const quickStocks: ResultItem[] = snapshot
        ? snapshot.stocks
            .filter((s) => ["2330", "2454", "2317", "2308"].includes(s.id))
            .slice(0, 4)
            .map((s) => ({
              kind: "stock",
              id: s.id,
              name: s.name,
              market: s.market,
              industry: s.industry,
              close: s.close,
              ret_1d: s.ret_1d,
              isActiveGraph: s.flags.is_active_graph,
            }))
        : [];
      const quickRoutes: ResultItem[] = FEATURE_COMMANDS.slice(0, 4).map((c) => ({
        kind: "route",
        href: c.href,
        label: c.label,
      }));
      return [...quickStocks, ...quickRoutes];
    }
    if (nonCommonHint) return [];
    const q = trimmed.toLowerCase();

    const routeHits: ResultItem[] = FEATURE_COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q)
    )
      .slice(0, 3)
      .map((c) => ({ kind: "route", href: c.href, label: c.label }));

    const stockHits: ResultItem[] = snapshot
      ? snapshot.stocks
          .filter(
            (s) =>
              s.id.startsWith(q) ||
              s.name.toLowerCase().includes(q) ||
              s.industry.toLowerCase().includes(q)
          )
          .slice(0, 8)
          .map((s) => ({
            kind: "stock",
            id: s.id,
            name: s.name,
            market: s.market,
            industry: s.industry,
            close: s.close,
            ret_1d: s.ret_1d,
            isActiveGraph: s.flags.is_active_graph,
          }))
      : [];

    return [...stockHits, ...routeHits];
  }, [snapshot, trimmed, nonCommonHint]);

  const { mounted: menuMounted, phase: menuPhase } = useAnimatedMount(open, 180);

  useEffect(() => {
    setActiveIdx(0);
  }, [trimmed]);

  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [pathname]);

  const executeItem = (item: ResultItem) => {
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
    if (item.kind === "route") {
      router.push(item.href);
      return;
    }
    addRecentSearch(item.id);
    if (isGraphPage && item.isActiveGraph) {
      router.push(`/graph/?stock=${item.id}`);
    } else {
      router.push(`/stock/${item.id}/`);
    }
  };

  return (
    <div className="relative w-full max-w-md">
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 transition-colors duration-150"
          style={{ color: open ? "var(--accent-ink)" : "var(--ink-muted)" }}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
              return;
            }
            if (e.key === "ArrowDown" && items.length > 0) {
              e.preventDefault();
              setActiveIdx((i) => (i + 1) % items.length);
              return;
            }
            if (e.key === "ArrowUp" && items.length > 0) {
              e.preventDefault();
              setActiveIdx((i) => (i - 1 + items.length) % items.length);
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              const target = items[activeIdx] ?? items[0];
              if (target) executeItem(target);
            }
          }}
          role="combobox"
          aria-expanded={open}
          aria-controls="prismtw-command-listbox"
          aria-autocomplete="list"
          aria-label="全域指令搜尋：輸入股票代號、公司名稱或功能頁"
          placeholder={
            isGraphPage
              ? "輸入代號切換探索中心，或輸入功能頁（/）"
              : "搜尋代號、名稱或功能頁（如 2330、圖譜）"
          }
          className="h-7 w-full rounded pl-8 pr-12 text-xs outline-none transition-colors duration-150"
          style={{
            backgroundColor: "var(--bg-canvas)",
            border: `1px solid ${open ? "var(--accent)" : "var(--border-line)"}`,
            color: "var(--ink-primary)",
          }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="btn-icon-soft btn-icon-close absolute right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded"
            style={{ color: "var(--ink-muted)" }}
            aria-label="清除搜尋"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd
            className="pointer-events-none absolute right-2 hidden font-mono text-[10px] sm:inline"
            style={{ color: "var(--ink-faint)" }}
          >
            / · ⌘K
          </kbd>
        )}
      </div>

      {menuMounted && (
        <div
          id="prismtw-command-listbox"
          role="listbox"
          data-phase={menuPhase}
          className="panel anim-dropdown absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden"
          style={{ borderColor: "var(--border-strong)" }}
        >
          {!trimmed && (
            <div
              className="hairline-b px-3 py-1.5 text-[10px] font-medium"
              style={{ backgroundColor: "var(--bg-canvas)", color: "var(--ink-muted)" }}
            >
              熱門權值標的與快速跳轉（方向鍵 ↑↓ 選擇）
            </div>
          )}
          {nonCommonHint ? (
            <div
              className="flex items-start gap-2 p-3 text-xs"
              style={{
                backgroundColor: "var(--warn-bg)",
                color: "var(--warn-ink)",
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-relaxed">{nonCommonHint}</p>
            </div>
          ) : items.length > 0 ? (
            <ul className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {items.map((item, idx) => {
                const isSelected = idx === activeIdx;
                if (item.kind === "route") {
                  return (
                    <li key={`route-${item.href}`} style={{ borderColor: "var(--border-line)" }}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          executeItem(item);
                        }}
                        onMouseEnter={() => setActiveIdx(idx)}
                        className="living-row arrow-link flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs"
                        data-selected={isSelected ? "true" : undefined}
                        style={{ color: "var(--ink-primary)" }}
                      >
                        <span>前往功能頁：{item.label}</span>
                        <ArrowUpRight className="arrow-icon h-3.5 w-3.5" style={{ color: "var(--accent-ink)" }} />
                      </button>
                    </li>
                  );
                }

                return (
                  <li key={`stock-${item.id}`} style={{ borderColor: "var(--border-line)" }}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        executeItem(item);
                      }}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className="living-row flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs"
                      data-selected={isSelected ? "true" : undefined}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono font-semibold"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {item.id}
                          </span>
                          <span
                            className="truncate"
                            title={item.name}
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            {item.name}
                          </span>
                          <span
                            className="shrink-0 font-mono text-[10px]"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {item.market}
                          </span>
                        </div>
                        <div className="truncate text-[11px]" style={{ color: "var(--ink-muted)" }}>
                          {item.industry}
                        </div>
                      </div>
                      <div className="num-cell shrink-0">
                        <div style={{ color: "var(--ink-primary)" }}>
                          {item.close !== null ? item.close.toFixed(2) : "—"}
                        </div>
                        <div
                          className="text-[11px]"
                          style={{
                            color:
                              item.ret_1d === null
                                ? "var(--ink-faint)"
                                : item.ret_1d > 0
                                ? "var(--pos-ink)"
                                : item.ret_1d < 0
                                ? "var(--neg-ink)"
                                : "var(--ink-muted)",
                          }}
                        >
                          {item.ret_1d !== null
                            ? `${item.ret_1d > 0 ? "+" : ""}${item.ret_1d.toFixed(2)}%`
                            : "—"}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-3 text-xs" style={{ color: "var(--ink-muted)" }}>
              查無符合「{trimmed}」之上市櫃普通股或功能頁。
            </div>
          )}
        </div>
      )}
    </div>
  );
}
