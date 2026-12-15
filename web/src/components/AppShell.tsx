"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Activity,
  BarChart3,
  Bookmark,
  BookOpen,
  FileWarning,
  FlaskConical,
  Info,
  Moon,
  MoreHorizontal,
  Network,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CommandBar } from "@/components/CommandBar";
import { MobileSearchOverlay } from "@/components/MobileSearchOverlay";
import { SNAPPY_SPRING } from "@/components/MotionPrimitives";
import { PwaGuideModal, PwaMobileInstallBar, usePwaInstall } from "@/components/PwaInstallControl";
import { StatusBar } from "@/components/StatusBar";
import { NAV_COPY } from "@/config/siteCopy";
import { useTheme } from "@/lib/theme-context";
import { useAnimatedMount } from "@/lib/use-animated-mount";
import { useWorkspace } from "@/lib/workspace-context";

const WORKBENCH_NAV = [
  { href: "/market/", label: "市場總覽", shortLabel: "總覽", icon: BarChart3 },
  { href: "/events/", label: "事件快訊", shortLabel: "快訊", icon: Newspaper },
  { href: "/flow/", label: "資金流向", shortLabel: "流向", icon: Activity },
  { href: "/etf/", label: "ETF 專區", shortLabel: "ETF", icon: PieChart },
  { href: "/graph/", label: "關聯圖譜", shortLabel: "圖譜", icon: Network },
  { href: "/screener/", label: "多因子篩選", shortLabel: "篩選", icon: SlidersHorizontal },
  { href: "/research/", label: "進階研究", shortLabel: "研究", icon: FlaskConical },
  { href: "/watchlist/", label: "自選庫存", shortLabel: "自選", icon: Bookmark },
  { href: "/guide/", label: "使用教學", shortLabel: "教學", icon: BookOpen },
];

const LANDING_NAV = NAV_COPY.landingLinks;

