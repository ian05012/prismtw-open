"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { RESEARCH_COPY } from "@/config/siteCopy";
import { fmtNum, useSnapshot } from "@/lib/snapshot-context";

export function DriftTab() {
  const { snapshot, stockMap } = useSnapshot();
  const [industryFilter, setIndustryFilter] = useState<string>("ALL");

  const activeIndustries = useMemo(() => {
    if (!snapshot) return [];
    return Array.from(
      new Set(
        snapshot.stocks
          .filter((s) => s.flags.is_active_graph)
          .map((s) => s.industry)
      )
    ).sort();
  }, [snapshot]);

  // 跨產業橋接度排行（即刻可用：發掘超越傳統產業分類的跨族群連結樞紐）
  const crossBridgeStocks = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.stocks
      .filter(
        (s) =>
          s.flags.is_active_graph &&
          s.gnn &&
          (industryFilter === "ALL" || s.industry === industryFilter)
      )
      .map((s) => {
        const nbrs = snapshot.graph_neighbors[s.id] ?? [];
        const crossNbrs = nbrs
          .filter((nb) => {
            const nbStock = stockMap.get(nb.id);
            return nb.ind < 0.5 && nbStock && nbStock.industry !== s.industry;
          })
          .slice(0, 4);
        return { stock: s, crossNbrs };
      })
      .sort(
        (a, b) =>
          (b.stock.gnn?.bridge_ratio ?? 0) - (a.stock.gnn?.bridge_ratio ?? 0) ||
          (b.stock.gnn?.pagerank_pr ?? 0) - (a.stock.gnn?.pagerank_pr ?? 0)
      )
      .slice(0, 40);
  }, [snapshot, industryFilter]);

  if (!snapshot) return null;

  const drift = snapshot.graph_drift;
  const hasMultiSnapshots = Boolean(drift && drift.snapshots_collected >= 2 && drift.entries.length > 0);

  return (
    <div className="space-y-5">
      {/* 累積狀態說明條 */}
      <section className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
        <div>
          <h2 className="font-bold" style={{ color: "var(--ink-primary)" }}>
            {RESEARCH_COPY.driftTitle}
          </h2>
          <p className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {hasMultiSnapshots && drift
              ? `比對 ${drift.baseline_date} 與 ${drift.current_date} 關聯鄰居重組幅度。`
              : `已收錄 ${drift?.snapshots_collected ?? 1} 期（基準日 ${snapshot.data_date}），累積滿 2 期起啟用前後期漂移排行；下方為當日跨產業橋接排行。`}
          </p>
        </div>
        <select
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          aria-label="產業別篩選"
          className="h-8 rounded px-2.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-canvas)",
            border: "1px solid var(--border-line)",
            color: "var(--ink-primary)",
          }}
        >
          <option value="ALL">全部產業別</option>
          {activeIndustries.map((ind) => (
            <option key={ind} value={ind}>
              {ind}
            </option>
          ))}
        </select>
      </section>

      {/* 若已有 2 期以上歷史快照，優先顯示真實 Jaccard 關聯漂移榜 */}
      {hasMultiSnapshots && drift && (
        <section className="panel overflow-hidden">
          <div className="hairline-b flex items-center justify-between px-4 py-2.5 text-xs">
            <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
              關聯鄰居漂移排行（{drift.baseline_date} → {drift.current_date}）
            </span>
            <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Jaccard 漂移度 0%–100%
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr
                  className="hairline-b text-[11px]"
                  style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                >
                  <th className="px-4 py-2 font-medium">標的</th>
                  <th className="px-3 py-2 font-medium">產業別</th>
                  <th className="px-3 py-2 text-right font-medium">漂移度</th>
                  <th className="px-3 py-2 font-medium">新進入關聯鄰居</th>
                  <th className="px-4 py-2 font-medium">退出關聯鄰居</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                {drift.entries
                  .filter((e) => {
                    const st = stockMap.get(e.id);
                    return st && (industryFilter === "ALL" || st.industry === industryFilter);
                  })
                  .slice(0, 30)
                  .map((e) => {
                    const st = stockMap.get(e.id)!;
                    return (
                      <tr key={e.id} style={{ borderColor: "var(--border-line)" }}>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <Link href={`/graph/?stock=${st.id}`} className="hover:underline">
                            <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                              {st.id}
                            </span>{" "}
                            <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap" style={{ color: "var(--ink-muted)" }}>
                          {st.industry}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold" style={{ color: "var(--accent)" }}>
                          {(e.drift * 100).toFixed(0)}%
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {e.added.map((nid) => `${nid} ${stockMap.get(nid)?.name ?? ""}`).join("、") || "—"}
                        </td>
                        <td className="px-4 py-2 font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
                          {e.removed.map((nid) => `${nid} ${stockMap.get(nid)?.name ?? ""}`).join("、") || "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 即時跨產業橋接度排行（位於首屏可視範圍，不套用 content-visibility: auto） */}
      <section className="panel overflow-hidden">
        <div className="hairline-b flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
          <span className="font-bold" style={{ color: "var(--ink-primary)" }}>
            跨產業橋接節點觀測（跨出本業之強關聯鄰居佔比）
          </span>
          <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
            橋接度越高代表該標的越常與非同產業族群產生同步連動
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr
                className="hairline-b text-[11px]"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <th className="px-4 py-2 font-medium whitespace-nowrap">標的</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">所屬產業</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">跨業橋接度</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">核心位階</th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">收盤價</th>
                <th className="px-4 py-2 font-medium whitespace-nowrap">主要跨產業關聯鄰居</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {crossBridgeStocks.map(({ stock: s, crossNbrs }) => (
                <tr
                  key={s.id}
                  style={{ borderColor: "var(--border-line)" }}
                  className="hover:bg-[var(--bg-subtle)]"
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link href={`/graph/?stock=${s.id}`} className="hover:underline">
                      <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                        {s.id}
                      </span>{" "}
                      <span style={{ color: "var(--ink-secondary)" }}>{s.name}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap" style={{ color: "var(--ink-muted)" }}>
                    {s.industry}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold" style={{ color: "var(--accent)" }}>
                    {((s.gnn?.bridge_ratio ?? 0) * 100).toFixed(0)}%
                  </td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-secondary)" }}>
                    {s.gnn ? `${s.gnn.pagerank_pr.toFixed(0)}%` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono" style={{ color: "var(--ink-primary)" }}>
                    {fmtNum(s.close)}
                  </td>
                  <td className="px-4 py-2 text-[11px]">
                    <div className="flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {crossNbrs.length > 0 ? (
                        crossNbrs.map((nb) => {
                          const ns = stockMap.get(nb.id);
                          return (
                            <Link
                              key={nb.id}
                              href={`/stock/?id=${nb.id}`}
                              className="whitespace-nowrap hover:underline"
                              style={{ color: "var(--ink-secondary)" }}
                            >
                              <span className="font-mono">{nb.id}</span> {ns?.name}
                              <span className="ml-0.5 text-[10px]" style={{ color: "var(--ink-muted)" }}>
                                ({ns?.industry})
                              </span>
                            </Link>
                          );
                        })
                      ) : (
                        <span style={{ color: "var(--ink-muted)" }}>—</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
