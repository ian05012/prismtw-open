"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { StockDetailClient } from "./[id]/StockDetailClient";

function StockQueryResolver() {
  const searchParams = useSearchParams();
  const raw = (searchParams.get("id") ?? "2330").trim();
  const code = /^[0-9A-Za-z]{4,6}$/.test(raw) ? raw : "2330";
  return <StockDetailClient stockId={code} />;
}

export function StockQueryClient() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-5">
          <div className="space-y-2.5 pb-4 hairline-b">
            <span className="skeleton-bar block h-7 w-48" />
            <span className="skeleton-bar block h-9 w-64" />
          </div>
          <div className="panel h-[360px] p-4">
            <span className="skeleton-bar block h-full w-full" />
          </div>
        </div>
      }
    >
      <StockQueryResolver />
    </Suspense>
  );
}
