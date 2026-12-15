"use client";

export type EventCategory = "sector" | "chips" | "mops" | "news";

export interface EventStockRef {
  id: string;
  name: string;
  close: number | null;
  ret_1d: number | null;
}

export interface MarketEventItem {
  id: string;
  published_at: string;
  date: string;
  time: string;
  category: EventCategory;
  importance: "high" | "normal";
  title: string;
  detail: string | null;
  source_name: string;
  source_url: string | null;
  stocks: EventStockRef[];
}

export interface EventsTimelinePayload {
  generated_at_taipei: string;
  data_date: string;
  counts: {
    all: number;
    sector: number;
    chips: number;
    mops: number;
    news: number;
  };
  events: MarketEventItem[];
}

export interface StockNewsItem {
  id: string;
  published_at: string;
  date: string;
  time: string;
  kind: "mops" | "news";
  source_name: string;
  title: string;
  detail: string | null;
  source_url: string | null;
  importance: "high" | "normal";
}

export interface StockNewsIndexPayload {
  generated_at_taipei: string;
  data_date: string;
  recent_mops_ids: string[];
  by_stock: Record<string, StockNewsItem[]>;
}

let timelineCache: EventsTimelinePayload | null = null;
let timelinePromise: Promise<EventsTimelinePayload | null> | null = null;

let stockIndexCache: StockNewsIndexPayload | null = null;
let stockIndexPromise: Promise<StockNewsIndexPayload | null> | null = null;

export function fetchEventsTimeline(): Promise<EventsTimelinePayload | null> {
  if (timelineCache) return Promise.resolve(timelineCache);
  if (timelinePromise) return timelinePromise;
  timelinePromise = fetch("/data/events_timeline.json")
    .then((r) => (r.ok ? (r.json() as Promise<EventsTimelinePayload>) : null))
    .then((data) => {
      if (data) timelineCache = data;
      return data;
    })
    .catch(() => null);
  return timelinePromise;
}

export function fetchStockNewsIndex(): Promise<StockNewsIndexPayload | null> {
  if (stockIndexCache) return Promise.resolve(stockIndexCache);
  if (stockIndexPromise) return stockIndexPromise;
  stockIndexPromise = fetch("/data/stock_news_index.json")
    .then((r) => (r.ok ? (r.json() as Promise<StockNewsIndexPayload>) : null))
    .then((data) => {
      if (data) stockIndexCache = data;
      return data;
    })
    .catch(() => null);
  return stockIndexPromise;
}
