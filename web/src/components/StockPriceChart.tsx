"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { SlidersHorizontal } from "lucide-react";
import { motion } from "motion/react";
import { AnimatedDisclosure } from "@/components/MotionPrimitives";
import { SlidingTabs } from "@/components/SlidingTabs";
import { fmtNum, fmtSigned } from "@/lib/snapshot-context";
import { useTheme } from "@/lib/theme-context";
import type { StockChipDetail, StockRecord } from "@/lib/types";

export interface OhlcvBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number; // 張
}

export interface StockPriceChartProps {
  stockId: string;
  stockName: string;
  market: string;
  stock?: StockRecord;
  dataDate?: string;
  ohlcv?: OhlcvBar[];
  chipDetail?: StockChipDetail | null;
}

type CompactBar = [string, number, number, number, number, number];
type SubIndicator = "vol" | "kd" | "rsi" | "macd";

const DEFAULT_VISIBLE_BARS = 130;

const SHARD_CACHE = new Map<string, Promise<Record<string, CompactBar[]> | null>>();

function fetchKlineShard(prefix2: string): Promise<Record<string, CompactBar[]> | null> {
  const existing = SHARD_CACHE.get(prefix2);
  if (existing) return existing;
  const p = fetch(`/data/kline/${prefix2}.json`, { cache: "force-cache" })
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, CompactBar[]>>) : null))
    .catch(() => null);
  SHARD_CACHE.set(prefix2, p);
  return p;
}

function calcSma(bars: OhlcvBar[], period: number): Array<{ time: Time; value: number }> {
  const out: Array<{ time: Time; value: number }> = [];
  if (period < 2 || bars.length < period) return out;
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      out.push({ time: bars[i].time as Time, value: Number((sum / period).toFixed(2)) });
    }
  }
  return out;
}

function calcBollinger(bars: OhlcvBar[], period = 20, mult = 2) {
  const upper: Array<{ time: Time; value: number }> = [];
  const lower: Array<{ time: Time; value: number }> = [];
  if (bars.length < period) return { upper, lower };
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = bars[j].close - mean;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / period);
    upper.push({ time: bars[i].time as Time, value: Number((mean + mult * sd).toFixed(2)) });
    lower.push({ time: bars[i].time as Time, value: Number((mean - mult * sd).toFixed(2)) });
  }
  return { upper, lower };
}

function calcKD(bars: OhlcvBar[], period = 9) {
  const kArr: Array<{ time: Time; value: number }> = [];
  const dArr: Array<{ time: Time; value: number }> = [];
  let prevK = 50;
  let prevD = 50;
  for (let i = 0; i < bars.length; i++) {
    if (i < period - 1) continue;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const rsv = hi > lo ? ((bars[i].close - lo) / (hi - lo)) * 100 : 50;
    const k = (2 / 3) * prevK + (1 / 3) * rsv;
    const d = (2 / 3) * prevD + (1 / 3) * k;
    prevK = k;
    prevD = d;
    kArr.push({ time: bars[i].time as Time, value: Number(k.toFixed(2)) });
    dArr.push({ time: bars[i].time as Time, value: Number(d.toFixed(2)) });
  }
  return { kArr, dArr };
}

function calcRsi(bars: OhlcvBar[], period: number): Array<{ time: Time; value: number }> {
  const out: Array<{ time: Time; value: number }> = [];
  if (bars.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  const rsi0 = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  out.push({ time: bars[period].time as Time, value: Number(rsi0.toFixed(2)) });
  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    out.push({ time: bars[i].time as Time, value: Number(rsi.toFixed(2)) });
  }
  return out;
}

