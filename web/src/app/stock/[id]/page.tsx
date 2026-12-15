import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { StockDetailClient } from "./StockDetailClient";
import { SITE_INFO, STOCK_DETAIL_COPY } from "@/config/siteCopy";
import type { MarketSnapshot, StockRecord } from "@/lib/types";

let cachedSnapshot: MarketSnapshot | null = null;

function readStaticSnapshot(): MarketSnapshot | null {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    const fp = path.join(process.cwd(), "public", "data", "market_snapshot.json");
    const raw = fs.readFileSync(fp, "utf-8");
    cachedSnapshot = JSON.parse(raw) as MarketSnapshot;
    return cachedSnapshot;
  } catch {
    return null;
  }
}

export function generateStaticParams(): { id: string }[] {
  const snap = readStaticSnapshot();
  if (!snap?.stocks?.length) return [{ id: "2330" }];
  return snap.stocks.map((s) => ({ id: s.id }));
}

function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function buildStockSeoSummary(st: StockRecord, dataDate: string): string {
  const marketLabel = st.market === "TPEx" ? "上櫃" : "上市";
  const parts: string[] = [
    `${st.name}（${st.id}）屬臺灣${marketLabel}「${st.industry}」普通股。`,
  ];
  if (st.close !== null && st.close !== undefined) {
    parts.push(
      `截至 ${dataDate} 收盤價 ${st.close.toFixed(2)} 元（單日漲跌 ${fmtPct(st.ret_1d)}），成交金額 ${(st.trade_value_m ?? 0).toFixed(1)} 百萬元。`,
    );
  }
  const metrics: string[] = [];
  if (st.pe !== null && st.pe !== undefined) metrics.push(`本益比 ${st.pe.toFixed(1)} 倍`);
  if (st.div_yield !== null && st.div_yield !== undefined) metrics.push(`殖利率 ${st.div_yield.toFixed(2)}%`);
  if (st.whale_400_pct !== null && st.whale_400_pct !== undefined) {
    metrics.push(`集保 400 張以上大戶持股 ${st.whale_400_pct.toFixed(1)}%`);
  }
  if (metrics.length > 0) {
    parts.push(`主要財務與籌碼數據包含${metrics.join("、")}。`);
  }
  if (st.chips?.f_streak && Math.abs(st.chips.f_streak) >= 2) {
    const dir = st.chips.f_streak > 0 ? "連續買超" : "連續賣超";
    parts.push(`外資近期${dir} ${Math.abs(st.chips.f_streak)} 個交易日。`);
  }
  return parts.join("");
}

