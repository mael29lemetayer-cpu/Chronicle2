/**
 * Pure, deterministic Mindmap layout & anti-cluster engine.
 * Prevents stacked/overlapping nodes in Radial ("Around one"), Force, and Columns modes
 * using adaptive ring staggering and elliptical label-aware collision resolution.
 */
import type { Entry, Kind } from '../types/chronicle';

export interface MindmapSpacingConfig {
  /** Global node spacing spectrum multiplier (0.6 = tight, 1.2 = comfortable default, 2.4 = very spacious) */
  spacingScale: number;
  /** Hop-to-hop radial distance multiplier (0.7 .. 2.0, default 1.15) */
  ringGapScale: number;
  /** Runs deterministic collision separation so nodes & labels never pile on top of each other */
  preventOverlap: boolean;
  /** Automatically splits crowded radial rings (e.g. hubs like Klein) into staggered concentric sub-rings */
  staggerDenseRings: boolean;
  /** Optional relaxation iteration budget (defaults to 44; lower during live chapter scrubs for 60fps) */
  overlapIterations?: number;
}

export const DEFAULT_MINDMAP_SPACING_CONFIG: MindmapSpacingConfig = {
  spacingScale: 1.2,
  ringGapScale: 1.15,
  preventOverlap: true,
  staggerDenseRings: true,
};

export interface OverlapResolutionOptions {
  /** Minimum horizontal center-to-center clearance (accounts for node + text label width) */
  minDistX: number;
  /** Minimum vertical center-to-center clearance (accounts for node + label height) */
  minDistY: number;
  /** Optional anchored node ID that must stay fixed (e.g. focal root in radial mode) */
  anchorId?: string | null;
  /** Optional pinned node IDs that must not move */
  pinnedIds?: Set<string>;
  /** Number of relaxation iterations */
  iterations?: number;
}

export function clampSpacingConfig(
  partial?: Partial<MindmapSpacingConfig>,
): MindmapSpacingConfig {
  const spacingScale = Math.max(
    0.6,
    Math.min(2.4, Number(partial?.spacingScale ?? DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale)),
  );
  const ringGapScale = Math.max(
    0.7,
    Math.min(2.0, Number(partial?.ringGapScale ?? DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale)),
  );
  return {
    spacingScale: Number.isFinite(spacingScale) ? spacingScale : DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale,
    ringGapScale: Number.isFinite(ringGapScale) ? ringGapScale : DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale,
    preventOverlap: partial?.preventOverlap ?? DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap,
    staggerDenseRings: partial?.staggerDenseRings ?? DEFAULT_MINDMAP_SPACING_CONFIG.staggerDenseRings,
    overlapIterations: partial?.overlapIterations,
  };
}

/**
 * Deterministic elliptical/label-aware overlap resolver.
 * Guarantees pairwise separation so nodes & labels don't sit on top of one another,
 * while preserving relative angular/spatial structure and respecting pinned/anchor nodes.
 */
