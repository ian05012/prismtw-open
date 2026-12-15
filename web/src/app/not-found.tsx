"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const match = window.location.pathname.match(/^\/stock\/([0-9A-Za-z]{4,6})\/?$/);
    if (match?.[1]) {
      setRedirecting(true);
      window.location.replace(`/stock/?id=${encodeURIComponent(match[1])}`);
    }
  }, []);

  if (redirecting) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
        正在載入個股盤後指標...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-20">
      <div className="panel p-6">
        <div className="font-mono text-xs" style={{ color: "var(--ink-faint)" }}>
          404
        </div>
        <h1 className="mt-1 text-base font-bold" style={{ color: "var(--ink-primary)" }}>
          找不到指定頁面
        </h1>
        <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--ink-muted)" }}>
          您造訪的路由不存在，或該台股代號非上市／上櫃普通股。
        </p>
        <Link
          href="/market/"
          className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium"
          style={{ backgroundColor: "var(--btn-primary-bg)", color: "var(--btn-primary-ink)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> 返回市場總覽
        </Link>
      </div>
    </div>
  );
}
