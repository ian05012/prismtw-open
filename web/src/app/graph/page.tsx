import type { Metadata } from "next";
import GraphClient from "./GraphClient";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.graph);

const GRAPH_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: SEO_PAGES.graph.title,
      description: SEO_PAGES.graph.description,
      url: `${SITE_INFO.url}${SEO_PAGES.graph.canonical}`,
      inLanguage: "zh-Hant",
      isPartOf: { "@id": `${SITE_INFO.url}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首頁", item: `${SITE_INFO.url}/` },
        { "@type": "ListItem", position: 2, name: "關聯圖譜", item: `${SITE_INFO.url}/graph/` },
      ],
    },
  ],
};

export default function GraphPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(GRAPH_JSON_LD) }}
      />
      <GraphClient />
    </>
  );
}