export function resolveNodeOverlaps(
  inputPositions: Map<string, { x: number; y: number }>,
  opts: OverlapResolutionOptions,
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  for (const [id, pt] of inputPositions.entries()) {
    result.set(id, { x: pt.x, y: pt.y });
  }
  const ids = Array.from(result.keys());
  if (ids.length <= 1) return result;

  const minX = Math.max(24, opts.minDistX);
  const minY = Math.max(24, opts.minDistY);
  const iterations = Math.max(1, Math.min(80, opts.iterations ?? 36));
  const anchorId = opts.anchorId ?? null;
  const pinnedIds = opts.pinnedIds ?? new Set<string>();

  for (let iter = 0; iter < iterations; iter++) {
    let anyMoved = false;

    for (let i = 0; i < ids.length; i++) {
      const idA = ids[i];
      const a = result.get(idA)!;
      const aFixed = idA === anchorId || pinnedIds.has(idA);

      for (let j = i + 1; j < ids.length; j++) {
        const idB = ids[j];
        const b = result.get(idB)!;
        const bFixed = idB === anchorId || pinnedIds.has(idB);
        if (aFixed && bFixed) continue;

        let dx = b.x - a.x;
        let dy = b.y - a.y;

        // Break exact superposition deterministically using index angle
        if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
          const fallbackAngle = ((i * 7 + j * 13) % 360) * (Math.PI / 180);
          dx = Math.cos(fallbackAngle) * 0.5;
          dy = Math.sin(fallbackAngle) * 0.5;
        }

        // Elliptical normalized distance where < 1 means label footprints overlap
        const nx = dx / minX;
        const ny = dy / minY;
        const normDistSq = nx * nx + ny * ny;

        if (normDistSq < 1) {
          const normDist = Math.sqrt(normDistSq) || 0.001;
          const overlap = (1 - normDist) * 0.55;
          const pushX = (nx / normDist) * minX * overlap;
          const pushY = (ny / normDist) * minY * overlap;

          if (aFixed) {
            b.x += pushX * 2;
            b.y += pushY * 2;
          } else if (bFixed) {
            a.x -= pushX * 2;
            a.y -= pushY * 2;
          } else {
            a.x -= pushX;
            a.y -= pushY;
            b.x += pushX;
            b.y += pushY;
          }
          anyMoved = true;
        }
      }
    }

    if (!anyMoved) break;
  }

  return result;
}

/**
 * Adaptive sector-aware radial layout for "Around one" mode.
 * - Dynamically scales ring radii with node count & user spacing spectrum.
 * - Staggers dense rings (e.g. a protagonist with 25–50 links) across 2–3 concentric sub-rings
 *   so neighbors fan out legibly instead of piling into a single unreadable ring.
 * - Runs elliptical label-aware anti-overlap separation while anchoring the center node at (0, 0).
 */
