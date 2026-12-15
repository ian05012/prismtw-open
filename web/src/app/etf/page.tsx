import type { Metadata } from "next";
import { EtfHubClient } from "@/components/EtfHubClient";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.etf);

const ETF_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.etf.title,
      description: SEO_PAGES.etf.description,
      url: `${SITE_INFO.url}${SEO_PAGES.etf.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: "ETF 專區", item: `${SITE_INFO.url}/etf/` },
      ],
    },
  ],
};

export default function EtfPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ETF_JSON_LD) }}
      />
      <EtfHubClient />
    </>
  );
}