function calcMacd(bars: OhlcvBar[], fast = 12, slow = 26, signal = 9) {
  const dif: Array<{ time: Time; value: number }> = [];
  const dea: Array<{ time: Time; value: number }> = [];
  const hist: Array<{ time: Time; value: number; color: string }> = [];
  if (bars.length < slow) return { dif, dea, hist };
  const kf = 2 / (fast + 1);
  const ks = 2 / (slow + 1);
  const ksig = 2 / (signal + 1);
  let emaF = bars[0].close;
  let emaS = bars[0].close;
  let emaD = 0;
  for (let i = 0; i < bars.length; i++) {
    emaF = i === 0 ? bars[i].close : bars[i].close * kf + emaF * (1 - kf);
    emaS = i === 0 ? bars[i].close : bars[i].close * ks + emaS * (1 - ks);
    const dVal = emaF - emaS;
    emaD = i === 0 ? dVal : dVal * ksig + emaD * (1 - ksig);
    if (i >= slow - 1) {
      const hVal = Number((dVal - emaD).toFixed(2));
      dif.push({ time: bars[i].time as Time, value: Number(dVal.toFixed(2)) });
      dea.push({ time: bars[i].time as Time, value: Number(emaD.toFixed(2)) });
      hist.push({
        time: bars[i].time as Time,
        value: hVal,
        color: hVal >= 0 ? "rgba(200, 55, 59, 0.65)" : "rgba(24, 121, 78, 0.65)",
      });
    }
  }
  return { dif, dea, hist };
}

function fmtVolumeLots(lots: number | undefined): string {
  if (lots === undefined || !Number.isFinite(lots)) return "—";
  return `${Math.round(lots).toLocaleString("en-US")} 張`;
}

/**
 * 純日 K 互動技術圖表（TradingView Lightweight Charts v5）
 * 支援：自訂三組均線參數、均線扣抵位置與價格標記、布林通道、外資／投信 20 日買進估算均價線、
 * 除權息事件標記，以及可切換之同步副圖（成交量 / KD / RSI / MACD）。
 */
