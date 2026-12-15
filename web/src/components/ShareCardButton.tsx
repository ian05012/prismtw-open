"use client";

import React, { useState } from "react";
import { Check, Download } from "lucide-react";
import type { StockRecord } from "@/lib/types";
import { useTheme } from "@/lib/theme-context";

export function ShareCardButton({
  stock,
  dataDate,
}: {
  stock: StockRecord;
  dataDate: string;
}) {
  const { theme } = useTheme();
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    const isDark = theme === "dark";
    const canvas = document.createElement("canvas");
    const W = 1200;
    const H = 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bg = isDark ? "#0B0E11" : "#F8FAFC";
    const panel = isDark ? "#131722" : "#FFFFFF";
    const border = isDark ? "#2A2E39" : "#CBD5E1";
    const ink = isDark ? "#E6EDF3" : "#0F172A";
    const sub = isDark ? "#848E9C" : "#64748B";
    const accent = isDark ? "#38BDF8" : "#0F4C81";
    const fill = isDark ? "rgba(56,189,248,0.18)" : "rgba(15,76,129,0.14)";

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = panel;
    ctx.fillRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    // 頂部標題列
    ctx.fillStyle = accent;
    ctx.font = "bold 17px sans-serif";
    ctx.fillText("PrismTW · 盤後量化結構快照", 60, 74);

    ctx.fillStyle = sub;
    ctx.font = "15px monospace";
    ctx.fillText(`盤後基準日：${dataDate}`, W - 260, 74);

    ctx.strokeStyle = border;
    ctx.beginPath();
    ctx.moveTo(60, 92);
    ctx.lineTo(W - 60, 92);
    ctx.stroke();

    // 標的名稱
    ctx.fillStyle = ink;
    ctx.font = "bold 44px sans-serif";
    ctx.fillText(`${stock.id}  ${stock.name}`, 60, 152);

    ctx.fillStyle = sub;
    ctx.font = "18px sans-serif";
    ctx.fillText(`${stock.market}  |  ${stock.industry}`, 60, 186);

    ctx.fillStyle = ink;
    ctx.font = "bold 38px monospace";
    ctx.fillText(stock.close !== null ? stock.close.toFixed(2) : "—", 60, 248);

    const retStr =
      stock.ret_1d !== null
        ? `${stock.ret_1d > 0 ? "+" : ""}${stock.ret_1d.toFixed(2)}%`
        : "—";
    ctx.fillStyle = sub;
    ctx.font = "17px monospace";
    ctx.fillText(
      `日變動 ${retStr}   成交額 ${stock.trade_value_m.toFixed(1)}M`,
      60,
      280
    );

    const cards = [
      ["本益比 PE", stock.pe !== null ? stock.pe.toFixed(1) : "—"],
      ["現金殖利率", stock.div_yield !== null ? `${stock.div_yield.toFixed(2)}%` : "—"],
      ["毛利率", stock.gross_margin !== null ? `${stock.gross_margin.toFixed(1)}%` : "—"],
      ["400張大戶比", stock.whale_400_pct !== null ? `${stock.whale_400_pct.toFixed(1)}%` : "—"],
      ["GNN 樞紐 PR", stock.gnn ? `PR ${stock.gnn.pagerank_pr.toFixed(0)}` : "未入圖"],
      ["月營收 YoY", stock.rev_yoy !== null ? `${stock.rev_yoy > 0 ? "+" : ""}${stock.rev_yoy.toFixed(1)}%` : "—"],
    ];

    cards.forEach(([k, v], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 60 + col * 204;
      const y = 320 + row * 102;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 190, 86);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, 190, 86);

      ctx.fillStyle = sub;
      ctx.font = "14px sans-serif";
      ctx.fillText(k, x + 14, y + 30);

      ctx.fillStyle = ink;
      ctx.font = "bold 24px monospace";
      ctx.fillText(v, x + 14, y + 66);
    });

    // 右側 6 維雷達圖
    const cx = 925;
    const cy = 335;
    const radius = 148;
    const axes: [keyof StockRecord["pr"], string][] = [
      ["low_vol", "波動穩定"],
      ["dividend", "現金殖利率"],
      ["profitability", "營運獲利"],
      ["trend_pos", "均線位階"],
      ["chip_conc", "籌碼集中"],
      ["liquidity", "市場流動性"],
    ];

    [25, 50, 75, 100].forEach((lv) => {
      ctx.beginPath();
      axes.forEach((_, i) => {
        const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        const r = (lv / 100) * radius;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = border;
      ctx.stroke();
    });

    ctx.beginPath();
    axes.forEach(([key], i) => {
      const val = stock.pr[key] ?? 0;
      const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const r = (val / 100) * radius;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = "bold 15px sans-serif";
    axes.forEach(([key, label], i) => {
      const val = stock.pr[key];
      const ang = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const px = cx + cos * (radius + 22);
      const py = cy + sin * (radius + 22);
      ctx.textAlign = Math.abs(cos) > 0.25 ? (cos > 0 ? "left" : "right") : "center";
      const dy = Math.abs(cos) > 0.25 ? 5 : sin < 0 ? -4 : 14;
      ctx.fillStyle = ink;
      const txt = `${label} (${val !== null ? val.toFixed(0) : "—"})`;
      ctx.fillText(txt, px, py + dy);
    });

    // 底部來源與免責
    ctx.textAlign = "left";
    ctx.fillStyle = sub;
    ctx.font = "13px sans-serif";
    ctx.fillText(
      "資料來源：TWSE、TPEx、TDCC 盤後公開資訊，僅提供數據整理，不構成投資建議。",
      60,
      H - 56
    );

    const link = document.createElement("a");
    link.download = `PrismTW_${stock.id}_${stock.name}_${dataDate}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

    setExported(true);
    setTimeout(() => setExported(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
      style={{
        backgroundColor: "var(--bg-panel)",
        border: "1px solid var(--border-line)",
        color: "var(--ink-primary)",
      }}
    >
      {exported ? (
        <>
          <Check className="h-3.5 w-3.5" style={{ color: "var(--dim-chip)" }} />
          <span>已匯出 PNG</span>
        </>
      ) : (
        <>
          <Download className="h-3.5 w-3.5" />
          <span>匯出快照</span>
        </>
      )}
    </button>
  );
}
