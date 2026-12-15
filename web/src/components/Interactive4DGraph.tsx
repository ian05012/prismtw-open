"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type {
  GlobalEdge,
  GraphNeighbor,
  StockRecord,
  StructuralTwin,
} from "@/lib/types";
import { useTheme } from "@/lib/theme-context";

export interface GraphLayerConfig {
  showInd: boolean;
  showCorr: boolean;
  showChip: boolean;
  showLeadLag: boolean;
  showTwins: boolean;
  twoHop: boolean;
  minWeight: number;
}

interface SimNode {
  id: string;
  name: string;
  industry: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isCenter: boolean;
  hop: number;
  pagerank: number;
  ret1d: number | null;
  tradeValueM: number;
  isMajorLabel: boolean;
  pinned?: boolean;
}

interface SimEdge {
  source: string;
  target: string;
  dominant: "ind" | "corr" | "chip" | "ll" | "twin";
  weight: number;
  isDirected: boolean;
}

interface ClusterAnchor {
  industry: string;
  x: number;
  y: number;
  count: number;
}

// PrismTW OKLCH 校準專業色盤（日間：80% 中性灰白，未懸停低噪灰線，懸停／選中時高亮）
const LIGHT_PALETTE = {
  bg: "#F8FAFC",
  nodeFill: "#FFFFFF",
  nodeShadow: "rgba(15, 23, 42, 0.08)",
  centerFill: "#0F172A",
  centerStroke: "#0F172A",
  centerText: "#F8FAFC",
  nodeText: "#0F172A",
  labelText: "#1E293B",
  labelMuted: "#64748B",
  labelBg: "rgba(248, 250, 252, 0.94)",
  clusterTitle: "rgba(71, 85, 105, 0.52)",
  ringHalo: "rgba(30, 58, 138, 0.14)",
  edgeIdle: "#CBD5E1",
  prArcTrack: "#E2E8F0",
  edges: {
    ind: "#3A7696",
    corr: "#53669D",
    chip: "#3B7D64",
    ll: "#9A6832",
    twin: "#8A5577",
  },
  industries: [
    "#476E8C",
    "#5A6B94",
    "#467E68",
    "#966B3E",
    "#855A75",
    "#4E7C88",
    "#6B788E",
    "#6B8260",
    "#8F645B",
    "#64748B",
  ],
};

// PrismTW 夜間碳黑終端色盤（APCA 校準高對比）
const DARK_PALETTE = {
  bg: "#0B0E11",
  nodeFill: "#131722",
  nodeShadow: "rgba(0, 0, 0, 0.45)",
  centerFill: "#F1F5F9",
  centerStroke: "#F1F5F9",
  centerText: "#0B0E11",
  nodeText: "#F1F5F9",
  labelText: "#CBD5E1",
  labelMuted: "#94A3B8",
  labelBg: "rgba(11, 14, 17, 0.92)",
  clusterTitle: "rgba(169, 180, 194, 0.46)",
  ringHalo: "rgba(59, 130, 246, 0.22)",
  edgeIdle: "#3A4050",
  prArcTrack: "#2A2E39",
  edges: {
    ind: "#6BAED1",
    corr: "#889FDD",
    chip: "#6FB99D",
    ll: "#D3A067",
    twin: "#C98BB1",
  },
  industries: [
    "#6BAED1",
    "#889FDD",
    "#6FB99D",
    "#D3A067",
    "#C98BB1",
    "#6EA8B8",
    "#8D9BB0",
    "#8BA87D",
    "#C48C82",
    "#8294AB",
  ],
};

function hashIndustryColor(ind: string, palette: string[]): string {
  let h = 0;
  for (let i = 0; i < ind.length; i++) {
    h = (h * 31 + ind.charCodeAt(i)) >>> 0;
  }
  return palette[h % palette.length];
}

