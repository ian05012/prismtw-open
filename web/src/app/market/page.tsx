import type { Metadata } from "next";
import { ScrollCraftHome } from "@/components/ScrollCraftHome";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.market);

const MARKET_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.market.title,
      description: SEO_PAGES.market.description,
      url: `${SITE_INFO.url}${SEO_PAGES.market.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: "市場總覽", item: `${SITE_INFO.url}/market/` },
      ],
    },
  ],
};

export default function MarketPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(MARKET_JSON_LD) }}
      />
      <ScrollCraftHome />
    </>
  );
}
