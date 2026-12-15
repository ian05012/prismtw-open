import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { ABOUT_COPY, buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.about);

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="hairline-b pb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={24} />
          <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
            {ABOUT_COPY.pageTitle}
          </h1>
        </div>
      </header>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {ABOUT_COPY.storyHeading}
        </h2>
        <p>{ABOUT_COPY.storyP1}</p>
        <p>{ABOUT_COPY.storyP2}</p>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {ABOUT_COPY.modulesHeading}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              title: "市場總覽",
              href: "/market/",
              desc: "加權指數、普通股漲跌寬度、情緒指標與產業成交金額排序。",
            },
            {
              title: "資金流向與籌碼日報",
              href: "/flow/",
              desc: "三大法人買賣超排行、分光流向圖與 10 日板塊熱力矩陣。",
            },
            {
              title: "ETF 專區",
              href: "/etf/",
              desc: "370+ 檔上市櫃 ETF 規模、受益人數、三檔對比與存股試算。",
            },
            {
              title: "族群關聯圖譜",
              href: "/graph/",
              desc: "互動式族群連動網路，查詢跨產業橋接標的與相似股。",
            },
            {
              title: "多因子篩選器",
              href: "/screener/",
              desc: "依本益比、殖利率、均線與法人連買篩選全市場普通股。",
            },
            {
              title: "個股深度拆解",
              href: "/stock/2330/",
              desc: "日 K 線圖、均線扣抵、三大法人明細與 6 維百分位雷達。",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-[4px] p-3.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ border: "1px solid var(--border-line)", backgroundColor: "var(--bg-canvas)" }}
            >
              <div className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                {item.title} →
              </div>
              <p className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {item.desc}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="panel space-y-3 p-5 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {ABOUT_COPY.contactHeading}
        </h2>
        <p>{ABOUT_COPY.contactSchedule}</p>
        <div
          className="rounded-[4px] p-3.5 font-mono text-xs"
          style={{
            backgroundColor: "var(--bg-canvas)",
            border: "1px solid var(--border-line)",
            color: "var(--ink-primary)",
          }}
        >
          <div>電子郵件：{SITE_INFO.email}</div>
          <div className="mt-1">官方網址：{SITE_INFO.url}</div>
        </div>
        <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {ABOUT_COPY.contactNote}
        </p>
      </section>
    </div>
  );
}
