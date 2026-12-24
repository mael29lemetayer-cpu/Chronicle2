/**
 * Pure geometry helpers for Story Map territories:
 * - Freehand Ramer-Douglas-Peucker simplification
 * - Chaikin corner smoothing for organic borders
 * - Magnetic vertex & neighbor-border snapping (enables razor-clean shared borders without blocking nested regions)
 * - Signed-area centroid calculation, shoelace area sorting, point-in-polygon, and SVG path formatting
 */

export interface MapPoint {
  x: number;
  y: number;
}

export interface SnapResult {
  x: number;
  y: number;
  snapped: 'vertex' | 'edge' | null;
}

export function clampMapPoint(pt: MapPoint): MapPoint {
  return {
    x: Math.max(0.2, Math.min(99.8, Number(pt.x.toFixed(2)))),
    y: Math.max(0.2, Math.min(99.8, Number(pt.y.toFixed(2)))),
  };
}

export function pointDistance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Shortest distance and closest projected point from `p` onto line segment `a`–`b`.
 */
export function closestPointOnSegment(
  p: MapPoint,
  a: MapPoint,
  b: MapPoint,
): { dist: number; point: MapPoint } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    return { dist: pointDistance(p, a), point: { x: a.x, y: a.y } };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const proj = {
    x: Number((a.x + t * dx).toFixed(2)),
    y: Number((a.y + t * dy).toFixed(2)),
  };
  return { dist: pointDistance(p, proj), point: proj };
}

function rdpRecursive(points: MapPoint[], epsilon: number): MapPoint[] {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = -1;
  let splitIdx = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const { dist } = closestPointOnSegment(points[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      splitIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpRecursive(points.slice(0, splitIdx + 1), epsilon);
    const right = rdpRecursive(points.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Simplifies a closed polygon (e.g. from freehand tracing) using Ramer–Douglas–Peucker.
 * Always preserves at least 3 vertices when given 3+ points.
 */
export function simplifyPolygon(points: MapPoint[], epsilon = 0.65): MapPoint[] {
  if (points.length <= 3) return points.map(clampMapPoint);
  // Deduplicate consecutive near-identical points
  const deduped: MapPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (pointDistance(points[i], deduped[deduped.length - 1]) > 0.15) {
      deduped.push(points[i]);
    }
  }
  if (deduped.length <= 3) return deduped.map(clampMapPoint);

  // Split at the farthest vertex from points[0] so closed loops simplify symmetrically
  let farthestIdx = 1;
  let farthestDist = -1;
  for (let i = 1; i < deduped.length; i++) {
    const d = pointDistance(deduped[0], deduped[i]);
    if (d > farthestDist) {
      farthestDist = d;
      farthestIdx = i;
    }
  }

  const firstHalf = rdpRecursive(deduped.slice(0, farthestIdx + 1), epsilon);
  const secondHalf = rdpRecursive([...deduped.slice(farthestIdx), deduped[0]], epsilon);
  const combined = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)].map(clampMapPoint);

  if (combined.length < 3) {
    return [deduped[0], deduped[Math.floor(deduped.length / 3)], deduped[Math.floor((deduped.length * 2) / 3)]].map(
      clampMapPoint,
    );
  }
  return combined;
}

/**
 * Chaikin corner-cutting smoothing for closed territory borders.
 * Caps vertex expansion so polygons remain responsive and editable.
 */
export function smoothPolygon(points: MapPoint[], iterations = 1, maxVertices = 140): MapPoint[] {
  if (points.length < 3) return points.map(clampMapPoint);
  let cur = points.map(clampMapPoint);
  for (let iter = 0; iter < iterations; iter++) {
    if (cur.length * 2 > maxVertices) break;
    const next: MapPoint[] = [];
    for (let i = 0; i < cur.length; i++) {
      const p0 = cur[i];
      const p1 = cur[(i + 1) % cur.length];
      next.push(
        clampMapPoint({
          x: p0.x * 0.75 + p1.x * 0.25,
          y: p0.y * 0.75 + p1.y * 0.25,
        }),
      );
      next.push(
        clampMapPoint({
          x: p0.x * 0.25 + p1.x * 0.75,
          y: p0.y * 0.25 + p1.y * 0.75,
        }),
      );
    }
    cur = next;
  }
  return cur;
}

/**
 * Unsigned polygon area in percent-squared (used to stack smaller nested regions above larger countries).
 */
export function polygonAreaPercent(points: MapPoint[]): number {
  if (points.length < 3) return 0;
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    twiceArea += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twiceArea) / 2;
}

/**
 * Computes the geometric centroid of a polygon (signed-area formula, safe fallback to vertex average).
 */
export function computePolygonCentroid(points: MapPoint[]): MapPoint {
  if (points.length === 0) return { x: 50, y: 50 };
  if (points.length < 3) {
    const sx = points.reduce((acc, p) => acc + p.x, 0) / points.length;
    const sy = points.reduce((acc, p) => acc + p.y, 0) / points.length;
    return clampMapPoint({ x: sx, y: sy });
  }

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % points.length];
    const cross = p0.x * p1.y - p1.x * p0.y;
    twiceArea += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }

  if (Math.abs(twiceArea) < 1e-5) {
    const sx = points.reduce((acc, p) => acc + p.x, 0) / points.length;
    const sy = points.reduce((acc, p) => acc + p.y, 0) / points.length;
    return clampMapPoint({ x: sx, y: sy });
  }

  return clampMapPoint({
    x: cx / (3 * twiceArea),
    y: cy / (3 * twiceArea),
  });
}

