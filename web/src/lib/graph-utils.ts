import type { GraphNeighbor } from "./types";

/**
 * 在全市場多維關聯圖上執行廣度優先搜尋（BFS），計算兩檔普通股之間的最短路徑（最多搜尋 5 跳）。
 */
export function findShortestGraphPath(
  startId: string,
  endId: string,
  neighborsMap: Record<string, GraphNeighbor[]>,
  maxHops = 5
): string[] | null {
  if (startId === endId) return [startId];
  if (!neighborsMap[startId] || !neighborsMap[endId]) return null;

  const visited = new Set<string>([startId]);
  const queue: { id: string; path: string[] }[] = [{ id: startId, path: [startId] }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.path.length > maxHops) continue;
    const nbrs = neighborsMap[cur.id] ?? [];
    for (const nb of nbrs) {
      if (nb.id === endId) {
        return [...cur.path, nb.id];
      }
      if (!visited.has(nb.id)) {
        visited.add(nb.id);
        queue.push({ id: nb.id, path: [...cur.path, nb.id] });
      }
    }
  }
  return null;
}

/**
 * 計算多檔普通股在關聯圖中的共同 1-hop 鄰居（依出現次數與平均關聯強度排序）。
 */
export function findCommonNeighbors(
  stockIds: string[],
  neighborsMap: Record<string, GraphNeighbor[]>
): { id: string; count: number; avgScore: number }[] {
  if (stockIds.length < 2) return [];
  const selectedSet = new Set(stockIds);
  const acc = new Map<string, { count: number; sumScore: number }>();

  for (const sid of stockIds) {
    const nbrs = neighborsMap[sid] ?? [];
    for (const nb of nbrs) {
      if (selectedSet.has(nb.id)) continue;
      const cur = acc.get(nb.id) ?? { count: 0, sumScore: 0 };
      cur.count += 1;
      cur.sumScore += nb.s;
      acc.set(nb.id, cur);
    }
  }

  return Array.from(acc.entries())
    .filter(([, v]) => v.count >= 2)
    .map(([id, v]) => ({
      id,
      count: v.count,
      avgScore: v.sumScore / v.count,
    }))
    .sort((a, b) => b.count - a.count || b.avgScore - a.avgScore)
    .slice(0, 12);
}
