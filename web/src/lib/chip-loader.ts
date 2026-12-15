import type { FlowData, StockChipDetail } from "@/lib/types";

const CHIP_SHARD_CACHE = new Map<string, Promise<Record<string, StockChipDetail> | null>>();
let flowPromise: Promise<FlowData | null> | null = null;

export function fetchChipShard(prefix2: string): Promise<Record<string, StockChipDetail> | null> {
  const key = prefix2 || "00";
  const existing = CHIP_SHARD_CACHE.get(key);
  if (existing) return existing;
  const p = fetch(`/data/chips/${key}.json`, { cache: "force-cache" })
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, StockChipDetail>>) : null))
    .catch(() => null);
  CHIP_SHARD_CACHE.set(key, p);
  return p;
}

export function fetchStockChipDetail(stockId: string): Promise<StockChipDetail | null> {
  const prefix = stockId.slice(0, 2) || "00";
  return fetchChipShard(prefix).then((shard) => shard?.[stockId] ?? null);
}

export function fetchFlowData(): Promise<FlowData | null> {
  if (flowPromise) return flowPromise;
  flowPromise = fetch("/data/flow_data.json", { cache: "no-cache" })
    .then((res) => (res.ok ? (res.json() as Promise<FlowData>) : null))
    .catch(() => null);
  return flowPromise;
}
