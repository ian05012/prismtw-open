"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, ChevronDown, ChevronUp, HelpCircle, Pause, Play } from "lucide-react";
import { AnimatedDisclosure } from "@/components/MotionPrimitives";
import { MarketTreemapHeatmap } from "@/components/MarketTreemapHeatmap";
import { SlidingTabs } from "@/components/SlidingTabs";
import { FLOW_COPY } from "@/config/siteCopy";
import { fetchFlowData } from "@/lib/chip-loader";
import { fmtNum, fmtSigned } from "@/lib/snapshot-context";
import { useTheme } from "@/lib/theme-context";
import type { FlowData, FlowRankItem, FlowSector } from "@/lib/types";

type FlowView = "prism" | "heatmap" | "bubble" | "daily";
type DailyTab =
  | "foreign_buy"
  | "foreign_sell"
  | "trust_buy"
  | "trust_sell"
  | "foreign_streak"
  | "trust_streak"
  | "turnover"
  | "ret_up"
  | "margin_dec"
  | "margin_inc";

const DAILY_TABS: Array<{ key: DailyTab; label: string }> = [
  { key: "foreign_buy", label: "外資買超" },
  { key: "foreign_sell", label: "外資賣超" },
  { key: "trust_buy", label: "投信買超" },
  { key: "trust_sell", label: "投信賣超" },
  { key: "foreign_streak", label: "外資連買" },
  { key: "trust_streak", label: "投信連買" },
  { key: "turnover", label: "成交金額" },
  { key: "ret_up", label: "當日漲幅" },
  { key: "margin_dec", label: "融資減少" },
  { key: "margin_inc", label: "融資增加" },
];

const ZONE_META: Record<
  FlowSector["zone"],
  { label: string; color: string; desc: string }
> = {
  inflow: {
    label: "資金升溫",
    color: "var(--pos-ink)",
    desc: "當日淨買超且近 5 日力道增強",
  },
  rotation: {
    label: "換手轉向",
    color: "var(--accent-ink)",
    desc: "當日與前 4 日方向反轉或分歧",
  },
  neutral: {
    label: "量縮觀望",
    color: "var(--ink-muted)",
    desc: "當日與 5 日變動皆低於顯著門檻",
  },
  outflow: {
    label: "資金降溫",
    color: "var(--neg-ink)",
    desc: "當日淨賣超且近 5 日力道轉弱",
  },
};

function signedColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) {
    return "var(--ink-muted)";
  }
  return v > 0 ? "var(--pos-ink)" : "var(--neg-ink)";
}

function fmtBillion(v: number): string {
  const s = v > 0 ? "+" : "";
  return `${s}${v.toFixed(2)} 億`;
}

function fmtLots(v: number): string {
  const s = v > 0 ? "+" : "";
  return `${s}${Math.round(v).toLocaleString("en-US")} 張`;
}

/**
 * 原創「資金分光流向圖」SVG 元件：
 * 左側為外資、投信、自營商三大資金源頭；中央以柔和貝茲光束分流至右側前 10 大板塊。
 * 紅光束代表淨買超匯入、綠光束代表淨賣超撤出；懸停任一法人或板塊即可聚焦檢視三方對作。
 */