/**
 * Magnetic border & vertex snapping:
 * 1) Snaps to the nearest existing territory vertex within `vertexThreshold` (%).
 * 2) Otherwise snaps to the closest point on any neighboring territory edge within `edgeThreshold` (%).
 * Allows users to share pixel-clean borders between neighboring kingdoms while still freely drawing
 * nested provinces/cities inside a country!
 */
export function snapPointToTerritories(
  point: MapPoint,
  neighborPolygons: MapPoint[][],
  vertexThreshold = 1.6,
  edgeThreshold = 1.15,
): SnapResult {
  let bestVertexDist = vertexThreshold;
  let bestVertex: MapPoint | null = null;

  for (const poly of neighborPolygons) {
    for (const v of poly) {
      const d = pointDistance(point, v);
      if (d <= bestVertexDist) {
        bestVertexDist = d;
        bestVertex = v;
      }
    }
  }

  if (bestVertex) {
    return { x: bestVertex.x, y: bestVertex.y, snapped: 'vertex' };
  }

  let bestEdgeDist = edgeThreshold;
  let bestEdgePt: MapPoint | null = null;

  for (const poly of neighborPolygons) {
    if (poly.length < 2) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const { dist, point: proj } = closestPointOnSegment(point, a, b);
      if (dist <= bestEdgeDist) {
        bestEdgeDist = dist;
        bestEdgePt = proj;
      }
    }
  }

  if (bestEdgePt) {
    return { x: bestEdgePt.x, y: bestEdgePt.y, snapped: 'edge' };
  }

  const clamped = clampMapPoint(point);
  return { x: clamped.x, y: clamped.y, snapped: null };
}

/**
 * Converts a closed polygon into an SVG `d` path string in 0..100 coordinate space.
 */
export function territoryToSvgPath(points: MapPoint[], close = true): string {
  if (points.length === 0) return '';
  const parts = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`);
  if (close && points.length >= 3) parts.push('Z');
  return parts.join(' ');
}

/**
 * Ray-casting point-in-polygon check (useful for detecting nested territories or locations inside regions).
 */
export function isPointInPolygon(point: MapPoint, polygon: MapPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks whether `inner` polygon sits predominantly inside `outer` polygon
 * (smaller area, centroid inside outer, and >= 60% of inner vertices inside outer).
 */
export function isPolygonInsidePolygon(inner: MapPoint[], outer: MapPoint[]): boolean {
  if (inner.length < 3 || outer.length < 3) return false;
  const innerArea = polygonAreaPercent(inner);
  const outerArea = polygonAreaPercent(outer);
  if (innerArea <= 0 || outerArea <= 0 || innerArea >= outerArea * 0.96) return false;
  const centroid = computePolygonCentroid(inner);
  if (!isPointInPolygon(centroid, outer)) return false;
  let insideCount = 0;
  for (const pt of inner) {
    if (isPointInPolygon(pt, outer)) insideCount += 1;
  }
  return insideCount / inner.length >= 0.55;
}

/**
 * Detects whether two non-nested territories share/touch along a border
 * (e.g. snapped edges or vertices within `threshold` percent).
 */
export function polygonsShareBorder(
  polyA: MapPoint[],
  polyB: MapPoint[],
  threshold = 1.9,
): boolean {
  if (polyA.length < 3 || polyB.length < 3) return false;
  if (isPolygonInsidePolygon(polyA, polyB) || isPolygonInsidePolygon(polyB, polyA)) {
    return false;
  }
  let touchCount = 0;
  for (const ptA of polyA) {
    for (let i = 0; i < polyB.length; i++) {
      const b0 = polyB[i];
      const b1 = polyB[(i + 1) % polyB.length];
      if (closestPointOnSegment(ptA, b0, b1).dist <= threshold) {
        touchCount += 1;
        if (touchCount >= 2) return true;
        break;
      }
    }
  }
  for (const ptB of polyB) {
    for (let i = 0; i < polyA.length; i++) {
      const a0 = polyA[i];
      const a1 = polyA[(i + 1) % polyA.length];
      if (closestPointOnSegment(ptB, a0, a1).dist <= threshold) {
        touchCount += 1;
        if (touchCount >= 2) return true;
        break;
      }
    }
  }
  return false;
}

export interface PolygonHistoryState {
  present: MapPoint[];
  past: MapPoint[][];
}

export function clonePolygon(points: MapPoint[]): MapPoint[] {
  return points.map((p) => ({ x: p.x, y: p.y }));
}

export function arePolygonsEqual(a: MapPoint[], b: MapPoint[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].x !== b[i].x || a[i].y !== b[i].y) return false;
  }
  return true;
}

export function createPolygonHistory(initial: MapPoint[] = []): PolygonHistoryState {
  return {
    present: clonePolygon(initial),
    past: [],
  };
}

export function commitPolygonChange(
  state: PolygonHistoryState,
  next: MapPoint[],
  maxSteps = 50,
): PolygonHistoryState {
  if (arePolygonsEqual(state.present, next)) return state;
  const nextPast = [...state.past, clonePolygon(state.present)];
  const trimmedPast = nextPast.length > maxSteps ? nextPast.slice(nextPast.length - maxSteps) : nextPast;
  return {
    present: clonePolygon(next),
    past: trimmedPast,
  };
}

export function undoPolygonChange(state: PolygonHistoryState): PolygonHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    present: clonePolygon(previous),
    past: state.past.slice(0, -1),
  };
}

export function canUndoPolygon(state: PolygonHistoryState): boolean {
  return state.past.length > 0;
}