export function StockPriceChart({
  stockId,
  stockName,
  market,
  stock,
  dataDate,
  ohlcv,
  chipDetail,
}: StockPriceChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const subContainerRef = useRef<HTMLDivElement>(null);

  const [shardBars, setShardBars] = useState<OhlcvBar[] | null>(null);
  const [loadingShard, setLoadingShard] = useState<boolean>(true);
  const [subInd, setSubInd] = useState<SubIndicator>("vol");

  // 自訂均線參數與疊圖開關
  const [maPeriods, setMaPeriods] = useState<[number, number, number]>([5, 20, 60]);
  const [maEnabled, setMaEnabled] = useState<[boolean, boolean, boolean]>([true, true, true]);
  const [showSettings, setShowSettings] = useState(false);
  const [showBoll, setShowBoll] = useState(false);
  const [showDeduction, setShowDeduction] = useState(false);
  const [showInstCost, setShowInstCost] = useState(false);
  const [hoverTime, setHoverTime] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingShard(true);
    setHoverTime(null);
    const prefix = stockId.slice(0, 2) || "00";
    fetchKlineShard(prefix).then((data) => {
      if (!active) return;
      const raw = data?.[stockId];
      if (raw && raw.length > 0) {
        setShardBars(
          raw.map(([t, o, h, l, c, v]) => ({
            time: t,
            open: o,
            high: h,
            low: l,
            close: c,
            volume: v,
          })),
        );
      } else {
        setShardBars(null);
      }
      setLoadingShard(false);
    });
    return () => {
      active = false;
    };
  }, [stockId]);

  const bars = useMemo<OhlcvBar[]>(() => {
    // 尚在載入分片歷史 K 線時不先畫 1 根半成品，避免剛進頁面閃現單根 K 線
    if (loadingShard) return [];

    const base: OhlcvBar[] =
      shardBars && shardBars.length > 0
        ? [...shardBars]
        : ohlcv && ohlcv.length > 0
        ? [...ohlcv]
        : [];

    if (stock && stock.close !== null && dataDate) {
      const o = stock.open ?? stock.close;
      const h = stock.high ?? Math.max(o, stock.close);
      const l = stock.low ?? Math.min(o, stock.close);
      const fallbackLots =
        stock.volume && stock.volume > 0
          ? Math.round(stock.volume / 1000)
          : stock.trade_value_m && stock.close > 0
          ? Math.round((stock.trade_value_m * 1000) / stock.close)
          : 0;
      const latest: OhlcvBar = {
        time: dataDate,
        open: o,
        high: h,
        low: l,
        close: stock.close,
        volume: fallbackLots,
      };
      if (base.length > 0 && base[base.length - 1].time === dataDate) {
        base[base.length - 1] = {
          ...latest,
          volume: (base[base.length - 1].volume ?? 0) > 0 ? base[base.length - 1].volume : latest.volume,
        };
      } else if (base.length === 0 || base[base.length - 1].time < dataDate) {
        base.push(latest);
      }
    }
    return base;
  }, [loadingShard, shardBars, ohlcv, stock, dataDate]);

  const maSeriesData = useMemo(
    () => [calcSma(bars, maPeriods[0]), calcSma(bars, maPeriods[1]), calcSma(bars, maPeriods[2])],
    [bars, maPeriods],
  );
  const bollData = useMemo(() => (showBoll ? calcBollinger(bars, 20, 2) : null), [bars, showBoll]);
  const kdData = useMemo(() => (subInd === "kd" ? calcKD(bars, 9) : null), [bars, subInd]);
  const rsiData = useMemo(
    () => (subInd === "rsi" ? { r6: calcRsi(bars, 6), r12: calcRsi(bars, 12) } : null),
    [bars, subInd],
  );
  const macdData = useMemo(() => (subInd === "macd" ? calcMacd(bars, 12, 26, 9) : null), [bars, subInd]);

  // 均線扣抵資訊（第 N 日前的收盤價即為明日均線扣抵值）
  const deductions = useMemo(() => {
    return maPeriods.map((p, idx) => {
      if (!maEnabled[idx] || bars.length < p) return null;
      const b = bars[bars.length - p];
      return { period: p, date: b.time, close: b.close, idx };
    });
  }, [bars, maPeriods, maEnabled]);

  const barIndexByTime = useMemo(() => {
    const m = new Map<string, number>();
    bars.forEach((b, i) => m.set(b.time, i));
    return m;
  }, [bars]);

  const maLookups = useMemo(() => {
    return maSeriesData.map((arr) => {
      const m = new Map<string, number>();
      arr.forEach((d) => m.set(String(d.time), d.value));
      return m;
    });
  }, [maSeriesData]);

  const maColors = isDark
    ? ["#60A5FA", "#F59E0B", "#A78BFA"]
    : ["#1E3A8A", "#D97706", "#7C3AED"];

  // 主圖與可選副圖建置與時間軸雙向同步
  useEffect(() => {
    const mainEl = mainContainerRef.current;
    if (!mainEl || bars.length === 0) return;

    const palette = isDark
      ? {
          bg: "#131722",
          text: "#94A3B8",
          grid: "rgba(42, 46, 57, 0.45)",
          border: "#2A2E39",
          crosshair: "#64748B",
          up: "#E55353",
          down: "#2EBD85",
          upVol: "rgba(229, 83, 83, 0.32)",
          downVol: "rgba(46, 189, 133, 0.32)",
          boll: "rgba(148, 163, 184, 0.55)",
        }
      : {
          bg: "#FFFFFF",
          text: "#64748B",
          grid: "rgba(226, 232, 240, 0.72)",
          border: "#E2E8F0",
          crosshair: "#94A3B8",
          up: "#C8373B",
          down: "#18794E",
          upVol: "rgba(200, 55, 59, 0.28)",
          downVol: "rgba(24, 121, 78, 0.28)",
          boll: "rgba(100, 116, 139, 0.55)",
        };

    const commonOpts = {
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: palette.crosshair,
          width: 1 as const,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#1E222D" : "#0F172A",
        },
        horzLine: {
          color: palette.crosshair,
          width: 1 as const,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#1E222D" : "#0F172A",
        },
      },
      timeScale: {
        borderColor: palette.border,
        timeVisible: false,
        rightOffset: 4,
        barSpacing: 7,
        minBarSpacing: 2.5,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: true,
      },
    };

    const mainChart = createChart(mainEl, {
      ...commonOpts,
      width: mainEl.clientWidth,
      height: mainEl.clientHeight,
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: { top: 0.08, bottom: subInd === "vol" ? 0.24 : 0.06 },
      },
    });

    const candleSeries = mainChart.addSeries(CandlestickSeries, {
      upColor: palette.up,
      downColor: palette.down,
      borderUpColor: palette.up,
      borderDownColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });
    candleSeries.setData(
      bars.map((b) => ({
        time: b.time as Time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      })),
    );

    // 標記除權息與均線扣抵位置
    const barSet = new Set(bars.map((b) => b.time));
    const markers: Array<{
      time: Time;
      position: "aboveBar" | "belowBar";
      color: string;
      shape: "arrowUp" | "arrowDown" | "circle";
      text: string;
    }> = [];

    if (chipDetail?.div) {
      for (const [dDate, amt, kind] of chipDetail.div) {
        if (barSet.has(dDate)) {
          markers.push({
            time: dDate as Time,
            position: "belowBar",
            color: isDark ? "#38BDF8" : "#0284C7",
            shape: "circle",
            text: `除${kind}${amt > 0 ? amt : ""}`,
          });
        }
      }
    }

    if (showDeduction) {
      for (const ded of deductions) {
        if (ded && barSet.has(ded.date)) {
          markers.push({
            time: ded.date as Time,
            position: "aboveBar",
            color: maColors[ded.idx],
            shape: "arrowDown",
            text: `MA${ded.period}扣`,
          });
        }
      }
    }

    if (markers.length > 0) {
      markers.sort((a, b) => String(a.time).localeCompare(String(b.time)));
      createSeriesMarkers(candleSeries, markers);
    }

    // 法人 20 日正買超加權估算均價線
    if (showInstCost && chipDetail?.summary) {
      if (chipDetail.summary.f_cost_20) {
        candleSeries.createPriceLine({
          price: chipDetail.summary.f_cost_20,
          color: palette.up,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `外資20D估`,
        });
      }
      if (chipDetail.summary.t_cost_20) {
        candleSeries.createPriceLine({
          price: chipDetail.summary.t_cost_20,
          color: isDark ? "#F59E0B" : "#D97706",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `投信20D估`,
        });
      }
    }

    // 成交量（當副圖為 vol 時內嵌主圖底部）
    if (subInd === "vol") {
      const volumeSeries = mainChart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "vol",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      mainChart.priceScale("vol").applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volumeSeries.setData(
        bars.map((b) => ({
          time: b.time as Time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? palette.upVol : palette.downVol,
        })),
      );
    }

    // 三組自訂均線
    maSeriesData.forEach((arr, idx) => {
      if (maEnabled[idx] && arr.length > 0) {
        const s = mainChart.addSeries(LineSeries, {
          color: maColors[idx],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(arr);
      }
    });

    // 布林通道（20, 2σ）
    if (showBoll && bollData && bollData.upper.length > 0) {
      const upS = mainChart.addSeries(LineSeries, {
        color: palette.boll,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      upS.setData(bollData.upper);
      const loS = mainChart.addSeries(LineSeries, {
        color: palette.boll,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      loS.setData(bollData.lower);
    }

    // 同步副圖（KD / RSI / MACD）
    let subChart: IChartApi | null = null;
    const subEl = subContainerRef.current;
    if (subInd !== "vol" && subEl) {
      subChart = createChart(subEl, {
        ...commonOpts,
        width: subEl.clientWidth,
        height: subEl.clientHeight,
        rightPriceScale: {
          borderColor: palette.border,
          scaleMargins: { top: 0.12, bottom: 0.12 },
        },
        timeScale: {
          ...commonOpts.timeScale,
          visible: true,
        },
      });
      mainChart.applyOptions({ timeScale: { visible: false } });

      if (subInd === "kd" && kdData) {
        const ks = subChart.addSeries(LineSeries, {
          color: maColors[0],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        ks.setData(kdData.kArr);
        ks.createPriceLine({ price: 80, color: palette.border, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" });
        ks.createPriceLine({ price: 20, color: palette.border, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" });
        const ds = subChart.addSeries(LineSeries, {
          color: maColors[1],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        ds.setData(kdData.dArr);
      } else if (subInd === "rsi" && rsiData) {
        const r6 = subChart.addSeries(LineSeries, {
          color: maColors[0],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        r6.setData(rsiData.r6);
        r6.createPriceLine({ price: 70, color: palette.border, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" });
        r6.createPriceLine({ price: 30, color: palette.border, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" });
        const r12 = subChart.addSeries(LineSeries, {
          color: maColors[1],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        r12.setData(rsiData.r12);
      } else if (subInd === "macd" && macdData) {
        const hs = subChart.addSeries(HistogramSeries, {
          priceLineVisible: false,
          lastValueVisible: false,
        });
        hs.setData(macdData.hist);
        const difS = subChart.addSeries(LineSeries, {
          color: maColors[0],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        difS.setData(macdData.dif);
        const deaS = subChart.addSeries(LineSeries, {
          color: maColors[1],
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        deaS.setData(macdData.dea);
      }

      // 雙向同步縮放與拖曳
      let syncing = false;
      mainChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (syncing || !r || !subChart) return;
        syncing = true;
        subChart.timeScale().setVisibleLogicalRange(r);
        syncing = false;
      });
      subChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (syncing || !r) return;
        syncing = true;
        mainChart.timeScale().setVisibleLogicalRange(r);
        syncing = false;
      });
    }

    if (bars.length > DEFAULT_VISIBLE_BARS) {
      const lr = { from: bars.length - DEFAULT_VISIBLE_BARS, to: bars.length + 3 };
      mainChart.timeScale().setVisibleLogicalRange(lr);
      subChart?.timeScale().setVisibleLogicalRange(lr);
    } else {
      mainChart.timeScale().fitContent();
      subChart?.timeScale().fitContent();
    }

    mainChart.subscribeCrosshairMove((param) => {
      setHoverTime(param.time ? String(param.time) : null);
    });

    const ro = new ResizeObserver(() => {
      if (mainEl.clientWidth > 0 && mainEl.clientHeight > 0) {
        mainChart.applyOptions({
          width: Math.floor(mainEl.clientWidth),
          height: Math.floor(mainEl.clientHeight),
        });
      }
      if (subChart && subEl && subEl.clientWidth > 0 && subEl.clientHeight > 0) {
        subChart.applyOptions({
          width: Math.floor(subEl.clientWidth),
          height: Math.floor(subEl.clientHeight),
        });
      }
    });
    ro.observe(mainEl);
    if (subEl) ro.observe(subEl);

    return () => {
      ro.disconnect();
      mainChart.remove();
      subChart?.remove();
    };
  }, [
    bars,
    isDark,
    maSeriesData,
    maEnabled,
    showBoll,
    bollData,
    showDeduction,
    deductions,
    showInstCost,
    chipDetail,
    subInd,
    kdData,
    rsiData,
    macdData,
  ]);

  const activeIdx =
    hoverTime !== null && barIndexByTime.has(hoverTime)
      ? (barIndexByTime.get(hoverTime) as number)
      : bars.length - 1;
  const activeBar = activeIdx >= 0 ? bars[activeIdx] : null;
  const prevClose = activeIdx > 0 ? bars[activeIdx - 1].close : null;
  const dayChgPct =
    activeBar && prevClose && prevClose > 0
      ? ((activeBar.close - prevClose) / prevClose) * 100
      : activeIdx === bars.length - 1
      ? stock?.ret_1d ?? null
      : null;

  const updateMaPeriod = (slot: 0 | 1 | 2, raw: string) => {
    const n = Math.max(2, Math.min(240, parseInt(raw, 10) || 5));
    setMaPeriods((prev) => {
      const next: [number, number, number] = [...prev] as [number, number, number];
      next[slot] = n;
      return next;
    });
  };

  return (
    <section
      className="overflow-hidden rounded-[4px]"
      style={{
        backgroundColor: "var(--bg-panel)",
        border: "1px solid var(--border-line)",
      }}
    >
      {/* 頂部精簡工具列：僅留標題、副圖滑動切換與「指標設定」收合按鈕 */}
      <div
        className="hairline-b flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5"
        style={{ backgroundColor: "var(--bg-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold" style={{ color: "var(--ink-primary)" }}>
            盤後日 K 線
          </span>
          <span className="font-mono text-xs tabular-nums" style={{ color: "var(--ink-muted)" }}>
            {market.toUpperCase()}:{stockId} · {stockName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 副圖滑動切換 */}
          <SlidingTabs<SubIndicator>
            variant="segment"
            ariaLabel="技術副圖切換"
            value={subInd}
            onChange={setSubInd}
            items={[
              { id: "vol", label: "量" },
              { id: "kd", label: "KD" },
              { id: "rsi", label: "RSI" },
              { id: "macd", label: "MACD" },
            ]}
          />

          {/* 收合式指標設定鈕（集中管理 MA、布林、扣抵、法人均價與天數） */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowSettings((v) => !v)}
            aria-expanded={showSettings}
            className="btn-outline-tactile inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 text-xs font-medium"
            style={{
              border: `1px solid ${showSettings ? "var(--accent)" : "var(--border-line)"}`,
              backgroundColor: showSettings ? "var(--accent-soft)" : "var(--bg-panel)",
              color: showSettings ? "var(--accent-ink)" : "var(--ink-primary)",
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>指標設定</span>
            <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
              ({maEnabled.filter(Boolean).length + (showBoll ? 1 : 0) + (showDeduction ? 1 : 0) + (showInstCost ? 1 : 0)})
            </span>
          </motion.button>
        </div>
      </div>

      {/* 漸進式展開：均線開關、疊圖選項與天數自訂（預設收合，點選平滑展開） */}
      <AnimatedDisclosure open={showSettings}>
        <div
          className="hairline-b space-y-2.5 px-4 py-3 text-xs"
          style={{ backgroundColor: "var(--bg-canvas)", color: "var(--ink-secondary)" }}
        >
          <div className="flex flex-wrap items-center gap-1.5 font-mono">
            <span className="mr-1 font-sans text-xs font-semibold" style={{ color: "var(--ink-primary)" }}>
              主圖疊加：
            </span>
            {([0, 1, 2] as const).map((idx) => (
              <motion.button
                key={idx}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() =>
                  setMaEnabled((prev) => {
                    const n: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
                    n[idx] = !n[idx];
                    return n;
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs transition-opacity"
                style={{
                  opacity: maEnabled[idx] ? 1 : 0.45,
                  border: `1px solid ${maEnabled[idx] ? "var(--border-strong)" : "var(--border-line)"}`,
                  backgroundColor: maEnabled[idx] ? "var(--bg-panel)" : "transparent",
                  color: maEnabled[idx] ? maColors[idx] : "var(--ink-muted)",
                }}
              >
                <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: maColors[idx] }} />
                MA{maPeriods[idx]}
              </motion.button>
            ))}

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowBoll((v) => !v)}
              className="cursor-pointer rounded-[4px] px-2.5 py-1 text-xs"
              style={{
                border: `1px solid ${showBoll ? "var(--accent)" : "var(--border-line)"}`,
                backgroundColor: showBoll ? "var(--accent-soft)" : "var(--bg-panel)",
                color: showBoll ? "var(--accent-ink)" : "var(--ink-secondary)",
              }}
            >
              布林通道
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowDeduction((v) => !v)}
              className="cursor-pointer rounded-[4px] px-2.5 py-1 text-xs"
              style={{
                border: `1px solid ${showDeduction ? "var(--accent)" : "var(--border-line)"}`,
                backgroundColor: showDeduction ? "var(--accent-soft)" : "var(--bg-panel)",
                color: showDeduction ? "var(--accent-ink)" : "var(--ink-secondary)",
              }}
            >
              均線扣抵
            </motion.button>

            {chipDetail?.summary && (chipDetail.summary.f_cost_20 || chipDetail.summary.t_cost_20) && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowInstCost((v) => !v)}
                className="cursor-pointer rounded-[4px] px-2.5 py-1 text-xs"
                style={{
                  border: `1px solid ${showInstCost ? "var(--accent)" : "var(--border-line)"}`,
                  backgroundColor: showInstCost ? "var(--accent-soft)" : "var(--bg-panel)",
                  color: showInstCost ? "var(--accent-ink)" : "var(--ink-secondary)",
                }}
              >
                法人 20 日均價
              </motion.button>
            )}
          </div>

          <div className="hairline-t flex flex-wrap items-center gap-3 pt-2.5">
            <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
              自訂均線天數：
            </span>
            {([0, 1, 2] as const).map((idx) => (
              <label key={idx} className="inline-flex items-center gap-1.5 font-mono">
                <span style={{ color: maColors[idx] }}>MA{idx + 1}</span>
                <input
                  type="number"
                  min={2}
                  max={240}
                  value={maPeriods[idx]}
                  onChange={(e) => updateMaPeriod(idx, e.target.value)}
                  className="h-7 w-16 rounded-[4px] px-2 text-right font-mono text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-panel)",
                    border: "1px solid var(--border-line)",
                    color: "var(--ink-primary)",
                  }}
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() => setMaPeriods([5, 20, 60])}
              className="cursor-pointer underline underline-offset-2"
              style={{ color: "var(--ink-muted)" }}
            >
              預設 5/20/60
            </button>
            <button
              type="button"
              onClick={() => setMaPeriods([10, 60, 120])}
              className="cursor-pointer underline underline-offset-2"
              style={{ color: "var(--ink-muted)" }}
            >
              中長線 10/60/120
            </button>
          </div>
        </div>
      </AnimatedDisclosure>

      {/* 即時十字線 OHLCV & 均線 & 扣抵讀數列 */}
      {activeBar && (
        <div
          className="hairline-b flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-1.5 font-mono text-[11px] tabular-nums"
          style={{ backgroundColor: "var(--bg-panel)", color: "var(--ink-secondary)" }}
        >
          <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
            {activeBar.time}
          </span>
          <span>
            開 <strong style={{ color: "var(--ink-primary)" }}>{fmtNum(activeBar.open)}</strong>
          </span>
          <span>
            高 <strong style={{ color: "var(--pos-ink)" }}>{fmtNum(activeBar.high)}</strong>
          </span>
          <span>
            低 <strong style={{ color: "var(--neg-ink)" }}>{fmtNum(activeBar.low)}</strong>
          </span>
          <span>
            收{" "}
            <strong
              style={{
                color:
                  dayChgPct !== null && dayChgPct > 0
                    ? "var(--pos-ink)"
                    : dayChgPct !== null && dayChgPct < 0
                    ? "var(--neg-ink)"
                    : "var(--ink-primary)",
              }}
            >
              {fmtNum(activeBar.close)}
            </strong>
          </span>
          {dayChgPct !== null && (
            <span
              className="font-semibold"
              style={{
                color:
                  dayChgPct > 0
                    ? "var(--pos-ink)"
                    : dayChgPct < 0
                    ? "var(--neg-ink)"
                    : "var(--ink-muted)",
              }}
            >
              ({fmtSigned(dayChgPct, 2, "%")})
            </span>
          )}
          <span>
            量 <strong style={{ color: "var(--ink-primary)" }}>{fmtVolumeLots(activeBar.volume)}</strong>
          </span>
          {([0, 1, 2] as const).map((idx) => {
            if (!maEnabled[idx]) return null;
            const v = maLookups[idx].get(activeBar.time);
            if (v === undefined) return null;
            return (
              <span key={idx} style={{ color: maColors[idx] }}>
                MA{maPeriods[idx]} {fmtNum(v)}
              </span>
            );
          })}
          {showDeduction &&
            deductions.map((ded) =>
              ded ? (
                <span key={`d-${ded.idx}`} style={{ color: maColors[ded.idx] }}>
                  MA{ded.period}扣抵 {fmtNum(ded.close)}
                </span>
              ) : null,
            )}
        </div>
      )}

      {/* 主 K 線畫布 */}
      <div className="relative h-[300px] w-full sm:h-[360px]">
        {loadingShard && bars.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div
              className="h-[85%] w-[94%] animate-pulse rounded-[4px]"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            />
          </div>
        ) : bars.length === 0 ? (
          <div
            className="flex h-full items-center justify-center text-xs"
            style={{ color: "var(--ink-muted)" }}
          >
            暫無歷史 K 線資料
          </div>
        ) : (
          <div ref={mainContainerRef} className="h-full w-full" />
        )}
      </div>

      {/* 同步技術副圖（KD / RSI / MACD） */}
      {subInd !== "vol" && bars.length > 0 && (
        <div className="hairline-t">
          <div
            className="flex items-center justify-between px-3.5 py-1 font-mono text-[10px]"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--ink-muted)" }}
          >
            <span>
              {subInd === "kd"
                ? "KD 隨機指標 (9, 3, 3) · 藍 K / 橘 D"
                : subInd === "rsi"
                ? "RSI 相對強弱 (6, 12) · 藍 RSI6 / 橘 RSI12"
                : "MACD (12, 26, 9) · 藍 DIF / 橘 DEA / 紅綠柱狀"}
            </span>
            <span>純公開公式前端計算</span>
          </div>
          <div ref={subContainerRef} className="h-[130px] w-full" />
        </div>
      )}

      {/* 底部精簡註記 */}
      <div
        className="hairline-t flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 text-[10px]"
        style={{ color: "var(--ink-muted)", backgroundColor: "var(--bg-subtle)" }}
      >
        <span>
          滾輪縮放 · 拖曳平移 · 懸停檢視每日 OHLCV
          {showInstCost ? " · 法人均價為近 20 日正買超收盤加權估算值" : ""}
        </span>
        <span>純日 K 線 · 紅漲綠跌</span>
      </div>
    </section>
  );
}