function CapitalPrismDiagram({
  sectors,
  totals,
  selectedIndustry,
  onSelectIndustry,
}: {
  sectors: FlowSector[];
  totals: { foreign_b: number; trust_b: number; dealer_b: number; total_b: number };
  selectedIndustry: string | null;
  onSelectIndustry: (ind: string) => void;
}) {
  const [hoverSource, setHoverSource] = useState<"f" | "t" | "d" | null>(null);
  const [hoverSector, setHoverSector] = useState<string | null>(null);

  const topSectors = useMemo(() => {
    const picked = [...sectors]
      .sort((a, b) => Math.abs(b.total_b) - Math.abs(a.total_b))
      .slice(0, 10);
    // 買超排上方、賣超排下方，視覺自然分層
    return picked.sort((a, b) => b.total_b - a.total_b);
  }, [sectors]);

  const sources: Array<{
    id: "f" | "t" | "d";
    label: string;
    val: number;
    y: number;
  }> = [
    { id: "f", label: "外資", val: totals.foreign_b, y: 82 },
    { id: "t", label: "投信", val: totals.trust_b, y: 205 },
    { id: "d", label: "自營商", val: totals.dealer_b, y: 328 },
  ];

  const maxFlowAbs = useMemo(() => {
    let m = 0.5;
    for (const s of topSectors) {
      m = Math.max(m, Math.abs(s.foreign_b), Math.abs(s.trust_b), Math.abs(s.dealer_b));
    }
    return m;
  }, [topSectors]);

  const activeSec = hoverSector ?? selectedIndustry;

  return (
    <div className="w-full min-w-0">
      <div className="mb-1.5 text-[10px] sm:hidden" style={{ color: "var(--ink-muted)" }}>
        ← 左右滑動檢視完整流向圖 →
      </div>
      <div className="w-full overflow-x-auto overscroll-x-contain pb-1">
        <svg
          viewBox="0 0 840 410"
          className="h-auto w-full min-w-[640px] select-none"
          role="img"
          aria-label="三大法人資金分光流向圖"
        >
        {/* 頂部欄目標題 */}
        <text x="16" y="22" fontSize="11" fontWeight="600" fill="var(--ink-muted)">
          三大法人源頭
        </text>
        <text x="420" y="22" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink-muted)">
          資金分光流向（紅：淨買超匯入 · 綠：淨賣超撤離）
        </text>
        <text x="824" y="22" textAnchor="end" fontSize="11" fontWeight="600" fill="var(--ink-muted)">
          前 10 大資金變動板塊
        </text>

        {/* 中央稜鏡參考軸線 */}
        <line
          x1="420"
          y1="38"
          x2="420"
          y2="394"
          stroke="var(--border-line)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* 光束連線（3 法人 × 10 板塊，共最多 30 條清晰光束） */}
        {topSectors.map((sec, sIdx) => {
          const targetY = 52 + sIdx * 36;
          const flows: Array<{ sid: "f" | "t" | "d"; sy: number; v: number }> = [
            { sid: "f", sy: 82, v: sec.foreign_b },
            { sid: "t", sy: 205, v: sec.trust_b },
            { sid: "d", sy: 328, v: sec.dealer_b },
          ];
          return flows.map((fl) => {
            const absV = Math.abs(fl.v);
            if (absV < 0.05) return null;
            const sw = Math.max(1.4, Math.min(14, (Math.sqrt(absV) / Math.sqrt(maxFlowAbs)) * 13));
            const isMatched =
              (hoverSource && hoverSource === fl.sid) ||
              (activeSec && activeSec === sec.industry);
            const hasFocus = Boolean(hoverSource || activeSec);
            const opacity = hasFocus ? (isMatched ? 0.78 : 0.08) : 0.42;
            const x1 = 166;
            const y1 = fl.sy;
            const x2 = 576;
            const y2 = targetY;
            const cx1 = 310;
            const cx2 = 455;
            return (
              <path
                key={`${fl.sid}-${sec.industry}`}
                d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={fl.v > 0 ? "var(--pos-ink)" : "var(--neg-ink)"}
                strokeWidth={sw}
                strokeLinecap="round"
                opacity={opacity}
                style={{ transition: "opacity 160ms ease" }}
              />
            );
          });
        })}

        {/* 左側三大法人節點 */}
        {sources.map((src) => {
          const focused = hoverSource === src.id;
          return (
            <g
              key={src.id}
              transform={`translate(16, ${src.y - 28})`}
              className="cursor-pointer"
              onMouseEnter={() => setHoverSource(src.id)}
              onMouseLeave={() => setHoverSource(null)}
            >
              <rect
                width="148"
                height="56"
                rx="4"
                fill="var(--bg-panel)"
                stroke={focused ? "var(--accent)" : "var(--border-strong)"}
                strokeWidth={focused ? 1.8 : 1}
              />
              <rect
                x="0"
                y="0"
                width="4"
                height="56"
                rx="2"
                fill={src.val >= 0 ? "var(--pos-ink)" : "var(--neg-ink)"}
              />
              <text x="14" y="23" fontSize="13" fontWeight="700" fill="var(--ink-primary)">
                {src.label}
              </text>
              <text
                x="14"
                y="43"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="700"
                fill={signedColor(src.val)}
              >
                {fmtBillion(src.val)}
              </text>
            </g>
          );
        })}

        {/* 右側前 10 大板塊節點 */}
        {topSectors.map((sec, idx) => {
          const y = 52 + idx * 36;
          const isSelected = selectedIndustry === sec.industry;
          const isHovered = hoverSector === sec.industry;
          const zm = ZONE_META[sec.zone];
          return (
            <g
              key={sec.industry}
              transform={`translate(578, ${y - 14})`}
              className="cursor-pointer"
              onMouseEnter={() => setHoverSector(sec.industry)}
              onMouseLeave={() => setHoverSector(null)}
              onClick={() => onSelectIndustry(sec.industry)}
            >
              <rect
                width="246"
                height="28"
                rx="4"
                fill={isSelected ? "var(--accent-soft)" : "var(--bg-panel)"}
                stroke={
                  isSelected || isHovered ? "var(--accent)" : "var(--border-line)"
                }
                strokeWidth={isSelected ? 1.5 : 1}
              />
              <rect
                x="0"
                y="0"
                width="3"
                height="28"
                rx="1.5"
                fill={sec.total_b >= 0 ? "var(--pos-ink)" : "var(--neg-ink)"}
              />
              <text x="10" y="18" fontSize="11.5" fontWeight="600" fill="var(--ink-primary)">
                {sec.industry.length > 9 ? `${sec.industry.slice(0, 9)}…` : sec.industry}
              </text>
              <text
                x="184"
                y="18"
                textAnchor="end"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="700"
                fill={signedColor(sec.total_b)}
              >
                {fmtBillion(sec.total_b)}
              </text>
              <text
                x="238"
                y="17.5"
                textAnchor="end"
                fontSize="9.5"
                fontWeight="600"
                fill={zm.color}
              >
                {zm.label}
              </text>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}

/**
 * 方案 A：板塊 10 日資金熱力矩陣（Sector 10-Day Capital Heatmap）
 * 縱軸為前 16 大板塊、橫軸為近 10 個交易日，每格以紅綠深淺與億元數值直覺呈現法人連買轉折，絕不重疊打結。
 */
function SectorFlowHeatmap({
  data,
  selectedDate,
  selectedIndustry,
  onSelectIndustry,
}: {
  data: FlowData;
  selectedDate: string;
  selectedIndustry: string | null;
  onSelectIndustry: (ind: string) => void;
}) {
  const recentDates = useMemo(() => {
    const idx = data.dates.indexOf(selectedDate);
    const end = idx >= 0 ? idx + 1 : data.dates.length;
    return data.dates.slice(Math.max(0, end - 10), end);
  }, [data.dates, selectedDate]);

  const { rows, maxCellAbs, max5dAbs } = useMemo(() => {
    const dayBlock = data.by_date[selectedDate];
    if (!dayBlock) return { rows: [], maxCellAbs: 1, max5dAbs: 1 };
    const top16 = [...dayBlock.sectors]
      .sort((a, b) => Math.abs(b.total_5d_b) + Math.abs(b.total_b) - (Math.abs(a.total_5d_b) + Math.abs(a.total_b)))
      .slice(0, 16);

    let mc = 1;
    let m5 = 1;
    const built = top16.map((sec) => {
      const cells = recentDates.map((d) => {
        const found = data.by_date[d]?.sectors.find((s) => s.industry === sec.industry);
        const val = found?.total_b ?? 0;
        mc = Math.max(mc, Math.abs(val));
        return { date: d, val };
      });
      m5 = Math.max(m5, Math.abs(sec.total_5d_b));
      return { sec, cells };
    });
    return { rows: built, maxCellAbs: mc, max5dAbs: m5 };
  }, [data, selectedDate, recentDates]);

  const cellBg = (v: number) => {
    const ratio = Math.min(1, Math.sqrt(Math.abs(v) / maxCellAbs));
    if (Math.abs(v) < 0.08) return "transparent";
    const alpha = (0.1 + ratio * 0.48).toFixed(2);
    return v > 0 ? `rgba(200, 55, 59, ${alpha})` : `rgba(24, 121, 78, ${alpha})`;
  };

  return (
    <div className="w-full min-w-0">
      <div className="mb-1.5 text-[10px] sm:hidden" style={{ color: "var(--ink-muted)" }}>
        ← 左右滑動檢視 10 日熱力矩陣 →
      </div>
      <div className="w-full overflow-x-auto overscroll-x-contain pb-1">
        <table className="w-full min-w-[660px] border-collapse text-xs tabular-nums">
        <thead>
          <tr className="hairline-b text-[10px] font-mono" style={{ color: "var(--ink-muted)" }}>
            <th className="py-2 pl-2.5 pr-2 text-left font-sans font-semibold">板塊</th>
            {recentDates.map((d) => (
              <th
                key={d}
                className="px-1 py-2 text-center font-medium"
                style={{ color: d === selectedDate ? "var(--ink-primary)" : "var(--ink-muted)" }}
              >
                {d.slice(5)}
              </th>
            ))}
            <th className="py-2 pl-2 text-right font-sans font-semibold">近5日累計</th>
          </tr>
        </thead>
        <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
          {rows.map(({ sec, cells }) => {
            const active = selectedIndustry === sec.industry;
            const barPct = Math.min(100, (Math.abs(sec.total_5d_b) / max5dAbs) * 100);
            return (
              <tr
                key={sec.industry}
                onClick={() => onSelectIndustry(sec.industry)}
                className="living-row cursor-pointer"
                style={{
                  borderColor: "var(--border-line)",
                  backgroundColor: active ? "var(--accent-soft)" : undefined,
                  boxShadow: active ? "inset 2px 0 0 var(--accent)" : undefined,
                }}
              >
                <td className="whitespace-nowrap py-1.5 pl-2.5 pr-2 font-medium" style={{ color: "var(--ink-primary)" }}>
                  {sec.industry.length > 8 ? `${sec.industry.slice(0, 8)}…` : sec.industry}
                </td>
                {cells.map((c) => (
                  <td key={c.date} className="p-0.5 text-center font-mono text-[10px]">
                    <div
                      className="rounded-[2px] py-1 font-semibold"
                      style={{
                        backgroundColor: cellBg(c.val),
                        color: Math.abs(c.val) < 0.08 ? "var(--ink-faint)" : "var(--ink-primary)",
                      }}
                      title={`${sec.industry} ${c.date}：${fmtBillion(c.val)}`}
                    >
                      {Math.abs(c.val) < 0.05 ? "0" : `${c.val > 0 ? "+" : ""}${c.val.toFixed(1)}`}
                    </div>
                  </td>
                ))}
                <td className="py-1.5 pl-2.5 text-right font-mono text-[11px]">
                  <div className="font-bold" style={{ color: signedColor(sec.total_5d_b) }}>
                    {fmtBillion(sec.total_5d_b)}
                  </div>
                  <div className="mt-0.5 ml-auto h-1 w-16 overflow-hidden rounded-full" style={{ backgroundColor: "var(--bg-subtle)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: sec.total_5d_b >= 0 ? "var(--pos-ink)" : "var(--neg-ink)",
                      }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

/**
 * 方案 B：四象限資金氣泡圖（輕量版 Koyfin 精密終端機風格 + 歷史回放平滑移動）
 * - 動態依當日 18 大板塊 X/Y 數值範圍展開（+15% 留白）並保留 0 軸十字象限
 * - 氣泡半徑依成交額／淨買賣超絕對值平方根縮放（24px ~ 58px），搭配 80 次防碰撞微調
 * - 歷史日期回放時維持固定 18 板塊 key，透過 CSS transform (560ms) 平滑滑動而非瞬移
 */
function SectorBubbleChart({
  sectors,
  stableTopIndustries,
  selectedIndustry,
  onSelectIndustry,
}: {
  sectors: FlowSector[];
  stableTopIndustries: string[];
  selectedIndustry: string | null;
  onSelectIndustry: (ind: string) => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [hovered, setHovered] = useState<string | null>(null);

  const W = 860;
  const H = 500;
  const plotL = 22;
  const plotR = W - 22;
  const plotT = 46;
  const plotB = H - 42;
  const plotW = plotR - plotL;
  const plotH = plotB - plotT;

  const SHORT_SECTOR_MAP: Record<string, string> = {
    半導體業: "半導體",
    電子零組件業: "零組件",
    電腦及週邊設備業: "電腦週邊",
    通信網路業: "網通",
    其他電子業: "其他電子",
    金融保險業: "金融保險",
    生技醫療業: "生技醫療",
    電機機械: "電機機械",
    光電業: "光電",
    塑膠工業: "塑膠",
    化學工業: "化學",
    鋼鐵工業: "鋼鐵",
    水泥工業: "水泥",
    食品工業: "食品",
    紡織纖維: "紡織",
    建材營造: "營建",
    電子通路業: "電子通路",
    貿易百貨: "貿易百貨",
    航運業: "航運",
    汽車工業: "汽車",
    橡膠工業: "橡膠",
    造紙工業: "造紙",
    玻璃陶瓷: "玻璃陶瓷",
    油電燃氣業: "油電燃氣",
    觀光餐旅: "觀光餐旅",
    文化創意業: "文創",
    資訊服務業: "資訊服務",
    綠能環保: "綠能環保",
    數位雲端: "數位雲端",
    居家生活: "居家生活",
    運動休閒: "運動休閒",
    電器電纜: "電器電纜",
    軌道運輸: "軌道運輸",
  };

  const layout = useMemo(() => {
    const sectorMap = new Map(sectors.map((s) => [s.industry, s]));
    const picked: FlowSector[] =
      stableTopIndustries.length > 0
        ? stableTopIndustries
            .map((name) => sectorMap.get(name))
            .filter((s): s is FlowSector => Boolean(s))
        : [...sectors]
            .sort((a, b) => b.turnover_b + Math.abs(b.total_b) * 2 - (a.turnover_b + Math.abs(a.total_b) * 2))
            .slice(0, 18);

    if (picked.length === 0) {
      return {
        zeroX: plotL + plotW / 2,
        zeroY: plotT + plotH / 2,
        nodes: [] as Array<{ sec: FlowSector; r: number; x: number; y: number }>,
      };
    }

    const symSqrt = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v));
    const xs = picked.map((s) => symSqrt(s.total_b));
    const ys = picked.map((s) => symSqrt(s.momentum_5d_b));
    const mags = picked.map((s) => Math.max(s.turnover_b, Math.abs(s.total_b) * 2.5));

    // 動態範圍（強制涵蓋 0 軸，上下左右各外加 15% 留白）
    let xMin = Math.min(0, ...xs);
    let xMax = Math.max(0, ...xs);
    let yMin = Math.min(0, ...ys);
    let yMax = Math.max(0, ...ys);

    const xRawSpan = Math.max(2.2, xMax - xMin);
    const yRawSpan = Math.max(2.2, yMax - yMin);
    // 確保 0 軸不會緊貼畫布邊緣（至少保留 18% 象限寬度）
    xMin = Math.min(xMin - xRawSpan * 0.15, -xRawSpan * 0.22);
    xMax = Math.max(xMax + xRawSpan * 0.15, xRawSpan * 0.22);
    yMin = Math.min(yMin - yRawSpan * 0.15, -yRawSpan * 0.22);
    yMax = Math.max(yMax + yRawSpan * 0.15, yRawSpan * 0.22);

    const mapX = (v: number) => plotL + ((v - xMin) / (xMax - xMin)) * plotW;
    const mapY = (v: number) => plotB - ((v - yMin) / (yMax - yMin)) * plotH;

    const zeroX = mapX(0);
    const zeroY = mapY(0);

    const minSqrtMag = Math.sqrt(Math.max(1, Math.min(...mags)));
    const maxSqrtMag = Math.sqrt(Math.max(2, Math.max(...mags)));
    const magSpan = Math.max(0.01, maxSqrtMag - minSqrtMag);

    const items = picked.map((s, idx) => {
      const norm = (Math.sqrt(Math.max(1, mags[idx])) - minSqrtMag) / magSpan;
      // 平方根比例縮放：最小 24px、最大 58px
      const r = 24 + norm * 34;
      const tx = Math.max(plotL + r + 4, Math.min(plotR - r - 4, mapX(xs[idx])));
      const ty = Math.max(plotT + r + 4, Math.min(plotB - r - 4, mapY(ys[idx])));
      return { sec: s, r, x: tx, y: ty, tx, ty };
    });

    // 80 次輕微斥力碰撞分離（大氣泡權重較穩、小氣泡靈活讓位）
    for (let iter = 0; iter < 80; iter++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = a.r + b.r + 7;
          if (dist < minDist) {
            const overlap = (minDist - dist) * 0.55;
            const ux = dx / dist;
            const uy = dy / dist;
            const totalR = a.r + b.r;
            const wa = b.r / totalR;
            const wb = a.r / totalR;
            a.x -= ux * overlap * wa;
            a.y -= uy * overlap * wa;
            b.x += ux * overlap * wb;
            b.y += uy * overlap * wb;
          }
        }
        const a = items[i];
        a.x += (a.tx - a.x) * 0.04;
        a.y += (a.ty - a.y) * 0.04;
        a.x = Math.max(plotL + a.r + 4, Math.min(plotR - a.r - 4, a.x));
        a.y = Math.max(plotT + a.r + 4, Math.min(plotB - a.r - 4, a.y));
      }
    }

    // 固定 DOM 順序（小氣泡在上層、大氣泡在下層，選中或 hover 永遠最前）
    return {
      zeroX,
      zeroY,
      nodes: items,
    };
  }, [sectors, stableTopIndustries, plotL, plotR, plotT, plotB, plotW, plotH]);

  const activeName = hovered ?? selectedIndustry;
  const hasFocus = Boolean(activeName);

  const buyFill = isDark ? "rgba(220, 38, 38, 0.24)" : "#FEE2E2";
  const buyText = isDark ? "#FECACA" : "#991B1B";
  const buyStroke = isDark ? "rgba(248, 113, 113, 0.45)" : "#FCA5A5";

  const sellFill = isDark ? "rgba(22, 163, 74, 0.24)" : "#DCFCE7";
  const sellText = isDark ? "#BBF7D0" : "#166534";
  const sellStroke = isDark ? "rgba(52, 211, 153, 0.45)" : "#86EFAC";

  const quadPosTint = isDark ? "rgba(220, 38, 38, 0.05)" : "rgba(220, 38, 38, 0.03)";
  const quadNegTint = isDark ? "rgba(22, 163, 74, 0.05)" : "rgba(22, 163, 74, 0.03)";
  const gridStroke = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(148, 163, 184, 0.22)";

  const glideStyle: React.CSSProperties = {
    transition: "transform 560ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms cubic-bezier(0.16, 1, 0.3, 1)",
  };

  return (
    <div className="w-full min-w-0">
      <div className="mb-1.5 text-[10px] sm:hidden" style={{ color: "var(--ink-muted)" }}>
        ← 左右滑動檢視四象限氣泡圖 →
      </div>
      <div className="w-full overflow-x-auto overscroll-x-contain pb-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[640px] select-none"
          role="img"
          aria-label="前 18 大板塊資金四象限氣泡圖"
        >
        {/* 極淡象限底色分區（右上淡紅＝資金升溫、左下淡綠＝資金降溫） */}
        <rect
          x={layout.zeroX}
          y={plotT}
          width={Math.max(0, plotR - layout.zeroX)}
          height={Math.max(0, layout.zeroY - plotT)}
          fill={quadPosTint}
          style={{ transition: "all 560ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
        <rect
          x={plotL}
          y={layout.zeroY}
          width={Math.max(0, layout.zeroX - plotL)}
          height={Math.max(0, plotB - layout.zeroY)}
          fill={quadNegTint}
          style={{ transition: "all 560ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />

        {/* 極細低對比背景網格線 */}
        {[0.25, 0.5, 0.75].map((f) => (
          <g key={f}>
            <line
              x1={plotL + plotW * f}
              y1={plotT}
              x2={plotL + plotW * f}
              y2={plotB}
              stroke={gridStroke}
              strokeWidth="1"
            />
            <line
              x1={plotL}
              y1={plotT + plotH * f}
              x2={plotR}
              y2={plotT + plotH * f}
              stroke={gridStroke}
              strokeWidth="1"
            />
          </g>
        ))}

        {/* 畫布外框細線 */}
        <rect
          x={plotL}
          y={plotT}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="var(--border-line)"
          strokeWidth="1"
        />

        {/* 動態 0 軸十字參考線（隨回放平滑移動） */}
        <line
          x1={plotL}
          y1={layout.zeroY}
          x2={plotR}
          y2={layout.zeroY}
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="4 4"
          style={{ transition: "all 560ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
        <line
          x1={layout.zeroX}
          y1={plotT}
          x2={layout.zeroX}
          y2={plotB}
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="4 4"
          style={{ transition: "all 560ms cubic-bezier(0.16, 1, 0.3, 1)" }}
        />

        {/* 座標軸定義標籤 */}
        <text
          x={layout.zeroX}
          y={18}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="#64748B"
        >
          ↑ 力道差（當日 − 前4日均）
        </text>
        <text
          x={plotR}
          y={H - 12}
          textAnchor="end"
          fontSize="10.5"
          fontWeight="600"
          fill="#64748B"
        >
          當日法人淨買賣超（億元）→
        </text>

        {/* 四角中性灰象限標籤（放在 plot 框外上方／下方，保證絕不被氣泡壓住） */}
        <text x={plotR - 4} y={plotT - 10} textAnchor="end" fontSize="11" fontWeight="600" fill="#64748B">
          資金升溫
        </text>
        <text x={plotL + 4} y={plotT - 10} textAnchor="start" fontSize="11" fontWeight="600" fill="#64748B">
          賣壓收斂
        </text>
        <text x={plotR - 4} y={plotB + 16} textAnchor="end" fontSize="11" fontWeight="600" fill="#64748B">
          買氣放緩
        </text>
        <text x={plotL + 4} y={plotB + 16} textAnchor="start" fontSize="11" fontWeight="600" fill="#64748B">
          資金降溫
        </text>

        {/* 18 大板塊氣泡（依固定 industry key 平滑移動） */}
        {layout.nodes.map(({ sec, r, x, y }) => {
          const isFocus = activeName === sec.industry;
          const isBuy = sec.total_b >= 0;
          const fillCol = isBuy ? buyFill : sellFill;
          const textCol = isBuy ? buyText : sellText;
          const baseStroke = isBuy ? buyStroke : sellStroke;
          const label = SHORT_SECTOR_MAP[sec.industry] ?? sec.industry.replace(/工業$|業$/, "");
          const nameFontSize = r >= 44 ? 12.5 : r >= 34 ? 10.5 : label.length >= 4 ? 8.8 : 9.8;
          const valFontSize = r >= 44 ? 11 : r >= 34 ? 9.8 : 9;

          return (
            <g
              key={sec.industry}
              className="cursor-pointer"
              style={{
                ...glideStyle,
                transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`,
                opacity: hasFocus ? (isFocus ? 1 : 0.55) : 1,
              }}
              onMouseEnter={() => setHovered(sec.industry)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectIndustry(sec.industry)}
            >
              <g
                style={{
                  transform: isFocus ? "scale(1.05)" : "scale(1)",
                  transition: "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
              >
                <circle
                  cx={0}
                  cy={0}
                  r={r}
                  fill={fillCol}
                  stroke={isFocus ? "var(--accent)" : baseStroke}
                  strokeWidth={isFocus ? 2 : 1}
                  style={{
                    transition:
                      "r 560ms cubic-bezier(0.16, 1, 0.3, 1), fill 240ms ease, stroke 180ms ease, stroke-width 180ms ease",
                  }}
                />
                <text
                  x={0}
                  y={-3}
                  textAnchor="middle"
                  fontSize={nameFontSize}
                  fontWeight="700"
                  fill={textCol}
                >
                  {label}
                </text>
                <text
                  x={0}
                  y={valFontSize + 2}
                  textAnchor="middle"
                  fontSize={valFontSize}
                  fontFamily="var(--font-mono, monospace)"
                  fontWeight="600"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                  fill={textCol}
                >
                  {sec.total_b > 0 ? "+" : ""}
                  {sec.total_b.toFixed(1)}億
                </text>
              </g>
              <title>{`${sec.industry}｜當日法人：${fmtBillion(sec.total_b)}｜力道差（當日−前4日均）：${fmtBillion(sec.momentum_5d_b)}｜近5日累計：${fmtBillion(sec.total_5d_b)}｜成交額：${sec.turnover_b.toFixed(1)} 億`}</title>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}

export function PrismFlowClient() {
  const [data, setData] = useState<FlowData | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<FlowView>("prism");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedIndustry, setSelectedIndustry] = useState<string | null>(null);
  const [rankPeriod, setRankPeriod] = useState<"1d" | "5d">("1d");
  const [dailyTab, setDailyTab] = useState<DailyTab>("foreign_buy");
  const [showGuide, setShowGuide] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);

  // 歷史日期自動播放（供資金氣泡圖連續滑動演進）
  useEffect(() => {
    if (!isReplaying || !data?.dates?.length) return;
    const timer = window.setInterval(() => {
      setSelectedDate((cur) => {
        const idx = data.dates.indexOf(cur);
        if (idx < 0 || idx >= data.dates.length - 1) {
          setIsReplaying(false);
          return data.dates[data.dates.length - 1];
        }
        return data.dates[idx + 1];
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [isReplaying, data]);

  // 跨日期固定前 18 大板塊名單，確保回放時氣泡連續移動不跳閃
  const stableTopIndustries = useMemo(() => {
    if (!data?.dates?.length) return [] as string[];
    const score = new Map<string, number>();
    for (const d of data.dates) {
      for (const s of data.by_date[d]?.sectors ?? []) {
        score.set(s.industry, (score.get(s.industry) ?? 0) + s.turnover_b + Math.abs(s.total_b) * 2);
      }
    }
    return [...score.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 18)
      .map(([name]) => name);
  }, [data]);

  useEffect(() => {
    let alive = true;
    fetchFlowData().then((res) => {
      if (!alive) return;
      setData(res);
      if (res?.dates?.length) {
        const latest = res.dates[res.dates.length - 1];
        setSelectedDate(latest);
        const topSec = res.by_date[latest]?.sectors?.[0]?.industry ?? null;
        setSelectedIndustry(topSec);
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const dayBlock = useMemo(() => {
    if (!data || !selectedDate) return null;
    return data.by_date[selectedDate] ?? null;
  }, [data, selectedDate]);

  const activeSector = useMemo(() => {
    if (!dayBlock) return null;
    return (
      dayBlock.sectors.find((s) => s.industry === selectedIndustry) ??
      dayBlock.sectors[0] ??
      null
    );
  }, [dayBlock, selectedIndustry]);

  const sortedSectors = useMemo(() => {
    if (!dayBlock) return [];
    return [...dayBlock.sectors].sort((a, b) =>
      rankPeriod === "1d" ? b.total_b - a.total_b : b.total_5d_b - a.total_5d_b,
    );
  }, [dayBlock, rankPeriod]);

  const dailyList: FlowRankItem[] = useMemo(() => {
    if (!data) return [];
    return data.daily_rankings[dailyTab] ?? [];
  }, [data, dailyTab]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
        <section className="panel space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
              {FLOW_COPY.pageTitle}
            </h1>
            <span className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
              載入盤後資金流向中...
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-[4px]"
                style={{ backgroundColor: "var(--bg-hover)" }}
              />
            ))}
          </div>
        </section>
        <section className="panel space-y-3 p-5">
          <div className="h-4 w-48 animate-pulse rounded" style={{ backgroundColor: "var(--bg-hover)" }} />
          <div className="h-[340px] animate-pulse rounded-[4px]" style={{ backgroundColor: "var(--bg-hover)" }} />
        </section>
      </div>
    );
  }

  if (!data || !dayBlock) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
        <h1 className="mb-2 text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          {FLOW_COPY.pageTitle}
        </h1>
        {FLOW_COPY.emptyState}
      </div>
    );
  }

  const { totals } = dayBlock;
  const dateIdx = data.dates.indexOf(selectedDate);

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      {/* 頂部三大法人盤後總額摘要列 + 歷史日期回放 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
            {FLOW_COPY.pageTitle}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {/* 歷史日期回放選擇器 + 連續播放 */}
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isReplaying) {
                    setIsReplaying(false);
                  } else {
                    if (selectedDate === data.dates[data.dates.length - 1] && data.dates.length > 1) {
                      setSelectedDate(data.dates[0]);
                    }
                    setIsReplaying(true);
                  }
                }}
                className="btn-outline-tactile inline-flex h-8 cursor-pointer items-center gap-1 rounded-[4px] px-2.5 text-xs font-medium"
                style={{
                  border: `1px solid ${isReplaying ? "var(--accent)" : "var(--border-line)"}`,
                  backgroundColor: isReplaying ? "var(--accent-soft)" : "var(--bg-canvas)",
                  color: isReplaying ? "var(--accent-ink)" : "var(--ink-primary)",
                }}
              >
                {isReplaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{isReplaying ? "暫停" : "播放回放"}</span>
              </button>

              <label
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-xs font-mono"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-primary)",
                }}
              >
                <Calendar className="h-3.5 w-3.5" style={{ color: "var(--ink-muted)" }} />
                <select
                  aria-label="選擇回放交易日期"
                  value={selectedDate}
                  onChange={(e) => {
                    setIsReplaying(false);
                    setSelectedDate(e.target.value);
                  }}
                  className="select-aligned bg-transparent font-mono text-xs outline-none"
                >
                  {[...data.dates].reverse().map((d) => (
                    <option key={d} value={d}>
                      {d}
                      {d === data.latest_date ? " 最新" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="btn-outline-tactile inline-flex h-8 cursor-pointer items-center gap-1 rounded-[4px] px-2.5 text-xs font-medium"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-secondary)",
              }}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>怎麼看這張圖</span>
              {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* 規則式今日盤後法人摘要四格（純細線分隔） */}
        <div
          className="mt-3 grid grid-cols-2 gap-px sm:grid-cols-4"
          style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
        >
          {[
            { label: "外資淨買賣", val: totals.foreign_b },
            { label: "投信淨買賣", val: totals.trust_b },
            { label: "自營商淨買賣", val: totals.dealer_b },
            { label: "三大法人合計", val: totals.total_b },
          ].map((k) => (
            <div key={k.label} className="px-3.5 py-2.5" style={{ backgroundColor: "var(--bg-panel)" }}>
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {k.label}
              </div>
              <div
                className="mt-1 font-mono text-base font-bold tabular-nums"
                style={{ color: signedColor(k.val) }}
              >
                {fmtBillion(k.val)}
              </div>
            </div>
          ))}
        </div>

        {/* 折疊式「怎麼看這張圖」白話說明（Motion 平滑展開） */}
        <AnimatedDisclosure open={showGuide}>
          <div
            className="mt-3 grid gap-3 rounded-[4px] p-4 text-xs leading-relaxed md:grid-cols-3"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-secondary)",
            }}
          >
            <div>
              <div className="font-bold" style={{ color: "var(--ink-primary)" }}>
                1. 分光流向圖怎麼看？
              </div>
              <p className="mt-1">
                左側是外資、投信、自營商當日淨買賣超總額，光束粗細代表單日金額規模。紅線代表淨買超流進該板塊、綠線代表淨賣超撤出。滑鼠移到任一法人或板塊上，即可拆解三方是否同向或對作。
              </p>
            </div>
            <div>
              <div className="font-bold" style={{ color: "var(--ink-primary)" }}>
                2. 四區狀態定義
              </div>
              <ul className="mt-1 space-y-0.5">
                <li>· <strong style={{ color: "var(--pos-ink)" }}>資金升溫</strong>：當日買超，且力道大於前 4 日平均</li>
                <li>· <strong style={{ color: "var(--accent-ink)" }}>換手轉向</strong>：當日與前 4 日方向反轉或分歧</li>
                <li>· <strong>量縮觀望</strong>：金額與力道變化皆低於門檻</li>
                <li>· <strong style={{ color: "var(--neg-ink)" }}>資金降溫</strong>：當日賣超，且賣壓較前 4 日擴大</li>
              </ul>
            </div>
            <div>
              <div className="font-bold" style={{ color: "var(--ink-primary)" }}>
                3. 歷史回放與計算口徑
              </div>
              <p className="mt-1">
                所有板塊金額均由該產業上市櫃普通股之三大法人買賣超張數乘以當日收盤價彙總，不含 ETF 與權證。切換右上角日期可回看近期 15 個交易日的資金移轉軌跡。
              </p>
            </div>
          </div>
        </AnimatedDisclosure>
      </section>

      {/* 主視圖切換列 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs<FlowView>
          items={[
            { id: "prism", label: "分光流向圖" },
            { id: "heatmap", label: "市場熱力圖" },
            { id: "bubble", label: "資金氣泡圖" },
            { id: "daily", label: "每日籌碼日報" },
          ]}
          value={view}
          onChange={setView}
        />

        {view !== "daily" && view !== "heatmap" && data.dates.length > 1 && (
          <div className="flex items-center gap-2 text-[11px] font-mono" style={{ color: "var(--ink-muted)" }}>
            <span>歷史回放</span>
            <input
              type="range"
              aria-label="拖曳回放歷史日期"
              min={0}
              max={data.dates.length - 1}
              value={Math.max(0, dateIdx)}
              onChange={(e) => setSelectedDate(data.dates[Number(e.target.value)])}
              className="w-28 accent-[var(--accent)] sm:w-40"
            />
            <span style={{ color: "var(--ink-primary)" }}>{selectedDate}</span>
          </div>
        )}
      </div>

      {/* === 視圖 2：全市場樹狀熱力圖（全寬顯示） === */}
      {view === "heatmap" && <MarketTreemapHeatmap />}

      {/* === 視圖 1 & 3：主圖（左 65%）＋ 板塊個股明細（右 35%） === */}
      {(view === "prism" || view === "bubble") && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <section className="panel min-w-0 overflow-hidden p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                  {view === "prism"
                    ? `三大法人資金分光流向 · ${selectedDate}`
                    : `前 18 大板塊資金四象限氣泡圖 · ${selectedDate}`}
                </h2>
                <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  點擊任一板塊查看個股明細
                </span>
              </div>

              {view === "prism" ? (
                <CapitalPrismDiagram
                  sectors={dayBlock.sectors}
                  totals={totals}
                  selectedIndustry={activeSector?.industry ?? null}
                  onSelectIndustry={(ind) => setSelectedIndustry(ind)}
                />
              ) : (
                <SectorBubbleChart
                  sectors={dayBlock.sectors}
                  stableTopIndustries={stableTopIndustries}
                  selectedIndustry={activeSector?.industry ?? null}
                  onSelectIndustry={(ind) => setSelectedIndustry(ind)}
                />
              )}
            </section>

            {/* 34 大板塊完整排行表（支援當日／近 5 日切換） */}
            <section className="panel overflow-hidden">
              <div
                className="hairline-b flex items-center justify-between px-4 py-2.5"
                style={{ backgroundColor: "var(--bg-subtle)" }}
              >
                <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                  全市場產業資金流向排行
                </h2>
                <div
                  className="inline-flex overflow-hidden rounded-[3px]"
                  style={{ border: "1px solid var(--border-line)" }}
                >
                  {(
                    [
                      { k: "1d", t: "當日" },
                      { k: "5d", t: "近 5 日累計" },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.k}
                      type="button"
                      onClick={() => setRankPeriod(btn.k)}
                      className="cursor-pointer px-2.5 py-1 text-[11px] font-medium"
                      style={{
                        backgroundColor: rankPeriod === btn.k ? "var(--ink-primary)" : "var(--bg-panel)",
                        color: rankPeriod === btn.k ? "var(--bg-panel)" : "var(--ink-secondary)",
                      }}
                    >
                      {btn.t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[380px] overflow-x-auto overflow-y-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead
                    className="hairline-b sticky top-0 z-10 text-[11px]"
                    style={{ backgroundColor: "var(--bg-panel)", color: "var(--ink-muted)" }}
                  >
                    <tr>
                      <th className="px-3.5 py-2 font-medium">產業板塊</th>
                      <th className="px-2 py-2 text-right font-medium">狀態</th>
                      <th className="px-2 py-2 text-right font-medium">
                        {rankPeriod === "1d" ? "合計買賣超" : "5日合計"}
                      </th>
                      <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">外資</th>
                      <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">投信</th>
                      <th
                        className="hidden px-3.5 py-2 text-right font-medium md:table-cell"
                        title="力道差 = 當日法人淨買賣超 − 前 4 個交易日平均（正值代表買盤升溫或賣壓收斂）"
                      >
                        力道差(當日−4日均)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                    {sortedSectors.map((sec) => {
                      const active = activeSector?.industry === sec.industry;
                      const zm = ZONE_META[sec.zone];
                      const mainVal = rankPeriod === "1d" ? sec.total_b : sec.total_5d_b;
                      const fVal = rankPeriod === "1d" ? sec.foreign_b : sec.foreign_5d_b;
                      const tVal = rankPeriod === "1d" ? sec.trust_b : sec.trust_5d_b;
                      return (
                        <tr
                          key={sec.industry}
                          onClick={() => setSelectedIndustry(sec.industry)}
                          className="living-row h-9 cursor-pointer"
                          style={{
                            borderColor: "var(--border-line)",
                            backgroundColor: active ? "var(--accent-soft)" : undefined,
                            boxShadow: active ? "inset 2px 0 0 var(--accent)" : undefined,
                          }}
                        >
                          <td className="px-3.5 font-medium" style={{ color: "var(--ink-primary)" }}>
                            {sec.industry}
                          </td>
                          <td className="px-2 text-right text-[11px] font-semibold" style={{ color: zm.color }}>
                            {zm.label}
                          </td>
                          <td className="num-cell px-2 font-mono font-bold" style={{ color: signedColor(mainVal) }}>
                            {fmtBillion(mainVal)}
                          </td>
                          <td
                            className="num-cell hidden px-2 font-mono sm:table-cell"
                            style={{ color: signedColor(fVal) }}
                          >
                            {fmtBillion(fVal)}
                          </td>
                          <td
                            className="num-cell hidden px-2 font-mono sm:table-cell"
                            style={{ color: signedColor(tVal) }}
                          >
                            {fmtBillion(tVal)}
                          </td>
                          <td
                            className="num-cell hidden px-3.5 font-mono md:table-cell"
                            style={{ color: signedColor(sec.momentum_5d_b) }}
                          >
                            {fmtBillion(sec.momentum_5d_b)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* 右欄：選中板塊詳情 ＋ 個股買賣超排行 */}
          <aside className="panel flex min-w-0 flex-col overflow-hidden lg:col-span-4">
            {activeSector ? (
              <>
                <div className="hairline-b p-4" style={{ backgroundColor: "var(--bg-subtle)" }}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                      {activeSector.industry}
                    </h2>
                    <span
                      className="rounded-[3px] px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        border: "1px solid var(--border-line)",
                        backgroundColor: "var(--bg-panel)",
                        color: ZONE_META[activeSector.zone].color,
                      }}
                    >
                      {ZONE_META[activeSector.zone].label}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {ZONE_META[activeSector.zone].desc} · 成分普通股 {activeSector.stock_count} 檔
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                    <div>
                      <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>外資</div>
                      <div className="font-bold" style={{ color: signedColor(activeSector.foreign_b) }}>
                        {fmtBillion(activeSector.foreign_b)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>投信</div>
                      <div className="font-bold" style={{ color: signedColor(activeSector.trust_b) }}>
                        {fmtBillion(activeSector.trust_b)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>自營商</div>
                      <div className="font-bold" style={{ color: signedColor(activeSector.dealer_b) }}>
                        {fmtBillion(activeSector.dealer_b)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex-1 divide-y overflow-y-auto" style={{ borderColor: "var(--border-line)" }}>
                  <div
                    className="flex items-center justify-between px-4 py-2 text-[11px] font-semibold"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    <span>板塊內法人買賣超重點個股</span>
                    <span>當日合計</span>
                  </div>
                  {activeSector.top_stocks.length === 0 ? (
                    <div className="p-6 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
                      當日無顯著法人進出紀錄
                    </div>
                  ) : (
                    activeSector.top_stocks.map((st) => (
                      <Link
                        key={st.id}
                        href={`/stock/${st.id}/`}
                        className="living-row flex items-center justify-between px-4 py-2.5 text-xs"
                        style={{ borderColor: "var(--border-line)" }}
                      >
                        <div>
                          <div className="font-medium" style={{ color: "var(--ink-primary)" }}>
                            <span className="font-mono font-bold">{st.id}</span> {st.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[10px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                            <span>外 {fmtLots(st.f_k)}</span>
                            <span>投 {fmtLots(st.t_k)}</span>
                            {st.streak_f && Math.abs(st.streak_f) >= 2 ? (
                              <span style={{ color: signedColor(st.streak_f) }}>
                                外資連{st.streak_f > 0 ? `買${st.streak_f}` : `賣${Math.abs(st.streak_f)}`}日
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          <div className="font-bold" style={{ color: signedColor(st.tot_b) }}>
                            {fmtBillion(st.tot_b)}
                          </div>
                          <div className="text-[10px]" style={{ color: signedColor(st.ret_1d) }}>
                            {fmtNum(st.close)} ({fmtSigned(st.ret_1d, 2, "%")})
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </>
            ) : null}
          </aside>
        </div>
      )}

      {/* === 視圖 3：每日籌碼日報排行（10 組客觀排序） === */}
      {view === "daily" && (
        <section className="panel overflow-hidden">
          <div className="hairline-b flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {DAILY_TABS.map((t) => {
                const active = dailyTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDailyTab(t.key)}
                    className="cursor-pointer whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: active ? "var(--ink-primary)" : "var(--bg-canvas)",
                      color: active ? "var(--bg-panel)" : "var(--ink-secondary)",
                      border: `1px solid ${active ? "var(--ink-primary)" : "var(--border-line)"}`,
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              基準日 {data.latest_date} · {FLOW_COPY.dailyRankSuffix}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead
                className="hairline-b text-[11px]"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-muted)" }}
              >
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">標的</th>
                  <th className="px-2 py-2.5 text-right font-medium">收盤 / 漲跌</th>
                  <th className="px-2 py-2.5 text-right font-medium">外資買賣超</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">投信買賣超</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell">外資連買賣</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell">融資增減</th>
                  <th className="hidden px-3.5 py-2.5 text-right font-medium lg:table-cell">成交額(M)</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                {dailyList.map((row) => (
                  <tr key={row.id} className="living-row h-10" style={{ borderColor: "var(--border-line)" }}>
                    <td className="px-3.5">
                      <Link
                        href={`/stock/${row.id}/`}
                        className="inline-flex items-center gap-1.5 font-medium hover:underline"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        <span className="font-mono font-bold">{row.id}</span>
                        <span>{row.name}</span>
                        <span className="hidden text-[10px] sm:inline" style={{ color: "var(--ink-muted)" }}>
                          {row.industry}
                        </span>
                        <ArrowUpRight className="h-3 w-3 opacity-40" />
                      </Link>
                    </td>
                    <td className="num-cell px-2 font-mono">
                      <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                        {fmtNum(row.close)}
                      </span>{" "}
                      <span className="text-[11px]" style={{ color: signedColor(row.ret_1d) }}>
                        {fmtSigned(row.ret_1d, 2, "%")}
                      </span>
                    </td>
                    <td className="num-cell px-2 font-mono font-semibold" style={{ color: signedColor(row.f_k) }}>
                      {fmtLots(row.f_k)}
                    </td>
                    <td
                      className="num-cell hidden px-2 font-mono sm:table-cell"
                      style={{ color: signedColor(row.t_k) }}
                    >
                      {fmtLots(row.t_k)}
                    </td>
                    <td
                      className="num-cell hidden px-2 font-mono md:table-cell"
                      style={{ color: signedColor(row.f_streak) }}
                    >
                      {row.f_streak === 0
                        ? "—"
                        : row.f_streak > 0
                        ? `連買 ${row.f_streak} 日`
                        : `連賣 ${Math.abs(row.f_streak)} 日`}
                    </td>
                    <td
                      className="num-cell hidden px-2 font-mono md:table-cell"
                      style={{ color: signedColor(row.m_chg) }}
                    >
                      {row.m_chg === 0 ? "—" : fmtLots(row.m_chg)}
                    </td>
                    <td className="num-cell hidden px-3.5 font-mono lg:table-cell" style={{ color: "var(--ink-secondary)" }}>
                      {fmtNum(row.turnover_m, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
