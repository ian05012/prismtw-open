"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  Calculator,
  Check,
  Download,
  Link2,
  Network,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { AnimatedDisclosure } from "@/components/MotionPrimitives";
import { SlidingTabs } from "@/components/SlidingTabs";
import { SCREENER_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import { useAnimatedMount } from "@/lib/use-animated-mount";
import type { StockFlags, StockRecord } from "@/lib/types";

interface FilterChip {
  key:
    | keyof StockFlags
    | "exclude_punished"
    | "exclude_dist"
    | "foreign_streak_2"
    | "trust_streak_2"
    | "inst_net_buy"
    | "margin_dec";
  label: string;
}

const FILTER_CHIPS: FilterChip[] = [
  { key: "above_ma20", label: "收盤 ≥ 月均線" },
  { key: "vegas_aligned", label: "均線通道排列" },
  { key: "foreign_streak_2", label: "外資連買 ≥ 2日" },
  { key: "trust_streak_2", label: "投信連買 ≥ 2日" },
  { key: "inst_net_buy", label: "三大法人淨買超" },
  { key: "margin_dec", label: "融資當日減少" },
  { key: "low_vol_top25", label: "低波動前 25%" },
  { key: "high_div_top25", label: "殖利率前 25%" },
  { key: "high_prof_top25", label: "獲利指標前 25%" },
  { key: "high_chip_top25", label: "籌碼集中前 25%" },
  { key: "gnn_hub_top20", label: "網路核心前 20%" },
  { key: "is_active_graph", label: "活躍入圖 (≥1,000萬)" },
  { key: "exclude_punished", label: "排除處置股" },
  { key: "exclude_dist", label: "排除放量收低" },
];

interface SavedPreset {
  name: string;
  tags: string[];
  adv: AdvancedParams;
  market: "ALL" | "TWSE" | "TPEx";
  industry: string;
  sortBy: SortKey;
}

const PRESETS_KEY = "prismtw_screener_presets_v1";

type SortKey =
  | "trade_value_m"
  | "div_yield"
  | "pr_low_vol"
  | "pr_profitability"
  | "pr_chip_conc"
  | "gnn_pr"
  | "pe";

interface AdvancedParams {
  priceMin: string;
  priceMax: string;
  peMin: string;
  peMax: string;
  pbMax: string;
  divMin: string;
  revYoyMin: string;
  gmMin: string;
  roeMin: string;
  whaleMin: string;
  turnoverMin: string;
}

const EMPTY_ADV: AdvancedParams = {
  priceMin: "",
  priceMax: "",
  peMin: "",
  peMax: "",
  pbMax: "",
  divMin: "",
  revYoyMin: "",
  gmMin: "",
  roeMin: "",
  whaleMin: "",
  turnoverMin: "",
};

function parseOpt(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

type ScreenerViewTab = "core" | "valuation" | "quality";
type MobileMetricKey = "ret_1d" | "trade_value_m" | "pagerank" | "div_yield" | "pe" | "whale";

const MOBILE_METRIC_CYCLE: { key: MobileMetricKey; label: string }[] = [
  { key: "ret_1d", label: "漲跌幅" },
  { key: "trade_value_m", label: "成交額(M)" },
  { key: "pagerank", label: "核心位階" },
  { key: "div_yield", label: "殖利率" },
  { key: "pe", label: "PE" },
  { key: "whale", label: "大戶比" },
];

export default function ScreenerPage() {
  const router = useRouter();
  const { snapshot, loading, toggleWatchlist, isWatched } = useSnapshot();
  const [viewTab, setViewTab] = useState<ScreenerViewTab>("core");
  const [mobileMetricIdx, setMobileMetricIdx] = useState<number>(0);
  const [activeRowIdx, setActiveRowIdx] = useState<number>(-1);
  const [activeTags, setActiveTags] = useState<string[]>([
    "is_active_graph",
    "exclude_punished",
  ]);
  const [market, setMarket] = useState<"ALL" | "TWSE" | "TPEx">("ALL");
  const [industry, setIndustry] = useState<string>("ALL");
  const [keyword, setKeyword] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortKey>("trade_value_m");
  const [pageSize, setPageSize] = useState<number>(60);

  // 進階自訂數值條件（使用者完全自主輸入參數）
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [adv, setAdv] = useState<AdvancedParams>(EMPTY_ADV);

  // 我的篩選策略（localStorage 保存＋URL 分享連結）
  const [presets, setPresets] = useState<SavedPreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      if (raw) setPresets(JSON.parse(raw));
    } catch {
      // ignore
    }
    // 支援 URL 分享條件自動還原
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qTags = sp.get("tags");
      if (qTags !== null) setActiveTags(qTags ? qTags.split(",").filter(Boolean) : []);
      const qMkt = sp.get("m");
      if (qMkt === "TWSE" || qMkt === "TPEx" || qMkt === "ALL") setMarket(qMkt);
      const qInd = sp.get("ind");
      if (qInd) setIndustry(qInd);
      const qAdv = sp.get("adv");
      if (qAdv) {
        try {
          const parsed = JSON.parse(qAdv);
          setAdv({ ...EMPTY_ADV, ...parsed });
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const saveCurrentPreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const item: SavedPreset = { name, tags: activeTags, adv, market, industry, sortBy };
    const next = [item, ...presets.filter((p) => p.name !== name)].slice(0, 12);
    setPresets(next);
    setPresetName("");
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const applyPreset = (p: SavedPreset) => {
    setActiveTags(p.tags);
    setAdv({ ...EMPTY_ADV, ...p.adv });
    setMarket(p.market);
    setIndustry(p.industry);
    setSortBy(p.sortBy);
  };

  const deletePreset = (name: string) => {
    const next = presets.filter((p) => p.name !== name);
    setPresets(next);
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const copyShareUrl = () => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams();
    sp.set("tags", activeTags.join(","));
    if (market !== "ALL") sp.set("m", market);
    if (industry !== "ALL") sp.set("ind", industry);
    const nonEmptyAdv = Object.fromEntries(Object.entries(adv).filter(([, v]) => v.trim() !== ""));
    if (Object.keys(nonEmptyAdv).length > 0) sp.set("adv", JSON.stringify(nonEmptyAdv));
    const url = `${window.location.origin}/screener/?${sp.toString()}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  // ATR14 歷史波動區間試算器（原生 Top-Layer <dialog popover="auto"> + CSS Anchor Positioning）
  const [calcStock, setCalcStock] = useState<StockRecord | null>(null);
  const [basePrice, setBasePrice] = useState<string>("100");
  const [atrVal, setAtrVal] = useState<string>("3.5");
  const [atrMult, setAtrMult] = useState<number>(2.0);
  const atrPopoverId = useId();
  const atrTitleId = useId();
  const atrDialogRef = useRef<HTMLDialogElement>(null);
  const activeAnchorRef = useRef<HTMLElement | null>(null);

  const setActiveAnchor = (el: HTMLElement | null) => {
    if (activeAnchorRef.current && activeAnchorRef.current !== el) {
      activeAnchorRef.current.style.removeProperty("anchor-name");
    }
    if (el) {
      el.style.setProperty("anchor-name", "--atr-active-anchor");
      activeAnchorRef.current = el;
    }
  };

  const industries = useMemo(() => {
    if (!snapshot) return [];
    return Array.from(new Set(snapshot.stocks.map((s) => s.industry))).sort();
  }, [snapshot]);

  const activeAdvCount = useMemo(
    () => Object.values(adv).filter((v) => v.trim() !== "").length,
    [adv]
  );

  const { filtered, elapsedMs } = useMemo(() => {
    if (!snapshot) return { filtered: [], elapsedMs: 0 };
    const t0 = performance.now();
    const kw = keyword.trim().toLowerCase();

    const pMin = parseOpt(adv.priceMin);
    const pMax = parseOpt(adv.priceMax);
    const peMin = parseOpt(adv.peMin);
    const peMax = parseOpt(adv.peMax);
    const pbMax = parseOpt(adv.pbMax);
    const divMin = parseOpt(adv.divMin);
    const revYoyMin = parseOpt(adv.revYoyMin);
    const gmMin = parseOpt(adv.gmMin);
    const roeMin = parseOpt(adv.roeMin);
    const whaleMin = parseOpt(adv.whaleMin);
    const turnMin = parseOpt(adv.turnoverMin);

    const list = snapshot.stocks.filter((s) => {
      if (market !== "ALL" && s.market !== market) return false;
      if (industry !== "ALL" && s.industry !== industry) return false;
      if (kw && !s.id.includes(kw) && !s.name.toLowerCase().includes(kw)) return false;

      for (const tag of activeTags) {
        if (tag === "exclude_punished") {
          if (s.flags.is_punished) return false;
        } else if (tag === "exclude_dist") {
          if (s.flags.distribution_bar) return false;
        } else if (tag === "foreign_streak_2") {
          if (!s.chips || s.chips.f_streak < 2) return false;
        } else if (tag === "trust_streak_2") {
          if (!s.chips || s.chips.t_streak < 2) return false;
        } else if (tag === "inst_net_buy") {
          if (!s.chips || s.chips.tot_k <= 0) return false;
        } else if (tag === "margin_dec") {
          if (!s.chips || s.chips.m_chg >= 0) return false;
        } else {
          const fk = tag as keyof StockFlags;
          if (!s.flags[fk]) return false;
        }
      }

      // 進階自訂數值過濾
      if (pMin !== null && (s.close === null || s.close < pMin)) return false;
      if (pMax !== null && (s.close === null || s.close > pMax)) return false;
      if (peMin !== null && (s.pe === null || s.pe < peMin)) return false;
      if (peMax !== null && (s.pe === null || s.pe <= 0 || s.pe > peMax)) return false;
      if (pbMax !== null && (s.pb === null || s.pb <= 0 || s.pb > pbMax)) return false;
      if (divMin !== null && (s.div_yield === null || s.div_yield < divMin)) return false;
      if (revYoyMin !== null && (s.rev_yoy === null || s.rev_yoy < revYoyMin)) return false;
      if (gmMin !== null && (s.gross_margin === null || s.gross_margin < gmMin)) return false;
      if (roeMin !== null && (s.roe === null || s.roe < roeMin)) return false;
      if (whaleMin !== null && (s.whale_400_pct === null || s.whale_400_pct < whaleMin)) return false;
      if (turnMin !== null && s.trade_value_m < turnMin) return false;

      return true;
    });

    const getVal = (s: StockRecord): number => {
      switch (sortBy) {
        case "trade_value_m":
          return s.trade_value_m ?? -1;
        case "div_yield":
          return s.div_yield ?? -1;
        case "pr_low_vol":
          return s.pr.low_vol ?? -1;
        case "pr_profitability":
          return s.pr.profitability ?? -1;
        case "pr_chip_conc":
          return s.pr.chip_conc ?? -1;
        case "gnn_pr":
          return s.gnn?.pagerank_pr ?? -1;
        case "pe":
          return s.pe !== null && s.pe > 0 ? -s.pe : -999999;
      }
    };

    list.sort((a, b) => getVal(b) - getVal(a));
    return { filtered: list, elapsedMs: Math.max(0.2, performance.now() - t0) };
  }, [snapshot, activeTags, market, industry, keyword, sortBy, adv]);

  const toggleTag = (key: string) => {
    setActiveTags((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const applyToAtrCalc = (s: StockRecord, triggerEl: HTMLElement) => {
    setActiveAnchor(triggerEl);
    setCalcStock(s);
    if (s.close !== null) setBasePrice(s.close.toFixed(2));
    if (s.atr14 !== null) setAtrVal(s.atr14.toFixed(2));
    const el = atrDialogRef.current;
    if (el && typeof el.showPopover === "function") {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
        el.showPopover();
      } catch {
        // Ignore if unsupported
      }
    }
  };

  const bp = parseFloat(basePrice);
  const av = parseFloat(atrVal);
  const validCalc = Number.isFinite(bp) && bp > 0 && Number.isFinite(av) && av >= 0;
  const upperBand = validCalc ? bp + av * atrMult : null;
  const lowerBand = validCalc ? Math.max(0, bp - av * atrMult) : null;
  const bandPct = validCalc ? ((av * atrMult) / bp) * 100 : null;

  if (loading || !snapshot) {
    return (
      <div className="mx-auto max-w-[1520px] space-y-4 px-4 py-5">
        <div className="panel space-y-3 p-4">
          <h1 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
            {SCREENER_COPY.pageTitle}
          </h1>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="skeleton-bar h-7 w-24" />
            ))}
          </div>
        </div>
        <div className="panel space-y-2.5 p-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="skeleton-bar block h-8 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const visibleRows = filtered.slice(0, pageSize);
  const currentMobileMetric = MOBILE_METRIC_CYCLE[mobileMetricIdx];

  const exportCsv = () => {
    const header = "代號,名稱,產業別,收盤價,日漲跌幅(%),成交金額(M),PE,PB,現金殖利率(%),毛利率(%),單季ROE(%),400張大戶比(%),核心位階PR\n";
    const body = filtered
      .slice(0, 300)
      .map((s) =>
        [
          s.id,
          s.name,
          s.industry,
          s.close !== null ? s.close.toFixed(2) : "",
          s.ret_1d !== null ? s.ret_1d.toFixed(2) : "",
          s.trade_value_m.toFixed(1),
          s.pe !== null ? s.pe.toFixed(2) : "",
          s.pb !== null ? s.pb.toFixed(2) : "",
          s.div_yield !== null ? s.div_yield.toFixed(2) : "",
          s.gross_margin !== null ? s.gross_margin.toFixed(1) : "",
          s.roe !== null ? s.roe.toFixed(1) : "",
          s.whale_400_pct !== null ? s.whale_400_pct.toFixed(1) : "",
          s.gnn ? s.gnn.pagerank_pr.toFixed(0) : "",
        ].join(",")
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + body], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PrismTW_Screener_${snapshot.data_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      {/* 篩選控制面板 */}
      <section className="panel space-y-3.5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1
              className="text-sm font-bold"
              style={{ color: "var(--ink-primary)" }}
            >
              {SCREENER_COPY.pageTitle}
            </h1>
            <span
              className="font-mono text-xs tabular-nums"
              style={{ color: "var(--ink-muted)" }}
            >
              符合{" "}
              <strong style={{ color: "var(--ink-primary)" }}>
                {filtered.length.toLocaleString()}
              </strong>{" "}
              / {snapshot.stocks.length.toLocaleString()} 檔
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 進階自訂條件按鈕 */}
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors"
              style={{
                backgroundColor:
                  showAdvanced || activeAdvCount > 0
                    ? "var(--ink-primary)"
                    : "var(--bg-subtle)",
                color:
                  showAdvanced || activeAdvCount > 0
                    ? "var(--bg-panel)"
                    : "var(--ink-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {SCREENER_COPY.advancedButton}{activeAdvCount > 0 ? ` (${activeAdvCount})` : ""}
              </span>
            </button>

            <button
              type="button"
              popoverTarget={atrPopoverId}
              onClick={(e) => setActiveAnchor(e.currentTarget)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
              style={{
                backgroundColor: "var(--bg-panel)",
                color: "var(--ink-primary)",
                border: "1px solid var(--border-line)",
              }}
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>歷史波動試算</span>
            </button>

            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors hover:bg-[var(--bg-subtle)]"
              style={{
                border: "1px solid var(--border-line)",
                color: copiedShare ? "var(--accent-ink)" : "var(--ink-secondary)",
              }}
            >
              {copiedShare ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              <span>{copiedShare ? "已複製分享連結" : "分享條件"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTags([]);
                setAdv(EMPTY_ADV);
                setMarket("ALL");
                setIndustry("ALL");
                setKeyword("");
              }}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors hover:bg-[var(--bg-subtle)]"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-secondary)",
              }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>重設全部</span>
            </button>
          </div>
        </div>

        {/* 我的自訂篩選策略儲存列（localStorage） */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center gap-1">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveCurrentPreset()}
              placeholder="命名儲存目前條件..."
              className="h-7 w-40 rounded-[3px] px-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-canvas)",
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            />
            <button
              type="button"
              onClick={saveCurrentPreset}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[3px] px-2 text-[11px] font-medium"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-secondary)",
              }}
            >
              <Save className="h-3 w-3" />
              <span>儲存</span>
            </button>
          </div>
          {presets.map((p) => (
            <span
              key={p.name}
              className="inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-subtle)",
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            >
              <button
                type="button"
                onClick={() => applyPreset(p)}
                className="cursor-pointer font-medium hover:underline"
              >
                {p.name}
              </button>
              <button
                type="button"
                onClick={() => deletePreset(p.name)}
                aria-label={`刪除條件 ${p.name}`}
                className="cursor-pointer opacity-60 hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        {/* 快速一鍵條件列（保留既有快捷功能，加上實體觸感回饋） */}
        <div className="flex flex-wrap gap-1.5">
          {FILTER_CHIPS.map((chip) => {
            const on = activeTags.includes(chip.key);
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => toggleTag(chip.key)}
                className="chip-tactile cursor-pointer whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: on ? "var(--accent-soft)" : "var(--bg-panel)",
                  color: on ? "var(--ink-primary)" : "var(--ink-secondary)",
                  border: on
                    ? "1px solid var(--accent)"
                    : "1px solid var(--border-line)",
                }}
              >
                {on ? "✓ " : "+ "}
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* 進階自訂參數輸入面板（Motion 平滑展開／收合） */}
        <AnimatedDisclosure open={showAdvanced}>
          <div
            className="hairline-t mt-1 rounded-[4px] p-4"
            style={{
              backgroundColor: "var(--bg-subtle)",
              border: "1px solid var(--border-strong)",
            }}
          >
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                自訂數值參數區間（留白代表不限制）
              </span>
              {activeAdvCount > 0 && (
                <button
                  type="button"
                  onClick={() => setAdv(EMPTY_ADV)}
                  className="cursor-pointer text-[11px] underline"
                  style={{ color: "var(--ink-muted)" }}
                >
                  清除自訂參數
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 text-xs">
              <div className="space-y-1">
                <label className="block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  收盤價區間（元）
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    placeholder="最低"
                    value={adv.priceMin}
                    onChange={(e) => setAdv((p) => ({ ...p, priceMin: e.target.value }))}
                    className="h-8 w-full rounded px-2 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                  <span style={{ color: "var(--ink-muted)" }}>–</span>
                  <input
                    type="number"
                    placeholder="最高"
                    value={adv.priceMax}
                    onChange={(e) => setAdv((p) => ({ ...p, priceMax: e.target.value }))}
                    className="h-8 w-full rounded px-2 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  本益比 PE 區間
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    placeholder="最低"
                    value={adv.peMin}
                    onChange={(e) => setAdv((p) => ({ ...p, peMin: e.target.value }))}
                    className="h-8 w-full rounded px-2 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                  <span style={{ color: "var(--ink-muted)" }}>–</span>
                  <input
                    type="number"
                    placeholder="最高"
                    value={adv.peMax}
                    onChange={(e) => setAdv((p) => ({ ...p, peMax: e.target.value }))}
                    className="h-8 w-full rounded px-2 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>
              </div>

              {[
                { key: "pbMax" as const, label: "股價淨值比 PB (≤)", ph: "例如 2.0" },
                { key: "divMin" as const, label: "現金殖利率 % (≥)", ph: "例如 4.5" },
                { key: "revYoyMin" as const, label: "月營收 YoY % (≥)", ph: "例如 15" },
                { key: "gmMin" as const, label: "毛利率 % (≥)", ph: "例如 30" },
                { key: "roeMin" as const, label: "單季 ROE % (≥)", ph: "例如 3" },
                { key: "whaleMin" as const, label: "400張大戶比 % (≥)", ph: "例如 50" },
                { key: "turnoverMin" as const, label: "日成交額 百萬 (≥)", ph: "例如 50" },
              ].map((field) => (
                <label key={field.key} className="block space-y-1">
                  <span className="block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {field.label}
                  </span>
                  <input
                    type="number"
                    step="any"
                    placeholder={field.ph}
                    value={adv[field.key]}
                    onChange={(e) =>
                      setAdv((p) => ({ ...p, [field.key]: e.target.value }))
                    }
                    className="h-8 w-full rounded px-2.5 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </label>
              ))}
            </div>
          </div>
        </AnimatedDisclosure>

        {/* 二級過濾下拉列（統一 36px 高度與垂直置中對齊） */}
        <div className="hairline-t grid gap-2 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="表格內代號／簡稱過濾..."
            aria-label="表格內關鍵字過濾"
            className="h-9 rounded-[4px] px-2.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          />

          <select
            value={market}
            onChange={(e) => setMarket(e.target.value as "ALL" | "TWSE" | "TPEx")}
            aria-label="市場篩選"
            className="select-aligned rounded-[4px] text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          >
            <option value="ALL">全部市場 (TWSE + TPEx)</option>
            <option value="TWSE">僅上市普通股 (TWSE)</option>
            <option value="TPEx">僅上櫃普通股 (TPEx)</option>
          </select>

          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            aria-label="產業別篩選"
            className="select-aligned rounded-[4px] text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          >
            <option value="ALL">全部產業別</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="排序條件"
            className="select-aligned rounded-[4px] text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          >
            <option value="trade_value_m">排序：成交金額（高→低）</option>
            <option value="gnn_pr">排序：網路核心位階（高→低）</option>
            <option value="div_yield">排序：現金殖利率（高→低）</option>
            <option value="pr_low_vol">排序：低波動分位（高→低）</option>
            <option value="pr_profitability">排序：獲利分位（高→低）</option>
            <option value="pr_chip_conc">排序：籌碼集中分位（高→低）</option>
            <option value="pe">排序：本益比 PE（低→高）</option>
          </select>
        </div>
      </section>

      {/* 原生非阻斷 Top-Layer <dialog popover="auto"> 歷史波動區間試算面板（不推擠下方表格，支援邊界自動翻轉與點擊外部關閉） */}
      <dialog
        ref={atrDialogRef}
        id={atrPopoverId}
        popover="auto"
        aria-labelledby={atrTitleId}
        className="anchored-popover atr-anchored-popover w-[min(42rem,calc(100vw-2rem))]"
      >
        <div className="p-4">
          <div className="hairline-b mb-3 flex flex-wrap items-center justify-between gap-2 pb-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={atrTitleId} className="font-bold" style={{ color: "var(--ink-primary)" }}>
                歷史波動幅度區間試算
              </h2>
              {calcStock && (
                <span className="font-mono" style={{ color: "var(--accent)" }}>
                  [{calcStock.id} {calcStock.name}]
                </span>
              )}
            </div>
            <button
              type="button"
              popoverTarget={atrPopoverId}
              popoverTargetAction="hide"
              aria-label="關閉歷史波動試算器"
              className="cursor-pointer p-1 transition-colors hover:text-[var(--ink-primary)]"
              style={{ color: "var(--ink-muted)" }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mb-3 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            依歷史真實波幅 (ATR) 計算加減參考區間，僅供歷史波動檢視，非買賣點或停損建議。開啟時仍可繼續捲動下方篩選表。
          </p>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            <label className="text-xs">
              <span style={{ color: "var(--ink-muted)" }}>基準價（元）</span>
              <input
                type="number"
                step="0.5"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="mt-1 h-8 w-full rounded px-2.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-primary)",
                }}
              />
            </label>

            <label className="text-xs">
              <span style={{ color: "var(--ink-muted)" }}>ATR 波動值（元）</span>
              <input
                type="number"
                step="0.1"
                value={atrVal}
                onChange={(e) => setAtrVal(e.target.value)}
                className="mt-1 h-8 w-full rounded px-2.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-primary)",
                }}
              />
            </label>

            <label className="text-xs">
              <span style={{ color: "var(--ink-muted)" }}>
                倍數：{" "}
                <strong className="font-mono" style={{ color: "var(--ink-primary)" }}>
                  {atrMult.toFixed(1)}x
                </strong>
              </span>
              <input
                type="range"
                min={0.5}
                max={4.0}
                step={0.5}
                value={atrMult}
                onChange={(e) => setAtrMult(parseFloat(e.target.value))}
                className="mt-2.5 w-full accent-[var(--ink-primary)]"
              />
            </label>

            <div className="hairline-l flex flex-col justify-center pl-4 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span style={{ color: "var(--ink-muted)" }}>+{atrMult.toFixed(1)}×ATR</span>
                <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
                  {fmtNum(upperBand, 2, " 元")}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--ink-muted)" }}>-{atrMult.toFixed(1)}×ATR</span>
                <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
                  {fmtNum(lowerBand, 2, " 元")}
                </span>
              </div>
              <div className="flex justify-between text-[11px]" style={{ color: "var(--ink-muted)" }}>
                <span>單邊幅度</span>
                <span>±{fmtNum(bandPct, 2, "%")}</span>
              </div>
            </div>
          </div>
        </div>
      </dialog>

      {/* 活表格（桌機 SlidingTabs 滑動指示條控制 5–7 欄零橫向捲動 + 160ms 面板淡入；手機 3 欄極簡法） */}
      <section className="panel overflow-hidden">
        <div className="module-header">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="text-xs font-semibold whitespace-nowrap" style={{ color: "var(--ink-primary)" }}>
              篩選結果
              <span className="ml-1.5 font-mono text-[11px] font-normal" style={{ color: "var(--ink-muted)" }}>
                共 {filtered.length.toLocaleString("en-US")} 檔（顯示前 {visibleRows.length} 筆）
              </span>
            </span>
            <div className="hidden md:block">
              <SlidingTabs
                variant="underline"
                ariaLabel="表格視圖分頁"
                value={viewTab}
                onChange={(next) => {
                  setViewTab(next);
                }}
                items={[
                  { id: "core", label: "核心概覽" },
                  { id: "valuation", label: "估值殖利率" },
                  { id: "quality", label: "獲利籌碼" },
                ]}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="btn-outline-tactile inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2.5 py-1 text-[11px]"
            style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
          >
            <Download className="h-3 w-3" />
            <span>匯出 CSV</span>
          </button>
        </div>

        {visibleRows.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
            目前篩選條件無符合之上市櫃普通股，請放寬參數區間或點擊「重設全部」。
          </div>
        ) : (
          <>
            {/* 桌機 View Tabs 活表格（切換分頁時 160ms 微幅上移淡入） */}
            <div
              key={viewTab}
              className="tab-panel-enter hidden md:block"
              tabIndex={0}
              aria-label="篩選結果表格，支援鍵盤上下鍵切換列與 Enter 開啟個股頁"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveRowIdx((i) => Math.min(visibleRows.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveRowIdx((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter" && activeRowIdx >= 0 && visibleRows[activeRowIdx]) {
                  router.push(`/stock/${visibleRows[activeRowIdx].id}/`);
                }
              }}
            >
              <table className="w-full text-left text-xs">
                <thead>
                  <tr
                    className="hairline-b text-[11px]"
                    style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                  >
                    <th className="w-11 px-2.5 py-2 text-center font-medium">自選</th>
                    <th className="px-3 py-2 font-medium">標的代號 / 名稱</th>
                    <th className="px-3 py-2 text-right font-medium">收盤價</th>
                    {viewTab === "core" && (
                      <>
                        <th className="px-2.5 py-2 text-right font-medium">漲跌幅</th>
                        <th className="px-2.5 py-2 text-right font-medium">PE</th>
                        <th className="px-2.5 py-2 text-right font-medium">殖利率</th>
                        <th className="px-2.5 py-2 text-right font-medium">成交額(M)</th>
                        <th
                          className="px-2.5 py-2 text-right font-medium"
                          title="原始樞紐分數（全市場平均 = 10.00）與 PR 分位"
                        >
                          樞紐分數 / PR
                        </th>
                        <th className="px-2.5 py-2 text-right font-medium">工具</th>
                      </>
                    )}
                    {viewTab === "valuation" && (
                      <>
                        <th className="px-3 py-2 text-right font-medium">本益比 PE</th>
                        <th className="px-3 py-2 text-right font-medium">股價淨值比 PB</th>
                        <th className="px-3 py-2 text-right font-medium">現金殖利率</th>
                        <th className="px-3 py-2 text-right font-medium">累計 EPS</th>
                      </>
                    )}
                    {viewTab === "quality" && (
                      <>
                        <th className="px-3 py-2 text-right font-medium">月營收 YoY</th>
                        <th className="px-3 py-2 text-right font-medium">毛利率</th>
                        <th className="px-3 py-2 text-right font-medium">累計 ROE</th>
                        <th className="px-3 py-2 text-right font-medium">400張大戶比</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                  {visibleRows.map((s, idx) => {
                    const watched = isWatched(s.id);
                    const focused = idx === activeRowIdx;
                    return (
                      <tr
                        key={s.id}
                        data-selected={focused ? "true" : undefined}
                        onMouseEnter={() => setActiveRowIdx(idx)}
                        style={{
                          borderColor: "var(--border-line)",
                        }}
                        className="living-row h-[38px]"
                      >
                        <td className="px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => toggleWatchlist(s.id)}
                            aria-label={watched ? "移除自選" : "加入自選"}
                            className="cursor-pointer p-1"
                            style={{ color: watched ? "var(--dim-ll)" : "var(--border-strong)" }}
                          >
                            <Bookmark className="h-3.5 w-3.5" fill={watched ? "currentColor" : "none"} />
                          </button>
                        </td>
                        <td className="max-w-[220px] truncate px-3" title={`${s.id} ${s.name} · ${s.industry}`}>
                          <Link href={`/stock/${s.id}/`} className="inline-flex items-center gap-1.5 hover:underline">
                            <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                              {s.id}
                            </span>
                            <span style={{ color: "var(--ink-secondary)" }}>{s.name}</span>
                          </Link>
                          <span className="ml-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                            {s.industry}
                          </span>
                          {s.flags.is_punished && (
                            <span
                              className="ml-1.5 inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium"
                              style={{ backgroundColor: "var(--warn-bg)", color: "var(--warn-ink)" }}
                            >
                              <AlertTriangle className="h-2.5 w-2.5" /> 處置
                            </span>
                          )}
                        </td>
                        <td className="num-cell px-3 font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {fmtNum(s.close)}
                        </td>

                        {viewTab === "core" && (
                          <>
                            <td
                              className="num-cell px-3 font-medium"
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
                              {fmtSigned(s.ret_1d, 2, "%")}
                            </td>
                            <td className="num-cell px-2.5" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.pe, 1)}
                            </td>
                            <td className="num-cell px-2.5" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.div_yield, 2, "%")}
                            </td>
                            <td className="num-cell px-2.5" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.trade_value_m, 1)}
                            </td>
                            <td className="num-cell px-2.5">
                              {s.gnn ? (
                                <div className="inline-flex items-baseline gap-1.5">
                                  <span className="font-semibold" style={{ color: "var(--accent-ink)" }}>
                                    {s.gnn.pagerank_score != null
                                      ? s.gnn.pagerank_score.toFixed(2)
                                      : s.gnn.pagerank_pr.toFixed(1)}
                                  </span>
                                  <span className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
                                    PR {s.gnn.pagerank_pr.toFixed(1)}
                                  </span>
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={(e) => applyToAtrCalc(s, e.currentTarget)}
                                  className="cursor-pointer text-[11px] hover:underline"
                                  style={{ color: "var(--ink-secondary)" }}
                                >
                                  波動
                                </button>
                                {s.flags.is_active_graph && (
                                  <Link
                                    href={`/graph/?stock=${s.id}`}
                                    className="inline-flex items-center gap-0.5 text-[11px] font-medium hover:underline"
                                    style={{ color: "var(--accent-ink)" }}
                                  >
                                    <Network className="h-3 w-3" /> 圖譜
                                  </Link>
                                )}
                              </div>
                            </td>
                          </>
                        )}

                        {viewTab === "valuation" && (
                          <>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.pe, 2)}
                            </td>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.pb, 2)}
                            </td>
                            <td className="num-cell px-3 font-medium" style={{ color: "var(--ink-primary)" }}>
                              {fmtNum(s.div_yield, 2, "%")}
                            </td>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.eps, 2)}
                            </td>
                          </>
                        )}

                        {viewTab === "quality" && (
                          <>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtSigned(s.rev_yoy, 1, "%")}
                            </td>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.gross_margin, 1, "%")}
                            </td>
                            <td className="num-cell px-3" style={{ color: "var(--ink-secondary)" }}>
                              {fmtNum(s.roe, 1, "%")}
                            </td>
                            <td className="num-cell px-3 font-medium" style={{ color: "var(--ink-primary)" }}>
                              {fmtNum(s.whale_400_pct, 1, "%")}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 手機 3 欄極簡法（免左右滑動，點擊右欄表頭輪換關鍵指標） */}
            <div className="md:hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr
                    className="hairline-b text-[11px]"
                    style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                  >
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">標的</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium">收盤價</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                      <button
                        type="button"
                        onClick={() =>
                          setMobileMetricIdx((i) => (i + 1) % MOBILE_METRIC_CYCLE.length)
                        }
                        className="cursor-pointer whitespace-nowrap font-semibold underline underline-offset-2"
                        style={{ color: "var(--accent-ink)" }}
                      >
                        {currentMobileMetric.label} ↻
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                  {visibleRows.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => router.push(`/stock/${s.id}/`)}
                      className="h-12 cursor-pointer active:bg-[var(--bg-hover)]"
                      style={{ borderColor: "var(--border-line)" }}
                    >
                      <td className="max-w-[140px] px-3 py-2">
                        <div className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {s.id}
                        </div>
                        <div className="truncate text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                          {s.name}
                        </div>
                      </td>
                      <td className="num-cell px-2 font-medium" style={{ color: "var(--ink-primary)" }}>
                        {fmtNum(s.close)}
                      </td>
                      <td className="num-cell px-3 font-medium">
                        {currentMobileMetric.key === "ret_1d" ? (
                          <span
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
                            {fmtSigned(s.ret_1d, 2, "%")}
                          </span>
                        ) : currentMobileMetric.key === "trade_value_m" ? (
                          <span style={{ color: "var(--ink-secondary)" }}>{fmtNum(s.trade_value_m, 1)}</span>
                        ) : currentMobileMetric.key === "pagerank" ? (
                          <span style={{ color: "var(--accent-ink)" }}>
                            {s.gnn ? `PR ${s.gnn.pagerank_pr.toFixed(0)}` : "—"}
                          </span>
                        ) : currentMobileMetric.key === "div_yield" ? (
                          <span style={{ color: "var(--ink-primary)" }}>{fmtNum(s.div_yield, 2, "%")}</span>
                        ) : currentMobileMetric.key === "pe" ? (
                          <span style={{ color: "var(--ink-secondary)" }}>{fmtNum(s.pe, 1)}</span>
                        ) : (
                          <span style={{ color: "var(--ink-secondary)" }}>{fmtNum(s.whale_400_pct, 1, "%")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {filtered.length > pageSize && (
          <div className="hairline-t p-3 text-center">
            <button
              type="button"
              onClick={() => setPageSize((prev) => prev + 60)}
              className="min-h-10 cursor-pointer rounded px-4 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-primary)",
              }}
            >
              載入更多（目前 {pageSize} / {filtered.length} 檔）
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
