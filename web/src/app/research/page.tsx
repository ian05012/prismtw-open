import type { Metadata } from "next";
import ResearchClient from "./ResearchClient";
import { buildPageMetadata, SEO_PAGES } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.research);

export default function ResearchPage() {
  return <ResearchClient />;
}
