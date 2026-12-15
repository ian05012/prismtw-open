"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { PlusSquare, Share, Smartphone, X } from "lucide-react";
import { EASE_OUT_EXPO } from "@/components/MotionPrimitives";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * PWA 安裝狀態與 Service Worker 註冊 Hook：
 * - 自動註冊 /sw.js
 * - 偵測是否已以獨立 App 模式（standalone）開啟
 * - 支援 Android / 桌機 Chrome/Edge 原生一鍵安裝（beforeinstallprompt）
 * - 支援 iOS Safari 2 步驟「加入主畫面」引導彈窗
 */
export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const ios =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    setIsIos(ios);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // ignore registration errors on restricted browsers
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      try {
        const res = await deferredPrompt.userChoice;
        if (res.outcome === "accepted") {
          setIsStandalone(true);
        }
      } catch {
        // ignore
      }
      setDeferredPrompt(null);
      return;
    }
    // iOS Safari 或尚未觸發原生提示的瀏覽器：顯示精簡加入主畫面引導
    setIosGuideOpen(true);
  }, [deferredPrompt]);

  const canPromptNative = Boolean(deferredPrompt);

  return {
    isStandalone,
    isIos,
    canPromptNative,
    iosGuideOpen,
    setIosGuideOpen,
    triggerInstall,
  };
}

const PWA_BAR_DISMISS_KEY = "prismtw_pwa_bar_dismissed_v1";

/**
 * 手機版輕量「加到主畫面」底部浮動條（僅行動版且非獨立 App 模式顯示，可按 X 永久關閉）
 */
export function PwaMobileInstallBar({
  isStandalone,
  onInstall,
}: {
  isStandalone: boolean;
  onInstall: () => void;
}) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(PWA_BAR_DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (isStandalone || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(PWA_BAR_DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="hairline-b flex items-center justify-between gap-2 px-3.5 py-2 text-xs md:hidden"
      style={{ backgroundColor: "var(--bg-subtle)" }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Smartphone className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent-ink)" }} />
        <span className="truncate text-[11px] font-medium" style={{ color: "var(--ink-primary)" }}>
          將 PrismTW 加到手機主畫面，像 App 一鍵開啟
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onInstall}
          className="btn-tactile h-6 cursor-pointer rounded-[4px] px-2.5 text-[11px] font-semibold"
          style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
        >
          加入
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="關閉加到主畫面提示"
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded opacity-65 hover:opacity-100"
          style={{ color: "var(--ink-muted)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function PwaGuideModal({
  open,
  isIos,
  onClose,
}: {
  open: boolean;
  isIos: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pwa-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)" }}
          onClick={onClose}
        >
          <motion.div
            key="pwa-card"
            role="dialog"
            aria-modal="true"
            aria-label="加到主畫面步驟說明"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            className="panel w-full max-w-sm p-5"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" style={{ color: "var(--accent-ink)" }} />
                <h2 className="text-sm font-bold" style={{ color: "var(--ink-primary)" }}>
                  將 PrismTW 加到主畫面
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="關閉視窗"
                className="btn-icon-soft flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px]"
                style={{ color: "var(--ink-muted)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
              加入後可像原生 App 一樣從手機或電腦桌面全螢幕啟動，並直接開啟盤後工作台。
            </p>

            {isIos ? (
              <ol className="mt-4 space-y-2.5 text-xs" style={{ color: "var(--ink-primary)" }}>
                <li
                  className="flex items-start gap-2.5 rounded-[4px] p-2.5"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  <Share className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent-ink)" }} />
                  <span>
                    <strong className="font-semibold">步驟 1：</strong>點擊 Safari 工具列的「分享」圖示。
                  </span>
                </li>
                <li
                  className="flex items-start gap-2.5 rounded-[4px] p-2.5"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  <PlusSquare className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent-ink)" }} />
                  <span>
                    <strong className="font-semibold">步驟 2：</strong>向下滑動並選擇「加入主畫面」，再按右上角「新增」。
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-xs" style={{ color: "var(--ink-primary)" }}>
                <li
                  className="rounded-[4px] p-2.5"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  <strong className="font-semibold">Android Chrome / Edge：</strong>
                  點擊瀏覽器右上角「⋮」選單，選擇「安裝應用程式」或「加到主畫面」。
                </li>
                <li
                  className="rounded-[4px] p-2.5"
                  style={{ backgroundColor: "var(--bg-canvas)", border: "1px solid var(--border-line)" }}
                >
                  <strong className="font-semibold">電腦版 Chrome / Edge：</strong>
                  點擊網址列最右側的「安裝」圖示即可建立獨立桌面視窗。
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={onClose}
              className="btn-tactile mt-4 h-9 w-full cursor-pointer rounded-[4px] text-xs font-semibold"
              style={{ backgroundColor: "var(--ink-primary)", color: "var(--bg-panel)" }}
            >
              知道了
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
