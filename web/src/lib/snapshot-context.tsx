"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MarketSnapshot, StockRecord } from "./types";

const WATCHLIST_KEY = "twquant_gnn_watchlist_v1";
const HOLDINGS_KEY = "prismtw_holdings_v1";
const GROUPS_KEY = "prismtw_watch_groups_v1";

export interface HoldingItem {
  id: string;
  stockId: string;
  shares: number;
  cost: number;
}

export interface CustomGroup {
  name: string;
  ids: string[];
}

interface SnapshotContextValue {
  snapshot: MarketSnapshot | null;
  stockMap: Map<string, StockRecord>;
  loading: boolean;
  error: string | null;
  watchlist: string[];
  watchGroups: CustomGroup[];
  holdings: HoldingItem[];
  toggleWatchlist: (stockId: string) => void;
  isWatched: (stockId: string) => boolean;
  setWatchGroups: (next: CustomGroup[]) => void;
  setHoldings: (next: HoldingItem[]) => void;
}

const SnapshotContext = createContext<SnapshotContextValue>({
  snapshot: null,
  stockMap: new Map(),
  loading: true,
  error: null,
  watchlist: [],
  watchGroups: [],
  holdings: [],
  toggleWatchlist: () => {},
  isWatched: () => false,
  setWatchGroups: () => {},
  setHoldings: () => {},
});

function sanitizeWatchlist(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && /^[0-9A-Z]{4,6}$/.test(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out.slice(0, 200);
}

function sanitizeGroups(raw: unknown): CustomGroup[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (g): g is CustomGroup =>
        Boolean(g) &&
        typeof g === "object" &&
        typeof (g as CustomGroup).name === "string" &&
        (g as CustomGroup).name.trim().length > 0 &&
        Array.isArray((g as CustomGroup).ids),
    )
    .map((g) => ({
      name: g.name.trim().slice(0, 32),
      ids: sanitizeWatchlist(g.ids),
    }))
    .slice(0, 30);
}

function sanitizeHoldings(raw: unknown): HoldingItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (h): h is HoldingItem =>
        Boolean(h) &&
        typeof h === "object" &&
        typeof (h as HoldingItem).id === "string" &&
        typeof (h as HoldingItem).stockId === "string" &&
        Number.isFinite((h as HoldingItem).shares) &&
        (h as HoldingItem).shares > 0 &&
        Number.isFinite((h as HoldingItem).cost) &&
        (h as HoldingItem).cost > 0,
    )
    .slice(0, 200);
}

function readLocalState(): {
  watchlist: string[];
  groups: CustomGroup[];
  holdings: HoldingItem[];
} {
  try {
    const wRaw = window.localStorage.getItem(WATCHLIST_KEY);
    const gRaw = window.localStorage.getItem(GROUPS_KEY);
    const hRaw = window.localStorage.getItem(HOLDINGS_KEY);
    return {
      watchlist: wRaw ? sanitizeWatchlist(JSON.parse(wRaw)) : [],
      groups: gRaw ? sanitizeGroups(JSON.parse(gRaw)) : [],
      holdings: hRaw ? sanitizeHoldings(JSON.parse(hRaw)) : [],
    };
  } catch {
    return { watchlist: [], groups: [], holdings: [] };
  }
}

function writeLocalState(watchlist: string[], groups: CustomGroup[], holdings: HoldingItem[]) {
  try {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    window.localStorage.setItem(GROUPS_KEY, JSON.stringify(groups));
    window.localStorage.setItem(HOLDINGS_KEY, JSON.stringify(holdings));
  } catch {
    // ignore storage errors
  }
}

export function SnapshotProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchGroups, setWatchGroupsState] = useState<CustomGroup[]>([]);
  const [holdings, setHoldingsState] = useState<HoldingItem[]>([]);

  const stateRef = useRef<{
    watchlist: string[];
    groups: CustomGroup[];
    holdings: HoldingItem[];
  }>({ watchlist: [], groups: [], holdings: [] });

  useEffect(() => {
    const local = readLocalState();
    stateRef.current = local;
    setWatchlist(local.watchlist);
    setWatchGroupsState(local.groups);
    setHoldingsState(local.holdings);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/data/market_snapshot.json")
      .then((res) => {
        if (!res.ok) throw new Error(`無法載入盤後快照 (${res.status})`);
        return res.json() as Promise<MarketSnapshot>;
      })
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "資料載入失敗");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stockMap = useMemo(() => {
    const m = new Map<string, StockRecord>();
    if (snapshot) {
      for (const s of snapshot.stocks) {
        m.set(s.id, s);
      }
    }
    return m;
  }, [snapshot]);

  const toggleWatchlist = useCallback((stockId: string) => {
    const prev = stateRef.current.watchlist;
    const nextWatch = prev.includes(stockId)
      ? prev.filter((id) => id !== stockId)
      : [stockId, ...prev].slice(0, 200);
    stateRef.current = { ...stateRef.current, watchlist: nextWatch };
    setWatchlist(nextWatch);
    writeLocalState(nextWatch, stateRef.current.groups, stateRef.current.holdings);
  }, []);

  const setWatchGroups = useCallback((nextGroups: CustomGroup[]) => {
    const clean = sanitizeGroups(nextGroups);
    stateRef.current = { ...stateRef.current, groups: clean };
    setWatchGroupsState(clean);
    writeLocalState(stateRef.current.watchlist, clean, stateRef.current.holdings);
  }, []);

  const setHoldings = useCallback((nextHoldings: HoldingItem[]) => {
    const clean = sanitizeHoldings(nextHoldings);
    stateRef.current = { ...stateRef.current, holdings: clean };
    setHoldingsState(clean);
    writeLocalState(stateRef.current.watchlist, stateRef.current.groups, clean);
  }, []);

  const isWatched = useCallback((stockId: string) => watchlist.includes(stockId), [watchlist]);

  return (
    <SnapshotContext.Provider
      value={{
        snapshot,
        stockMap,
        loading,
        error,
        watchlist,
        watchGroups,
        holdings,
        toggleWatchlist,
        isWatched,
        setWatchGroups,
        setHoldings,
      }}
    >
      {children}
    </SnapshotContext.Provider>
  );
}

export function useSnapshot() {
  return useContext(SnapshotContext);
}

export function fmtNum(val: number | null | undefined, digits = 2, suffix = ""): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val.toFixed(digits)}${suffix}`;
}

export function fmtSigned(val: number | null | undefined, digits = 2, suffix = ""): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(digits)}${suffix}`;
}