export function computeAdaptiveRadialLayout(
  nodeIds: string[],
  edges: Array<{ fromId: string; toId: string }>,
  rootId: string | null,
  rawConfig?: Partial<MindmapSpacingConfig>,
): {
  positions: Map<string, { x: number; y: number }>;
  hopDepth: Map<string, number>;
  maxHop: number;
} {
  const cfg = clampSpacingConfig(rawConfig);
  const positions = new Map<string, { x: number; y: number }>();
  const hopDepth = new Map<string, number>();
  if (nodeIds.length === 0) return { positions, hopDepth, maxHop: 0 };

  const nodeSet = new Set(nodeIds);
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);
  for (const e of edges) {
    if (!nodeSet.has(e.fromId) || !nodeSet.has(e.toId) || e.fromId === e.toId) continue;
    adj.get(e.fromId)!.push(e.toId);
    adj.get(e.toId)!.push(e.fromId);
  }

  let center = rootId && nodeSet.has(rootId) ? rootId : nodeIds[0];
  if (!rootId || !nodeSet.has(rootId)) {
    let bestDeg = -1;
    for (const id of nodeIds) {
      const deg = adj.get(id)?.length ?? 0;
      if (deg > bestDeg) {
        bestDeg = deg;
        center = id;
      }
    }
  }

  const children = new Map<string, string[]>();
  const queue: string[] = [center];
  hopDepth.set(center, 0);
  children.set(center, []);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const depth = hopDepth.get(curr)!;
    const neighbors = Array.from(new Set(adj.get(curr) ?? []));
    neighbors.sort(
      (a, b) => (adj.get(b)?.length ?? 0) - (adj.get(a)?.length ?? 0) || a.localeCompare(b),
    );
    for (const nb of neighbors) {
      if (!hopDepth.has(nb)) {
        hopDepth.set(nb, depth + 1);
        children.set(nb, []);
        children.get(curr)!.push(nb);
        queue.push(nb);
      }
    }
  }

  const orphans = nodeIds.filter((id) => !hopDepth.has(id));
  let maxHop = 0;
  for (const d of hopDepth.values()) maxHop = Math.max(maxHop, d);

  const weightCache = new Map<string, number>();
  const getWeight = (id: string): number => {
    if (weightCache.has(id)) return weightCache.get(id)!;
    const kids = children.get(id) ?? [];
    if (kids.length === 0) {
      weightCache.set(id, 1);
      return 1;
    }
    const sum = kids.reduce((acc, k) => acc + getWeight(k), 0);
    const val = Math.max(1, sum);
    weightCache.set(id, val);
    return val;
  };

  const nodesByDepth = new Map<number, string[]>();
  for (const [id, d] of hopDepth.entries()) {
    const arr = nodesByDepth.get(d) ?? [];
    arr.push(id);
    nodesByDepth.set(d, arr);
  }

  // Decide how many staggered sub-rings each hop depth needs so dense rings breathe cleanly
  const subRingCountByDepth = new Map<number, number>();
  const ringBaseRadii = new Map<number, number>();
  const ringBandStep = Math.round(78 * cfg.spacingScale);
  ringBaseRadii.set(0, 0);
  subRingCountByDepth.set(0, 1);

  let prevOuterR = 0;
  for (let d = 1; d <= maxHop; d++) {
    const cnt = nodesByDepth.get(d)?.length ?? 1;
    const subRings = cfg.staggerDenseRings
      ? cnt >= 26
        ? 3
        : cnt >= 11
          ? 2
          : 1
      : 1;
    subRingCountByDepth.set(d, subRings);

    // Effective nodes per sub-ring determines required circumference for zero label pile-ups
    const perSubRing = Math.ceil(cnt / subRings);
    const minArcSpacing = (d === 1 ? 118 : d === 2 ? 96 : 84) * cfg.spacingScale;
    const circumferenceR = (perSubRing * minArcSpacing) / (Math.PI * 2);
    const baseGap = (d === 1 ? 195 : d <= 3 ? 175 : 155) * cfg.ringGapScale * Math.sqrt(cfg.spacingScale);
    const baseR = Math.max(prevOuterR + baseGap, circumferenceR);

    ringBaseRadii.set(d, baseR);
    prevOuterR = baseR + (subRings - 1) * ringBandStep;
  }

  positions.set(center, { x: 0, y: 0 });
  const depthCursorIndex = new Map<number, number>();

  const layoutSubtree = (id: string, startAngle: number, endAngle: number) => {
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return;
    const totalWeight = kids.reduce((acc, k) => acc + getWeight(k), 0) || 1;
    let cursor = startAngle;

    for (const kid of kids) {
      const w = getWeight(kid);
      const span = ((endAngle - startAngle) * w) / totalWeight;
      const mid = cursor + span / 2;
      const d = hopDepth.get(kid) ?? 1;
      const baseR = ringBaseRadii.get(d) ?? d * 200 * cfg.spacingScale;
      const subRings = subRingCountByDepth.get(d) ?? 1;
      const idxInDepth = depthCursorIndex.get(d) ?? 0;
      depthCursorIndex.set(d, idxInDepth + 1);

      // Interleave adjacent nodes across sub-rings (0, 1, [2], 0, 1, [2]...)
      const subRingOffset = subRings > 1 ? (idxInDepth % subRings) * ringBandStep : 0;
      const r = baseR + subRingOffset;

      positions.set(kid, {
        x: Math.cos(mid) * r,
        y: Math.sin(mid) * r,
      });

      const pad = kids.length > 1 ? Math.min(span * 0.08, 0.045) : 0;
      layoutSubtree(kid, cursor + pad, cursor + span - pad);
      cursor += span;
    }
  };

  layoutSubtree(center, -Math.PI / 2, Math.PI * 1.5);

  if (orphans.length > 0) {
    const orphanDepth = maxHop + 1;
    const subRings = cfg.staggerDenseRings && orphans.length >= 14 ? 2 : 1;
    const perRing = Math.ceil(orphans.length / subRings);
    const baseR = Math.max(
      prevOuterR + 175 * cfg.ringGapScale,
      (perRing * 92 * cfg.spacingScale) / (Math.PI * 2),
    );
    orphans.forEach((id, idx) => {
      hopDepth.set(id, orphanDepth);
      const a = (Math.PI * 2 * idx) / orphans.length - Math.PI / 2;
      const r = baseR + (subRings > 1 ? (idx % subRings) * ringBandStep : 0);
      positions.set(id, { x: Math.cos(a) * r, y: Math.sin(a) * r });
    });
    maxHop = orphanDepth;
  }

  if (cfg.preventOverlap) {
    const separated = resolveNodeOverlaps(positions, {
      minDistX: 98 * cfg.spacingScale,
      minDistY: 64 * cfg.spacingScale,
      anchorId: center,
      iterations: cfg.overlapIterations ?? 44,
    });
    return { positions: separated, hopDepth, maxHop };
  }

  return { positions, hopDepth, maxHop };
}

