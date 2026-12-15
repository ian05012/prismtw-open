import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, GUIDE_COPY, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.guide);

const GUIDE_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.guide.title,
      description: SEO_PAGES.guide.description,
      url: `${SITE_INFO.url}${SEO_PAGES.guide.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: GUIDE_COPY.pageTitle, item: `${SITE_INFO.url}/guide/` },
      ],
    },
  ],
};

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "先去「市場總覽」定調今天的大盤氣氛",
    href: "/market/",
    action: "前往市場總覽",
    body: "大盤漲 200 點，有時只是權值股在拉，多數個股其實下跌。打開市場總覽，看頂部的「今日盤後摘要」、「漲跌家數寬度」和「站上月線比例」，就能馬上分辨當天盤勢結構。點選成交額最高的產業，右側會同步列出該族群的核心樞紐股。",
  },
  {
    step: "02",
    title: "切到「資金流向」看三大法人動向",
    href: "/flow/",
    action: "前往資金流向",
    body: "分光流向圖把外資、投信、自營商的買賣超畫成光束，一眼就能看出三方是同向加碼還是對作。切到 10 日熱力矩陣或資金氣泡圖，可追蹤各板塊近幾天的升溫與降溫節奏。",
  },
  {
    step: "03",
    title: "進「關聯圖譜」找出族群連動股",
    href: "/graph/",
    action: "前往關聯圖譜",
    body: "依同產業、價格連動、籌碼共現與先後連動四種關係，把全市場普通股連成一張網路。搜尋任一檔股票，游標移過去會點亮高度連動的鄰居與跨產業橋接股。圓圈大小代表成交規模，外環進度代表網路樞紐位置。",
  },
  {
    step: "04",
    title: "用「多因子篩選」與「自選庫存」收斂名單",
    href: "/screener/",
    action: "前往多因子篩選",
    body: "在篩選器設定均線、殖利率、本益比、法人連買天數或融資變動，就能收斂清單，常用條件可命名儲存或複製連結分享。挑出的標的加入自選庫存，即可集中在同一頁長期追蹤並試算盤後損益。",
  },
  {
    step: "05",
    title: "長期存股直接逛「ETF 專區」",
    href: "/etf/",
    action: "前往 ETF 專區",
    body: "習慣以市值型、高股息或債券 ETF 定期定額的話，可直接進入 ETF 專區，按分類比較 370+ 檔上市櫃 ETF 的規模、受益人數、定期定額戶數與除息預告，並搭配四組存股試算器規劃現金流。",
  },
];

const GLOSSARY_SECTIONS = [
  {
    category: "籌碼與法人指標",
    items: [
      {
        term: "三大法人買賣超",
        desc: "外資、投信、自營商當日買進減去賣出的淨張數或淨金額。正數為買超、負數為賣超。",
      },
      {
        term: "法人連買／連賣天數",
        desc: "計算外資或投信連續買超或賣超的交易日數，用來區分單日交易與連續波段布局。",
      },
      {
        term: "法人 20 日買進估算均價",
        desc: "以近 20 個交易日法人買超張數與當日收盤價加權計算的平均成本區間（統計估算值，非實際成交均價）。",
      },
      {
        term: "集保大戶與散戶持股比例",
        desc: "整理集保每週股權分散表中的 1,000 張以上、400 張以上大戶比例，以及 50 張以下散戶比例，觀察籌碼集中或分散。",
      },
      {
        term: "融資餘額與融資使用率",
        desc: "投資人向券商融資買進尚未償還的張數；使用率為目前餘額除以融資限額，可用來觀察市場槓桿水位。",
      },
      {
        term: "券資比與借券賣出餘額",
        desc: "券資比為融券餘額除以融資餘額；借券賣出為法人或大戶借券放空尚未回補的張數。",
      },
    ],
  },
  {
    category: "板塊流向與圖譜概念",
    items: [
      {
        term: "資金升溫／換手轉向／量縮觀望／資金降溫",
        desc: "依各板塊當日法人買賣超與前 4 日均值的力道變化分成四類：買超擴大為資金升溫、方向反轉為換手轉向、變動不大為量縮觀望、賣壓擴大為資金降溫。",
      },
      {
        term: "全市場百分位（PR 值）",
        desc: "將個股的單一指標與全市場 1,900+ 檔普通股比較排名，範圍 0 到 100。例如流動性 PR 90 代表成交活躍度高於 90% 個股。各項獨立計算，不打總分。",
      },
      {
        term: "跨產業橋接度與樞紐中心性",
        desc: "衡量一檔股票在全市場關聯網路中同時連結多個產業的程度，用來找出連動度高的核心節點。",
      },
    ],
  },
  {
    category: "日 K 技術與 ETF 指標",
    items: [
      {
        term: "移動平均線（MA）",
        desc: "過去 N 個交易日收盤價平均線，常見為 5 日、20 日與 60 日。日 K 圖右上角設定鈕可自訂天數。",
      },
      {
        term: "均線扣抵位置",
        desc: "均線每日會剔除最舊一天收盤價並加入當日收盤價。當股價高於扣抵價時，均線自然上揚；反之則下彎。打開日 K 圖「扣抵」開關即可直接標示。",
      },
      {
        term: "布林通道",
        desc: "以 20 日均線為中心，上下各 2 倍標準差的價格區間，用來觀察波動收斂與短線乖離。",
      },
      {
        term: "KD、RSI 與 MACD 副圖",
        desc: "KD 看近 9 日高低點相對位置；RSI 比較近期漲跌力道；MACD 觀察短長均線距離變化。",
      },
      {
        term: "ETF 估算規模與追蹤指數",
        desc: "估算規模以最新發行單位數乘以當日收盤價計算；追蹤指數決定該檔 ETF 的成分股篩選規則。",
      },
    ],
  },
];

export default function GuidePage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(GUIDE_JSON_LD) }}
      />
      <header className="hairline-b pb-4">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--ink-primary)" }}>
          {GUIDE_COPY.pageTitle}
        </h1>
      </header>

      {/* 一、收盤後 10 分鐘看盤順序 */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {GUIDE_COPY.workflowHeading}
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {WORKFLOW_STEPS.map((s) => (
            <div key={s.step} className="panel flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold" style={{ color: "var(--accent-ink)" }}>
                    STEP {s.step}
                  </span>
                  <h3 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                    {s.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
                  {s.body}
                </p>
              </div>
              <div className="mt-3">
                <Link
                  href={s.href}
                  className="inline-flex items-center text-xs font-semibold hover:underline"
                  style={{ color: "var(--accent-ink)" }}
                >
                  {s.action} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 二、資料更新時效 */}
      <section className="panel p-4 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {GUIDE_COPY.scheduleHeading}
        </h2>
        <p className="mt-1.5">{GUIDE_COPY.scheduleBody}</p>
      </section>

      {/* 三、常見籌碼與技術指標白話解說 */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
          {GUIDE_COPY.glossaryHeading}
        </h2>
        {GLOSSARY_SECTIONS.map((sec) => (
          <div key={sec.category} className="panel overflow-hidden">
            <div
              className="hairline-b px-4 py-2.5 text-xs font-bold"
              style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-primary)" }}
            >
              {sec.category}
            </div>
            <div className="divide-y" style={{ borderColor: "var(--border-line)" }}>
              {sec.items.map((item) => (
                <div
                  key={item.term}
                  className="grid gap-1 px-4 py-3 text-xs sm:grid-cols-12 sm:gap-4"
                  style={{ borderColor: "var(--border-line)" }}
                >
                  <dt className="font-semibold sm:col-span-4" style={{ color: "var(--ink-primary)" }}>
                    {item.term}
                  </dt>
                  <dd className="leading-relaxed sm:col-span-8" style={{ color: "var(--ink-secondary)" }}>
                    {item.desc}
                  </dd>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
