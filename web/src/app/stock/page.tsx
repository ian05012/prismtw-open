import type { Metadata } from "next";
import { StockQueryClient } from "./StockQueryClient";

export const metadata: Metadata = {
  title: "個股查詢跳轉",
  robots: {
    index: false,
    follow: true,
  },
};

export default function StockQueryPage() {
  return <StockQueryClient />;
}