/**
 * Barycenter-ordered Kind Columns layout scaled by the user's spacing spectrum.
 */
export function computeAdaptiveColumnsLayout(
  activeEntries: Entry[],
  kinds: Kind[],
  edges: Array<{ fromId: string; toId: string }>,
  rawConfig?: Partial<MindmapSpacingConfig>,
): Map<string, { x: number; y: number }> {
  const cfg = clampSpacingConfig(rawConfig);
  const positions = new Map<string, { x: number; y: number }>();
  if (activeEntries.length === 0) return positions;

  const activeSet = new Set(activeEntries.map((e) => e.id));
  const neighbors = new Map<string, string[]>();
  for (const e of activeEntries) neighbors.set(e.id, []);
  for (const lk of edges) {
    if (!activeSet.has(lk.fromId) || !activeSet.has(lk.toId) || lk.fromId === lk.toId) continue;
    neighbors.get(lk.fromId)!.push(lk.toId);
    neighbors.get(lk.toId)!.push(lk.fromId);
  }

  const byKind = new Map<string, Entry[]>();
  for (const e of activeEntries) {
    const arr = byKind.get(e.kindId) ?? [];
    arr.push(e);
    byKind.set(e.kindId, arr);
  }

  const orderedKinds = kinds
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .filter((k) => (byKind.get(k.id)?.length ?? 0) > 0);

  const columns: Entry[][] = orderedKinds.map((k) =>
    (byKind.get(k.id) ?? []).slice().sort((a, b) => {
      const degDiff = (neighbors.get(b.id)?.length ?? 0) - (neighbors.get(a.id)?.length ?? 0);
      return degDiff !== 0 ? degDiff : a.name.localeCompare(b.name);
    }),
  );

  const rankMap = new Map<string, number>();
  const syncRanks = () => {
    for (const col of columns) {
      const denom = Math.max(1, col.length - 1);
      col.forEach((e, idx) => rankMap.set(e.id, col.length === 1 ? 0.5 : idx / denom));
    }
  };
  syncRanks();

  for (let pass = 0; pass < 4; pass++) {
    const indices =
      pass % 2 === 0
        ? columns.map((_, i) => i)
        : columns.map((_, i) => columns.length - 1 - i);
    for (const colIdx of indices) {
      const col = columns[colIdx];
      if (col.length <= 1) continue;
      const colIds = new Set(col.map((e) => e.id));
      const bary = new Map<string, number>();
      for (const e of col) {
        const nbs = (neighbors.get(e.id) ?? []).filter((nid) => !colIds.has(nid));
        if (nbs.length > 0) {
          const avg = nbs.reduce((sum, nid) => sum + (rankMap.get(nid) ?? 0.5), 0) / nbs.length;
          bary.set(e.id, avg);
        } else {
          bary.set(e.id, 1.5 + (rankMap.get(e.id) ?? 0));
        }
      }
      col.sort((a, b) => (bary.get(a.id) ?? 0.5) - (bary.get(b.id) ?? 0.5) || a.name.localeCompare(b.name));
      const denom = Math.max(1, col.length - 1);
      col.forEach((e, idx) => rankMap.set(e.id, col.length === 1 ? 0.5 : idx / denom));
    }
  }

  const colSpacing = Math.round(255 * cfg.spacingScale);
  const rowSpacing = Math.round(64 * cfg.spacingScale);
  const totalWidth = (columns.length - 1) * colSpacing;

  columns.forEach((col, colIdx) => {
    const x = colIdx * colSpacing - totalWidth / 2;
    const totalHeight = (col.length - 1) * rowSpacing;
    col.forEach((e, rowIdx) => {
      positions.set(e.id, {
        x,
        y: rowIdx * rowSpacing - totalHeight / 2,
      });
    });
  });

  return positions;
}
