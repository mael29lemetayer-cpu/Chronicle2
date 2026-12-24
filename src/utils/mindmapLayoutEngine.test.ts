import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveRadialLayout,
  resolveNodeOverlaps,
} from './mindmapLayoutEngine';

function minEllipticalNormalizedDist(
  positions: Map<string, { x: number; y: number }>,
  minDistX: number,
  minDistY: number,
): number {
  const pts = Array.from(positions.values());
  let minVal = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = (pts[j].x - pts[i].x) / minDistX;
      const dy = (pts[j].y - pts[i].y) / minDistY;
      const d = Math.hypot(dx, dy);
      if (d < minVal) minVal = d;
    }
  }
  return minVal;
}

test('computeAdaptiveRadialLayout prevents clusters on a dense 36-neighbor hub around a protagonist', () => {
  const nodeIds = ['klein', ...Array.from({ length: 36 }, (_, i) => `nb_${i + 1}`)];
  const edges = nodeIds.slice(1).map((id) => ({ fromId: 'klein', toId: id }));

  const { positions, hopDepth } = computeAdaptiveRadialLayout(nodeIds, edges, 'klein', {
    spacingScale: 1.2,
    ringGapScale: 1.15,
    preventOverlap: true,
    staggerDenseRings: true,
  });

  assert.deepEqual(positions.get('klein'), { x: 0, y: 0 });
  assert.equal(hopDepth.get('klein'), 0);
  assert.equal(positions.size, 37);

  // Verify multiple concentric sub-rings were formed for the 36 direct neighbors
  const radii = nodeIds
    .slice(1)
    .map((id) => {
      const p = positions.get(id)!;
      return Math.round(Math.hypot(p.x, p.y) / 20) * 20;
    });
  const distinctRadii = new Set(radii);
  assert.ok(
    distinctRadii.size >= 2,
    `Expected staggered sub-rings for 36 neighbors, got radii: ${Array.from(distinctRadii).join(', ')}`,
  );

  // Verify zero label-box overlaps remain
  const minNorm = minEllipticalNormalizedDist(positions, 98 * 1.2, 64 * 1.2);
  assert.ok(minNorm >= 0.94, `Expected non-overlapping nodes (norm >= 0.94), got ${minNorm}`);
});

test('increasing spacingScale monotonically increases node spread in radial layout', () => {
  const nodeIds = ['center', ...Array.from({ length: 14 }, (_, i) => `n_${i}`)];
  const edges = nodeIds.slice(1).map((id) => ({ fromId: 'center', toId: id }));

  const compact = computeAdaptiveRadialLayout(nodeIds, edges, 'center', { spacingScale: 0.8 });
  const spacious = computeAdaptiveRadialLayout(nodeIds, edges, 'center', { spacingScale: 1.8 });

  const avgRadius = (map: Map<string, { x: number; y: number }>) =>
    nodeIds
      .slice(1)
      .reduce((sum, id) => sum + Math.hypot(map.get(id)!.x, map.get(id)!.y), 0) /
    (nodeIds.length - 1);

  assert.ok(
    avgRadius(spacious.positions) > avgRadius(compact.positions) * 1.6,
    'Spacious scale should push nodes markedly farther apart than compact scale',
  );
});

test('resolveNodeOverlaps separates stacked nodes while keeping anchor fixed', () => {
  const stacked = new Map<string, { x: number; y: number }>([
    ['anchor', { x: 0, y: 0 }],
    ['a', { x: 0, y: 0 }],
    ['b', { x: 2, y: 1 }],
    ['c', { x: -1, y: 2 }],
  ]);

  const resolved = resolveNodeOverlaps(stacked, {
    minDistX: 100,
    minDistY: 60,
    anchorId: 'anchor',
    iterations: 50,
  });

  assert.deepEqual(resolved.get('anchor'), { x: 0, y: 0 });
  const minNorm = minEllipticalNormalizedDist(resolved, 100, 60);
  assert.ok(minNorm >= 0.95, `Expected stacked nodes separated cleanly, got ${minNorm}`);
});