function getBreadcrumb(pathname: string): string {
  if (pathname.startsWith("/market")) return "市場總覽";
  if (pathname.startsWith("/events")) return "市場事件時間軸";
  if (pathname.startsWith("/flow")) return "資金流向";
  if (pathname.startsWith("/etf/")) {
    const code = pathname.replace("/etf/", "").replace(/\/$/, "");
    return code ? `ETF · ${code}` : "ETF 專區";
  }
  if (pathname.startsWith("/etf")) return "ETF 專區";
  if (pathname.startsWith("/graph")) return "關聯圖譜";
  if (pathname.startsWith("/screener")) return "多因子篩選";
  if (pathname.startsWith("/research")) return "進階研究";
  if (pathname.startsWith("/watchlist")) return "自選庫存";
  if (pathname.startsWith("/guide")) return "使用教學";
  if (pathname.startsWith("/legal")) return "資料來源";
  if (pathname.startsWith("/about")) return "關於我們";
  if (pathname.startsWith("/privacy")) return "隱私權政策";
  if (pathname.startsWith("/disclaimer")) return "免責聲明";
  if (pathname.startsWith("/stock/")) {
    const code = pathname.replace("/stock/", "").replace(/\/$/, "");
    return code ? `個股分析 · ${code}` : "個股分析";
  }
  return "工作台";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const { theme, toggleTheme } = useTheme();
  const { railExpanded, toggleRail, openMobileSearch } = useWorkspace();
  const { isStandalone, isIos, canPromptNative, iosGuideOpen, setIosGuideOpen, triggerInstall } =
    usePwaInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const { mounted: mobileMenuMounted, phase: mobileMenuPhase } = useAnimatedMount(mobileMenuOpen, 180);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [mobileMenuOpen]);

  const isLanding = pathname === "/" || pathname === "";
  const isGraphRoute = pathname.startsWith("/graph");

  if (isLanding) {
    return (
      <div
        className="flex min-h-dvh-safe flex-col"
        style={{ backgroundColor: "var(--bg-landing)" }}
      >
        <header
          className="sticky top-0 z-40 h-16 w-full hairline-b"
          style={{ backgroundColor: "var(--bg-landing)" }}
        >
          <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
            <Link
              href="/"
              className="btn-icon-soft inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded px-1.5 py-1"
              style={{ color: "var(--ink-primary)" }}
            >
              <BrandLogo size={24} />
              <span className="text-[15px] font-bold tracking-tight">PrismTW</span>
            </Link>

            <nav aria-label="產品導覽" className="hidden items-center gap-2 md:flex">
              {LANDING_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="btn-tab-item whitespace-nowrap rounded-[4px] px-3 py-1.5 text-[13px] font-medium"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2.5">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => void triggerInstall()}
                  aria-label="將 PrismTW 加到主畫面"
                  title="加到主畫面"
                  className="btn-outline-tactile inline-flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2.5 text-xs font-medium md:hidden"
                  style={{
                    border: "1px solid var(--border-line)",
                    color: "var(--ink-secondary)",
                  }}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>加到主畫面</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "切換至日間亮色模式" : "切換至夜間深色模式"}
                title={theme === "dark" ? "切換至日間亮色模式" : "切換至夜間深色模式"}
                className="btn-icon-soft btn-icon-spin hidden h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] md:inline-flex"
                style={{
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-secondary)",
                }}
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <Link
                href="/market/"
                className="btn-outline-tactile inline-flex h-9 items-center whitespace-nowrap rounded-[4px] px-3.5 text-xs font-semibold"
                style={{
                  border: "1px solid var(--ink-primary)",
                  color: "var(--ink-primary)",
                }}
              >
                進入工作台
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>
        <PwaGuideModal
          open={iosGuideOpen}
          isIos={isIos}
          onClose={() => setIosGuideOpen(false)}
        />
      </div>
    );
  }

  const breadcrumb = getBreadcrumb(pathname);

  return (
    <div
      className="flex min-h-dvh-safe w-full overflow-x-clip"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <aside
        aria-label="工作台主導覽"
        className="transition-rail hairline-r sticky top-0 hidden h-dvh-safe shrink-0 flex-col justify-between md:flex"
        style={{
          width: railExpanded ? 200 : 52,
          backgroundColor: "var(--bg-panel)",
        }}
      >
        <div className="flex flex-col">
          <Link
            href="/"
            title="返回 PrismTW 首頁"
            className="hairline-b flex h-[42px] items-center gap-2.5 overflow-hidden px-3.5"
            style={{ color: "var(--ink-primary)" }}
          >
            <BrandLogo size={22} className="shrink-0" />
            <span
              className="whitespace-nowrap text-sm font-bold tracking-tight"
              style={{
                opacity: railExpanded ? 1 : 0,
                transform: railExpanded ? "translateX(0)" : "translateX(-4px)",
                transition: "opacity 150ms var(--ease-out), transform 150ms var(--ease-out)",
                pointerEvents: railExpanded ? "auto" : "none",
              }}
            >
              PrismTW
            </span>
          </Link>

          <nav className="flex flex-col gap-0.5 p-1.5">
            {WORKBENCH_NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href.replace(/\/$/, ""));
              return (
                <Link
                  key={href}
                  href={href}
                  title={railExpanded ? undefined : label}
                  aria-current={active ? "page" : undefined}
                  className="btn-icon-soft relative flex h-9 items-center gap-2.5 overflow-hidden rounded-[4px] px-2.5 text-[13px] font-medium hover:bg-[var(--bg-hover)]"
                  style={{
                    color: active ? "var(--accent-ink)" : "var(--ink-secondary)",
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="rail-active-bg"
                      transition={SNAPPY_SPRING}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[4px]"
                      style={{ backgroundColor: "var(--accent-soft)" }}
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="rail-active-bar"
                      transition={SNAPPY_SPRING}
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1.5 left-0 top-1.5 z-10 w-[2px]"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" />
                  <span
                    className="relative z-10 whitespace-nowrap"
                    style={{
                      opacity: railExpanded ? 1 : 0,
                      transform: railExpanded ? "translateX(0)" : "translateX(-4px)",
                      transition: "opacity 150ms var(--ease-out), transform 150ms var(--ease-out)",
                    }}
                  >
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hairline-t p-1.5">
          <button
            type="button"
            onClick={toggleRail}
            title={railExpanded ? "收合左側欄" : "展開左側欄"}
            aria-label={railExpanded ? "收合左側欄" : "展開左側欄"}
            className="btn-icon-soft flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded px-2.5 text-xs hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--ink-muted)" }}
          >
            {railExpanded ? (
              <PanelLeftClose className="h-4 w-4 shrink-0" />
            ) : (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            )}
            <span
              className="whitespace-nowrap"
              style={{
                opacity: railExpanded ? 1 : 0,
                transition: "opacity 150ms var(--ease-out)",
              }}
            >
              收合側欄
            </span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="hairline-b sticky top-0 z-40 hidden h-[42px] items-center justify-between gap-4 px-4 md:flex"
          style={{ backgroundColor: "var(--bg-panel)" }}
        >
          <div className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap">
            <Link
              href="/market/"
              className="font-semibold hover:underline"
              style={{ color: "var(--ink-muted)" }}
            >
              PrismTW
            </Link>
            <span style={{ color: "var(--ink-faint)" }}>/</span>
            <span className="truncate font-semibold" style={{ color: "var(--ink-primary)" }}>
              {breadcrumb}
            </span>
          </div>

          <div className="flex flex-1 justify-center px-2">
            <CommandBar />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isStandalone && canPromptNative && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                title="安裝 PrismTW 到桌面"
                className="btn-outline-tactile btn-icon-soft inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2 text-[11px] font-medium"
                style={{
                  border: "1px solid var(--border-line)",
                  color: "var(--ink-secondary)",
                }}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>安裝</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切換至日間亮色模式" : "切換至夜間深色模式"}
              title={theme === "dark" ? "日間模式" : "夜間模式"}
              className="btn-outline-tactile btn-icon-soft btn-icon-spin inline-flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[4px] px-2 text-[11px] font-medium"
              style={{
                border: "1px solid var(--border-line)",
                color: "var(--ink-secondary)",
              }}
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === "dark" ? "日間" : "夜間"}</span>
            </button>
          </div>
        </header>

        <header
          className="hairline-b sticky top-0 z-40 flex h-12 items-center justify-between gap-2 px-3 md:hidden"
          style={{ backgroundColor: "var(--bg-panel)" }}
        >
          <Link
            href="/"
            aria-label="返回 PrismTW 首頁"
            className="btn-icon-soft inline-flex h-10 shrink-0 items-center gap-2 rounded px-1.5"
            style={{ color: "var(--ink-primary)" }}
          >
            <BrandLogo size={20} />
            <span className="text-sm font-bold tracking-tight">PrismTW</span>
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切換至日間亮色模式" : "切換至夜間深色模式"}
              className="btn-icon-soft btn-icon-spin flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded"
              style={{ color: "var(--ink-secondary)" }}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div ref={mobileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label="更多功能選單"
                className="btn-icon-soft flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded"
                style={{ color: "var(--ink-secondary)" }}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {mobileMenuMounted && (
                <div
                  data-phase={mobileMenuPhase}
                  className="panel anim-dropdown absolute right-0 top-full z-50 mt-1 w-48 py-1 text-xs"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  {!isStandalone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void triggerInstall();
                      }}
                      className="living-row flex min-h-10 w-full cursor-pointer items-center gap-2.5 px-3.5 text-left"
                      style={{ color: "var(--accent-ink)" }}
                    >
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-semibold">加到主畫面</span>
                    </button>
                  )}
                  {[
                    { href: "/events/", label: "事件快訊", icon: Newspaper, primary: true },
                    { href: "/flow/", label: "資金流向", icon: Activity, primary: true },
                    { href: "/etf/", label: "ETF 專區", icon: PieChart, primary: true },
                    { href: "/research/", label: "進階研究", icon: FlaskConical, primary: true },
                    { href: "/guide/", label: "使用教學", icon: BookOpen, primary: true },
                    { href: "/legal/", label: "資料來源", icon: Scale, primary: false },
                    { href: "/about/", label: "關於我們", icon: Info, primary: false },
                    { href: "/privacy/", label: "隱私權政策", icon: ShieldCheck, primary: false },
                    { href: "/disclaimer/", label: "免責聲明", icon: FileWarning, primary: false },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`living-row ${idx > 0 || !isStandalone ? "hairline-t" : ""} flex min-h-10 items-center gap-2.5 px-3.5`}
                        style={{ color: item.primary ? "var(--ink-primary)" : "var(--ink-secondary)" }}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--ink-muted)" }} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        {!isGraphRoute && (
          <PwaMobileInstallBar
            isStandalone={isStandalone}
            onInstall={() => void triggerInstall()}
          />
        )}

        <div className="flex min-h-0 min-w-0 flex-1">
          <main
            className={`min-w-0 flex-1 ${
              isGraphRoute ? "" : "pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0"
            }`}
          >
            {children}
          </main>
        </div>

        <div className="hidden md:block">
          <StatusBar />
        </div>
      </div>

      <nav
        aria-label="行動版底部導覽"
        className="hairline-t fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 md:hidden"
        style={{
          backgroundColor: "var(--bg-panel)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {[
          { href: "/market/", label: "市場總覽", icon: BarChart3 },
          { href: "/graph/", label: "關聯圖譜", icon: Network },
        ].map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href.replace(/\/$/, ""));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="flex h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium"
              style={{
                color: active ? "var(--accent-ink)" : "var(--ink-muted)",
              }}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={openMobileSearch}
          aria-label="開啟全域搜尋"
          className="flex h-14 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          <span
            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-[4px]"
            style={{
              backgroundColor: "var(--ink-primary)",
              color: "var(--bg-panel)",
            }}
          >
            <Search className="h-4 w-4" />
          </span>
          <span className="whitespace-nowrap">搜尋</span>
        </button>

        {(() => {
          const active = pathname.startsWith("/screener");
          return (
            <Link
              href="/screener/"
              aria-current={active ? "page" : undefined}
              className="flex h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium"
              style={{
                color: active ? "var(--accent-ink)" : "var(--ink-muted)",
              }}
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
              <span className="whitespace-nowrap">篩選器</span>
            </Link>
          );
        })()}

        {(() => {
          const active = pathname.startsWith("/watchlist");
          return (
            <Link
              href="/watchlist/"
              aria-current={active ? "page" : undefined}
              className="flex h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium"
              style={{
                color: active ? "var(--accent-ink)" : "var(--ink-muted)",
              }}
            >
              <Bookmark className="h-[18px] w-[18px]" />
              <span className="whitespace-nowrap">觀察清單</span>
            </Link>
          );
        })()}
      </nav>

      <MobileSearchOverlay />

      <PwaGuideModal
        open={iosGuideOpen}
        isIos={isIos}
        onClose={() => setIosGuideOpen(false)}
      />
    </div>
  );
}
