"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Check } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { FOOTER_COPY, LANDING_COPY, NAV_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import { useTheme } from "@/lib/theme-context";

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function segmentProgress(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function retColor(val: number | null | undefined): string {
  if (val === null || val === undefined) return "var(--ink-faint)";
  if (val > 0) return "var(--pos-ink)";
  if (val < 0) return "var(--neg-ink)";
  return "var(--ink-muted)";
}

/** 滾動驅動模擬游標：支援像素座標（DOM 實測精準對位）或百分比座標 */
function FilmCursor({
  x,
  y,
  unit = "%",
  clicking,
  label,
  flipLabel = false,
}: {
  x: number;
  y: number;
  unit?: "%" | "px";
  clicking: boolean;
  label?: string;
  flipLabel?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-30"
      style={{
        left: `${x}${unit}`,
        top: `${y}${unit}`,
        transform: "translate(-2px, -2px)",
        willChange: "left, top",
      }}
    >
      {clicking && (
        <span
          className="cursor-ripple absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full"
          style={{ border: "1.5px solid var(--accent)" }}
        />
      )}
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        style={{
          color: "var(--ink-primary)",
          transform: clicking ? "scale(0.86)" : "scale(1)",
          transition: "transform 140ms var(--ease-out)",
        }}
      >
        <path
          d="M2.5 2L14.5 7.4L9.2 9.4L7.1 14.8L2.5 2Z"
          fill="currentColor"
          stroke="var(--bg-panel)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      {label && (
        <span
          className="inline-block whitespace-nowrap rounded-[3px] px-2 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            marginLeft: flipLabel ? "-4px" : "14px",
            marginTop: "-4px",
            transform: flipLabel ? "translateX(-100%)" : "none",
            backgroundColor: "var(--ink-primary)",
            color: "var(--bg-panel)",
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * NanoBanana 手繪極簡線條插畫 ＋ 螢幕內即時真實大盤走勢疊加層
 * - 採固定 16:9 容器（aspect-video），螢幕內即時 SVG 採實測像素百分比精準對位，任何裝置絕不跑版
 * - 日間模式以 multiply 去白底、夜間模式以 invert + screen 轉為純白線稿，完美融入雙主題
 */
function HandDrawnRoomScene({
  mode,
  taiexDown,
  taiexClose,
  taiexPct,
}: {
  mode: "watching" | "celebrating";
  taiexDown: boolean;
  taiexClose?: number | null;
  taiexPct?: number | null;
}) {
  const isWatching = mode === "watching";
  const imgSrc = isWatching ? "/images/story-watching.png" : "/images/story-celebrating.png";

  // 實測精準像素百分比（1344x756）
  const screenBox = isWatching
    ? { left: "50.3%", top: "34.8%", width: "17.8%", height: "19.0%" }
    : { left: "58.7%", top: "33.3%", width: "19.4%", height: "19.1%" };

  const marketPolyline = taiexDown
    ? "8,28 24,31 38,26 54,36 70,34 86,44 102,47 116,52"
    : "8,50 24,45 40,48 56,37 72,39 88,28 102,24 116,18";

  const celebratePolyline = "8,52 26,48 44,45 62,43 78,39 94,34 106,18 116,10";

  return (
    <div className="relative aspect-video w-full select-none overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imgSrc}
        width={1344}
        height={756}
        alt={isWatching ? "手繪火柴人在書桌前看著電腦螢幕上的今日台股走勢" : "手繪火柴人找到目標後開心跳躍慶祝"}
        className="sketch-art h-full w-full object-contain"
        decoding="async"
      />

      {/* 精準嵌進電腦空白螢幕內的即時真實大盤／慶祝走勢 SVG */}
      <div
        className="pointer-events-none absolute overflow-hidden"
        style={{
          left: screenBox.left,
          top: screenBox.top,
          width: screenBox.width,
          height: screenBox.height,
        }}
      >
        <svg viewBox="0 0 124 64" className="h-full w-full" preserveAspectRatio="none">
          <line x1="6" y1="14" x2="118" y2="14" stroke="var(--border-line)" strokeWidth="0.9" />
          <text
            x="6"
            y="10.5"
            fontSize="7"
            fontFamily="monospace"
            fontWeight="700"
            fill="var(--ink-primary)"
          >
            {isWatching
              ? `TAIEX ${taiexClose ? taiexClose.toLocaleString("en-US", { maximumFractionDigits: 0 }) : ""}`
              : "+10.0% 漲停"}
          </text>
          {isWatching && taiexPct != null && (
            <text
              x="118"
              y="10.5"
              textAnchor="end"
              fontSize="6.8"
              fontFamily="monospace"
              fontWeight="700"
              fill={retColor(taiexPct)}
            >
              {`${taiexPct > 0 ? "+" : ""}${taiexPct.toFixed(1)}%`}
            </text>
          )}
          <polyline
            points={isWatching ? marketPolyline : celebratePolyline}
            fill="none"
            stroke={isWatching ? retColor(taiexPct) : "var(--pos-ink)"}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="116"
            cy={isWatching ? (taiexDown ? 52 : 18) : 10}
            r="2.6"
            fill={isWatching ? retColor(taiexPct) : "var(--pos-ink)"}
          />
        </svg>
      </div>
    </div>
  );
}

const SCENE_NAV = LANDING_COPY.sceneNav;

export function PrismLanding() {
  const { snapshot, stockMap, loading } = useSnapshot();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Scene 1 & Scene 3 實測 DOM 座標（桌機與手機皆 100% 精準點在元素中心，徹底告別跑位）
  const s1StageRef = useRef<HTMLDivElement>(null);
  const s1SortThRef = useRef<HTMLTableCellElement>(null);
  const s1TopRowRef = useRef<HTMLTableRowElement>(null);
  const [s1Pts, setS1Pts] = useState<{
    stageW: number;
    sort: { x: number; y: number };
    row: { x: number; y: number };
  } | null>(null);

  const s3StageRef = useRef<HTMLDivElement>(null);
  const s3ChipRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const s3WinnerRef = useRef<HTMLTableRowElement>(null);
  const [s3Pts, setS3Pts] = useState<{
    stageW: number;
    chips: Array<{ x: number; y: number }>;
    winner: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = -rect.top / scrollable;
      setProgress(clamp01(raw));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reducedMotion]);

  const jumpToProgress = (targetP: number) => {
    const el = trackRef.current;
    if (!el) return;
    const topAbs = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: topAbs + scrollable * targetP,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const ov = snapshot?.market_overview;
  const taiex = ov?.taiex;
  const topIndustries = useMemo(() => (ov?.industries ?? []).slice(0, 6), [ov]);
  const hotIndustry = topIndustries[0] ?? null;

  const limitUpCount = ov?.limit_up_count ?? 0;
  const limitDownCount = ov?.limit_down_count ?? 0;
  const limitUpSamples = ov?.limit_up_samples ?? [];

  const sectorStocks = useMemo(() => {
    if (!snapshot) return [];
    const pool = hotIndustry
      ? snapshot.stocks.filter((s) => s.industry === hotIndustry.industry)
      : snapshot.stocks;
    return pool
      .toSorted((a, b) => (b.trade_value_m ?? 0) - (a.trade_value_m ?? 0))
      .slice(0, 6);
  }, [snapshot, hotIndustry]);

  const hubStock = useMemo(() => {
    if (!snapshot) return null;
    const fromSector = sectorStocks.find((s) => (snapshot.graph_neighbors[s.id]?.length ?? 0) >= 4);
    if (fromSector) return fromSector;
    const topId = snapshot.graph_meta.top_hub_ids[0];
    return (topId ? stockMap.get(topId) : null) ?? sectorStocks[0] ?? null;
  }, [snapshot, sectorStocks, stockMap]);

  const hubNeighbors = useMemo(() => {
    if (!snapshot || !hubStock) return [];
    return (snapshot.graph_neighbors[hubStock.id] ?? [])
      .map((e) => {
        const st = stockMap.get(e.id);
        return st ? { id: st.id, name: st.name, close: st.close, ret1d: st.ret_1d, s: e.s } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 6);
  }, [snapshot, hubStock, stockMap]);

  const filterRows = useMemo(() => {
    if (!snapshot) return [];
    const pool = [
      ...(hubStock ? [hubStock] : []),
      ...sectorStocks.filter((s) => s.id !== hubStock?.id),
    ].slice(0, 6);
    return pool.map((st, idx) => ({
      id: st.id,
      name: st.name,
      industry: st.industry,
      close: st.close,
      ret1d: st.ret_1d,
      turnoverM: st.trade_value_m,
      whalePct: st.whale_400_pct,
      pr: st.gnn?.pagerank_pr ?? 50,
      eliminatedAt: idx === 0 ? 99 : idx <= 2 ? 1 : idx <= 4 ? 2 : 3,
    }));
  }, [snapshot, hubStock, sectorStocks]);

  const activeScene =
    progress < 0.22
      ? 0
      : progress < 0.43
      ? 1
      : progress < 0.63
      ? 2
      : progress < 0.81
      ? 3
      : 4;

  const t0 = segmentProgress(progress, 0.0, 0.22);
  const t1 = segmentProgress(progress, 0.22, 0.43);
  const t2 = segmentProgress(progress, 0.43, 0.63);
  const t3 = segmentProgress(progress, 0.63, 0.81);
  const t4 = segmentProgress(progress, 0.81, 1.0);

  // Scene 0：放大進入電腦螢幕的鏡頭進度
  const s0Zoom = easeOutCubic(segmentProgress(t0, 0.52, 1.0));

  // Scene 1（資金鎖定）精準對齊表頭「成交額(億)」與第一列「榜首產業」
  const s1Sorted = t1 > 0.22;
  const s1Clicked = t1 > 0.56;
  const s1CursorFallbackX = t1 < 0.35 ? lerp(52, 38, t1 / 0.35) : lerp(38, 16, (t1 - 0.35) / 0.45);
  const s1CursorFallbackY = t1 < 0.35 ? lerp(56, 12, t1 / 0.35) : lerp(12, 23, (t1 - 0.35) / 0.45);

  // Scene 2（關聯圖譜）邊線繪製與聚焦進度
  const s2EdgeDraw = easeOutCubic(segmentProgress(t2, 0.14, 0.72));
  const s2Locked = t2 > 0.45;
  const s2CursorX = lerp(22, 50, easeOutCubic(segmentProgress(t2, 0.0, 0.5)));
  const s2CursorY = lerp(74, 50, easeOutCubic(segmentProgress(t2, 0.0, 0.5)));

  // Scene 3（多因子篩選除噪）精準對齊頂部 3 顆條件按鈕與第一列勝出標的
  const s3FilterLevel = t3 < 0.22 ? 0 : t3 < 0.48 ? 1 : t3 < 0.72 ? 2 : 3;
  const s3CursorFallbackX =
    s3FilterLevel === 0
      ? lerp(48, 11, t3 / 0.22)
      : s3FilterLevel === 1
      ? lerp(11, 25, (t3 - 0.22) / 0.26)
      : s3FilterLevel === 2
      ? lerp(25, 38, (t3 - 0.48) / 0.24)
      : lerp(38, 18, (t3 - 0.72) / 0.28);
  const s3CursorFallbackY = s3FilterLevel < 3 ? 10 : lerp(10, 32, (t3 - 0.72) / 0.28);

  // 實測 Scene 1 & Scene 3 目標元素的真實相對像素座標（桌機與手機 375px 皆 100% 命中）
  useEffect(() => {
    if (reducedMotion) return;
    const measure = () => {
      if (activeScene === 1 && s1StageRef.current && s1SortThRef.current && s1TopRowRef.current) {
        const sr = s1StageRef.current.getBoundingClientRect();
        const th = s1SortThRef.current.getBoundingClientRect();
        const row = s1TopRowRef.current.getBoundingClientRect();
        setS1Pts({
          stageW: sr.width,
          sort: {
            x: th.right - sr.left - Math.min(34, th.width * 0.35),
            y: th.top - sr.top + th.height * 0.55,
          },
          row: {
            x: row.left - sr.left + Math.min(68, row.width * 0.24),
            y: row.top - sr.top + row.height * 0.55,
          },
        });
      }
      if (activeScene === 3 && s3StageRef.current && s3WinnerRef.current) {
        const sr = s3StageRef.current.getBoundingClientRect();
        const chips = [0, 1, 2].map((i) => {
          const el = s3ChipRefs.current[i];
          if (!el) return { x: sr.width * 0.2, y: 28 };
          const r = el.getBoundingClientRect();
          return {
            x: r.left - sr.left + r.width * 0.5,
            y: r.top - sr.top + r.height * 0.55,
          };
        });
        const wr = s3WinnerRef.current.getBoundingClientRect();
        setS3Pts({
          stageW: sr.width,
          chips,
          winner: {
            x: wr.left - sr.left + Math.min(72, wr.width * 0.25),
            y: wr.top - sr.top + wr.height * 0.55,
          },
        });
      }
    };
    const rafId = requestAnimationFrame(measure);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measure);
    };
  }, [activeScene, s3FilterLevel, topIndustries.length, filterRows.length, reducedMotion]);

  const s1Cursor = useMemo(() => {
    if (!s1Pts) {
      return { x: s1CursorFallbackX, y: s1CursorFallbackY, unit: "%" as const, flip: false };
    }
    const entry = { x: Math.min(s1Pts.stageW - 24, s1Pts.sort.x + 36), y: s1Pts.sort.y + 84 };
    const pt =
      t1 < 0.35
        ? {
            x: lerp(entry.x, s1Pts.sort.x, easeOutCubic(clamp01(t1 / 0.35))),
            y: lerp(entry.y, s1Pts.sort.y, easeOutCubic(clamp01(t1 / 0.35))),
          }
        : {
            x: lerp(s1Pts.sort.x, s1Pts.row.x, easeOutCubic(clamp01((t1 - 0.35) / 0.35))),
            y: lerp(s1Pts.sort.y, s1Pts.row.y, easeOutCubic(clamp01((t1 - 0.35) / 0.35))),
          };
    return { x: pt.x, y: pt.y, unit: "px" as const, flip: pt.x > s1Pts.stageW * 0.62 };
  }, [s1Pts, t1, s1CursorFallbackX, s1CursorFallbackY]);

  const s3Cursor = useMemo(() => {
    if (!s3Pts || s3Pts.chips.length < 3) {
      return { x: s3CursorFallbackX, y: s3CursorFallbackY, unit: "%" as const, flip: false };
    }
    const [c0, c1, c2] = s3Pts.chips;
    const entry = { x: Math.min(s3Pts.stageW - 24, c0.x + 48), y: c0.y + 68 };
    const pt =
      s3FilterLevel === 0
        ? {
            x: lerp(entry.x, c0.x, easeOutCubic(clamp01(t3 / 0.22))),
            y: lerp(entry.y, c0.y, easeOutCubic(clamp01(t3 / 0.22))),
          }
        : s3FilterLevel === 1
        ? {
            x: lerp(c0.x, c1.x, easeOutCubic(clamp01((t3 - 0.22) / 0.26))),
            y: lerp(c0.y, c1.y, easeOutCubic(clamp01((t3 - 0.22) / 0.26))),
          }
        : s3FilterLevel === 2
        ? {
            x: lerp(c1.x, c2.x, easeOutCubic(clamp01((t3 - 0.48) / 0.24))),
            y: lerp(c1.y, c2.y, easeOutCubic(clamp01((t3 - 0.48) / 0.24))),
          }
        : {
            x: lerp(c2.x, s3Pts.winner.x, easeOutCubic(clamp01((t3 - 0.72) / 0.22))),
            y: lerp(c2.y, s3Pts.winner.y, easeOutCubic(clamp01((t3 - 0.72) / 0.22))),
          };
    return { x: pt.x, y: pt.y, unit: "px" as const, flip: pt.x > s3Pts.stageW * 0.62 };
  }, [s3Pts, s3FilterLevel, t3, s3CursorFallbackX, s3CursorFallbackY]);

  // Scene 4（終幕高潮：前 62% 漲停突破 → 後 38% 鏡頭從螢幕拉出看到主角開心慶祝！）
  const s4BaseDraw = easeOutCubic(segmentProgress(t4, 0.0, 0.28));
  const s4Breakout = easeOutCubic(segmentProgress(t4, 0.28, 0.56));
  const s4LockedLimit = t4 > 0.50;
  const s4PullOut = easeOutCubic(segmentProgress(t4, 0.62, 0.92));
  const s4ShowCelebration = t4 >= 0.64;

  if (reducedMotion) {
    return (
      <div style={{ backgroundColor: "var(--bg-landing)", color: "var(--ink-primary)" }}>
        <section className="mx-auto max-w-4xl space-y-8 px-4 py-14 sm:px-6">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <BrandLogo size={42} />
              <span className="text-4xl font-bold tracking-tight">PrismTW</span>
            </div>
            <p className="mt-4 max-w-xl text-sm leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
              從今日加權指數、漲停與下跌家數出發，鎖定資金最集中的族群，透過關聯圖譜與多因子條件過濾雜訊，將全市場 1,900+ 檔普通股收斂到結構清晰的觀察標的。
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/market/"
                className="btn-tactile inline-flex h-10 items-center rounded-[4px] px-5 text-xs font-semibold"
                style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-landing)" }}
              >
                進入工作台
              </Link>
              <Link
                href="/graph/"
                className="btn-outline-tactile inline-flex h-10 items-center rounded-[4px] px-5 text-xs font-semibold"
                style={{ border: "1px solid var(--border-strong)", color: "var(--ink-primary)" }}
              >
                直接看關聯圖譜
              </Link>
            </div>
          </div>
          <div className="mx-auto max-w-lg">
            <HandDrawnRoomScene
              mode="watching"
              taiexDown={(taiex?.change_pct ?? 0) < 0}
              taiexClose={taiex?.close}
              taiexPct={taiex?.change_pct}
            />
          </div>
        </section>
        <LandingFooter />
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: "var(--bg-landing)", color: "var(--ink-primary)" }}>
      {/* 頂部 2px 電影進度細線 */}
      <div className="pointer-events-none fixed left-0 right-0 top-16 z-40 h-[2px]">
        <div
          className="h-full origin-left"
          style={{
            backgroundColor: activeScene === 4 && s4LockedLimit ? "var(--pos-ink)" : "var(--accent)",
            transform: `scaleX(${progress})`,
            transition: "background-color 220ms var(--ease-out)",
          }}
        />
      </div>

      {/* 560vh 滾動驅動電影主軌道 */}
      <div ref={trackRef} className="relative h-[560vh]">
        <div
          className="sticky top-16 flex flex-col justify-between overflow-hidden"
          style={{ height: "calc(100dvh - 64px)", backgroundColor: "var(--bg-landing)" }}
        >
          {/* 中央電影主舞台 */}
          <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col justify-center px-4 py-3 sm:px-6">
            {/* ---------------------------------------------------------------
                幕 0（0%–22%）：正中央大 PrismTW LOGO ＋ 火柴人看著今日行情 ＋ 放大進電腦螢幕
               --------------------------------------------------------------- */}
            {activeScene === 0 && (
              <div className="mx-auto w-full max-w-5xl">
                {/* 正中央大品牌 Logo 與字標（進入螢幕時自然淡出） */}
                <div
                  className="mb-4 flex flex-col items-center text-center"
                  style={{
                    opacity: lerp(1, 0, segmentProgress(t0, 0.45, 0.85)),
                    transform: `translateY(${lerp(0, -18, s0Zoom)}px)`,
                  }}
                >
                  <div className="flex items-center gap-3">
                    <BrandLogo size={44} />
                    <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
                      PrismTW
                      <span className="sr-only"> — {LANDING_COPY.heroSrSubtitle}</span>
                    </h1>
                  </div>
                  <div
                    className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <span>{loading || !snapshot ? LANDING_COPY.loadingStatus : `盤後基準 ${snapshot.data_date}`}</span>
                    {ov && (
                      <>
                        <span>
                          加權{" "}
                          <strong style={{ color: "var(--ink-primary)" }}>
                            {taiex?.close?.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? "—"}
                          </strong>{" "}
                          <strong style={{ color: retColor(taiex?.change_pct) }}>
                            ({fmtSigned(taiex?.change_pct, 2, "%")})
                          </strong>
                        </span>
                        <span style={{ color: "var(--pos-ink)" }}>漲停 {limitUpCount} 檔</span>
                        <span style={{ color: "var(--neg-ink)" }}>跌停 {limitDownCount} 檔</span>
                      </>
                    )}
                  </div>
                </div>

                {/* 火柴人房間極簡線稿（捲動時鏡頭直接放大鑽進電腦螢幕！） */}
                <div className="grid min-w-0 items-center gap-4 md:grid-cols-12">
                  <div
                    className="mx-auto w-full min-w-0 max-w-[580px] overflow-hidden md:col-span-7"
                    style={{
                      transform: `scale(${lerp(1, 3.4, s0Zoom)})`,
                      transformOrigin: "59.2% 44.2%",
                      opacity: lerp(1, 0.12, segmentProgress(t0, 0.82, 1.0)),
                      willChange: "transform, opacity",
                    }}
                  >
                    <HandDrawnRoomScene
                      mode="watching"
                      taiexDown={(taiex?.change_pct ?? 0) < 0}
                      taiexClose={taiex?.close}
                      taiexPct={taiex?.change_pct}
                    />
                  </div>

                  {/* 右側今日盤面實況摘要（鏡頭推進螢幕時同步淡出） */}
                  <div
                    className="min-w-0 space-y-3 md:col-span-5"
                    style={{
                      opacity: lerp(1, 0, segmentProgress(t0, 0.42, 0.78)),
                      transform: `translateX(${lerp(0, 20, s0Zoom)}px)`,
                    }}
                  >
                    {ov && (
                      <div
                        className="grid grid-cols-2 gap-px"
                        style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
                      >
                        <div className="p-3" style={{ backgroundColor: "var(--bg-panel)" }}>
                          <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>上漲 / 下跌家數</div>
                          <div className="mt-1 font-mono text-sm font-bold tabular-nums">
                            <span style={{ color: "var(--pos-ink)" }}>+{ov.advancing_count}</span>
                            <span className="mx-1" style={{ color: "var(--ink-faint)" }}>/</span>
                            <span style={{ color: "var(--neg-ink)" }}>-{ov.declining_count}</span>
                          </div>
                        </div>
                        <div className="p-3" style={{ backgroundColor: "var(--bg-panel)" }}>
                          <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>普通股總成交額</div>
                          <div className="mt-1 font-mono text-sm font-bold tabular-nums">
                            {ov.total_turnover_b.toFixed(1)} 億
                          </div>
                        </div>
                      </div>
                    )}

                    {limitUpSamples.length > 0 && (
                      <div
                        className="rounded-[4px] px-3 py-2 text-[11px] leading-relaxed"
                        style={{ backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-line)" }}
                      >
                        <span className="mr-2 font-semibold" style={{ color: "var(--pos-ink)" }}>
                          今日漲停
                        </span>
                        {limitUpSamples.slice(0, 3).map((item, i) => (
                          <span key={item.id} className="font-mono" style={{ color: "var(--ink-secondary)" }}>
                            {i > 0 ? " · " : ""}
                            <strong style={{ color: "var(--ink-primary)" }}>{item.id}</strong> {item.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <span
                        className="inline-flex items-center gap-1 font-mono text-[11px]"
                        style={{ color: "var(--accent-ink)" }}
                      >
                        <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
                        <span>往下捲動進入螢幕</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------------------
                幕 1～3（22%–81%）：鑽進電腦螢幕後，主角一鏡到底操控工作台
               --------------------------------------------------------------- */}
            {activeScene >= 1 && activeScene <= 3 && (
              <div className="mx-auto w-full max-w-5xl space-y-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    key={`cap-${activeScene}`}
                    className="stage-enter text-lg font-bold tracking-tight sm:text-2xl"
                  >
                    {activeScene === 1 &&
                      (s1Clicked && hotIndustry
                        ? `先抓資金重心：今天成交最集中在「${hotIndustry.industry}」`
                        : "打開市場總覽，按成交額把今天資金最集中的族群拉出來")}
                    {activeScene === 2 &&
                      (s2Locked && hubStock
                        ? `進關聯圖譜追脈絡：${hubStock.id} ${hubStock.name} 牽動周邊 ${hubNeighbors.length} 檔關鍵連動股`
                        : "切進關聯圖譜，看這個族群內部跟跨產業到底是誰在帶動")}
                    {activeScene === 3 &&
                      (s3FilterLevel >= 3 && filterRows[0]
                        ? "濾網層層刷掉雜訊，最後畫面只剩一檔結構最清楚的標的"
                        : "把關聯名單丟進篩選器，逐項過濾掉低量與結構雜訊")}
                  </h2>
                  <span className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
                    {activeScene === 1
                      ? "市場總覽 · 資金排序"
                      : activeScene === 2
                      ? "關聯圖譜 · 結構展開"
                      : "多因子篩選 · 雜訊排除"}
                  </span>
                </div>

                <div
                  className="relative overflow-hidden rounded-[4px]"
                  style={{
                    backgroundColor: "var(--bg-panel)",
                    border: "1px solid var(--border-strong)",
                    minHeight: "340px",
                  }}
                >
                  <div
                    className="hairline-b flex h-9 items-center justify-between px-3.5 text-[11px]"
                    style={{ backgroundColor: "var(--bg-subtle)" }}
                  >
                    <div className="flex items-center gap-2 font-mono font-semibold">
                      <BrandLogo size={14} />
                      <span>
                        PrismTW /{" "}
                        {activeScene === 1
                          ? "市場總覽"
                          : activeScene === 2
                          ? "關聯圖譜"
                          : "多因子篩選"}
                      </span>
                    </div>
                    <div className="font-mono text-[10px]" style={{ color: "var(--ink-muted)" }}>
                      {snapshot?.data_date ?? ""}
                    </div>
                  </div>

                  {/* === Scene 1：精準游標點選「成交額(億)」與第一列「榜首產業」 === */}
                  {activeScene === 1 && (
                    <div ref={s1StageRef} className="relative p-4 sm:p-5">
                      <FilmCursor
                        x={s1Cursor.x}
                        y={s1Cursor.y}
                        unit={s1Cursor.unit}
                        flipLabel={s1Cursor.flip}
                        clicking={s1Clicked || (t1 > 0.2 && t1 < 0.32)}
                        label={
                          s1Clicked && hotIndustry
                            ? `鎖定 ${hotIndustry.industry}`
                            : s1Sorted
                            ? "點選成交榜首"
                            : "依成交額排序"
                        }
                      />

                      <div className="grid gap-4 md:grid-cols-12">
                        <div className="md:col-span-7">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                <th className="py-2 font-medium">產業別</th>
                                <th
                                  ref={s1SortThRef}
                                  className="py-2 text-right font-semibold"
                                  style={{ color: s1Sorted ? "var(--accent-ink)" : "var(--ink-muted)" }}
                                >
                                  成交額(億) {s1Sorted ? "↓" : ""}
                                </th>
                                <th className="py-2 text-right font-medium">平均漲跌</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                              {topIndustries.map((ind, idx) => {
                                const focused = s1Clicked && idx === 0;
                                const dimmed = s1Clicked && idx !== 0;
                                return (
                                  <tr
                                    key={ind.industry}
                                    ref={idx === 0 ? s1TopRowRef : undefined}
                                    className="h-10 transition-all duration-200"
                                    style={{
                                      borderColor: "var(--border-line)",
                                      backgroundColor: focused ? "var(--accent-soft)" : "transparent",
                                      boxShadow: focused ? "inset 3px 0 0 var(--accent)" : "none",
                                      opacity: dimmed ? 0.32 : 1,
                                    }}
                                  >
                                    <td className="px-2 font-semibold">{ind.industry}</td>
                                    <td className="num-cell px-2 font-mono font-bold">
                                      {ind.trade_value_b.toFixed(1)}
                                    </td>
                                    <td
                                      className="num-cell px-2 font-mono font-semibold"
                                      style={{ color: retColor(ind.avg_ret_1d_pct) }}
                                    >
                                      {fmtSigned(ind.avg_ret_1d_pct, 2, "%")}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div
                          className="border-t pt-3 md:col-span-5 md:border-t-0 md:border-l md:pl-4 md:pt-0"
                          style={{ borderColor: "var(--border-line)" }}
                        >
                          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                            <span>
                              {s1Clicked && hotIndustry ? `${hotIndustry.industry} · 核心標的` : "等待篩選族群..."}
                            </span>
                            {s1Clicked && (
                              <span className="font-mono text-[10px]" style={{ color: "var(--accent-ink)" }}>
                                已聯動
                              </span>
                            )}
                          </div>
                          <div className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                            {sectorStocks.slice(0, 5).map((st, idx) => (
                              <div
                                key={st.id}
                                className="flex items-center justify-between py-2 text-xs transition-all duration-200"
                                style={{
                                  borderColor: "var(--border-line)",
                                  opacity: s1Clicked ? 1 : 0.25,
                                  transform: s1Clicked ? "translateX(0)" : "translateX(8px)",
                                  transitionDelay: `${idx * 35}ms`,
                                }}
                              >
                                <div>
                                  <span className="font-mono font-bold">{st.id}</span>{" "}
                                  <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                                </div>
                                <span className="font-mono font-semibold tabular-nums" style={{ color: retColor(st.ret_1d) }}>
                                  {fmtSigned(st.ret_1d, 2, "%")}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* === Scene 2：關聯圖譜逐條畫出連動脈絡 === */}
                  {activeScene === 2 && (
                    <div className="relative p-3 sm:p-4">
                      <FilmCursor
                        x={s2CursorX}
                        y={s2CursorY}
                        unit="%"
                        clicking={s2Locked}
                        label={hubStock ? `追查 ${hubStock.id} 關聯邊` : "鎖定樞紐節點"}
                      />

                      <div
                        className="overflow-hidden rounded-[4px]"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          border: "1px solid var(--border-line)",
                        }}
                      >
                        <svg viewBox="0 0 680 300" className="h-[260px] w-full sm:h-[300px]">
                          {(() => {
                            const cx = 340;
                            const cy = 150;
                            const ring = hubNeighbors.map((nb, idx, arr) => {
                              const ang = (idx / Math.max(arr.length, 1)) * Math.PI * 2 - Math.PI / 2.4;
                              return {
                                ...nb,
                                x: cx + Math.cos(ang) * 205,
                                y: cy + Math.sin(ang) * 102,
                              };
                            });
                            return (
                              <>
                                {ring.map((n, i) => {
                                  const edgeT = clamp01(s2EdgeDraw * 1.4 - i * 0.08);
                                  const dashLen = 240;
                                  return (
                                    <line
                                      key={`e-${n.id}`}
                                      x1={cx}
                                      y1={cy}
                                      x2={n.x}
                                      y2={n.y}
                                      stroke={s2Locked ? "var(--accent)" : "var(--border-strong)"}
                                      strokeWidth={s2Locked ? 2 : 1.2}
                                      strokeDasharray={dashLen}
                                      strokeDashoffset={dashLen * (1 - edgeT)}
                                      opacity={0.25 + edgeT * 0.7}
                                    />
                                  );
                                })}

                                {ring.map((n, i) => {
                                  const nodeVis = clamp01(s2EdgeDraw * 1.5 - i * 0.1);
                                  return (
                                    <g key={`n-${n.id}`} opacity={0.25 + nodeVis * 0.75}>
                                      <circle
                                        cx={n.x}
                                        cy={n.y}
                                        r={20}
                                        fill="var(--bg-panel)"
                                        stroke={s2Locked ? "var(--accent)" : "var(--border-strong)"}
                                        strokeWidth={s2Locked ? 1.8 : 1}
                                      />
                                      <text
                                        x={n.x}
                                        y={n.y + 3}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontFamily="monospace"
                                        fontWeight="700"
                                        fill="var(--ink-primary)"
                                      >
                                        {n.id}
                                      </text>
                                      <text
                                        x={n.x}
                                        y={n.y + 33}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fill="var(--ink-secondary)"
                                      >
                                        {n.name}
                                      </text>
                                    </g>
                                  );
                                })}

                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={36}
                                  fill="none"
                                  stroke="var(--accent)"
                                  strokeWidth="1.5"
                                  strokeDasharray="4 3"
                                  opacity={s2Locked ? 0.9 : 0.2}
                                />
                                <circle cx={cx} cy={cy} r={28} fill="var(--accent)" />
                                <text
                                  x={cx}
                                  y={cy - 2}
                                  textAnchor="middle"
                                  fontSize="12"
                                  fontFamily="monospace"
                                  fontWeight="700"
                                  fill="var(--accent-on)"
                                >
                                  {hubStock?.id ?? "—"}
                                </text>
                                <text
                                  x={cx}
                                  y={cy + 12}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fill="var(--accent-on)"
                                >
                                  {hubStock?.name.slice(0, 4) ?? ""}
                                </text>
                              </>
                            );
                          })()}
                        </svg>
                      </div>
                    </div>
                  )}

                  {/* === Scene 3：多因子篩選器，游標精準點在上方三顆條件按鈕 === */}
                  {activeScene === 3 && (
                    <div ref={s3StageRef} className="relative p-4 sm:p-5">
                      <FilmCursor
                        x={s3Cursor.x}
                        y={s3Cursor.y}
                        unit={s3Cursor.unit}
                        flipLabel={s3Cursor.flip}
                        clicking={s3FilterLevel >= 1}
                        label={
                          s3FilterLevel === 0
                            ? "套用流動性濾網"
                            : s3FilterLevel === 1
                            ? "過濾均線位階"
                            : s3FilterLevel === 2
                            ? "比對籌碼結構"
                            : "鎖定唯一候選"
                        }
                      />

                      <div className="mb-4 flex flex-wrap gap-2">
                        {[
                          { lvl: 1, text: "日成交額 ≥ 1,000萬" },
                          { lvl: 2, text: "技術位階穩健" },
                          { lvl: 3, text: "籌碼集中前段" },
                        ].map((chip, idx) => {
                          const on = s3FilterLevel >= chip.lvl;
                          return (
                            <span
                              key={chip.lvl}
                              ref={(el) => {
                                s3ChipRefs.current[idx] = el;
                              }}
                              className="inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-all duration-200"
                              style={{
                                backgroundColor: on ? "var(--accent)" : "var(--bg-canvas)",
                                color: on ? "var(--accent-on)" : "var(--ink-muted)",
                                border: `1px solid ${on ? "var(--accent)" : "var(--border-line)"}`,
                              }}
                            >
                              {on && <Check className="h-3 w-3" />}
                              <span>{chip.text}</span>
                            </span>
                          );
                        })}
                      </div>

                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                            <th className="py-1.5 font-medium">標的</th>
                            <th className="py-1.5 text-right font-medium">收盤價</th>
                            <th className="py-1.5 text-right font-medium">成交額(M)</th>
                            <th className="py-1.5 text-right font-medium">400張大戶</th>
                            <th className="py-1.5 text-right font-medium">狀態</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                          {filterRows.map((row, idx) => {
                            const eliminated = s3FilterLevel >= row.eliminatedAt;
                            const winner = s3FilterLevel >= 3 && !eliminated;
                            return (
                              <tr
                                key={row.id}
                                ref={idx === 0 ? s3WinnerRef : undefined}
                                className="h-10 transition-all duration-200"
                                style={{
                                  borderColor: "var(--border-line)",
                                  opacity: eliminated ? 0.16 : 1,
                                  textDecoration: eliminated ? "line-through" : "none",
                                  backgroundColor: winner ? "var(--accent-soft)" : "transparent",
                                  boxShadow: winner ? "inset 3px 0 0 var(--accent)" : "none",
                                }}
                              >
                                <td className="px-2 font-medium">
                                  <span className="font-mono font-bold">{row.id}</span>{" "}
                                  <span style={{ color: "var(--ink-secondary)" }}>{row.name}</span>
                                </td>
                                <td className="num-cell px-2 font-mono">{fmtNum(row.close)}</td>
                                <td className="num-cell px-2 font-mono">{fmtNum(row.turnoverM, 0)}</td>
                                <td className="num-cell px-2 font-mono">{fmtNum(row.whalePct, 1, "%")}</td>
                                <td className="px-2 text-right font-mono text-[11px]">
                                  {winner ? (
                                    <span className="font-bold" style={{ color: "var(--accent-ink)" }}>
                                      通過全部條件
                                    </span>
                                  ) : eliminated ? (
                                    <span style={{ color: "var(--ink-faint)" }}>已濾除</span>
                                  ) : (
                                    <span style={{ color: "var(--ink-muted)" }}>檢核中</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ---------------------------------------------------------------
                幕 4（81%–100%）：隔日漲停表態 → 鏡頭從電腦拉出，主角開心跳起來慶祝！
               --------------------------------------------------------------- */}
            {activeScene === 4 && (
              <div className="mx-auto w-full max-w-4xl">
                {!s4ShowCelebration ? (
                  <div
                    style={{
                      transform: `scale(${lerp(1, 0.86, segmentProgress(t4, 0.56, 0.64))})`,
                      opacity: lerp(1, 0.1, segmentProgress(t4, 0.58, 0.64)),
                    }}
                  >
                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-xl font-bold tracking-tight sm:text-3xl">
                        {s4LockedLimit ? "當結構與資金形成共振，隔日強勢表態" : "鎖定觀察標的，靜待下一個交易日開盤"}
                      </h2>
                      <span
                        className="font-mono text-xl font-bold tabular-nums sm:text-2xl"
                        style={{ color: s4LockedLimit ? "var(--pos-ink)" : "var(--ink-muted)" }}
                      >
                        {s4Breakout > 0.05 ? `+${(s4Breakout * 10).toFixed(2)}%` : "0.00%"}
                        {s4LockedLimit ? " 漲停" : ""}
                      </span>
                    </div>

                    <div
                      className="overflow-hidden rounded-[4px] p-4 sm:p-5"
                      style={{
                        backgroundColor: "var(--bg-panel)",
                        border: `1px solid ${s4LockedLimit ? "var(--pos-ink)" : "var(--border-strong)"}`,
                      }}
                    >
                      <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                        <span>
                          <strong>XXXX</strong> 結構追蹤示範標的（情境示意動畫）
                        </span>
                        <span style={{ color: "var(--ink-muted)" }}>日 K 線示意</span>
                      </div>

                      <svg viewBox="0 0 680 215" className="h-[185px] w-full sm:h-[215px]">
                        <line
                          x1="20"
                          y1="30"
                          x2="660"
                          y2="30"
                          stroke="var(--pos-ink)"
                          strokeWidth="1"
                          strokeDasharray="4 4"
                          opacity={s4Breakout > 0.2 ? 0.75 : 0.2}
                        />
                        <text
                          x="656"
                          y="24"
                          textAnchor="end"
                          fontSize="10"
                          fontFamily="monospace"
                          fontWeight="700"
                          fill="var(--pos-ink)"
                          opacity={s4Breakout > 0.35 ? 1 : 0.25}
                        >
                          +10.0% 漲停位置（示意）
                        </text>

                        <path
                          d="M 40 160 Q 220 152 410 142 T 620 126"
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth="1.5"
                          strokeDasharray="5 3"
                        />

                        {[
                          { x: 90, o: 156, c: 148, h: 140, l: 166, up: true },
                          { x: 165, o: 148, c: 154, h: 143, l: 162, up: false },
                          { x: 240, o: 152, c: 142, h: 136, l: 158, up: true },
                          { x: 315, o: 142, c: 145, h: 137, l: 153, up: false },
                          { x: 390, o: 144, c: 134, h: 128, l: 149, up: true },
                          { x: 465, o: 134, c: 128, h: 122, l: 140, up: true },
                        ].map((b, i) => {
                          const vis = clamp01(s4BaseDraw * 2.2 - i * 0.2);
                          const col = b.up ? "var(--pos-ink)" : "var(--neg-ink)";
                          const top = Math.min(b.o, b.c);
                          const h = Math.max(4, Math.abs(b.c - b.o));
                          return (
                            <g key={i} opacity={vis}>
                              <line x1={b.x} y1={b.h} x2={b.x} y2={b.l} stroke={col} strokeWidth="2" />
                              <rect x={b.x - 14} y={top} width="28" height={h} fill={col} rx="1.5" />
                            </g>
                          );
                        })}

                        {(() => {
                          const openY = 126;
                          const curTop = lerp(openY - 4, 30, s4Breakout);
                          const bodyH = Math.max(4, openY - curTop);
                          return (
                            <g opacity={s4BaseDraw > 0.5 ? 1 : 0}>
                              <line x1="560" y1={curTop} x2="560" y2={openY + 8} stroke="var(--pos-ink)" strokeWidth="2.5" />
                              <rect x="540" y={curTop} width="40" height={bodyH} fill="var(--pos-ink)" rx="2" />
                            </g>
                          );
                        })()}
                      </svg>
                    </div>
                  </div>
                ) : (
                  /* 鏡頭從電腦螢幕平滑拉出：主角開心歡呼結尾 */
                  <div className="flex flex-col items-center text-center">
                    <div
                      className="w-full max-w-[520px] overflow-hidden"
                      style={{
                        transform: `scale(${lerp(2.4, 1.0, s4PullOut)})`,
                        transformOrigin: "68.4% 42.9%",
                        willChange: "transform",
                      }}
                    >
                      <HandDrawnRoomScene mode="celebrating" taiexDown={false} />
                    </div>

                    <div
                      className="mt-3 space-y-2.5"
                      style={{
                        opacity: clamp01((s4PullOut - 0.3) * 1.8),
                        transform: `translateY(${lerp(12, 0, s4PullOut)}px)`,
                      }}
                    >
                      <h2 className="text-xl font-bold tracking-tight sm:text-3xl">
                        {LANDING_COPY.outroHeading}
                      </h2>
                      <div className="pt-2">
                        <Link
                          href="/market/"
                          className="btn-tactile arrow-link inline-flex h-11 items-center gap-2 rounded-[4px] px-6 text-sm font-semibold"
                          style={{
                            backgroundColor: "var(--ink-primary)",
                            color: "var(--bg-landing)",
                          }}
                        >
                          <span>{LANDING_COPY.outroCta}</span>
                          <ArrowRight className="arrow-icon h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 底部電影章節軌道列（無外框、圓點微放大＋2px 指示底線） */}
          <div className="hairline-t px-3 py-2 sm:px-6 sm:py-2.5" style={{ backgroundColor: "var(--bg-panel)" }}>
            <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-2 overflow-x-auto">
              <div className="flex w-full items-center justify-between gap-1.5 sm:w-auto sm:justify-start sm:gap-5">
                {SCENE_NAV.map((sc) => {
                  const on = activeScene === sc.id;
                  const activeColor = isDark ? "#F1F5F9" : "#1E3A8A";
                  const inactiveColor = isDark ? "#64748B" : "#94A3B8";
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => jumpToProgress(sc.targetP)}
                      className="relative inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap px-0.5 py-1.5 text-[10.5px] sm:gap-1.5 sm:px-1 sm:text-[11px]"
                      style={{
                        color: on ? activeColor : inactiveColor,
                        fontWeight: on ? 700 : 500,
                        transition: "all 200ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      <span
                        className="rounded-full"
                        style={{
                          width: on ? 6 : 4,
                          height: on ? 6 : 4,
                          backgroundColor: on ? activeColor : inactiveColor,
                          transition: "all 200ms cubic-bezier(0.16, 1, 0.3, 1)",
                        }}
                      />
                      <span>{sc.label}</span>
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px]"
                        style={{
                          backgroundColor: activeColor,
                          opacity: on ? 1 : 0,
                          transform: on ? "scaleX(1)" : "scaleX(0.35)",
                          transformOrigin: "center",
                          transition: "all 200ms cubic-bezier(0.16, 1, 0.3, 1)",
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <span className="hidden font-mono text-[10px] tabular-nums sm:inline" style={{ color: "var(--ink-faint)" }}>
                SCROLL {Math.round(progress * 100)}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 靜態功能導覽區（直接呈現核心工具入口並供搜尋引擎索引） */}
      <section
        className="hairline-t px-4 py-10 sm:px-6"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <div className="mx-auto max-w-[1160px] space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
              {LANDING_COPY.directoryTitle}
            </h2>
            <Link
              href="/market/"
              className="arrow-link inline-flex items-center gap-1 text-xs font-medium"
              style={{ color: "var(--accent-ink)" }}
            >
              <span>{NAV_COPY.enterWorkbench}</span>
              <ArrowRight className="arrow-icon h-3.5 w-3.5" />
            </Link>
          </div>
          <div
            className="grid gap-px sm:grid-cols-2 lg:grid-cols-3"
            style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
          >
            {LANDING_COPY.directoryItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="living-row block p-4 transition-colors"
                style={{ backgroundColor: "var(--bg-panel)" }}
              >
                <div className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
                  {item.desc}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}

function LandingFooter() {
  return (
    <footer className="hairline-t" style={{ backgroundColor: "var(--bg-panel)" }}>
      <div className="mx-auto flex max-w-[1160px] flex-col items-start justify-between gap-3 px-4 py-6 text-xs sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--ink-primary)" }}>
          <BrandLogo size={18} />
          <span>PrismTW</span>
        </div>

        <nav aria-label="頁尾導覽" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {[...NAV_COPY.landingLinks, ...FOOTER_COPY.links].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="transition-colors duration-150 hover:text-[var(--ink-primary)]"
              style={{ color: "var(--ink-secondary)" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {FOOTER_COPY.disclaimer}
        </div>
      </div>
    </footer>
  );
}
