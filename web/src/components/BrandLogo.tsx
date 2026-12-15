import React from "react";

/**
 * PrismTW 單色幾何稜鏡標誌（inline SVG）
 * 由外圍 3 塊切面三角形與中心 1 塊核心三角形組成，暗喻四維結構拆解與樞紐節點。
 * 強制使用 currentColor 填色，零漸層、零光暈，日夜間模式自動高對比切換。
 */
export function BrandLogo({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 90"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* 外圍左切面 */}
      <polygon points="47.4,8.2 4.6,82.8 34.0,73.3" fill="currentColor" />
      {/* 外圍右切面 */}
      <polygon points="51.2,4.8 95.4,81.8 45.2,35.6" fill="currentColor" />
      {/* 外圍底切面 */}
      <polygon points="9.6,84.4 92.4,84.4 71.0,64.8" fill="currentColor" />
      {/* 中心核心三角形（樞紐意象） */}
      <polygon points="44.6,41.8 66.6,61.6 38.0,70.8" fill="currentColor" />
    </svg>
  );
}
