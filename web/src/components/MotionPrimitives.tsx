"use client";

import React from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

/**
 * PrismTW 物理動態曲線規範（Emil Kowalski 為主、Jakub Krehel 為輔）
 * - 快速啟動、高阻尼平順煞停，無誇張彈跳。
 * - 全域透過 <MotionConfig reducedMotion="user"> 尊重系統無障礙偏好。
 */
export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const SNAPPY_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.78,
};

export const SOFT_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
    >
      {children}
    </MotionConfig>
  );
}

/**
 * 分頁內容平滑過渡容器（進場 170ms 微上移淡入，退場 100ms 輕快收斂）
 */
export function AnimatedTabPanel({
  activeKey,
  children,
  className = "",
}: {
  activeKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -3 }}
        transition={{
          duration: 0.17,
          ease: EASE_OUT_EXPO,
        }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * 漸進式揭露展開／收合容器（中斷安全，無生硬跳動）
 * 用於情緒 5 因子明細、AI 盤後摘要重點、篩選進階條件與 K 線指標設定。
 */
export function AnimatedDisclosure({
  open,
  children,
  className = "",
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-220 ease-[cubic-bezier(0.16,1,0.3,1)] ${className}`}
      style={{
        gridTemplateRows: open ? "1fr" : "0fr",
      }}
      aria-hidden={!open}
    >
      <div className="overflow-hidden">
        <motion.div
          initial={false}
          animate={{
            opacity: open ? 1 : 0,
            y: open ? 0 : -4,
          }}
          transition={{ duration: open ? 0.2 : 0.12, ease: EASE_OUT_EXPO }}
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}

/**
 * 彈出式設定／篩選浮層（從觸發點自然縮放滑出，收合時輕巧縮回）
 */
export function AnimatedPopover({
  open,
  origin = "top right",
  children,
  className = "",
  style,
}: {
  open: boolean;
  origin?: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: origin, ...style }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * 實體按壓觸感按鈕（克制微縮 0.97，零誇張彈跳）
 */
export function TactileChip({
  active,
  onClick,
  children,
  className = "",
  style,
  title,
  ariaLabel,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={active}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96 }}
      transition={SNAPPY_SPRING}
      className={className}
      style={style}
    >
      {children}
    </motion.button>
  );
}