function pickRelatedEtfs(industry: string): Array<{ id: string; name: string }> {
  if (industry.includes("半導體")) {
    return [
      { id: "0050", name: "元大台灣50" },
      { id: "00891", name: "中信關鍵半導體" },
      { id: "00892", name: "富邦台灣半導體" },
      { id: "00927", name: "群益半導體收益" },
    ];
  }
  if (industry.includes("金融")) {
    return [
      { id: "0050", name: "元大台灣50" },
      { id: "0056", name: "元大高股息" },
      { id: "00878", name: "國泰永續高股息" },
      { id: "00919", name: "群益台灣精選高息" },
    ];
  }
  if (industry.includes("電子") || industry.includes("電腦") || industry.includes("通信") || industry.includes("光電")) {
    return [
      { id: "0050", name: "元大台灣50" },
      { id: "0052", name: "富邦科技" },
      { id: "00881", name: "國泰台灣科技龍頭" },
      { id: "00929", name: "復華台灣科技優息" },
    ];
  }
  return [
    { id: "0050", name: "元大台灣50" },
    { id: "0056", name: "元大高股息" },
    { id: "00878", name: "國泰永續高股息" },
    { id: "006208", name: "富邦台50" },
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const snap = readStaticSnapshot();
  const st = snap?.stocks.find((s) => s.id === id);
  if (!st) {
    return {
      title: `${id} 股價、日K線與法人買賣超`,
      alternates: { canonical: `/stock/${id}/` },
    };
  }
  const dataDate = snap?.data_date ?? "";
  const titleText = `${st.name} ${st.id} 股價與籌碼`;
  const shortDesc = `${st.name} ${st.id} 盤後收盤價、三大法人買賣超、日 K 線、近四季本益比、殖利率與集保大戶持股，更新至 ${dataDate} 收盤。`;
  return {
    title: titleText,
    description: shortDesc,
    alternates: { canonical: `/stock/${st.id}/` },
    openGraph: {
      type: "website",
      locale: "zh_TW",
      siteName: SITE_INFO.name,
      title: `${titleText}｜${SITE_INFO.name}`,
      description: shortDesc,
      url: `${SITE_INFO.url}/stock/${st.id}/`,
      images: [
        {
          url: `${SITE_INFO.url}${SITE_INFO.ogImage}`,
          width: 1200,
          height: 630,
          alt: `${st.name} ${st.id} 盤後行情與籌碼`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${titleText}｜${SITE_INFO.name}`,
      description: shortDesc,
      images: [`${SITE_INFO.url}${SITE_INFO.ogImage}`],
    },
  };
}

export default async function StockPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const snap = readStaticSnapshot();
  const st = snap?.stocks.find((s) => s.id === id);

  const peers =
    snap && st
      ? snap.stocks
          .filter((p) => p.id !== st.id && p.industry === st.industry)
          .sort((a, b) => (b.trade_value_m ?? 0) - (a.trade_value_m ?? 0))
          .slice(0, 8)
      : [];
  const relatedEtfs = st ? pickRelatedEtfs(st.industry) : [];
  const summaryText = st && snap ? buildStockSeoSummary(st, snap.data_date) : "";

  const jsonLd =
    st && snap
      ? {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "FinancialProduct",
              name: `${st.name} (${st.id})`,
              identifier: st.id,
              category: st.industry,
              description: summaryText,
              url: `${SITE_INFO.url}/stock/${st.id}/`,
              provider: {
                "@type": "Organization",
                name: SITE_INFO.name,
                url: SITE_INFO.url,
              },
              ...(st.close !== null && st.close !== undefined
                ? {
                    offers: {
                      "@type": "Offer",
                      price: st.close.toFixed(2),
                      priceCurrency: "TWD",
                      priceValidUntil: snap.data_date,
                    },
                  }
                : {}),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
                { "@type": "ListItem", position: 2, name: "市場總覽", item: `${SITE_INFO.url}/market/` },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: `${st.id} ${st.name}`,
                  item: `${SITE_INFO.url}/stock/${st.id}/`,
                },
              ],
            },
          ],
        }
      : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      <StockDetailClient
        stockId={id}
        initialStockMeta={
          st && snap
            ? {
                id: st.id,
                name: st.name,
                market: st.market,
                industry: st.industry,
                close: st.close,
                change: st.change,
                ret_1d: st.ret_1d,
                trade_value_m: st.trade_value_m,
                data_date: snap.data_date,
              }
            : null
        }
      />

      {/* 靜態 SSR 盤後摘要與站內連結網 */}
      {st && snap && (
        <section className="mx-auto max-w-[1280px] px-4 pb-6 sm:px-6">
          <div className="panel space-y-3 p-4">
            <div>
              <h2 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                {st.id} {st.name} {STOCK_DETAIL_COPY.ssrSummaryTitleSuffix}（{snap.data_date}）
              </h2>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
                {summaryText}
              </p>
            </div>

            {peers.length > 0 && (
              <div className="hairline-t pt-3">
                <div className="mb-1.5 text-[11px] font-semibold" style={{ color: "var(--ink-muted)" }}>
                  同產業「{st.industry}」相關個股
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {peers.map((p) => (
                    <Link
                      key={p.id}
                      href={`/stock/${p.id}/`}
                      className="rounded-[3px] px-2 py-0.5 hover:underline"
                      style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
                    >
                      <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>{p.id}</span> {p.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="hairline-t flex flex-wrap items-center gap-2 pt-3 text-xs">
              <span className="text-[11px] font-semibold" style={{ color: "var(--ink-muted)" }}>
                相關台股 ETF 與工具：
              </span>
              {relatedEtfs.map((etf) => (
                <Link
                  key={etf.id}
                  href={`/etf/${etf.id}/`}
                  className="rounded-[3px] px-2 py-0.5 hover:underline"
                  style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
                >
                  <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>{etf.id}</span> {etf.name}
                </Link>
              ))}
              <Link
                href={`/graph/?focus=${st.id}`}
                className="rounded-[3px] px-2 py-0.5 hover:underline"
                style={{ border: "1px solid var(--border-line)", color: "var(--accent-ink)" }}
              >
                {st.id} 族群關聯圖譜
              </Link>
              <Link
                href="/screener/"
                className="rounded-[3px] px-2 py-0.5 hover:underline"
                style={{ border: "1px solid var(--border-line)", color: "var(--accent-ink)" }}
              >
                多因子篩選器
              </Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
