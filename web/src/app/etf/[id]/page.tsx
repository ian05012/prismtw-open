import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Calculator } from "lucide-react";
import type { EtfPayload, EtfRecord } from "@/components/EtfHubClient";
import { ETF_COPY, SITE_INFO } from "@/config/siteCopy";

const SITE_URL = SITE_INFO.url;

let cachedEtfData: EtfPayload | null = null;

function readEtfData(): EtfPayload | null {
  if (cachedEtfData) return cachedEtfData;
  try {
    const fp = path.join(process.cwd(), "public", "data", "etf_data.json");
    cachedEtfData = JSON.parse(fs.readFileSync(fp, "utf-8")) as EtfPayload;
    return cachedEtfData;
  } catch {
    return null;
  }
}

export function generateStaticParams(): { id: string }[] {
  const data = readEtfData();
  if (!data?.etfs?.length) return [{ id: "0050" }];
  return data.etfs.map((e) => ({ id: e.id }));
}

function fmtSigned(v: number | null | undefined, digits = 2, suffix = ""): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(digits)}${suffix}`;
}

function buildEtfSummary(etf: EtfRecord, dataDate: string): string {
  const marketLabel = etf.market === "TPEx" ? "櫃買中心上櫃" : "臺灣證交所上市";
  const parts: string[] = [
    `${etf.name}（${etf.id}）為${marketLabel}${etf.category} ETF`,
  ];
  if (etf.index_name) {
    parts[0] += `，追蹤「${etf.index_name}」`;
  }
  parts[0] += "。";

  parts.push(
    `截至 ${dataDate} 收盤價 ${etf.close.toFixed(2)} 元（單日變動 ${fmtSigned(etf.ret_1d, 2, "%")}），當日成交金額 ${etf.turnover_m.toFixed(1)} 百萬元、成交量 ${etf.volume_lots.toLocaleString("zh-TW")} 張。`,
  );

  if (etf.aum_b !== null) {
    parts.push(`依最新發行單位數估算基金規模約 ${etf.aum_b.toFixed(1)} 億元。`);
  }
  if (etf.holders) {
    parts.push(
      `根據集保結算所最新股權分散統計，總受益人數達 ${etf.holders.toLocaleString("zh-TW")} 人` +
        (etf.whale_400_pct !== null && etf.whale_400_pct !== undefined
          ? `，其中 400 張以上大戶持股占比 ${etf.whale_400_pct.toFixed(1)}%、10 張以下散戶占比 ${(etf.retail_10_pct ?? 0).toFixed(1)}%。`
          : "。"),
    );
  }
  if (etf.dca_accounts && etf.dca_rank) {
    parts.push(
      `最新證交所定期定額統計交易戶數為 ${etf.dca_accounts.toLocaleString("zh-TW")} 戶，名列全市場第 ${etf.dca_rank} 名。`,
    );
  }
  if (etf.upcoming_ex_div) {
    parts.push(
      `官方除息預告顯示將於 ${etf.upcoming_ex_div.date} 除息，每股現金配息 ${etf.upcoming_ex_div.cash.toFixed(3)} 元。`,
    );
  }
  return parts.join("");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = readEtfData();
  const etf = data?.etfs.find((e) => e.id === id);
  if (!etf) {
    return {
      title: `${id} ETF 盤後統計`,
      alternates: { canonical: `/etf/${id}/` },
    };
  }
  const dataDate = data?.data_date ?? "";
  const titleText = `${etf.name} ${etf.id} 配息與規模`;
  const shortDesc = `${etf.name} ${etf.id} 盤後收盤 ${etf.close.toFixed(2)} 元、估算規模、集保受益人數、除息日預告與定期定額統計，更新至 ${dataDate} 收盤。`;
  return {
    title: titleText,
    description: shortDesc,
    alternates: { canonical: `/etf/${etf.id}/` },
    openGraph: {
      type: "website",
      locale: "zh_TW",
      siteName: SITE_INFO.name,
      title: `${titleText}｜${SITE_INFO.name}`,
      description: shortDesc,
      url: `${SITE_URL}/etf/${etf.id}/`,
      images: [
        {
          url: `${SITE_URL}${SITE_INFO.ogImage}`,
          width: 1200,
          height: 630,
          alt: `${etf.name} ${etf.id} 盤後規模與受益人數`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${titleText}｜${SITE_INFO.name}`,
      description: shortDesc,
      images: [`${SITE_URL}${SITE_INFO.ogImage}`],
    },
  };
}

