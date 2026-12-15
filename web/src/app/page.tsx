import React from "react";
import type { Metadata } from "next";
import { PrismLanding } from "@/components/PrismLanding";
import { buildPageMetadata, SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.home, true);

const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_INFO.url}/#website`,
      name: SITE_INFO.name,
      url: `${SITE_INFO.url}/`,
      description: SEO_PAGES.home.description,
      inLanguage: "zh-Hant",
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_INFO.url}/stock/{search_term_string}/`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_INFO.url}/#organization`,
      name: SITE_INFO.name,
      url: `${SITE_INFO.url}/`,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_INFO.url}${SITE_INFO.ogImage}`,
        width: 1200,
        height: 630,
      },
      email: SITE_INFO.email,
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_INFO.url}/#app`,
      name: SITE_INFO.name,
      url: `${SITE_INFO.url}/market/`,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Any",
      inLanguage: "zh-Hant",
      description: SEO_PAGES.home.description,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "TWD",
      },
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_JSON_LD) }}
      />
      <PrismLanding />
    </>
  );
}
