import fs from "node:fs";
import path from "node:path";
import type { MetadataRoute } from "next";
import { SITE_INFO } from "@/config/siteCopy";

export const dynamic = "force-static";

interface SnapshotMeta {
  ids: string[];
  dataDate: Date;
}

function loadDatasetMeta(relPath: string, key: "stocks" | "etfs"): SnapshotMeta {
  try {
    const fp = path.join(process.cwd(), "public", "data", relPath);
    const parsed = JSON.parse(fs.readFileSync(fp, "utf-8")) as {
      data_date?: string;
      stocks?: Array<{ id: string }>;
      etfs?: Array<{ id: string }>;
    };
    const arr = parsed[key];
    const ids = Array.isArray(arr) ? arr.map((x) => x.id).filter(Boolean) : [];
    const parsedDate = parsed.data_date ? new Date(`${parsed.data_date}T18:15:00+08:00`) : new Date();
    const dataDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    return { ids, dataDate };
  } catch {
    return { ids: [], dataDate: new Date() };
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const stockMeta = loadDatasetMeta("market_snapshot.json", "stocks");
  const etfMeta = loadDatasetMeta("etf_data.json", "etfs");
  const latestDate =
    stockMeta.dataDate.getTime() >= etfMeta.dataDate.getTime()
      ? stockMeta.dataDate
      : etfMeta.dataDate;

  const coreRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_INFO.url}/`, lastModified: latestDate, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_INFO.url}/market/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.95 },
    { url: `${SITE_INFO.url}/events/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_INFO.url}/flow/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_INFO.url}/etf/`, lastModified: etfMeta.dataDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_INFO.url}/graph/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_INFO.url}/screener/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE_INFO.url}/research/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.75 },
    { url: `${SITE_INFO.url}/watchlist/`, lastModified: stockMeta.dataDate, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_INFO.url}/guide/`, lastModified: latestDate, changeFrequency: "weekly", priority: 0.75 },
    { url: `${SITE_INFO.url}/about/`, lastModified: latestDate, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_INFO.url}/privacy/`, lastModified: latestDate, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_INFO.url}/disclaimer/`, lastModified: latestDate, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_INFO.url}/legal/`, lastModified: latestDate, changeFrequency: "monthly", priority: 0.4 },
  ];

  const etfRoutes: MetadataRoute.Sitemap = etfMeta.ids.map((id) => ({
    url: `${SITE_INFO.url}/etf/${id}/`,
    lastModified: etfMeta.dataDate,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const stockRoutes: MetadataRoute.Sitemap = stockMeta.ids.map((id) => ({
    url: `${SITE_INFO.url}/stock/${id}/`,
    lastModified: stockMeta.dataDate,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  return [...coreRoutes, ...etfRoutes, ...stockRoutes];
}
