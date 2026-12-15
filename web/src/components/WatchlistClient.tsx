"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, CheckCircle2, Clock, FolderPlus, Plus, Trash2, AlertCircle } from "lucide-react";
import { SlidingTabs } from "@/components/SlidingTabs";
import { WATCHLIST_COPY } from "@/config/siteCopy";
import { fmtNum, fmtSigned, useSnapshot, type CustomGroup, type HoldingItem } from "@/lib/snapshot-context";
import type { StockRecord } from "@/lib/types";

type TabMode = "watchlist" | "portfolio" | "recent";

const RECENT_KEY = "prismtw_recent_stocks_v1";

function signedColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return "var(--ink-muted)";
  return v > 0 ? "var(--pos-ink)" : "var(--neg-ink)";
}

function fmtSignedLots(v: number): string {
  const s = v > 0 ? "+" : "";
  return `${s}${Math.round(v).toLocaleString("en-US")}`;
}

export function WatchlistClient() {
  const {
    snapshot,
    stockMap,
    watchlist,
    watchGroups: groups,
    holdings,
    toggleWatchlist,
    setWatchGroups: persistGroups,
    setHoldings: persistHoldings,
    loading,
  } = useSnapshot();
  const [tab, setTab] = useState<TabMode>("watchlist");

  // 自選分組
  const [activeGroup, setActiveGroup] = useState<string>("全部自選");
  const [newGroupName, setNewGroupName] = useState("");
  const [addWatchInput, setAddWatchInput] = useState("");

  // 手動盤後庫存表單
  const [formStock, setFormStock] = useState("");
  const [formLots, setFormLots] = useState("1");
  const [formCost, setFormCost] = useState("");
  const [formErr, setFormErr] = useState("");

  // 最近瀏覽
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const rRaw = localStorage.getItem(RECENT_KEY);
      if (rRaw) setRecentIds(JSON.parse(rRaw));
    } catch {
      // ignore
    }
  }, []);

  const handleAddGroup = () => {
    const name = newGroupName.trim();
    if (!name || name === "全部自選" || groups.some((g: CustomGroup) => g.name === name)) return;
    persistGroups([...groups, { name, ids: [] }]);
    setActiveGroup(name);
    setNewGroupName("");
  };

  const handleQuickAddWatch = () => {
    const q = addWatchInput.trim().toUpperCase();
    if (!q || !snapshot) return;
    const found =
      stockMap.get(q) ??
      snapshot.stocks.find((s) => s.id === q || s.name.includes(q));
    if (!found) return;
    if (!watchlist.includes(found.id)) {
      toggleWatchlist(found.id);
    }
    if (activeGroup !== "全部自選") {
      persistGroups(
        groups.map((g) =>
          g.name === activeGroup && !g.ids.includes(found.id)
            ? { ...g, ids: [...g.ids, found.id] }
            : g,
        ),
      );
    }
    setAddWatchInput("");
  };

  const handleRemoveFromView = (id: string) => {
    if (activeGroup === "全部自選") {
      toggleWatchlist(id);
    } else {
      persistGroups(
        groups.map((g) =>
          g.name === activeGroup ? { ...g, ids: g.ids.filter((x) => x !== id) } : g,
        ),
      );
    }
  };

  const handleAddHolding = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");
    const code = formStock.trim().toUpperCase();
    const st = stockMap.get(code) ?? snapshot?.stocks.find((s) => s.name === code);
    if (!st) {
      setFormErr("找不到此上市櫃普通股代號或名稱");
      return;
    }
    const lots = parseFloat(formLots);
    const cost = parseFloat(formCost);
    if (!Number.isFinite(lots) || lots <= 0) {
      setFormErr("請輸入大於 0 的張數");
      return;
    }
    if (!Number.isFinite(cost) || cost <= 0) {
      setFormErr("請輸入大於 0 的平均成本價");
      return;
    }
    const next: HoldingItem[] = [
      ...holdings,
      {
        id: `${st.id}-${Date.now()}`,
        stockId: st.id,
        shares: Math.round(lots * 1000),
        cost,
      },
    ];
    persistHoldings(next);
    setFormStock("");
    setFormLots("1");
    setFormCost("");
  };

  const displayedWatchIds = useMemo(() => {
    if (activeGroup === "全部自選") return watchlist;
    return groups.find((g) => g.name === activeGroup)?.ids ?? [];
  }, [activeGroup, watchlist, groups]);

  const displayedWatchStocks: StockRecord[] = useMemo(
    () =>
      displayedWatchIds
        .map((id) => stockMap.get(id))
        .filter((s): s is StockRecord => Boolean(s)),
    [displayedWatchIds, stockMap],
  );

  const recentStocks: StockRecord[] = useMemo(
    () =>
      recentIds
        .map((id) => stockMap.get(id))
        .filter((s): s is StockRecord => Boolean(s)),
    [recentIds, stockMap],
  );

  // 盤後庫存試算
  const portfolioCalc = useMemo(() => {
    let totalCost = 0;
    let totalValue = 0;
    const indMap = new Map<string, number>();
    const rows = holdings.map((h) => {
      const st = stockMap.get(h.stockId);
      const close = st?.close ?? h.cost;
      const costVal = h.shares * h.cost;
      const mktVal = h.shares * close;
      const pnl = mktVal - costVal;
      const pnlPct = costVal > 0 ? (pnl / costVal) * 100 : 0;
      totalCost += costVal;
      totalValue += mktVal;
      const ind = st?.industry ?? "其他";
      indMap.set(ind, (indMap.get(ind) ?? 0) + mktVal);
      return { item: h, stock: st, close, costVal, mktVal, pnl, pnlPct };
    });
    const totalPnl = totalValue - totalCost;
    const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;
    const allocation = [...indMap.entries()]
      .map(([industry, val]) => ({
        industry,
        val,
        pct: totalValue > 0 ? (val / totalValue) * 100 : 0,
      }))
      .sort((a, b) => b.val - a.val);

    return { rows, totalCost, totalValue, totalPnl, totalPnlPct, allocation };
  }, [holdings, stockMap]);

  if (loading || !snapshot) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 sm:px-6">
        <div className="h-24 animate-pulse rounded-[4px]" style={{ backgroundColor: "var(--bg-subtle)" }} />
        <div className="h-72 animate-pulse rounded-[4px]" style={{ backgroundColor: "var(--bg-subtle)" }} />
      </div>
    );
  }

  const PIE_COLORS = ["#1E3A8A", "#2563EB", "#0D9488", "#D97706", "#7C3AED", "#64748B"];

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      {/* 頂部標題與分頁 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-base font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
            {WATCHLIST_COPY.pageTitle}
          </h1>
          <div className="flex items-center gap-3 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            <span>本機瀏覽器儲存</span>
            <span className="font-mono">基準日 {snapshot.data_date}</span>
          </div>
        </div>

        <div className="mt-3">
          <SlidingTabs<TabMode>
            items={[
              { id: "watchlist", label: `自選追蹤 (${watchlist.length})` },
              { id: "portfolio", label: `盤後庫存記帳 (${holdings.length})` },
              { id: "recent", label: `最近瀏覽 (${recentStocks.length})` },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
      </section>

      {/* === 分頁 1：無上限自選分組追蹤 === */}
      {tab === "watchlist" && (
        <section className="panel overflow-hidden">
          <div
            className="hairline-b flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          >
            {/* 分組切換 */}
            <div className="flex flex-wrap items-center gap-1.5">
              {["全部自選", ...groups.map((g) => g.name)].map((gName) => {
                const active = activeGroup === gName;
                return (
                  <button
                    key={gName}
                    type="button"
                    onClick={() => setActiveGroup(gName)}
                    className="cursor-pointer rounded-[4px] px-2.5 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: active ? "var(--ink-primary)" : "var(--bg-panel)",
                      color: active ? "var(--bg-panel)" : "var(--ink-secondary)",
                      border: `1px solid ${active ? "var(--ink-primary)" : "var(--border-line)"}`,
                    }}
                  >
                    {gName}
                  </button>
                );
              })}

              <div className="ml-1 inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddGroup()}
                  placeholder="新增分組..."
                  className="h-7 w-24 rounded-[3px] px-2 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-panel)",
                    border: "1px solid var(--border-line)",
                    color: "var(--ink-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddGroup}
                  aria-label="建立自選分組"
                  className="inline-flex h-7 cursor-pointer items-center rounded-[3px] px-2 text-xs"
                  style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 快速加入自選 */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={addWatchInput}
                onChange={(e) => setAddWatchInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleQuickAddWatch()}
                placeholder="輸入代號或股名加入..."
                className="h-8 w-44 rounded-[4px] px-2.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-panel)",
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-primary)",
                }}
              />
              <button
                type="button"
                onClick={handleQuickAddWatch}
                className="btn-tactile inline-flex h-8 cursor-pointer items-center gap-1 rounded-[4px] px-3 text-xs font-semibold"
                style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>加入</span>
              </button>
            </div>
          </div>

          {displayedWatchStocks.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
              <Bookmark className="mx-auto mb-2 h-5 w-5 opacity-40" />
              目前清單尚無標的。可在右上角直接輸入代號加入，或在任一個股頁點擊「加入自選」。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  <tr>
                    <th className="px-4 py-2.5 font-medium">標的</th>
                    <th className="px-2 py-2.5 text-right font-medium">收盤 / 漲跌</th>
                    <th className="px-2 py-2.5 text-right font-medium">三大法人</th>
                    <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">外資連買賣</th>
                    <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell">籌碼異動</th>
                    <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell">400張大戶</th>
                    <th className="px-4 py-2.5 text-right font-medium">移除</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                  {displayedWatchStocks.map((st) => (
                    <tr key={st.id} className="living-row h-11" style={{ borderColor: "var(--border-line)" }}>
                      <td className="px-4">
                        <Link href={`/stock/${st.id}/`} className="font-medium hover:underline">
                          <span className="font-mono font-bold" style={{ color: "var(--ink-primary)" }}>
                            {st.id}
                          </span>{" "}
                          <span style={{ color: "var(--ink-secondary)" }}>{st.name}</span>
                        </Link>
                      </td>
                      <td className="num-cell px-2 font-mono">
                        <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {fmtNum(st.close)}
                        </span>{" "}
                        <span className="text-[11px]" style={{ color: signedColor(st.ret_1d) }}>
                          {fmtSigned(st.ret_1d, 2, "%")}
                        </span>
                      </td>
                      <td
                        className="num-cell px-2 font-mono font-semibold"
                        style={{ color: signedColor(st.chips?.tot_k) }}
                      >
                        {st.chips ? `${fmtSignedLots(st.chips.tot_k)} 張` : "—"}
                      </td>
                      <td
                        className="num-cell hidden px-2 font-mono sm:table-cell"
                        style={{ color: signedColor(st.chips?.f_streak) }}
                      >
                        {!st.chips || st.chips.f_streak === 0
                          ? "—"
                          : st.chips.f_streak > 0
                          ? `連買 ${st.chips.f_streak} 日`
                          : `連賣 ${Math.abs(st.chips.f_streak)} 日`}
                      </td>
                      <td className="hidden px-2 text-right text-[11px] font-semibold md:table-cell">
                        {st.chips?.flip === "turn_buy" ? (
                          <span style={{ color: "var(--pos-ink)" }}>法人由賣轉買</span>
                        ) : st.chips?.flip === "turn_sell" ? (
                          <span style={{ color: "var(--neg-ink)" }}>法人由買轉賣</span>
                        ) : (
                          <span style={{ color: "var(--ink-faint)" }}>—</span>
                        )}
                      </td>
                      <td className="num-cell hidden px-2 font-mono md:table-cell" style={{ color: "var(--ink-secondary)" }}>
                        {fmtNum(st.whale_400_pct, 1, "%")}
                      </td>
                      <td className="px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveFromView(st.id)}
                          aria-label={`從清單移除 ${st.id}`}
                          className="cursor-pointer p-1 hover:text-[var(--neg-ink)]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* === 分頁 2：盤後手動庫存記帳 + 資產配置圖 + 客觀財務檢核表 === */}
      {tab === "portfolio" && (
        <div className="space-y-4">
          {/* 盤後總損益摘要四格 */}
          <div
            className="grid grid-cols-2 gap-px sm:grid-cols-4"
            style={{ backgroundColor: "var(--border-line)", border: "1px solid var(--border-line)" }}
          >
            {[
              { label: "盤後總市值", val: `${Math.round(portfolioCalc.totalValue).toLocaleString("en-US")} 元`, col: "var(--ink-primary)" },
              { label: "投入總成本", val: `${Math.round(portfolioCalc.totalCost).toLocaleString("en-US")} 元`, col: "var(--ink-secondary)" },
              {
                label: "未實現盤後損益",
                val: `${portfolioCalc.totalPnl > 0 ? "+" : ""}${Math.round(portfolioCalc.totalPnl).toLocaleString("en-US")} 元`,
                col: signedColor(portfolioCalc.totalPnl),
              },
              {
                label: "合計報酬率",
                val: fmtSigned(portfolioCalc.totalPnlPct, 2, "%"),
                col: signedColor(portfolioCalc.totalPnlPct),
              },
            ].map((k) => (
              <div key={k.label} className="p-3.5" style={{ backgroundColor: "var(--bg-panel)" }}>
                <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>{k.label}</div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums" style={{ color: k.col }}>
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* 左 8 欄：新增庫存表單 + 持股損益與財務檢核表 */}
            <div className="min-w-0 space-y-4 lg:col-span-8">
              <form onSubmit={handleAddHolding} className="panel p-4">
                <div className="mb-2.5 text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                  手動新增持股紀錄（自動雲端同步至帳號）
                </div>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    type="text"
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    placeholder="代號或名稱，如 2330"
                    className="h-9 rounded-[4px] px-2.5 text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)", color: "var(--ink-primary)" }}
                  />
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={formLots}
                    onChange={(e) => setFormLots(e.target.value)}
                    placeholder="持有張數，如 1"
                    className="h-9 rounded-[4px] px-2.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)", color: "var(--ink-primary)" }}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formCost}
                    onChange={(e) => setFormCost(e.target.value)}
                    placeholder="平均成本價（元）"
                    className="h-9 rounded-[4px] px-2.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)", color: "var(--ink-primary)" }}
                  />
                  <button
                    type="submit"
                    className="btn-tactile h-9 cursor-pointer rounded-[4px] text-xs font-semibold"
                    style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
                  >
                    新增至庫存
                  </button>
                </div>
                {formErr && (
                  <p className="mt-2 text-[11px]" style={{ color: "var(--neg-ink)" }}>
                    {formErr}
                  </p>
                )}
              </form>

              <section className="panel overflow-hidden">
                <div className="hairline-b px-4 py-2.5 text-xs font-bold" style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-primary)" }}>
                  {WATCHLIST_COPY.holdingsTableTitle}
                </div>
                {portfolioCalc.rows.length === 0 ? (
                  <div className="p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
                    {WATCHLIST_COPY.holdingsEmpty}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="hairline-b text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        <tr>
                          <th className="px-3.5 py-2 font-medium">標的</th>
                          <th className="px-2 py-2 text-right font-medium">張數 / 成本</th>
                          <th className="px-2 py-2 text-right font-medium">盤後收盤</th>
                          <th className="px-2 py-2 text-right font-medium">未實現損益</th>
                          <th className="hidden px-2 py-2 font-medium md:table-cell">{WATCHLIST_COPY.holdingsCheckCol}</th>
                          <th className="px-3.5 py-2 text-right font-medium">刪除</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: "var(--border-line)" }}>
                        {portfolioCalc.rows.map(({ item, stock, close, pnl, pnlPct }) => {
                          const roePos = stock?.roe !== null && stock?.roe !== undefined && stock.roe > 0;
                          const debtOk = stock?.debt_ratio !== null && stock?.debt_ratio !== undefined && stock.debt_ratio < 60;
                          const revPos = stock?.rev_yoy !== null && stock?.rev_yoy !== undefined && stock.rev_yoy > 0;
                          return (
                            <tr key={item.id} className="h-12" style={{ borderColor: "var(--border-line)" }}>
                              <td className="px-3.5">
                                <Link href={`/stock/${item.stockId}/`} className="font-medium hover:underline">
                                  <span className="font-mono font-bold">{item.stockId}</span>{" "}
                                  <span style={{ color: "var(--ink-secondary)" }}>{stock?.name ?? ""}</span>
                                </Link>
                              </td>
                              <td className="num-cell px-2 font-mono">
                                <div>{(item.shares / 1000).toFixed(2)} 張</div>
                                <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
                                  均 {item.cost.toFixed(2)}
                                </div>
                              </td>
                              <td className="num-cell px-2 font-mono font-semibold">{fmtNum(close)}</td>
                              <td className="num-cell px-2 font-mono font-semibold" style={{ color: signedColor(pnl) }}>
                                <div>{pnl > 0 ? "+" : ""}{Math.round(pnl).toLocaleString("en-US")}</div>
                                <div className="text-[10px]">{fmtSigned(pnlPct, 2, "%")}</div>
                              </td>
                              <td className="hidden px-2 text-[11px] md:table-cell">
                                <div className="flex flex-wrap gap-2">
                                  <span className="inline-flex items-center gap-0.5" style={{ color: roePos ? "var(--ink-primary)" : "var(--ink-muted)" }}>
                                    {roePos ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                                    ROE {fmtNum(stock?.roe, 1, "%")}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5" style={{ color: debtOk ? "var(--ink-primary)" : "var(--ink-muted)" }}>
                                    負債比 {fmtNum(stock?.debt_ratio, 1, "%")}
                                  </span>
                                  <span style={{ color: signedColor(stock?.rev_yoy) }}>
                                    營收YoY {revPos ? "+" : ""}{fmtNum(stock?.rev_yoy, 1, "%")}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => persistHoldings(holdings.filter((x) => x.id !== item.id))}
                                  aria-label={`刪除 ${item.stockId} 庫存`}
                                  className="cursor-pointer p-1 hover:text-[var(--neg-ink)]"
                                  style={{ color: "var(--ink-muted)" }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            {/* 右 4 欄：產業配置圓環圖 */}
            <aside className="panel min-w-0 p-4 lg:col-span-4">
              <div className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                持股產業配置分布
              </div>
              {portfolioCalc.allocation.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
                  新增持股後自動繪製產業占比圖
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <svg viewBox="0 0 180 180" className="mx-auto h-40 w-40">
                    {(() => {
                      const r = 64;
                      const circ = 2 * Math.PI * r;
                      let offset = 0;
                      return portfolioCalc.allocation.map((a, idx) => {
                        const dash = (a.pct / 100) * circ;
                        const el = (
                          <circle
                            key={a.industry}
                            cx="90"
                            cy="90"
                            r={r}
                            fill="none"
                            stroke={PIE_COLORS[idx % PIE_COLORS.length]}
                            strokeWidth="22"
                            strokeDasharray={`${dash} ${circ - dash}`}
                            strokeDashoffset={-offset}
                            transform="rotate(-90 90 90)"
                          />
                        );
                        offset += dash;
                        return el;
                      });
                    })()}
                    <text x="90" y="88" textAnchor="middle" fontSize="11" fill="var(--ink-muted)">
                      產業數
                    </text>
                    <text x="90" y="106" textAnchor="middle" fontSize="16" fontFamily="monospace" fontWeight="700" fill="var(--ink-primary)">
                      {portfolioCalc.allocation.length}
                    </text>
                  </svg>

                  <div className="space-y-2 text-xs">
                    {portfolioCalc.allocation.map((a, idx) => (
                      <div key={a.industry} className="flex items-center justify-between font-mono tabular-nums">
                        <span className="flex items-center gap-2 font-sans" style={{ color: "var(--ink-secondary)" }}>
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-[2px]"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          {a.industry}
                        </span>
                        <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                          {a.pct.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* === 分頁 3：最近瀏覽紀錄 === */}
      {tab === "recent" && (
        <section className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              <Clock className="h-3.5 w-3.5" />
              <span>最近瀏覽過的個股</span>
            </div>
            {recentIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecentIds([]);
                  localStorage.removeItem(RECENT_KEY);
                }}
                className="cursor-pointer text-[11px] underline"
                style={{ color: "var(--ink-muted)" }}
              >
                清除紀錄
              </button>
            )}
          </div>
          {recentStocks.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
              尚未瀏覽個股頁，點擊任一檔股票即可自動記錄於此。
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {recentStocks.map((st) => (
                <Link
                  key={st.id}
                  href={`/stock/${st.id}/`}
                  className="living-row flex items-center justify-between rounded-[4px] p-3 text-xs"
                  style={{ border: "1px solid var(--border-line)", backgroundColor: "var(--bg-canvas)" }}
                >
                  <div>
                    <div className="font-mono font-bold" style={{ color: "var(--ink-primary)" }}>
                      {st.id} <span className="font-sans font-medium">{st.name}</span>
                    </div>
                    <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
                      {st.industry}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold">{fmtNum(st.close)}</div>
                    <div className="text-[10px]" style={{ color: signedColor(st.ret_1d) }}>
                      {fmtSigned(st.ret_1d, 2, "%")}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
