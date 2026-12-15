import type { Metadata } from "next";
import { PrismFlowClient } from "@/components/PrismFlowClient";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.flow);

const FLOW_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.flow.title,
      description: SEO_PAGES.flow.description,
      url: `${SITE_INFO.url}${SEO_PAGES.flow.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: "資金流向", item: `${SITE_INFO.url}/flow/` },
      ],
    },
  ],
};

export default function FlowPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FLOW_JSON_LD) }}
      />
      <PrismFlowClient />
    </>
  );
}
