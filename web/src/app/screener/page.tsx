import type { Metadata } from "next";
import ScreenerClient from "./ScreenerClient";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.screener);

const SCREENER_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.screener.title,
      description: SEO_PAGES.screener.description,
      url: `${SITE_INFO.url}${SEO_PAGES.screener.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: "多因子篩選", item: `${SITE_INFO.url}/screener/` },
      ],
    },
  ],
};

export default function ScreenerPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SCREENER_JSON_LD) }}
      />
      <ScreenerClient />
    </>
  );
}