export function Interactive4DGraph({
  mode,
  centerId,
  stockMap,
  neighborsMap,
  twinsMap,
  globalEdges,
  topHubIds,
  config,
  onSelectNode,
  onFocusCenter,
  fillParent = false,
  compactLegend = false,
  globalLimit = 1000,
  globalIndustry = "ALL",
}: {
  mode: "ego" | "global";
  centerId: string;
  stockMap: Map<string, StockRecord>;
  neighborsMap: Record<string, GraphNeighbor[]>;
  twinsMap: Record<string, StructuralTwin[]>;
  globalEdges: GlobalEdge[];
  topHubIds: string[];
  config: GraphLayerConfig;
  onSelectNode: (stockId: string) => void;
  onFocusCenter: (stockId: string) => void;
  fillParent?: boolean;
  compactLegend?: boolean;
  globalLimit?: number;
  globalIndustry?: string;
}) {
  const { theme } = useTheme();
  const palette = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [hovered, setHovered] = useState<SimNode | null>(null);
  const [selectedId, setSelectedId] = useState<string>(centerId);
  const [cursorStyle, setCursorStyle] = useState<"default" | "pointer" | "grabbing">("default");
  const [dims, setDims] = useState({ w: 920, h: 600 });

  const cameraRef = useRef<{ scale: number; tx: number; ty: number }>({
    scale: 1,
    tx: 0,
    ty: 0,
  });

  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string>(centerId);
  const paletteRef = useRef(palette);
  const dimsRef = useRef(dims);
  const edgesRef = useRef<SimEdge[]>([]);
  const nodesRef = useRef<SimNode[]>([]);
  const clustersRef = useRef<ClusterAnchor[]>([]);
  const neighborLookupRef = useRef<Map<string, Set<string>>>(new Map());
  const energyRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(true);
  const pausedRef = useRef<boolean>(false);
  const wakeLoopRef = useRef<() => void>(() => {});

  const requestRender = useCallback(() => {
    dirtyRef.current = true;
    wakeLoopRef.current();
  }, []);

  const dragRef = useRef<{
    type: "none" | "node" | "pan" | "pinch";
    node: SimNode | null;
    startClientX: number;
    startClientY: number;
    offsetX: number;
    offsetY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
    lastWx: number;
    lastWy: number;
    lastTs: number;
    flingVx: number;
    flingVy: number;
    pinchStartDist: number;
    pinchStartScale: number;
    pinchMidX: number;
    pinchMidY: number;
  }>({
    type: "none",
    node: null,
    startClientX: 0,
    startClientY: 0,
    offsetX: 0,
    offsetY: 0,
    startTx: 0,
    startTy: 0,
    moved: false,
    lastWx: 0,
    lastWy: 0,
    lastTs: 0,
    flingVx: 0,
    flingVy: 0,
    pinchStartDist: 1,
    pinchStartScale: 1,
    pinchMidX: 0,
    pinchMidY: 0,
  });

  useEffect(() => {
    paletteRef.current = palette;
    requestRender();
  }, [palette, requestRender]);

  useEffect(() => {
    dimsRef.current = dims;
    requestRender();
  }, [dims, requestRender]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    requestRender();
  }, [selectedId, requestRender]);

  useEffect(() => {
    setSelectedId(centerId);
    selectedIdRef.current = centerId;
    requestRender();
  }, [centerId, requestRender]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = fillParent
          ? Math.max(460, Math.floor(entry.contentRect.height))
          : Math.max(400, Math.min(580, Math.floor(w * 0.58)));
        setDims((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fillParent]);

  const { topologyNodes, topologyEdges, topologyKey, nodeCount, edgeCount } = useMemo(() => {
    const nodeIds = new Map<string, { hop: number; isCenter: boolean }>();
    const edgeList: SimEdge[] = [];
    const seenPairs = new Set<string>();

    const pickDominant = (
      ind: number,
      corr: number,
      chip: number,
      ll: number
    ): { dom: SimEdge["dominant"] | null; w: number } => {
      const candidates: { dom: SimEdge["dominant"]; score: number }[] = [];
      if (config.showLeadLag && ll >= 0.2) candidates.push({ dom: "ll", score: Math.min(1, ll * 1.65) });
      if (config.showCorr && corr > 0.05) candidates.push({ dom: "corr", score: corr });
      if (config.showChip && chip > 0.05) candidates.push({ dom: "chip", score: chip * 0.92 });
      if (config.showInd && ind > 0.5) candidates.push({ dom: "ind", score: 0.72 });
      if (candidates.length === 0) return { dom: null, w: 0 };
      candidates.sort((a, b) => b.score - a.score);
      return { dom: candidates[0].dom, w: Math.min(1, candidates[0].score) };
    };

    if (mode === "ego") {
      if (stockMap.has(centerId)) {
        nodeIds.set(centerId, { hop: 0, isCenter: true });
      }
      const hop1 = neighborsMap[centerId] ?? [];
      for (const nb of hop1) {
        const llMax = Math.max(nb.ll_out, nb.ll_in);
        const { dom, w } = pickDominant(nb.ind, nb.corr, nb.chip, llMax);
        if (!dom || w < config.minWeight) continue;
        nodeIds.set(nb.id, { hop: 1, isCenter: false });
        const key = `${centerId}->${nb.id}`;
        seenPairs.add(key);
        edgeList.push({
          source: nb.ll_in > nb.ll_out && dom === "ll" ? nb.id : centerId,
          target: nb.ll_in > nb.ll_out && dom === "ll" ? centerId : nb.id,
          dominant: dom,
          weight: w,
          isDirected: dom === "ll",
        });
      }

      if (config.showTwins) {
        const twins = (twinsMap[centerId] ?? []).slice(0, 6);
        for (const tw of twins) {
          if (tw.sim < config.minWeight) continue;
          if (!nodeIds.has(tw.id)) {
            nodeIds.set(tw.id, { hop: 1, isCenter: false });
          }
          const key = `twin:${centerId}->${tw.id}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            edgeList.push({
              source: centerId,
              target: tw.id,
              dominant: "twin",
              weight: tw.sim,
              isDirected: false,
            });
          }
        }
      }

      const hop1Ids = Array.from(nodeIds.keys()).filter((id) => id !== centerId);
      for (const u of hop1Ids) {
        const uNbrs = (neighborsMap[u] ?? []).slice(0, config.twoHop ? 4 : 12);
        for (const nb of uNbrs) {
          const isExisting = nodeIds.has(nb.id);
          if (!isExisting && (!config.twoHop || nodeIds.size >= 34)) continue;
          const llMax = Math.max(nb.ll_out, nb.ll_in);
          const { dom, w } = pickDominant(nb.ind, nb.corr, nb.chip, llMax);
          if (!dom || w < Math.max(config.minWeight, 0.45)) continue;
          if (!isExisting) {
            nodeIds.set(nb.id, { hop: 2, isCenter: false });
          }
          const pairKey = [u, nb.id].sort().join("--");
          if (seenPairs.has(pairKey) || nb.id === centerId) continue;
          seenPairs.add(pairKey);
          edgeList.push({
            source: nb.ll_in > nb.ll_out && dom === "ll" ? nb.id : u,
            target: nb.ll_in > nb.ll_out && dom === "ll" ? u : nb.id,
            dominant: dom,
            weight: w * 0.85,
            isDirected: dom === "ll",
          });
        }
      }
    } else {
      const allActive: StockRecord[] = [];
      for (const s of stockMap.values()) {
        if (!s.flags.is_active_graph) continue;
        if (globalIndustry !== "ALL" && s.industry !== globalIndustry) continue;
        allActive.push(s);
      }
      allActive.sort((a, b) => {
        const sa = (a.gnn?.pagerank_pr ?? 0) * 1.2 + Math.log1p(a.trade_value_m) * 8;
        const sb = (b.gnn?.pagerank_pr ?? 0) * 1.2 + Math.log1p(b.trade_value_m) * 8;
        return sb - sa;
      });

      const chosen = allActive.slice(0, globalLimit);
      for (const s of chosen) {
        nodeIds.set(s.id, { hop: 1, isCenter: s.id === centerId });
      }

      const maxEdgesPerNode = chosen.length > 400 ? 2 : chosen.length > 180 ? 3 : 4;
      const effMinW = Math.max(config.minWeight, chosen.length > 400 ? 0.54 : 0.44);

      for (const s of chosen) {
        const nbrs = neighborsMap[s.id] ?? [];
        let added = 0;
        for (const nb of nbrs) {
          if (added >= maxEdgesPerNode) break;
          if (!nodeIds.has(nb.id) || nb.id === s.id) continue;
          const pairKey = [s.id, nb.id].sort().join("--");
          if (seenPairs.has(pairKey)) continue;
          const llMax = Math.max(nb.ll_out, nb.ll_in);
          const { dom, w } = pickDominant(nb.ind, nb.corr, nb.chip, llMax);
          if (!dom || w < effMinW) continue;
          seenPairs.add(pairKey);
          edgeList.push({
            source: nb.ll_in > nb.ll_out && dom === "ll" ? nb.id : s.id,
            target: nb.ll_in > nb.ll_out && dom === "ll" ? s.id : nb.id,
            dominant: dom,
            weight: w,
            isDirected: dom === "ll",
          });
          added++;
        }
      }

      for (const e of globalEdges) {
        if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) continue;
        const pairKey = [e.source, e.target].sort().join("--");
        if (seenPairs.has(pairKey)) continue;
        const llMax = Math.max(e.ll_out, e.ll_in);
        const { dom, w } = pickDominant(e.ind, e.corr, e.chip, llMax);
        if (!dom || w < config.minWeight) continue;
        seenPairs.add(pairKey);
        edgeList.push({
          source: e.ll_in > e.ll_out && dom === "ll" ? e.target : e.source,
          target: e.ll_in > e.ll_out && dom === "ll" ? e.source : e.target,
          dominant: dom,
          weight: w,
          isDirected: dom === "ll",
        });
      }
    }

    const list = Array.from(nodeIds.entries());
    const isLargeGlobal = mode === "global" && list.length > 60;

    const rankedForLabel = list
      .map(([id]) => stockMap.get(id))
      .filter((s): s is StockRecord => Boolean(s))
      .sort((a, b) => b.trade_value_m - a.trade_value_m);
    const majorLabelSet = new Set(rankedForLabel.slice(0, 18).map((s) => s.id));
    if (centerId) majorLabelSet.add(centerId);

    const nodesMeta = list.map(([id, meta], idx) => {
      const s = stockMap.get(id);
      const pr = s?.gnn?.pagerank_pr ?? 50;
      const tv = s?.trade_value_m ?? 0;
      // 權重階梯半徑（讓成交額/樞紐差異直覺可見）
      const scaleScore = Math.min(1, Math.log1p(tv) / 9.5);
      let radius = meta.isCenter
        ? 25
        : Math.max(12, Math.min(20, 11 + scaleScore * 7 + (pr / 100) * 3));
      if (isLargeGlobal) {
        radius = meta.isCenter ? 15 : 4.5 + scaleScore * 8.5;
      }
      return {
        id,
        name: s?.name ?? id,
        industry: s?.industry ?? "其他",
        isCenter: meta.isCenter,
        hop: meta.hop,
        radius,
        pagerank: pr,
        ret1d: s?.ret_1d ?? null,
        tradeValueM: tv,
        isMajorLabel: !isLargeGlobal || majorLabelSet.has(id),
        angle: (Math.PI * 2 * idx) / Math.max(1, list.length - 1),
      };
    });

    const key = `${mode}:${centerId}:${globalLimit}:${globalIndustry}:${config.showInd}:${config.showCorr}:${config.showChip}:${config.showLeadLag}:${config.showTwins}:${config.twoHop}:${config.minWeight}`;
    return {
      topologyNodes: nodesMeta,
      topologyEdges: edgeList,
      topologyKey: key,
      nodeCount: nodesMeta.length,
      edgeCount: edgeList.length,
    };
  }, [
    mode,
    centerId,
    stockMap,
    neighborsMap,
    twinsMap,
    globalEdges,
    topHubIds,
    config,
    globalLimit,
    globalIndustry,
  ]);

  const prevViewKeyRef = useRef<string>("");
  useEffect(() => {
    edgesRef.current = topologyEdges;

    const nbLookup = new Map<string, Set<string>>();
    for (const e of topologyEdges) {
      if (!nbLookup.has(e.source)) nbLookup.set(e.source, new Set());
      if (!nbLookup.has(e.target)) nbLookup.set(e.target, new Set());
      nbLookup.get(e.source)!.add(e.target);
      nbLookup.get(e.target)!.add(e.source);
    }
    neighborLookupRef.current = nbLookup;

    const { w, h } = dimsRef.current;
    const cx = w / 2;
    const cy = h / 2;

    const viewKey = `${mode}:${centerId}:${globalLimit}:${globalIndustry}`;
    const fullReset = prevViewKeyRef.current !== viewKey;
    prevViewKeyRef.current = viewKey;

    if (fullReset) {
      cameraRef.current = { scale: 1, tx: 0, ty: 0 };
    }

    const prevMap = new Map<string, SimNode>();
    if (!fullReset) {
      for (const n of nodesRef.current) prevMap.set(n.id, n);
    }

    const isLargeGlobal = mode === "global" && topologyNodes.length > 60;

    if (isLargeGlobal) {
      // 大世界空間展開（2.3x 寬鬆星系，放大時節點自然拉開、絕不擁擠！）
      const byInd = new Map<string, typeof topologyNodes>();
      for (const n of topologyNodes) {
        const arr = byInd.get(n.industry) ?? [];
        arr.push(n);
        byInd.set(n.industry, arr);
      }
      const indList = Array.from(byInd.entries()).sort((a, b) => b[1].length - a[1].length);

      const worldRadius = Math.max(760, Math.sqrt(topologyNodes.length) * 32);
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const anchors: ClusterAnchor[] = [];
      const nextNodes: SimNode[] = [];

      indList.forEach(([ind, members], cIdx) => {
        const frac = indList.length <= 1 ? 0 : Math.sqrt((cIdx + 0.6) / indList.length);
        const theta = cIdx * goldenAngle;
        const ax = cx + Math.cos(theta) * worldRadius * frac * 1.25;
        const ay = cy + Math.sin(theta) * worldRadius * frac * 0.92;
        anchors.push({ industry: ind, x: ax, y: ay, count: members.length });

        const sortedMembers = members.toSorted((a, b) => b.tradeValueM - a.tradeValueM);
        sortedMembers.forEach((m, mIdx) => {
          const existing = prevMap.get(m.id);
          if (existing) {
            nextNodes.push({ ...existing, radius: m.radius, isMajorLabel: m.isMajorLabel });
            return;
          }
          const subR = mIdx === 0 ? 0 : 20 + Math.sqrt(mIdx) * 19;
          const subTheta = mIdx * goldenAngle;
          nextNodes.push({
            id: m.id,
            name: m.name,
            industry: m.industry,
            x: ax + Math.cos(subTheta) * subR,
            y: ay + Math.sin(subTheta) * subR,
            vx: 0,
            vy: 0,
            radius: m.radius,
            isCenter: m.isCenter,
            hop: m.hop,
            pagerank: m.pagerank,
            ret1d: m.ret1d,
            tradeValueM: m.tradeValueM,
            isMajorLabel: m.isMajorLabel,
            pinned: false,
          });
        });
      });

      // O(N) 空間雜湊格防重疊
      const cellSize = 52;
      for (let step = 0; step < 14; step++) {
        const grid = new Map<string, number[]>();
        for (let i = 0; i < nextNodes.length; i++) {
          const n = nextNodes[i];
          const key = `${Math.floor(n.x / cellSize)},${Math.floor(n.y / cellSize)}`;
          const bucket = grid.get(key);
          if (bucket) bucket.push(i);
          else grid.set(key, [i]);
        }
        for (let i = 0; i < nextNodes.length; i++) {
          const a = nextNodes[i];
          const gx = Math.floor(a.x / cellSize);
          const gy = Math.floor(a.y / cellSize);
          for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
              const bucket = grid.get(`${gx + ox},${gy + oy}`);
              if (!bucket) continue;
              for (const j of bucket) {
                if (j <= i) continue;
                const b = nextNodes[j];
                const dx = b.x - a.x || 0.05;
                const dy = b.y - a.y || 0.05;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const minDist = a.radius + b.radius + 11;
                if (dist < minDist) {
                  const push = (minDist - dist) * 0.42;
                  const px = (dx / dist) * push;
                  const py = (dy / dist) * push;
                  a.x -= px;
                  a.y -= py;
                  b.x += px;
                  b.y += py;
                }
              }
            }
          }
        }
      }

      if (fullReset && nextNodes.length > 0) {
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;
        for (const n of nextNodes) {
          if (n.x - n.radius < minX) minX = n.x - n.radius;
          if (n.x + n.radius > maxX) maxX = n.x + n.radius;
          if (n.y - n.radius < minY) minY = n.y - n.radius;
          if (n.y + n.radius > maxY) maxY = n.y + n.radius;
        }
        const bw = Math.max(100, maxX - minX);
        const bh = Math.max(100, maxY - minY);
        const topSafe = 58;
        const bottomSafe = 44;
        const fitScale = Math.min(0.92, Math.min((w - 88) / bw, (h - topSafe - bottomSafe) / bh));
        cameraRef.current = {
          scale: fitScale,
          tx: w / 2 - ((minX + maxX) / 2) * fitScale,
          ty: topSafe + (h - topSafe - bottomSafe) / 2 - ((minY + maxY) / 2) * fitScale,
        };
      }

      clustersRef.current = anchors;
      nodesRef.current = nextNodes;
      energyRef.current = 0;
      requestRender();
      return;
    }

    // 個股局部網路或單一產業 <= 60 檔
    clustersRef.current = [];
    const nextNodes: SimNode[] = topologyNodes.map((m) => {
      const existing = prevMap.get(m.id);
      if (existing) {
        return { ...existing, isCenter: m.isCenter, hop: m.hop, radius: m.radius, isMajorLabel: true };
      }
      const dist = m.isCenter
        ? 0
        : m.hop === 1
        ? Math.min(w, h) * 0.29
        : Math.min(w, h) * 0.43;
      return {
        id: m.id,
        name: m.name,
        industry: m.industry,
        x: cx + Math.cos(m.angle) * dist,
        y: cy + Math.sin(m.angle) * dist,
        vx: 0,
        vy: 0,
        radius: m.radius,
        isCenter: m.isCenter,
        hop: m.hop,
        pagerank: m.pagerank,
        ret1d: m.ret1d,
        tradeValueM: m.tradeValueM,
        isMajorLabel: true,
        pinned: false,
      };
    });

    const preSteps = fullReset ? 48 : 12;
    for (let s = 0; s < preSteps; s++) {
      const alpha = 0.26 * Math.pow(0.96, s);
      const byId = new Map<string, SimNode>();
      for (const n of nextNodes) byId.set(n.id, n);

      for (let i = 0; i < nextNodes.length; i++) {
        for (let j = i + 1; j < nextNodes.length; j++) {
          const a = nextNodes[i];
          const b = nextNodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const distSq = dx * dx + dy * dy + 90;
          const dist = Math.sqrt(distSq);
          const minSep = a.radius + b.radius + 40;
          const repulse =
            (4600 / distSq) * alpha +
            (dist < minSep ? (minSep - dist) * 0.18 : 0);
          const fx = (dx / dist) * repulse;
          const fy = (dy / dist) * repulse;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      for (const e of topologyEdges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const targetDist = e.dominant === "twin" ? 158 : 132 + (1 - e.weight) * 70;
        const pull = (dist - targetDist) * 0.018 * alpha;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (const n of nextNodes) {
        if (n.pinned) continue;
        if (mode === "ego" && n.isCenter) {
          n.x = cx;
          n.y = cy;
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx += (cx - n.x) * 0.003 * alpha;
        n.vy += (cy - n.y) * 0.003 * alpha;
        n.vx *= 0.8;
        n.vy *= 0.8;
        n.x = Math.max(50, Math.min(w - 50, n.x + n.vx));
        n.y = Math.max(46, Math.min(h - 52, n.y + n.vy));
      }
    }

    nodesRef.current = nextNodes;
    energyRef.current = fullReset ? 0.12 : 0.05;
    requestRender();
  }, [topologyKey, topologyNodes, topologyEdges, mode, centerId, globalLimit, globalIndustry, requestRender]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const stepPhysics = () => {
      const nodes = nodesRef.current;
      const isDraggingNode = dragRef.current.type === "node" && Boolean(dragRef.current.node);

      // 全市場大圖（> 60 節點）：支援單顆節點「甩出去」滑行慣性與柔和阻尼停下
      if (nodes.length > 60) {
        for (const n of nodes) {
          if (dragRef.current.node?.id === n.id) {
            n.vx = 0;
            n.vy = 0;
            continue;
          }
          if (Math.abs(n.vx) > 0.06 || Math.abs(n.vy) > 0.06) {
            n.x += n.vx;
            n.y += n.vy;
            n.vx *= 0.91;
            n.vy *= 0.91;
            if (Math.hypot(n.vx, n.vy) <= 0.08) {
              n.vx = 0;
              n.vy = 0;
            }
          }
        }
        return;
      }

      const alpha = energyRef.current;
      const hasKinetic = nodes.some((n) => Math.hypot(n.vx, n.vy) > 0.12);
      if (alpha < 0.003 && !isDraggingNode && !hasKinetic) return;

      const edges = edgesRef.current;
      const { w, h } = dimsRef.current;
      const cx = w / 2;
      const cy = h / 2;
      const effAlpha = isDraggingNode ? Math.max(alpha, 0.05) : alpha;

      const byId = new Map<string, SimNode>();
      for (const n of nodes) byId.set(n.id, n);

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const distSq = dx * dx + dy * dy + 90;
          const dist = Math.sqrt(distSq);
          const minSep = a.radius + b.radius + 40;
          const repulse =
            (4000 / distSq) * effAlpha +
            (dist < minSep ? (minSep - dist) * 0.14 : 0);
          const fx = (dx / dist) * repulse;
          const fy = (dy / dist) * repulse;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      for (const e of edges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const targetDist = e.dominant === "twin" ? 158 : 132 + (1 - e.weight) * 70;
        const pull = (dist - targetDist) * 0.015 * effAlpha;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (const n of nodes) {
        if (dragRef.current.node?.id === n.id || n.pinned) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        if (mode === "ego" && n.isCenter) {
          n.x += (cx - n.x) * 0.15;
          n.y += (cy - n.y) * 0.15;
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        const speed = Math.hypot(n.vx, n.vy);
        // 高速甩出時降低阻尼（0.91）呈現流暢滑行拋投手感；低速自然收斂（0.82）
        const damping = speed > 2.2 ? 0.91 : 0.82;
        n.vx += (cx - n.x) * 0.0024 * effAlpha;
        n.vy += (cy - n.y) * 0.0024 * effAlpha;
        n.vx *= damping;
        n.vy *= damping;

        let nx = n.x + n.vx;
        let ny = n.y + n.vy;
        const padX = 44;
        const padY = 44;
        if (nx < padX) {
          nx = padX;
          n.vx = Math.abs(n.vx) * 0.55;
        } else if (nx > w - padX) {
          nx = w - padX;
          n.vx = -Math.abs(n.vx) * 0.55;
        }
        if (ny < padY) {
          ny = padY;
          n.vy = Math.abs(n.vy) * 0.55;
        } else if (ny > h - padY) {
          ny = h - padY;
          n.vy = -Math.abs(n.vy) * 0.55;
        }
        n.x = nx;
        n.y = ny;
        if (Math.hypot(n.vx, n.vy) < 0.05 && effAlpha < 0.008) {
          n.vx = 0;
          n.vy = 0;
        }
      }

      if (!isDraggingNode) {
        energyRef.current *= 0.94;
      }
    };

    const draw = () => {
      const { w, h } = dimsRef.current;
      const pal = paletteRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const cam = cameraRef.current;
      ctx.save();
      ctx.translate(cam.tx, cam.ty);
      ctx.scale(cam.scale, cam.scale);

      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const isLargeGlobal = mode === "global" && nodes.length > 60;
      const byId = new Map<string, SimNode>();
      for (const n of nodes) byId.set(n.id, n);

      const hovId = hoveredIdRef.current;
      const selId = selectedIdRef.current;
      // 核心克制原則：未懸停時以低噪灰階主導；懸停某節點時高亮其 4D 莫蘭迪彩邊
      const activeFocusId = hovId ?? (!isLargeGlobal ? selId : null);
      const focusNeighbors = activeFocusId ? neighborLookupRef.current.get(activeFocusId) : null;

      // 收集產業星團水印（鳥瞰階段顯示，加入螢幕碰撞偵測與頂部圖例安全區，徹底防止文字重疊與裁切）
      const clusterScreenLabels: { text: string; sx: number; sy: number }[] = [];
      if (isLargeGlobal && clustersRef.current.length > 0 && cam.scale < 1.25 && !hovId) {
        const placedClusterBoxes: Array<[number, number, number, number]> = [];
        const sortedClusters = clustersRef.current.toSorted((a, b) => b.count - a.count);
        for (const cl of sortedClusters) {
          if (cl.count < 16) continue;
          const offsetR = 24 + Math.sqrt(cl.count) * 19;
          const sx = cl.x * cam.scale + cam.tx;
          const sy = (cl.y - offsetR) * cam.scale + cam.ty;
          if (sx < 64 || sx > w - 64 || sy < 64 || sy > h - 42) continue;
          const labelText = `${cl.industry} · ${cl.count}`;
          const estHalfW = Math.max(44, labelText.length * 5.6);
          const bx1 = sx - estHalfW;
          const bx2 = sx + estHalfW;
          const by1 = sy - 11;
          const by2 = sy + 11;
          const collides = placedClusterBoxes.some(
            (b) => bx1 - 10 < b[2] && bx2 + 10 > b[0] && by1 - 8 < b[3] && by2 + 8 > b[1]
          );
          if (collides) continue;
          placedClusterBoxes.push([bx1, by1, bx2, by2]);
          clusterScreenLabels.push({ text: labelText, sx, sy });
          if (clusterScreenLabels.length >= 10) break;
        }
      }

      // 1. 繪製連線（平時低飽和灰階克制，懸停/聚焦以莫蘭迪維度色高亮；先後連動採動態流動箭頭）
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const flowPhase = reducedMotion ? 0.35 : ((performance.now() * 0.00042) % 1);
      const invScale = 1 / Math.pow(Math.max(0.5, cam.scale), 0.78);

      for (const e of edges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const isHighlighted = Boolean(
          activeFocusId && (a.id === activeFocusId || b.id === activeFocusId)
        );
        const isFlowingLL = e.isDirected && (isHighlighted || !hovId);
        const color = isHighlighted || e.isDirected ? pal.edges[e.dominant] : pal.edgeIdle;

        const alpha = isHighlighted
          ? 0.92
          : e.isDirected
          ? hovId
            ? isLargeGlobal
              ? 0.05
              : 0.14
            : isLargeGlobal
            ? 0.34
            : 0.52
          : hovId
          ? isLargeGlobal
            ? 0.03
            : 0.09
          : isLargeGlobal
          ? 0.14
          : 0.30;

        ctx.save();
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);

        if (e.isDirected && dist > 1) {
          const ux = dx / dist;
          const uy = dy / dist;
          const angle = Math.atan2(dy, dx);
          const startPad = a.radius + 3;
          const endPad = b.radius + 5;
          const span = dist - startPad - endPad;

          // 底層細實線軌道
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha * 0.38;
          ctx.lineWidth = (isHighlighted ? 1.5 : 1.0) * invScale;
          ctx.stroke();

          // 流動虛線脈衝（由領先股 source 流向跟隨股 target）
          ctx.beginPath();
          ctx.setLineDash([7 * invScale, 7 * invScale]);
          ctx.lineDashOffset = -(flowPhase * 28 * invScale);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = (isHighlighted ? 2.1 + e.weight * 0.8 : isLargeGlobal ? 0.95 : 1.35) * invScale;
          ctx.stroke();
          ctx.setLineDash([]);

          // 沿線滑動的動態方向箭頭（Chevrons）
          if (isFlowingLL && span > 26 && (!isLargeGlobal || isHighlighted || dist > 65)) {
            const count = isHighlighted && span > 90 ? 3 : 2;
            const chevLen = (isHighlighted ? 6.5 : 5.0) * invScale;
            for (let k = 0; k < count; k++) {
              const t = (flowPhase + k / count) % 1;
              const edgeFade = Math.min(1, t * 5, (1 - t) * 5);
              const px = a.x + ux * (startPad + span * t);
              const py = a.y + uy * (startPad + span * t);
              ctx.beginPath();
              ctx.moveTo(px + ux * (chevLen * 0.35), py + uy * (chevLen * 0.35));
              ctx.lineTo(
                px - chevLen * Math.cos(angle - 0.52),
                py - chevLen * Math.sin(angle - 0.52)
              );
              ctx.lineTo(
                px - chevLen * 0.55 * ux,
                py - chevLen * 0.55 * uy
              );
              ctx.lineTo(
                px - chevLen * Math.cos(angle + 0.52),
                py - chevLen * Math.sin(angle + 0.52)
              );
              ctx.closePath();
              ctx.fillStyle = color;
              ctx.globalAlpha = Math.min(1, alpha * 1.15) * edgeFade;
              ctx.fill();
            }
          }

          // 終點清晰實心箭頭（緊貼跟隨股邊緣，縮放不失真）
          if (isHighlighted || !isLargeGlobal) {
            const tipX = b.x - ux * (b.radius + 3.5);
            const tipY = b.y - uy * (b.radius + 3.5);
            const headLen = (isHighlighted ? 9.5 : 7.0) * invScale;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(tipX - headLen * Math.cos(angle - 0.42), tipY - headLen * Math.sin(angle - 0.42));
            ctx.lineTo(tipX - headLen * Math.cos(angle + 0.42), tipY - headLen * Math.sin(angle + 0.42));
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.globalAlpha = Math.min(1, alpha * 1.08);
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          if (e.dominant === "twin" && isHighlighted) {
            ctx.setLineDash([4, 3]);
          }
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth =
            (isHighlighted ? 1.7 + e.weight * 0.9 : isLargeGlobal ? 0.55 : 0.95) * invScale;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. 繪製具層次與權重進度環的專業節點（不再是單調線框白圓圈）
      const labelCandidates: {
        node: SimNode;
        priority: number;
        sx: number;
        sy: number;
        sr: number;
      }[] = [];

      for (const n of nodes) {
        const isSel = n.id === selId;
        const isHov = n.id === hovId;
        const isAdj = Boolean(focusNeighbors && focusNeighbors.has(n.id));
        const dimmed = Boolean(hovId && !isHov && !isAdj && !n.isCenter);
        const indColor = hashIndustryColor(n.industry, pal.industries);

        const drawR = isLargeGlobal
          ? n.radius / Math.pow(Math.max(0.75, cam.scale), 0.48)
          : n.radius;

        ctx.save();
        if (dimmed) ctx.globalAlpha = isLargeGlobal ? 0.16 : 0.28;

        // 柔和物理偏移微陰影（立體層次，非發光）
        if (!isLargeGlobal || isHov || isSel || n.isMajorLabel) {
          ctx.shadowColor = pal.nodeShadow;
          ctx.shadowBlur = isLargeGlobal ? 4 : 8;
          ctx.shadowOffsetY = isLargeGlobal ? 1.5 : 2.5;
        }

        // 主節點圓體
        ctx.beginPath();
        ctx.arc(n.x, n.y, drawR, 0, Math.PI * 2);
        if (isLargeGlobal) {
          ctx.fillStyle = isHov || isSel ? pal.centerFill : indColor;
        } else {
          ctx.fillStyle = n.isCenter ? pal.centerFill : pal.nodeFill;
        }
        ctx.fill();

        // 清除陰影再畫外框與 PageRank 權重進度弧
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        if (!isLargeGlobal) {
          // 細灰底環
          ctx.beginPath();
          ctx.arc(n.x, n.y, drawR, 0, Math.PI * 2);
          ctx.lineWidth = n.isCenter ? 2 : 1.5;
          ctx.strokeStyle = n.isCenter ? pal.centerStroke : pal.prArcTrack;
          ctx.stroke();

          // 外圈 PageRank 權重進度弧（用幾何弧長直接傳達節點在網路中的權重！）
          if (!n.isCenter && n.pagerank > 0) {
            const arcAngle = (Math.min(100, n.pagerank) / 100) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(n.x, n.y, drawR + 0.5, -Math.PI / 2, -Math.PI / 2 + arcAngle);
            ctx.lineWidth = isHov || isSel ? 2.6 : 2.0;
            ctx.strokeStyle = indColor;
            ctx.stroke();
          }

          // 圓內等寬代號
          ctx.textAlign = "center";
          ctx.fillStyle = n.isCenter ? pal.centerText : pal.nodeText;
          ctx.font = n.isCenter ? "700 10.5px monospace" : "600 9.5px monospace";
          ctx.fillText(n.id, n.x, n.y + 3.5);
        } else {
          ctx.beginPath();
          ctx.arc(n.x, n.y, drawR, 0, Math.PI * 2);
          ctx.lineWidth = (isHov || isSel ? 2 : 0.75) / Math.pow(Math.max(0.6, cam.scale), 0.6);
          ctx.strokeStyle = isHov || isSel ? pal.centerStroke : pal.bg;
          ctx.stroke();
        }

        ctx.restore();

        // 螢幕投影座標 + 視窗裁切
        const sx = n.x * cam.scale + cam.tx;
        const sy = n.y * cam.scale + cam.ty;
        const sr = drawR * cam.scale;
        if (sx < 16 || sx > w - 16 || sy < 16 || sy > h - 24) continue;

        if (isLargeGlobal) {
          if (hovId && !isHov && !isAdj) continue;
          const priority =
            (isHov ? 100000 : 0) +
            (isSel ? 40000 : 0) +
            (isAdj ? 20000 : 0) +
            (n.isMajorLabel ? 4000 : 0) +
            n.tradeValueM;
          labelCandidates.push({ node: n, priority, sx, sy, sr });
        } else {
          labelCandidates.push({
            node: n,
            priority: (isHov ? 10000 : 0) + (n.isCenter ? 5000 : 0) + n.pagerank,
            sx,
            sy,
            sr,
          });
        }
      }

      ctx.restore(); // 結束世界空間變換 -> 切回「螢幕空間」繪製定尺寸、零爆炸標籤！

      // 3. 產業星團水印（固定 10.5px，不重疊碰撞）
      const placedBoxes: [number, number, number, number][] = [];
      if (clusterScreenLabels.length > 0) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "600 10.5px sans-serif";
        ctx.fillStyle = pal.clusterTitle;
        for (const cl of clusterScreenLabels) {
          const tw = ctx.measureText(cl.text).width;
          const bx1 = cl.sx - tw / 2;
          const by1 = cl.sy - 10;
          const bx2 = cl.sx + tw / 2;
          const by2 = cl.sy + 3;
          let hit = false;
          for (const b of placedBoxes) {
            if (bx1 - 16 < b[2] && bx2 + 16 > b[0] && by1 - 10 < b[3] && by2 + 10 > b[1]) {
              hit = true;
              break;
            }
          }
          if (hit) continue;
          placedBoxes.push([bx1, by1, bx2, by2]);
          ctx.fillText(cl.text, cl.sx, cl.sy);
        }
        ctx.restore();
      }

      // 4. 嚴格防爆炸螢幕標籤渲染（寬鬆呼吸邊距 + 最大數量上限，永遠像 Google Maps 一樣清爽！）
      labelCandidates.sort((a, b) => b.priority - a.priority);
      const maxLabels = isLargeGlobal ? (hovId ? 12 : 24) : 40;
      const padX = isLargeGlobal ? 26 : 6;
      const padY = isLargeGlobal ? 16 : 4;
      let drawnCount = 0;

      for (const item of labelCandidates) {
        if (drawnCount >= maxLabels) break;
        const n = item.node;
        const isSel = n.id === selId;
        const isHov = n.id === hovId;
        const fontSize = isHov || isSel ? 11 : 10;
        const text = isLargeGlobal ? `${n.id} ${n.name}` : n.name;

        ctx.font =
          n.isCenter || isSel || isHov
            ? `700 ${fontSize}px sans-serif`
            : `500 ${fontSize}px sans-serif`;
        const tw = ctx.measureText(text).width;
        const boxW = tw + 8;
        const boxH = fontSize + 5;
        const bx1 = item.sx - boxW / 2;
        const by1 = item.sy + item.sr + 4;
        const bx2 = bx1 + boxW;
        const by2 = by1 + boxH;

        if (!isHov) {
          let collides = false;
          for (let k = 0; k < placedBoxes.length; k++) {
            const b = placedBoxes[k];
            if (
              bx1 - padX < b[2] &&
              bx2 + padX > b[0] &&
              by1 - padY < b[3] &&
              by2 + padY > b[1]
            ) {
              collides = true;
              break;
            }
          }
          if (collides) continue;
        }

        placedBoxes.push([bx1, by1, bx2, by2]);
        drawnCount++;

        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = pal.labelBg;
        ctx.fillRect(bx1, by1, boxW, boxH);
        ctx.fillStyle = isHov || isSel || n.isCenter ? pal.nodeText : pal.labelText;
        ctx.fillText(text, item.sx, by1 + fontSize + 1);
        ctx.restore();
      }
    };

    const hasActivePhysics = () => {
      const nodes = nodesRef.current;
      const hasKinetic = nodes.some((n) => Math.hypot(n.vx, n.vy) > 0.08);
      if (nodes.length > 60) return hasKinetic;
      const isDraggingNode = dragRef.current.type === "node" && Boolean(dragRef.current.node);
      return energyRef.current >= 0.003 || isDraggingNode || hasKinetic;
    };

    const hasFlowingDirectedEdges = () => {
      if (
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        return false;
      }
      return edgesRef.current.some((e) => e.isDirected);
    };

    const loop = () => {
      rafId = 0;
      if (pausedRef.current || document.hidden) return;
      const physicsRunning = hasActivePhysics();
      const flowRunning = hasFlowingDirectedEdges();
      if (physicsRunning) {
        stepPhysics();
      }
      if (physicsRunning || flowRunning || dirtyRef.current) {
        dirtyRef.current = false;
        draw();
      }
      if (hasActivePhysics() || flowRunning || dirtyRef.current) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const wake = () => {
      if (pausedRef.current || document.hidden) return;
      if (!rafId) {
        rafId = requestAnimationFrame(loop);
      }
    };

    wakeLoopRef.current = wake;
    dirtyRef.current = true;
    wake();

    // 高效背景節能：分頁隱藏或畫布離開可視區域時完全停止 rAF 迴圈
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        dirtyRef.current = true;
        wake();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const containerEl = containerRef.current;
    let io: IntersectionObserver | null = null;
    const onContentVisibilityChange = (e: Event) => {
      const skipped = Boolean((e as Event & { skipped?: boolean }).skipped);
      pausedRef.current = skipped;
      if (skipped) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        dirtyRef.current = true;
        wake();
      }
    };

    if (containerEl) {
      const supportsCV = "contentVisibility" in document.documentElement.style;
      if (supportsCV) {
        containerEl.addEventListener(
          "contentvisibilityautostatechange",
          onContentVisibilityChange
        );
      } else if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver(
          (entries) => {
            const visible = entries.some((en) => en.isIntersecting);
            pausedRef.current = !visible;
            if (!visible && rafId) {
              cancelAnimationFrame(rafId);
              rafId = 0;
            } else if (visible) {
              dirtyRef.current = true;
              wake();
            }
          },
          { rootMargin: "200px" }
        );
        io.observe(containerEl);
      }
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      wakeLoopRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (containerEl) {
        containerEl.removeEventListener(
          "contentvisibilityautostatechange",
          onContentVisibilityChange
        );
      }
      io?.disconnect();
    };
  }, [mode]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0, wx: 0, wy: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      sx,
      sy,
      wx: (sx - cam.tx) / cam.scale,
      wy: (sy - cam.ty) / cam.scale,
    };
  }, []);

  const findHitNode = useCallback((wx: number, wy: number): SimNode | null => {
    const nodes = nodesRef.current;
    const pad = Math.max(5, 8 / cameraRef.current.scale);
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      const hitR = n.radius + pad;
      if (dx * dx + dy * dy <= hitR * hitR) {
        return n;
      }
    }
    return null;
  }, []);

  const zoomBy = useCallback((factor: number, anchorX?: number, anchorY?: number) => {
    const cam = cameraRef.current;
    const nextScale = Math.max(0.28, Math.min(5.5, cam.scale * factor));
    const ax = anchorX ?? dimsRef.current.w / 2;
    const ay = anchorY ?? dimsRef.current.h / 2;
    const ratio = nextScale / cam.scale;
    cam.tx = ax - (ax - cam.tx) * ratio;
    cam.ty = ay - (ay - cam.ty) * ratio;
    cam.scale = nextScale;
    requestRender();
  }, [requestRender]);

  const resetView = useCallback(() => {
    const nodes = nodesRef.current;
    const { w, h } = dimsRef.current;
    if (mode === "global" && nodes.length > 60) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const n of nodes) {
        if (n.x - n.radius < minX) minX = n.x - n.radius;
        if (n.x + n.radius > maxX) maxX = n.x + n.radius;
        if (n.y - n.radius < minY) minY = n.y - n.radius;
        if (n.y + n.radius > maxY) maxY = n.y + n.radius;
      }
      const bw = Math.max(100, maxX - minX);
      const bh = Math.max(100, maxY - minY);
      const fitScale = Math.min(0.95, Math.min((w - 88) / bw, (h - 96) / bh));
      cameraRef.current = {
        scale: fitScale,
        tx: w / 2 - ((minX + maxX) / 2) * fitScale,
        ty: h / 2 - ((minY + maxY) / 2) * fitScale,
      };
      requestRender();
      return;
    }
    cameraRef.current = { scale: 1, tx: 0, ty: 0 };
    for (const n of nodes) n.pinned = false;
    energyRef.current = 0.12;
    requestRender();
  }, [mode, requestRender]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      if (!fillParent) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomBy(factor, sx, sy);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [fillParent, zoomBy]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="圖神經網路關聯結構互動畫布"
      className={`relative w-full overflow-hidden select-none ${fillParent ? "h-full" : ""}`}
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <canvas
        ref={canvasRef}
        style={{ height: fillParent ? "100%" : dims.h, cursor: cursorStyle, touchAction: "none" }}
        className="block w-full"
        onMouseDown={(e) => {
          const { wx, wy } = screenToWorld(e.clientX, e.clientY);
          const hit = findHitNode(wx, wy);
          const now = performance.now();
          if (hit) {
            hit.vx = 0;
            hit.vy = 0;
            dragRef.current = {
              type: "node",
              node: hit,
              startClientX: e.clientX,
              startClientY: e.clientY,
              offsetX: hit.x - wx,
              offsetY: hit.y - wy,
              startTx: cameraRef.current.tx,
              startTy: cameraRef.current.ty,
              moved: false,
              lastWx: wx,
              lastWy: wy,
              lastTs: now,
              flingVx: 0,
              flingVy: 0,
              pinchStartDist: 1,
              pinchStartScale: 1,
              pinchMidX: 0,
              pinchMidY: 0,
            };
            setCursorStyle("grabbing");
            setSelectedId(hit.id);
            selectedIdRef.current = hit.id;
            onSelectNode(hit.id);
          } else if (fillParent) {
            dragRef.current = {
              type: "pan",
              node: null,
              startClientX: e.clientX,
              startClientY: e.clientY,
              offsetX: 0,
              offsetY: 0,
              startTx: cameraRef.current.tx,
              startTy: cameraRef.current.ty,
              moved: false,
              lastWx: wx,
              lastWy: wy,
              lastTs: now,
              flingVx: 0,
              flingVy: 0,
              pinchStartDist: 1,
              pinchStartScale: 1,
              pinchMidX: 0,
              pinchMidY: 0,
            };
            setCursorStyle("grabbing");
          }
        }}
        onMouseMove={(e) => {
          const d = dragRef.current;
          if (d.type === "node" && d.node) {
            const distMoved = Math.hypot(
              e.clientX - d.startClientX,
              e.clientY - d.startClientY
            );
            if (distMoved > 3) {
              d.moved = true;
              const { wx, wy } = screenToWorld(e.clientX, e.clientY);
              const now = performance.now();
              const dt = Math.max(4, now - d.lastTs);
              const instVx = ((wx - d.lastWx) / dt) * 16.67;
              const instVy = ((wy - d.lastWy) / dt) * 16.67;
              d.flingVx = d.flingVx * 0.55 + instVx * 0.45;
              d.flingVy = d.flingVy * 0.55 + instVy * 0.45;
              d.lastWx = wx;
              d.lastWy = wy;
              d.lastTs = now;
              d.node.x = wx + d.offsetX;
              d.node.y = wy + d.offsetY;
              d.node.pinned = true;
              energyRef.current = Math.max(energyRef.current, 0.06);
              requestRender();
            }
            return;
          }
          if (d.type === "pan") {
            cameraRef.current.tx = d.startTx + (e.clientX - d.startClientX);
            cameraRef.current.ty = d.startTy + (e.clientY - d.startClientY);
            requestRender();
            return;
          }

          const { wx, wy } = screenToWorld(e.clientX, e.clientY);
          const hit = findHitNode(wx, wy);
          const nextId = hit ? hit.id : null;
          if (hoveredIdRef.current !== nextId) {
            hoveredIdRef.current = nextId;
            setHovered(hit ? { ...hit } : null);
            setCursorStyle(hit ? "pointer" : "default");
            requestRender();
          }
        }}
        onMouseUp={() => {
          const d = dragRef.current;
          if (d.type === "node" && d.node && d.moved) {
            const staleMs = performance.now() - d.lastTs;
            const speed = staleMs < 110 ? Math.hypot(d.flingVx, d.flingVy) : 0;
            if (speed > 1.2) {
              // 甩出節點：解除固定並賦予慣性拋投速度，觸發物理滑行與彈回
              d.node.pinned = false;
              const cap = 34;
              d.node.vx = Math.max(-cap, Math.min(cap, d.flingVx * 1.15));
              d.node.vy = Math.max(-cap, Math.min(cap, d.flingVy * 1.15));
              energyRef.current = Math.max(energyRef.current, 0.42);
            } else {
              d.node.pinned = true;
              d.node.vx = 0;
              d.node.vy = 0;
            }
          }
          dragRef.current.type = "none";
          dragRef.current.node = null;
          setCursorStyle(hoveredIdRef.current ? "pointer" : "default");
          requestRender();
        }}
        onMouseLeave={() => {
          const d = dragRef.current;
          if (d.type === "node" && d.node && d.moved) {
            const staleMs = performance.now() - d.lastTs;
            const speed = staleMs < 110 ? Math.hypot(d.flingVx, d.flingVy) : 0;
            if (speed > 1.2) {
              d.node.pinned = false;
              const cap = 34;
              d.node.vx = Math.max(-cap, Math.min(cap, d.flingVx * 1.15));
              d.node.vy = Math.max(-cap, Math.min(cap, d.flingVy * 1.15));
              energyRef.current = Math.max(energyRef.current, 0.42);
            }
          }
          dragRef.current.type = "none";
          dragRef.current.node = null;
          hoveredIdRef.current = null;
          setHovered(null);
          setCursorStyle("default");
          requestRender();
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2 && fillParent) {
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            const rect = canvasRef.current?.getBoundingClientRect();
            if (!rect) return;
            const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
            dragRef.current = {
              ...dragRef.current,
              type: "pinch",
              node: null,
              pinchStartDist: dist,
              pinchStartScale: cameraRef.current.scale,
              pinchMidX: (t0.clientX + t1.clientX) / 2 - rect.left,
              pinchMidY: (t0.clientY + t1.clientY) / 2 - rect.top,
              startTx: cameraRef.current.tx,
              startTy: cameraRef.current.ty,
            };
            return;
          }
          if (e.touches.length === 1) {
            const t = e.touches[0];
            const { wx, wy } = screenToWorld(t.clientX, t.clientY);
            const hit = findHitNode(wx, wy);
            const now = performance.now();
            if (hit) {
              hit.vx = 0;
              hit.vy = 0;
              dragRef.current = {
                ...dragRef.current,
                type: "node",
                node: hit,
                startClientX: t.clientX,
                startClientY: t.clientY,
                offsetX: hit.x - wx,
                offsetY: hit.y - wy,
                moved: false,
                lastWx: wx,
                lastWy: wy,
                lastTs: now,
                flingVx: 0,
                flingVy: 0,
              };
              setSelectedId(hit.id);
              selectedIdRef.current = hit.id;
              onSelectNode(hit.id);
              requestRender();
            } else if (fillParent) {
              dragRef.current = {
                ...dragRef.current,
                type: "pan",
                node: null,
                startClientX: t.clientX,
                startClientY: t.clientY,
                startTx: cameraRef.current.tx,
                startTy: cameraRef.current.ty,
                moved: false,
              };
            }
          }
        }}
        onTouchMove={(e) => {
          const d = dragRef.current;
          if (d.type === "pinch" && e.touches.length === 2) {
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
            const nextScale = Math.max(0.28, Math.min(5.5, d.pinchStartScale * (dist / d.pinchStartDist)));
            const ratio = nextScale / d.pinchStartScale;
            cameraRef.current.scale = nextScale;
            cameraRef.current.tx = d.pinchMidX - (d.pinchMidX - d.startTx) * ratio;
            cameraRef.current.ty = d.pinchMidY - (d.pinchMidY - d.startTy) * ratio;
            requestRender();
            return;
          }
          if (e.touches.length !== 1) return;
          const t = e.touches[0];
          if (d.type === "node" && d.node) {
            const distMoved = Math.hypot(t.clientX - d.startClientX, t.clientY - d.startClientY);
            if (distMoved > 5) {
              d.moved = true;
              const { wx, wy } = screenToWorld(t.clientX, t.clientY);
              const now = performance.now();
              const dt = Math.max(4, now - d.lastTs);
              const instVx = ((wx - d.lastWx) / dt) * 16.67;
              const instVy = ((wy - d.lastWy) / dt) * 16.67;
              d.flingVx = d.flingVx * 0.55 + instVx * 0.45;
              d.flingVy = d.flingVy * 0.55 + instVy * 0.45;
              d.lastWx = wx;
              d.lastWy = wy;
              d.lastTs = now;
              d.node.x = wx + d.offsetX;
              d.node.y = wy + d.offsetY;
              d.node.pinned = true;
              energyRef.current = Math.max(energyRef.current, 0.06);
              requestRender();
            }
            return;
          }
          if (d.type === "pan") {
            cameraRef.current.tx = d.startTx + (t.clientX - d.startClientX);
            cameraRef.current.ty = d.startTy + (t.clientY - d.startClientY);
            requestRender();
          }
        }}
        onTouchEnd={() => {
          const d = dragRef.current;
          if (d.type === "node" && d.node && d.moved) {
            const staleMs = performance.now() - d.lastTs;
            const speed = staleMs < 120 ? Math.hypot(d.flingVx, d.flingVy) : 0;
            if (speed > 1.2) {
              d.node.pinned = false;
              const cap = 34;
              d.node.vx = Math.max(-cap, Math.min(cap, d.flingVx * 1.15));
              d.node.vy = Math.max(-cap, Math.min(cap, d.flingVy * 1.15));
              energyRef.current = Math.max(energyRef.current, 0.42);
            } else {
              d.node.pinned = true;
            }
          }
          dragRef.current.type = "none";
          dragRef.current.node = null;
          requestRender();
        }}
        onDoubleClick={(e) => {
          const { wx, wy } = screenToWorld(e.clientX, e.clientY);
          const hit = findHitNode(wx, wy);
          if (hit) onFocusCenter(hit.id);
        }}
      />

      {/* 左上角極簡文字圖例（去厚重膠囊框，單純細線浮層） */}
      <div
        className="pointer-events-none absolute left-3 top-2.5 flex flex-wrap items-center gap-3 px-2 py-1 text-[11px]"
        style={{
          backgroundColor: "var(--bg-panel)",
          border: "1px solid var(--border-line)",
          color: "var(--ink-secondary)",
        }}
      >
        <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
          {nodeCount} 節點 / {edgeCount} 邊
        </span>
        <span className="h-3 w-px" style={{ backgroundColor: "var(--border-line)" }} />
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--dim-ind)" }} />
          同產業
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--dim-corr)" }} />
          價格連動
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--dim-chip)" }} />
          籌碼共現
        </span>
        {!compactLegend && (
          <>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--dim-ll)" }} />
              先後連動
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--dim-twin)" }} />
              相似標的
            </span>
          </>
        )}
      </div>

      {/* 左下角低調操作提示 */}
      <div
        className="pointer-events-none absolute bottom-2.5 left-3 hidden text-[11px] sm:block"
        style={{ color: "var(--ink-muted)" }}
      >
        {fillParent
          ? mode === "global"
            ? "滾輪縮放 · 懸停高亮關聯網 · 拖曳或甩出節點 · 雙擊進入個股網路"
            : "外弧代表核心位階 · 拖曳或甩出節點 · 滾輪縮放 · 雙擊切換中心"
          : "懸停檢視連線 · 拖曳微調節點"}
      </div>

      {/* 右下角縮放控制 */}
      {fillParent && (
        <div
          className="absolute bottom-2.5 right-3 inline-flex items-center"
          style={{
            backgroundColor: "var(--bg-panel)",
            border: "1px solid var(--border-line)",
          }}
        >
          <button
            type="button"
            onClick={() => zoomBy(1.22)}
            aria-label="放大"
            className="hairline-r cursor-pointer p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: "var(--ink-secondary)" }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.82)}
            aria-label="縮小"
            className="hairline-r cursor-pointer p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: "var(--ink-secondary)" }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="重設視角"
            className="cursor-pointer p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: "var(--ink-secondary)" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 右上角極簡懸停數據表（細線分隔，零灰底小卡片） */}
      {hovered && (
        <div
          className="pointer-events-none absolute right-3 top-2.5 w-48 p-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-panel)",
            border: "1px solid var(--border-strong)",
          }}
        >
          <div className="hairline-b flex items-baseline justify-between pb-1.5">
            <span className="font-mono font-bold" style={{ color: "var(--ink-primary)" }}>
              {hovered.id} {hovered.name}
            </span>
          </div>
          <div className="mt-1.5 space-y-1 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span style={{ color: "var(--ink-muted)" }}>產業</span>
              <span style={{ color: "var(--ink-secondary)" }}>{hovered.industry}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--ink-muted)" }}>核心位階</span>
              <span className="font-mono font-semibold" style={{ color: "var(--ink-primary)" }}>
                {hovered.pagerank.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--ink-muted)" }}>成交額</span>
              <span className="font-mono" style={{ color: "var(--ink-primary)" }}>
                {hovered.tradeValueM.toFixed(1)}M
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--ink-muted)" }}>日變動</span>
              <span
                className="font-mono font-semibold"
                style={{
                  color:
                    hovered.ret1d === null
                      ? "var(--ink-muted)"
                      : hovered.ret1d > 0
                      ? "var(--pos-ink)"
                      : hovered.ret1d < 0
                      ? "var(--neg-ink)"
                      : "var(--ink-muted)",
                }}
              >
                {hovered.ret1d !== null
                  ? `${hovered.ret1d > 0 ? "+" : ""}${hovered.ret1d.toFixed(2)}%`
                  : "—"}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
