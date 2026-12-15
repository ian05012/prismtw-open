"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { RESEARCH_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import type { StockRecord } from "@/lib/types";

type TdccRankMode =
  | "whale_400"
  | "whale_1000"
  | "retail_50"
  | "shareholders"
  | "chg_1w"
  | "chg_4w";

export function TdccTab() {
  const { snapshot } = useSnapshot();
  const [mode, setMode] = useState<TdccRankMode>("whale_400");
  const [industry, setIndustry] = useState<string>("ALL");
  const [onlyActive, setOnlyActive] = useState<boolean>(true);
  const [minShareholders, setMinShareholders] = useState<boolean>(true);
  const [keyword, setKeyword] = useState<string>("");
  const [limit, setLimit] = useState<number>(60);

  const industries = useMemo(() => {
    if (!snapshot) return [];
    return Array.from(new Set(snapshot.stocks.map((s) => s.industry))).sort();
  }, [snapshot]);

  const rows = useMemo(() => {
    if (!snapshot) return [];
    const kw = keyword.trim().toLowerCase();
    const list = snapshot.stocks.filter((s) => {
      if (onlyActive && (s.trade_value_m < 10 || s.flags.is_punished)) return false;
      if (minShareholders && (s.shareholders === null || s.shareholders === undefined || s.shareholders < 1000)) {
        return false;
      }
      if (industry !== "ALL" && s.industry !== industry) return false;
      if (kw && !s.id.includes(kw) && !s.name.toLowerCase().includes(kw)) return false;
      if (s.whale_400_pct === null) return false;
      return true;
    });

    const getVal = (s: StockRecord): number => {
      switch (mode) {
        case "whale_400":
          return s.whale_400_pct ?? -999;
        case "whale_1000":
          return s.whale_1000_pct ?? -999;
        case "retail_50":
          return s.retail_50_pct ?? -999;
        case "shareholders":
          return s.shareholders ?? -999;
        case "chg_1w":
          return s.tdcc_shift?.w400_chg_1w ?? -999;
        case "chg_4w":
          return s.tdcc_shift?.w400_chg_4w ?? -999;
      }
    };

    list.sort((a, b) => getVal(b) - getVal(a));
    return list;
  }, [snapshot, mode, industry, onlyActive, minShareholders, keyword]);

  if (!snapshot) return null;

  const tm = snapshot.tdcc_meta;
  const weeks = tm?.weeks_collected ?? 1;
  const hasWeeklyDelta = weeks >= 2;

  return (
    <div className="space-y-4">
      <section className="panel p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              {RESEARCH_COPY.tdccTitle}
            </h2>
            <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              集保基準日 {tm?.latest_date || "最新週期"} · 累積 {weeks} 週
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs" style={{ color: "var(--ink-secondary)" }}>
              <input
                type="checkbox"
                checked={onlyActive}
                onChange={(e) => setOnlyActive(e.target.checked)}
                className="accent-[var(--ink-primary)]"
              />
              <span>日成交額 ≥ 1,000 萬</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs" style={{ color: "var(--ink-secondary)" }}>
              <input
                type="checkbox"
                checked={minShareholders}
                onChange={(e) => setMinShareholders(e.target.checked)}
                className="accent-[var(--ink-primary)]"
              />
              <span>排除極少股東股（≥ 1,000 人）</span>
            </label>
          </div>
        </div>

        {/* 排行視角切換 */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "whale_400" as const, label: "400張以上大戶比", disabled: false },
            { id: "whale_1000" as const, label: "1,000張超大戶比", disabled: false },
            { id: "retail_50" as const, label: "50張以下散戶比", disabled: false },
            { id: "shareholders" as const, label: "總股東人數", disabled: false },
            { id: "chg_1w" as const, label: "近 1 週大戶增減", disabled: !hasWeeklyDelta },
            { id: "chg_4w" as const, label: "近 4 週大戶增減", disabled: !hasWeeklyDelta },
          ].map((btn) => {
            const active = mode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={btn.disabled}
                onClick={() => setMode(btn.id)}
                className="cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: active ? "var(--ink-primary)" : "var(--bg-subtle)",
                  color: active ? "var(--bg-panel)" : "var(--ink-secondary)",
                  border: "1px solid var(--border-line)",
                }}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="hairline-t grid gap-2 pt-3 sm:grid-cols-3">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="篩選代號或簡稱..."
            className="h-8 rounded px-2.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              border: "1px solid var(--border-line)",
              color: "var(--ink-primary)",
            }}
          />
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="h-8 rounded px-2.5 text-xs outline-none"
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
          <div className="flex items-center justify-end font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
            符合 {rows.length.toLocaleString()} 檔普通股
          </div>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr
                className="hairline-b text-[11px]"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <th className="px-4 py-2 font-medium whitespace-nowrap">標的</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">產業別</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">400張大戶%</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">1,000張%</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">50張散戶%</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">總股東人數</th>
                {hasWeeklyDelta && (
                  <>
                    <th className="px-3 py-2 text-right font-medium whitespace-nowrap">大戶1週變動</th>
                    <th className="px-3 py-2 text-right font-medium whitespace-nowrap">大戶4週變動</th>
                  </>
                )}
                <th className="px-4 py-2 text-right font-medium whitespace-nowrap">收盤 / 日變動</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {rows.slice(0, limit).map((s) => (
                <tr
                  key={s.id}
                  style={{ borderColor: "var(--border-line)" }}
                  className="hover:bg-[var(--bg-subtle)]"
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/stock/?id=${s.id}`} className="hover:underline">
                      <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                        {s.id}
                      </span>{" "}
                      <span style={{ color: "var(--ink-secondary)" }}>{s.name}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap" style={{ color: "var(--ink-muted)" }}>
                    {s.industry}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                    {fmtNum(s.whale_400_pct, 1, "%")}
                  </td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-secondary)" }}>
                    {fmtNum(s.whale_1000_pct, 1, "%")}
                  </td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-secondary)" }}>
                    {fmtNum(s.retail_50_pct, 1, "%")}
                  </td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-secondary)" }}>
                    {s.shareholders ? s.shareholders.toLocaleString() : "—"}
                  </td>
                  {hasWeeklyDelta && (
                    <>
                      <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-muted)" }}>
                        {s.tdcc_shift?.w400_chg_1w !== null && s.tdcc_shift?.w400_chg_1w !== undefined
                          ? fmtSigned(s.tdcc_shift.w400_chg_1w, 2, "%")
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-muted)" }}>
                        {s.tdcc_shift?.w400_chg_4w !== null && s.tdcc_shift?.w400_chg_4w !== undefined
                          ? fmtSigned(s.tdcc_shift.w400_chg_4w, 2, "%")
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-2 text-right font-mono whitespace-nowrap">
                    <span style={{ color: "var(--ink-primary)" }}>{fmtNum(s.close)}</span>{" "}
                    <span
                      className="text-[11px]"
                      style={{
                        color:
                          (s.ret_1d ?? 0) > 0
                            ? "var(--pos-ink)"
                            : (s.ret_1d ?? 0) < 0
                            ? "var(--neg-ink)"
                            : "var(--ink-muted)",
                      }}
                    >
                      {fmtSigned(s.ret_1d, 2, "%")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > limit && (
          <div className="hairline-t p-3 text-center">
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + 60)}
              className="cursor-pointer rounded px-4 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              style={{ border: "1px solid var(--border-line)", color: "var(--ink-primary)" }}
            >
              載入更多（目前 {limit} / {rows.length} 檔）
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
