"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatedTabPanel } from "@/components/MotionPrimitives";
import { SlidingTabs } from "@/components/SlidingTabs";
import { BacktestTab } from "@/components/research/BacktestTab";
import { ComparatorTab } from "@/components/research/ComparatorTab";
import { DriftTab } from "@/components/research/DriftTab";
import { TdccTab } from "@/components/research/TdccTab";
import { RESEARCH_COPY } from "@/config/siteCopy";
import { useSnapshot } from "@/lib/snapshot-context";

type ResearchTab = "compare" | "drift" | "tdcc" | "backtest";

const TABS: { id: ResearchTab; label: string }[] = [
  { id: "compare", label: RESEARCH_COPY.tabs.compare },
  { id: "drift", label: RESEARCH_COPY.tabs.drift },
  { id: "tdcc", label: RESEARCH_COPY.tabs.tdcc },
  { id: "backtest", label: RESEARCH_COPY.tabs.backtest },
];

function ResearchHubInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { loading } = useSnapshot();
  const [tab, setTab] = useState<ResearchTab>("compare");
  const [initialIds, setInitialIds] = useState<string[] | undefined>(undefined);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "compare" || t === "drift" || t === "tdcc" || t === "backtest") {
      setTab(t);
    }
    const idsParam = searchParams.get("ids");
    if (idsParam) {
      const parsed = idsParam
        .split(",")
        .map((x) => x.trim())
        .filter((x) => /^[1-9]\d{3}$/.test(x));
      if (parsed.length > 0) setInitialIds(parsed);
    }
  }, [searchParams]);

  const switchTab = (next: ResearchTab) => {
    setTab(next);
    router.replace(`/research/?tab=${next}`, { scroll: false });
  };

  if (loading) {
    return (
      <div
        className="flex h-[55vh] items-center justify-center font-mono text-xs"
        style={{ color: "var(--ink-muted)" }}
      >
        LOADING RESEARCH WORKBENCH...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-5 sm:px-6">
      <h1 className="sr-only">{RESEARCH_COPY.authTitle}</h1>
      <div className="hairline-b overflow-x-auto pb-0.5">
        <SlidingTabs
          variant="underline"
          ariaLabel="進階研究分頁"
          value={tab}
          onChange={switchTab}
          items={TABS}
        />
      </div>

      <AnimatedTabPanel activeKey={tab}>
        {tab === "compare" && <ComparatorTab initialIds={initialIds} />}
        {tab === "drift" && <DriftTab />}
        {tab === "tdcc" && <TdccTab />}
        {tab === "backtest" && <BacktestTab />}
      </AnimatedTabPanel>
    </div>
  );
}

export default function ResearchPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex h-[55vh] items-center justify-center font-mono text-xs"
          style={{ color: "var(--ink-muted)" }}
        >
          LOADING...
        </div>
      }
    >
      <ResearchHubInner />
    </Suspense>
  );
}