const RELATED_STOCK_LINKS: Record<string, Array<{ id: string; name: string }>> = {
  市值型: [
    { id: "2330", name: "台積電" },
    { id: "2317", name: "鴻海" },
    { id: "2454", name: "聯發科" },
    { id: "2308", name: "台達電" },
    { id: "2881", name: "富邦金" },
  ],
  高股息: [
    { id: "2303", name: "聯電" },
    { id: "2603", name: "長榮" },
    { id: "2881", name: "富邦金" },
    { id: "2882", name: "國泰金" },
    { id: "3711", name: "日月光投控" },
  ],
  主題型: [
    { id: "2330", name: "台積電" },
    { id: "2454", name: "聯發科" },
    { id: "2382", name: "廣達" },
    { id: "2308", name: "台達電" },
    { id: "3711", name: "日月光投控" },
  ],
};

export default async function EtfDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = readEtfData();
  const etf = data?.etfs.find((e) => e.id === id);
  if (!data || !etf) {
    notFound();
  }

  const peers = data.etfs
    .filter((e) => e.id !== etf.id && e.category === etf.category)
    .slice(0, 8);
  const topStocks = RELATED_STOCK_LINKS[etf.category] ?? RELATED_STOCK_LINKS["市值型"];
  const summaryText = buildEtfSummary(etf, data.data_date);
  const isPos = etf.ret_1d > 0;
  const isNeg = etf.ret_1d < 0;
  const retColor = isPos ? "var(--pos-ink)" : isNeg ? "var(--neg-ink)" : "var(--ink-muted)";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "FinancialProduct",
        name: `${etf.name} (${etf.id})`,
        alternateName: etf.full_name || etf.name,
        identifier: etf.id,
        category: `${etf.category} ETF`,
        description: summaryText,
        url: `${SITE_URL}/etf/${etf.id}/`,
        provider: {
          "@type": "Organization",
          name: "PrismTW",
          url: SITE_URL,
        },
        offers: {
          "@type": "Offer",
          price: etf.close.toFixed(2),
          priceCurrency: "TWD",
          priceValidUntil: data.data_date,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "ETF 專區", item: `${SITE_URL}/etf/` },
          {
            "@type": "ListItem",
            position: 3,
            name: `${etf.id} ${etf.name}`,
            item: `${SITE_URL}/etf/${etf.id}/`,
          },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 頂部導覽與報價標頭 */}
      <header className="hairline-b pb-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            href="/etf/"
            className="inline-flex items-center gap-1 font-medium hover:underline"
            style={{ color: "var(--accent-ink)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回 ETF 專區與存股試算
          </Link>
          <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
            盤後基準 {data.data_date} · {etf.market === "TPEx" ? "上櫃 TPEx" : "上市 TWSE"}
          </span>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl" style={{ color: "var(--ink-primary)" }}>
                <span className="font-mono">{etf.id}</span> {etf.name}
              </h1>
              <span
                className="rounded-[3px] px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  border: "1px solid var(--border-line)",
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--accent-ink)",
                }}
              >
                {etf.category}
              </span>
            </div>
            {etf.full_name && etf.full_name !== etf.name && (
              <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                {etf.full_name}
              </p>
            )}
          </div>

          <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
            <span className="text-3xl font-bold" style={{ color: "var(--ink-primary)" }}>
              {etf.close.toFixed(2)}
            </span>
            <span className="text-sm font-semibold" style={{ color: retColor }}>
              {etf.change > 0 ? "+" : ""}
              {etf.change.toFixed(2)} ({fmtSigned(etf.ret_1d, 2, "%")})
            </span>
          </div>
        </div>
      </header>

      {/* 關鍵數據摘要列 */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "估算基金規模",
            value: etf.aum_b !== null ? `${etf.aum_b.toFixed(1)} 億` : "—",
            sub: etf.units_m !== null ? `${etf.units_m.toFixed(1)}M 發行單位` : "依官方單位數估算",
          },
          {
            label: "集保受益人數",
            value: etf.holders ? `${etf.holders.toLocaleString("zh-TW")} 人` : "—",
            sub:
              etf.whale_400_pct !== null && etf.whale_400_pct !== undefined
                ? `400張大戶 ${etf.whale_400_pct.toFixed(1)}%`
                : `集保基準 ${data.tdcc_date || data.data_date}`,
          },
          {
            label: "當日成交金額",
            value: `${etf.turnover_m.toFixed(1)} 百萬`,
            sub: `${etf.volume_lots.toLocaleString("zh-TW")} 張`,
          },
          {
            label: etf.dca_accounts ? "定期定額交易戶數" : "官方月均價",
            value: etf.dca_accounts
              ? `${etf.dca_accounts.toLocaleString("zh-TW")} 戶`
              : etf.monthly_avg
                ? etf.monthly_avg.toFixed(2)
                : "—",
            sub: etf.dca_rank
              ? `證交所月報第 ${etf.dca_rank} 名`
              : etf.ma_bias_pct !== null && etf.ma_bias_pct !== undefined
                ? `月均乖離 ${fmtSigned(etf.ma_bias_pct, 2, "%")}`
                : "收盤行情基準",
          },
        ].map((card) => (
          <div key={card.label} className="panel p-3.5">
            <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              {card.label}
            </div>
            <div className="mt-1 font-mono text-base font-bold tabular-nums" style={{ color: "var(--ink-primary)" }}>
              {card.value}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: "var(--ink-secondary)" }}>
              {card.sub}
            </div>
          </div>
        ))}
      </section>

      {/* 盤後摘要 + 基本資料 */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="panel space-y-4 p-4 lg:col-span-7">
          <div>
            <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
              {etf.id} {etf.name} {ETF_COPY.detailSummaryTitleSuffix}
            </h2>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
              {summaryText}
            </p>
          </div>

          <div className="hairline-t pt-3">
            <h3 className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
              當日行情與籌碼分布
            </h3>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 divide-y text-xs tabular-nums sm:grid-cols-2" style={{ borderColor: "var(--border-line)" }}>
              {[
                ["開盤價", etf.open.toFixed(2)],
                ["最高 / 最低", `${etf.high.toFixed(2)} / ${etf.low.toFixed(2)}`],
                ["官方月均價", etf.monthly_avg ? etf.monthly_avg.toFixed(2) : "—"],
                ["400張以上大戶占比", etf.whale_400_pct !== null && etf.whale_400_pct !== undefined ? `${etf.whale_400_pct.toFixed(2)}%` : "—"],
                ["10張以下散戶占比", etf.retail_10_pct !== null && etf.retail_10_pct !== undefined ? `${etf.retail_10_pct.toFixed(2)}%` : "—"],
                [
                  "最近除息預告",
                  etf.upcoming_ex_div
                    ? `${etf.upcoming_ex_div.date} · ${etf.upcoming_ex_div.cash.toFixed(3)} 元`
                    : "近期無預告",
                ],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 py-2" style={{ borderColor: "var(--border-line)" }}>
                  <dt className="shrink-0" style={{ color: "var(--ink-muted)" }}>{k}</dt>
                  <dd className="whitespace-nowrap text-right font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href="/etf/"
              className="btn-tactile inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3 text-xs font-semibold"
              style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
            >
              <Calculator className="h-3.5 w-3.5" />
              開啟 ETF 存股試算與三檔對比
            </Link>
            <Link
              href="/screener/"
              className="btn-outline-tactile inline-flex h-8 items-center gap-1 rounded-[4px] px-3 text-xs font-medium"
              style={{ border: "1px solid var(--border-line)", color: "var(--ink-primary)" }}
            >
              前往普通股多因子篩選
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <aside className="panel p-4 lg:col-span-5">
          <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
            官方基本資料
          </h2>
          <dl className="mt-2 divide-y text-xs" style={{ borderColor: "var(--border-line)" }}>
            {[
              ["證券代號", etf.id],
              ["交易市場", etf.market === "TPEx" ? "證券櫃檯買賣中心 (TPEx)" : "臺灣證券交易所 (TWSE)"],
              ["基金分類", etf.category],
              ["基金類型", etf.fund_type || "—"],
              ["追蹤指數", etf.index_name || "主動式或未設特定指數"],
              ["成立日期", etf.inception_date || "—"],
              ["掛牌上市日", etf.listed_date || "—"],
              ["基金經理人", etf.manager || "—"],
              ["保管機構", etf.custodian || "—"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2" style={{ borderColor: "var(--border-line)" }}>
                <dt className="shrink-0" style={{ color: "var(--ink-muted)" }}>{k}</dt>
                <dd className="text-right font-medium" style={{ color: "var(--ink-primary)" }}>{v}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </section>

      {/* 同分類相關 ETF 內部連結 */}
      {peers.length > 0 && (
        <section className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
              同分類「{etf.category}」ETF 比較入口
            </h2>
            <Link href="/etf/" className="text-xs font-medium hover:underline" style={{ color: "var(--accent-ink)" }}>
              查看全部 {data.total_count} 檔 →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {peers.map((p) => (
              <Link
                key={p.id}
                href={`/etf/${p.id}/`}
                className="living-row rounded-[4px] p-2.5 text-xs"
                style={{ border: "1px solid var(--border-line)" }}
              >
                <div className="flex items-center justify-between gap-1 font-mono">
                  <span className="font-bold" style={{ color: "var(--ink-primary)" }}>{p.id}</span>
                  <span style={{ color: p.ret_1d > 0 ? "var(--pos-ink)" : p.ret_1d < 0 ? "var(--neg-ink)" : "var(--ink-muted)" }}>
                    {fmtSigned(p.ret_1d, 2, "%")}
                  </span>
                </div>
                <div className="mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                  {p.name}
                </div>
                <div className="mt-1 font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {p.aum_b !== null ? `規模 ${p.aum_b.toFixed(0)} 億` : `收盤 ${p.close.toFixed(2)}`}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 相關權值股與工作台內部連結 */}
      <section className="panel p-4">
        <h2 className="mb-2.5 text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
          延伸閱讀：台股權值普通股與市場工具
        </h2>
        <div className="flex flex-wrap gap-2 text-xs">
          {topStocks.map((s) => (
            <Link
              key={s.id}
              href={`/stock/${s.id}/`}
              className="rounded-[4px] px-2.5 py-1 hover:underline"
              style={{ border: "1px solid var(--border-line)", color: "var(--ink-secondary)" }}
            >
              <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>{s.id}</span> {s.name}
            </Link>
          ))}
          <Link
            href="/market/"
            className="rounded-[4px] px-2.5 py-1 hover:underline"
            style={{ border: "1px solid var(--border-line)", color: "var(--accent-ink)" }}
          >
            台股市場總覽
          </Link>
          <Link
            href="/flow/"
            className="rounded-[4px] px-2.5 py-1 hover:underline"
            style={{ border: "1px solid var(--border-line)", color: "var(--accent-ink)" }}
          >
            三大法人資金流向
          </Link>
        </div>
      </section>
    </div>
  );
}
