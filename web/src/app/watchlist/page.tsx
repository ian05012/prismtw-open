import type { Metadata } from "next";
import { WatchlistClient } from "@/components/WatchlistClient";
import { buildPageMetadata, SEO_PAGES } from "@/config/siteCopy";

export const metadata: Metadata = buildPageMetadata(SEO_PAGES.watchlist);

export default function WatchlistPage() {
  return <WatchlistClient />;
}
