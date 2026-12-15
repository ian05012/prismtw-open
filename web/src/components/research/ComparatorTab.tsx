"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { MultiRadarChart } from "@/components/MultiRadarChart";
import {
  findCommonNeighbors,
  findShortestGraphPath,
} from "@/lib/graph-utils";
import { fmtNum, fmtSigned, useSnapshot } from "@/lib/snapshot-context";
import type { StockRecord } from "@/lib/types";

const PRESET_GROUPS = [
  { label: "晶圓代工", ids: ["2330", "2303", "5347"] },
  { label: "AI 伺服器", ids: ["2317", "2382", "3231", "6669"] },
  { label: "大型金控", ids: ["2881", "2882", "2891", "2886"] },
  { label: "貨櫃航運", ids: ["2603", "2609", "2615"] },
];

export function ComparatorTab({ initialIds }: { initialIds?: string[] }) {
  const { snapshot, stockMap } = useSnapshot();
  const [selectedIds, setSelectedIds] = useState<string[]>(["2330", "2303", "5347"]);
  const [searchText, setSearchText] = useState<string>("");

  useEffect(() => {
    if (initialIds && initialIds.length > 0 && snapshot) {
      const valid = Array.from(new Set(initialIds))
        .filter((id) => stockMap.has(id))
        .slice(0, 4);
      if (valid.length > 0) setSelectedIds(valid);
    }
  }, [initialIds, snapshot, stockMap]);

  const selectedStocks = useMemo(
    () =>
      selectedIds
        .map((id) => stockMap.get(id))
        .filter((s): s is StockRecord => Boolean(s)),
    [selectedIds, stockMap]
  );

  const searchResults = useMemo(() => {
    if (!snapshot || !searchText.trim()) return [];
    const q = searchText.trim().toLowerCase();
    return snapshot.stocks
      .filter(
        (s) =>
          !selectedIds.includes(s.id) &&
          (s.id.startsWith(q) || s.name.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [snapshot, searchText, selectedIds]);

  const commonNeighbors = useMemo(() => {
    if (!snapshot) return [];
    return findCommonNeighbors(selectedIds, snapshot.graph_neighbors);
  }, [snapshot, selectedIds]);

  // 計算任兩檔對照標的之間在多維圖上的最短路徑
  const pairPaths = useMemo(() => {
    if (!snapshot || selectedStocks.length < 2) return [];
    const rows: { a: StockRecord; b: StockRecord; path: string[] | null }[] = [];
    for (let i = 0; i < selectedStocks.length; i++) {
      for (let j = i + 1; j < selectedStocks.length; j++) {
        const a = selectedStocks[i];
        const b = selectedStocks[j];
        const path = findShortestGraphPath(a.id, b.id, snapshot.graph_neighbors, 5);
        rows.push({ a, b, path });
      }
    }
    return rows;
  }, [snapshot, selectedStocks]);

  if (!snapshot) return null;

  const addStock = (id: string) => {
    if (selectedIds.length >= 4 || selectedIds.includes(id)) return;
    setSelectedIds((prev) => [...prev, id]);
    setSearchText("");
  };

  const removeStock = (id: string) => {
    if (selectedIds.length <= 1) return;
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  return (
    <div className="space-y-5">
      {/* 選股列（2～4 檔）＋ 快速同業組 */}
      <section className="panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              對照標的（最多 4 檔）：
            </span>
            {selectedStocks.map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-xs"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  border: "1px solid var(--border-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                <strong>{s.id}</strong>
                <span className="font-sans">{s.name}</span>
                {selectedIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeStock(s.id)}
                    className="cursor-pointer p-0.5 hover:opacity-70"
                    aria-label={`移除 ${s.id}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}

            {selectedIds.length < 4 && (
              <div className="relative">
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (searchResults.length > 0) addStock(searchResults[0].id);
                    }
                  }}
                  placeholder="+ 輸入代號新增對照..."
                  className="h-7 w-44 rounded px-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    border: "1px solid var(--border-line)",
                    color: "var(--ink-primary)",
                  }}
                />
                {searchResults.length > 0 && (
                  <div className="panel absolute left-0 right-0 top-full z-30 mt-1 shadow-md">
                    {searchResults.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => addStock(s.id)}
                        className="flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-subtle)]"
                      >
                        <span>
                          <span className="font-mono font-semibold">{s.id}</span> {s.name}
                        </span>
                        <Plus className="h-3 w-3" style={{ color: "var(--ink-muted)" }} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span style={{ color: "var(--ink-muted)" }}>預設對照組：</span>
            {PRESET_GROUPS.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() =>
                  setSelectedIds(g.ids.filter((id) => stockMap.has(id)).slice(0, 4))
                }
                className="cursor-pointer whitespace-nowrap underline underline-offset-2 hover:text-[var(--ink-primary)]"
                style={{ color: "var(--ink-secondary)" }}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 上半雙欄：多股疊加 6 維市場分位雷達 ＋ 關聯圖最短路徑與共同鄰居 */}
      <div className="panel grid lg:grid-cols-12">
        <section
          className="hairline-b p-5 lg:col-span-5 lg:border-b-0 lg:border-r"
          style={{ borderColor: "var(--border-line)" }}
        >
          <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
            多股 6 維全市場統計分位對照（平台衍生・非評分）
          </h2>
          <p className="mt-0.5 mb-3 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            疊加檢視多檔標的在波動、殖利率、獲利、均線位階、籌碼集中與流動性之相對分布。
          </p>
          <MultiRadarChart
            items={selectedStocks.map((s) => ({ id: s.id, name: s.name, pr: s.pr }))}
          />
        </section>

        <section className="flex flex-col lg:col-span-7">
          {/* 圖論最短路徑（BFS） */}
          <div className="hairline-b p-4">
            <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              關聯圖最短路徑（BFS 拓撲距離）
            </h2>
            <p className="mt-0.5 mb-3 text-[11px]" style={{ color: "var(--ink-muted)" }}>
              即時於全市場 {snapshot.graph_meta.active_nodes} 檔多維關聯網路中搜尋兩檔標的的最短連結路徑。
            </p>
            <div className="divide-y text-xs" style={{ borderColor: "var(--border-line)" }}>
              {pairPaths.map(({ a, b, path }) => (
                <div
                  key={`${a.id}-${b.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  style={{ borderColor: "var(--border-line)" }}
                >
                  {path ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                        {path.map((pid, idx) => (
                          <React.Fragment key={`${pid}-${idx}`}>
                            {idx > 0 && <span style={{ color: "var(--ink-muted)" }}>→</span>}
                            <Link
                              href={`/graph/?stock=${pid}`}
                              className="font-medium hover:underline"
                              style={{ color: "var(--ink-primary)" }}
                            >
                              <span className="font-semibold">{pid}</span>{" "}
                              <span className="font-sans" style={{ color: "var(--ink-secondary)" }}>
                                {stockMap.get(pid)?.name}
                              </span>
                            </Link>
                          </React.Fragment>
                        ))}
                      </div>
                      <span
                        className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
                        style={{ color: "var(--accent-ink)" }}
                      >
                        {path.length - 1} 跳
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-xs" style={{ color: "var(--ink-secondary)" }}>
                        {a.id} {a.name} ↔ {b.id} {b.name}
                      </span>
                      <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        5 跳內無直接路徑
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 共同關聯鄰居 */}
          <div className="p-4">
            <h3 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              共同關聯鄰居（同時出現在 2 檔以上之 1 階鄰居）
            </h3>
            {commonNeighbors.length > 0 ? (
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
                {commonNeighbors.map((cn) => {
                  const st = stockMap.get(cn.id);
                  if (!st) return null;
                  return (
                    <Link
                      key={cn.id}
                      href={`/stock/?id=${st.id}`}
                      className="hairline-b flex items-center justify-between py-1.5 hover:underline"
                    >
                      <span className="truncate">
                        <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {st.id}
                        </span>{" "}
                        <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px]" style={{ color: "var(--accent)" }}>
                        {cn.count} 共同
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs" style={{ color: "var(--ink-muted)" }}>
                目前選取之標的於 1 階關聯圖中無共同鄰居，可改選同業或上下游標的觀察交集。
              </p>
            )}
          </div>
        </section>
      </div>

      {/* 下半：核心指標並排對照表（位於首屏以下，套用 content-visibility: auto） */}
      <section className="deferred-section panel overflow-hidden">
        <div className="hairline-b flex items-center justify-between px-4 py-2.5 text-xs">
          <h2 className="font-bold" style={{ color: "var(--ink-primary)" }}>
            核心指標並排對照表
          </h2>
          <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
            標記「衍生」為平台計算指標，其餘為官方盤後公開原始數據
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr
                className="hairline-b text-[11px]"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--ink-secondary)",
                }}
              >
                <th className="w-44 px-4 py-2.5 font-medium">指標項目</th>
                {selectedStocks.map((s) => (
                  <th key={s.id} className="px-4 py-2.5 text-right font-mono font-semibold">
                    <Link href={`/stock/?id=${s.id}`} className="hover:underline" style={{ color: "var(--ink-primary)" }}>
                      {s.id} {s.name}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {(
                [
                  ["產業別", (s) => s.industry, false],
                  ["盤後收盤價", (s) => fmtNum(s.close), false],
                  ["當日變動", (s) => fmtSigned(s.ret_1d, 2, "%"), false],
                  ["成交金額 (百萬)", (s) => fmtNum(s.trade_value_m, 1), false],
                  ["本益比 PE", (s) => fmtNum(s.pe, 2), false],
                  ["股價淨值比 PB", (s) => fmtNum(s.pb, 2), false],
                  ["現金殖利率", (s) => fmtNum(s.div_yield, 2, "%"), false],
                  ["月營收 YoY", (s) => fmtSigned(s.rev_yoy, 1, "%"), false],
                  ["毛利率", (s) => fmtNum(s.gross_margin, 1, "%"), false],
                  ["營業利益率", (s) => fmtNum(s.op_margin, 1, "%"), false],
                  ["單季 ROE", (s) => fmtNum(s.roe, 1, "%"), false],
                  ["資產負債比", (s) => fmtNum(s.debt_ratio, 1, "%"), false],
                  ["400張大戶持股比", (s) => fmtNum(s.whale_400_pct, 1, "%"), false],
                  ["網路核心位階 (衍生)", (s) => (s.gnn ? `${s.gnn.pagerank_pr.toFixed(0)}%` : "—"), true],
                  ["跨產業橋接度 (衍生)", (s) => (s.gnn ? `${(s.gnn.bridge_ratio * 100).toFixed(0)}%` : "—"), true],
                ] as [string, (s: StockRecord) => string, boolean][]
              ).map(([label, fn]) => (
                <tr
                  key={label}
                  style={{ borderColor: "var(--border-line)" }}
                  className="hover:bg-[var(--bg-subtle)]"
                >
                  <td className="px-4 py-2 font-medium" style={{ color: "var(--ink-secondary)" }}>
                    {label}
                  </td>
                  {selectedStocks.map((s) => (
                    <td
                      key={s.id}
                      className="px-4 py-2 text-right font-mono"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {fn(s)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
