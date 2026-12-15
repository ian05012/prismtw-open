"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { SlidingTabs } from "@/components/SlidingTabs";
import { fmtNum, fmtSigned } from "@/lib/snapshot-context";
import type { StockChipDetail, StockRecord } from "@/lib/types";

type ChipTabKey = "inst" | "margin" | "tdcc" | "rev";

function signedColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) {
    return "var(--ink-muted)";
  }
  return v > 0 ? "var(--pos-ink)" : "var(--neg-ink)";
}

function fmtSignedLots(v: number): string {
  const s = v > 0 ? "+" : "";
  return `${s}${Math.round(v).toLocaleString("en-US")}`;
}

/**
 * 個股深度籌碼與事件分頁（對應籌碼K線盤後版頁籤：法人 / 資券 / 大戶 / 營收與除息）
 */
export function StockChipTabs({
  stock,
  chipDetail,
  loading,
}: {
  stock: StockRecord;
  chipDetail: StockChipDetail | null;
  loading: boolean;
}) {
  const [tab, setTab] = useState<ChipTabKey>("inst");
  const [instUnit, setInstUnit] = useState<"lots" | "val">("lots");
  const [instDateFilter, setInstDateFilter] = useState<string>("");

  useEffect(() => {
    setInstDateFilter("");
  }, [stock.id]);

  const instRecent = useMemo(() => {
    if (!chipDetail?.inst?.length) return [];
    return chipDetail.inst.slice(-30);
  }, [chipDetail]);

  const marginRecent = useMemo(() => {
    if (!chipDetail?.margin?.length) return [];
    return chipDetail.margin.slice(-30);
  }, [chipDetail]);

  const selectedInstRow = useMemo(() => {
    if (!chipDetail?.inst?.length) return null;
    if (instDateFilter) {
      return chipDetail.inst.find((r) => r[0] === instDateFilter) ?? chipDetail.inst[chipDetail.inst.length - 1];
    }
    return chipDetail.inst[chipDetail.inst.length - 1];
  }, [chipDetail, instDateFilter]);

  const mopsUrl = `https://mops.twse.com.tw/mops/web/t05st01?co_id=${encodeURIComponent(stock.id)}`;

  return (
    <section className="panel overflow-hidden">
      <div
        className="hairline-b flex flex-wrap items-center justify-between gap-2 px-4 py-2"
        style={{ backgroundColor: "var(--bg-subtle)" }}
      >
        <SlidingTabs<ChipTabKey>
          compact
          items={[
            { id: "inst", label: "三大法人" },
            { id: "margin", label: "資券與借券" },
            { id: "tdcc", label: "集保大戶" },
            { id: "rev", label: "營收與除息" },
          ]}
          value={tab}
          onChange={setTab}
        />

        <a
          href={mopsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
          style={{ color: "var(--accent-ink)" }}
        >
          <span>公開資訊觀測站重大訊息</span>
          <ArrowUpRight className="h-3 w-3" />
        </a>
      </div>

      {loading ? (
        <div className="p-5">
          <div className="h-44 animate-pulse rounded-[4px]" style={{ backgroundColor: "var(--bg-subtle)" }} />
        </div>
      ) : !chipDetail ? (
        <div className="p-6 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          尚無此標的之歷史籌碼明細。
        </div>
      ) : (
        <div className="p-4">
          {/* === 頁籤 1：三大法人 === */}
          {tab === "inst" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
                  <span>
                    外資{" "}
                    <strong style={{ color: signedColor(chipDetail.summary.f_k) }}>
                      {fmtSignedLots(chipDetail.summary.f_k)} 張
                    </strong>
                    {chipDetail.summary.f_streak !== 0 && (
                      <span className="ml-1 text-[11px]" style={{ color: signedColor(chipDetail.summary.f_streak) }}>
                        連{chipDetail.summary.f_streak > 0 ? `買${chipDetail.summary.f_streak}` : `賣${Math.abs(chipDetail.summary.f_streak)}`}日
                      </span>
                    )}
                  </span>
                  <span>
                    投信{" "}
                    <strong style={{ color: signedColor(chipDetail.summary.t_k) }}>
                      {fmtSignedLots(chipDetail.summary.t_k)} 張
                    </strong>
                    {chipDetail.summary.t_streak !== 0 && (
                      <span className="ml-1 text-[11px]" style={{ color: signedColor(chipDetail.summary.t_streak) }}>
                        連{chipDetail.summary.t_streak > 0 ? `買${chipDetail.summary.t_streak}` : `賣${Math.abs(chipDetail.summary.t_streak)}`}日
                      </span>
                    )}
                  </span>
                  <span>
                    自營商{" "}
                    <strong style={{ color: signedColor(chipDetail.summary.d_k) }}>
                      {fmtSignedLots(chipDetail.summary.d_k)} 張
                    </strong>
                  </span>
                  {chipDetail.summary.f_cost_20 && (
                    <span style={{ color: "var(--ink-muted)" }}>
                      外資20D估 <strong style={{ color: "var(--ink-primary)" }}>{fmtNum(chipDetail.summary.f_cost_20)}</strong>
                    </span>
                  )}
                  {chipDetail.summary.t_cost_20 && (
                    <span style={{ color: "var(--ink-muted)" }}>
                      投信20D估 <strong style={{ color: "var(--ink-primary)" }}>{fmtNum(chipDetail.summary.t_cost_20)}</strong>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {/* 歷史日期查詢 */}
                  <select
                    aria-label="查詢個股歷史法人買賣超日期"
                    value={instDateFilter || (chipDetail.inst[chipDetail.inst.length - 1]?.[0] ?? "")}
                    onChange={(e) => setInstDateFilter(e.target.value)}
                    className="select-aligned h-7 rounded-[3px] px-2 font-mono text-[11px] outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-line)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    {[...chipDetail.inst].reverse().map((r) => (
                      <option key={r[0]} value={r[0]}>
                        {r[0]}
                      </option>
                    ))}
                  </select>

                  <div
                    className="inline-flex overflow-hidden rounded-[3px]"
                    style={{ border: "1px solid var(--border-line)" }}
                  >
                    {(
                      [
                        { k: "lots", t: "張數" },
                        { k: "val", t: "金額(M)" },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.k}
                        type="button"
                        onClick={() => setInstUnit(u.k)}
                        className="cursor-pointer px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: instUnit === u.k ? "var(--ink-primary)" : "var(--bg-panel)",
                          color: instUnit === u.k ? "var(--bg-panel)" : "var(--ink-secondary)",
                        }}
                      >
                        {u.t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 近 30 日三大法人合計柱狀圖 */}
              {instRecent.length > 0 && (
                <div
                  className="rounded-[4px] p-3"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  {(() => {
                    const vals = instRecent.map((r) => {
                      const tot = r[1] + r[2] + r[3];
                      return instUnit === "lots" ? tot : (tot * r[4]) / 1000;
                    });
                    const maxAbs = Math.max(1, ...vals.map((v) => Math.abs(v)));
                    const W = 760;
                    const H = 140;
                    const mid = H / 2;
                    const step = W / vals.length;
                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="h-[135px] w-full">
                        <line x1="0" y1={mid} x2={W} y2={mid} stroke="var(--border-strong)" strokeWidth="1" />
                        {vals.map((v, i) => {
                          const h = Math.max(2, (Math.abs(v) / maxAbs) * (mid - 14));
                          const y = v >= 0 ? mid - h : mid;
                          const isSel = selectedInstRow && instRecent[i][0] === selectedInstRow[0];
                          return (
                            <g
                              key={instRecent[i][0]}
                              className="cursor-pointer"
                              onClick={() => setInstDateFilter(instRecent[i][0])}
                            >
                              <rect
                                x={i * step + 2}
                                y={y}
                                width={Math.max(4, step - 4)}
                                height={h}
                                rx="1"
                                fill={v >= 0 ? "var(--pos-ink)" : "var(--neg-ink)"}
                                opacity={isSel ? 1 : 0.72}
                                stroke={isSel ? "var(--ink-primary)" : "none"}
                                strokeWidth={isSel ? 1.2 : 0}
                              />
                              <title>
                                {`${instRecent[i][0]} 合計 ${
                                  instUnit === "lots" ? `${fmtSignedLots(v)} 張` : `${v > 0 ? "+" : ""}${v.toFixed(1)} M`
                                }`}
                              </title>
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                  {selectedInstRow && (
                    <div
                      className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                        選取日 {selectedInstRow[0]}（收盤 {fmtNum(selectedInstRow[4])}）
                      </span>
                      <div className="flex flex-wrap gap-3">
                        <span style={{ color: signedColor(selectedInstRow[1]) }}>
                          外資 {fmtSignedLots(selectedInstRow[1])} 張
                        </span>
                        <span style={{ color: signedColor(selectedInstRow[2]) }}>
                          投信 {fmtSignedLots(selectedInstRow[2])} 張
                        </span>
                        <span style={{ color: signedColor(selectedInstRow[3]) }}>
                          自營 {fmtSignedLots(selectedInstRow[3])} 張
                        </span>
                        <span className="font-bold" style={{ color: signedColor(selectedInstRow[1] + selectedInstRow[2] + selectedInstRow[3]) }}>
                          合計 {fmtSignedLots(selectedInstRow[1] + selectedInstRow[2] + selectedInstRow[3])} 張
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 近期法人明細表 */}
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead
                    className="hairline-b sticky top-0 text-[11px]"
                    style={{ backgroundColor: "var(--bg-panel)", color: "var(--ink-muted)" }}
                  >
                    <tr>
                      <th className="py-1.5 font-medium">日期</th>
                      <th className="py-1.5 text-right font-medium">外資</th>
                      <th className="py-1.5 text-right font-medium">投信</th>
                      <th className="py-1.5 text-right font-medium">自營商</th>
                      <th className="py-1.5 text-right font-medium">合計</th>
                      <th className="hidden py-1.5 text-right font-medium sm:table-cell">收盤</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-line)" }}>
                    {[...instRecent].reverse().slice(0, 12).map(([d, f, t, dl, c]) => {
                      const tot = f + t + dl;
                      const mul = instUnit === "lots" ? 1 : c / 1000;
                      const fmt = (n: number) =>
                        instUnit === "lots" ? fmtSignedLots(n) : `${n * mul > 0 ? "+" : ""}${(n * mul).toFixed(1)}M`;
                      return (
                        <tr key={d} className="h-8" style={{ borderColor: "var(--border-line)" }}>
                          <td style={{ color: "var(--ink-secondary)" }}>{d}</td>
                          <td className="num-cell" style={{ color: signedColor(f) }}>{fmt(f)}</td>
                          <td className="num-cell" style={{ color: signedColor(t) }}>{fmt(t)}</td>
                          <td className="num-cell" style={{ color: signedColor(dl) }}>{fmt(dl)}</td>
                          <td className="num-cell font-bold" style={{ color: signedColor(tot) }}>{fmt(tot)}</td>
                          <td className="num-cell hidden sm:table-cell" style={{ color: "var(--ink-primary)" }}>
                            {fmtNum(c)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* === 頁籤 2：融資融券與借券 === */}
          {tab === "margin" && (
            <div className="space-y-4">
              <div
                className="grid grid-cols-2 gap-px sm:grid-cols-5"
                style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
              >
                {[
                  {
                    label: "融資餘額",
                    val: `${chipDetail.summary.m_bal.toLocaleString("en-US")} 張`,
                    sub: `日變動 ${fmtSignedLots(chipDetail.summary.m_chg)} 張`,
                    col: signedColor(chipDetail.summary.m_chg),
                  },
                  {
                    label: "融資使用率",
                    val: fmtNum(chipDetail.summary.m_util, 2, "%"),
                    sub: "餘額 ÷ 限額",
                    col: "var(--ink-muted)",
                  },
                  {
                    label: "融資 20 日均價",
                    val: fmtNum(chipDetail.summary.m_avg_20),
                    sub: "近 20 日餘額加權",
                    col: "var(--ink-muted)",
                  },
                  {
                    label: "融券餘額 / 券資比",
                    val: `${chipDetail.summary.s_bal.toLocaleString("en-US")} 張`,
                    sub: `券資比 ${fmtNum(chipDetail.summary.s_ratio, 2, "%")}`,
                    col: "var(--ink-muted)",
                  },
                  {
                    label: "借券賣出餘額",
                    val: `${chipDetail.summary.sbl_k.toLocaleString("en-US")} 張`,
                    sub: `日變動 ${fmtSignedLots(chipDetail.summary.sbl_chg)} 張`,
                    col: signedColor(chipDetail.summary.sbl_chg),
                  },
                ].map((c) => (
                  <div key={c.label} className="p-3" style={{ backgroundColor: "var(--bg-panel)" }}>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>{c.label}</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
                      {c.val}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums" style={{ color: c.col }}>
                      {c.sub}
                    </div>
                  </div>
                ))}
              </div>

              {marginRecent.length > 0 && (
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead
                      className="hairline-b sticky top-0 text-[11px]"
                      style={{ backgroundColor: "var(--bg-panel)", color: "var(--ink-muted)" }}
                    >
                      <tr>
                        <th className="py-1.5 font-medium">日期</th>
                        <th className="py-1.5 text-right font-medium">融資餘額</th>
                        <th className="py-1.5 text-right font-medium">融資增減</th>
                        <th className="py-1.5 text-right font-medium">融券餘額</th>
                        <th className="hidden py-1.5 text-right font-medium sm:table-cell">融券增減</th>
                        <th className="py-1.5 text-right font-medium">借券賣出</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-line)" }}>
                      {[...marginRecent].reverse().slice(0, 15).map(([d, mb, mc, sb, sc, sbl]) => (
                        <tr key={d} className="h-8" style={{ borderColor: "var(--border-line)" }}>
                          <td style={{ color: "var(--ink-secondary)" }}>{d}</td>
                          <td className="num-cell">{mb.toLocaleString("en-US")}</td>
                          <td className="num-cell font-semibold" style={{ color: signedColor(mc) }}>
                            {fmtSignedLots(mc)}
                          </td>
                          <td className="num-cell">{sb.toLocaleString("en-US")}</td>
                          <td className="num-cell hidden sm:table-cell" style={{ color: signedColor(sc) }}>
                            {fmtSignedLots(sc)}
                          </td>
                          <td className="num-cell" style={{ color: "var(--ink-secondary)" }}>
                            {sbl.toLocaleString("en-US")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* === 頁籤 3：集保大戶分布 === */}
          {tab === "tdcc" && (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3">
                  <div className="text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
                    集保持股結構比例（每週更新）
                  </div>
                  {[
                    { label: "千張以上大戶", pct: stock.whale_1000_pct ?? null, color: "var(--accent)" },
                    { label: "400 張以上大戶", pct: stock.whale_400_pct, color: "var(--ink-primary)" },
                    {
                      label: "50～400 張中實戶",
                      pct:
                        stock.whale_400_pct !== null && stock.retail_50_pct !== null
                          ? Math.max(0, Number((100 - stock.whale_400_pct - stock.retail_50_pct).toFixed(1)))
                          : null,
                      color: "var(--ink-secondary)",
                    },
                    { label: "50 張以下散戶", pct: stock.retail_50_pct, color: "var(--ink-muted)" },
                  ].map((b) => (
                    <div key={b.label} className="space-y-1">
                      <div className="flex justify-between text-xs font-mono tabular-nums">
                        <span style={{ color: "var(--ink-secondary)" }}>{b.label}</span>
                        <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {fmtNum(b.pct, 1, "%")}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: "var(--bg-subtle)" }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, b.pct ?? 0))}%`,
                            backgroundColor: b.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className="rounded-[4px] p-4 text-xs"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  <div className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                    集保戶數與籌碼摘要
                  </div>
                  <div className="mt-3 space-y-2 font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-muted)" }}>總股東人數</span>
                      <strong style={{ color: "var(--ink-primary)" }}>
                        {stock.shareholders ? `${stock.shareholders.toLocaleString("en-US")} 人` : "—"}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-muted)" }}>400 張大戶近 1 週變化</span>
                      <strong style={{ color: signedColor(stock.tdcc_shift?.w400_chg_1w) }}>
                        {stock.tdcc_shift?.w400_chg_1w !== null && stock.tdcc_shift?.w400_chg_1w !== undefined
                          ? fmtSigned(stock.tdcc_shift.w400_chg_1w, 2, "%")
                          : "累積中"}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-muted)" }}>籌碼集中度全市場分位</span>
                      <strong style={{ color: "var(--accent-ink)" }}>
                        {stock.pr.chip_conc !== null ? `PR ${Math.round(stock.pr.chip_conc)}` : "—"}
                      </strong>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                    資料取自集保結算所每週公開股權分散表，呈現大戶與散戶之靜態持股結構，不代表個股未來走勢方向。
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* === 頁籤 4：月營收與除息事件 === */}
          {tab === "rev" && (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
                  近 12 個月營收與年增率趨勢
                </div>
                {chipDetail.rev.length === 0 ? (
                  <div className="py-6 text-xs" style={{ color: "var(--ink-muted)" }}>
                    暫無歷史月營收紀錄
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        <tr>
                          <th className="py-1.5 font-medium">月份</th>
                          <th className="py-1.5 text-right font-medium">單月營收(M)</th>
                          <th className="py-1.5 text-right font-medium">月增 MoM</th>
                          <th className="py-1.5 text-right font-medium">年增 YoY</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-line)" }}>
                        {[...chipDetail.rev].reverse().map(([ym, revM, yoy, mom]) => (
                          <tr key={ym} className="h-8" style={{ borderColor: "var(--border-line)" }}>
                            <td style={{ color: "var(--ink-secondary)" }}>{ym}</td>
                            <td className="num-cell font-semibold" style={{ color: "var(--ink-primary)" }}>
                              {revM.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                            </td>
                            <td className="num-cell" style={{ color: signedColor(mom) }}>
                              {mom !== null ? fmtSigned(mom, 1, "%") : "—"}
                            </td>
                            <td className="num-cell font-semibold" style={{ color: signedColor(yoy) }}>
                              {yoy !== null ? fmtSigned(yoy, 1, "%") : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5">
                <div className="mb-2 text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
                  近期除權息事件紀錄
                </div>
                {chipDetail.div.length === 0 ? (
                  <div className="py-6 text-xs" style={{ color: "var(--ink-muted)" }}>
                    暫無近期除權息紀錄
                  </div>
                ) : (
                  <div className="divide-y font-mono text-xs tabular-nums" style={{ borderColor: "var(--border-line)" }}>
                    {[...chipDetail.div].reverse().map(([d, amt, kind]) => (
                      <div key={d} className="flex items-center justify-between py-2" style={{ borderColor: "var(--border-line)" }}>
                        <span style={{ color: "var(--ink-secondary)" }}>{d}</span>
                        <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                          除{kind} {amt > 0 ? `${amt.toFixed(2)} 元` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
