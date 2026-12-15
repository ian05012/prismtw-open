"use client";

import { useEffect, useState } from "react";

/**
 * 雙幀延遲卸載 Hook（取代純條件渲染 `{open && <El />}`）
 * - 進場：先掛載 DOM（維持 exit 初始狀態），經雙層 requestAnimationFrame 確保瀏覽器先繪製起始影格，
 *         再切換至 phase="enter"，100% 保證滑出／展開過渡不會被 React 19 批次更新吃掉。
 * - 退場：先切為 phase="exit" 完整播放收合與淡出動畫，待 durationMs 結束後才卸載 DOM。
 */
export function useAnimatedMount(open: boolean, durationMs = 190) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<"enter" | "exit">("exit");

  useEffect(() => {
    if (open) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setPhase("enter");
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    setPhase("exit");
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, durationMs]);

  return { mounted, phase, isEntered: phase === "enter" };
}
