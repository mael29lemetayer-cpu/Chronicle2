import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePolygonsEqual,
  canUndoPolygon,
  commitPolygonChange,
  computePolygonCentroid,
  createPolygonHistory,
  isPointInPolygon,
  polygonAreaPercent,
  simplifyPolygon,
  smoothPolygon,
  snapPointToTerritories,
  territoryToSvgPath,
  undoPolygonChange,
} from './mapGeometry';

test('computePolygonCentroid finds exact center of square territory', () => {
  const sq = [
    { x: 10, y: 20 },
    { x: 50, y: 20 },
    { x: 50, y: 60 },
    { x: 10, y: 60 },
  ];
  const c = computePolygonCentroid(sq);
  assert.equal(c.x, 30);
  assert.equal(c.y, 40);
  assert.equal(polygonAreaPercent(sq), 1600);
});

test('simplifyPolygon reduces dense collinear freehand stroke into clean vertices', () => {
  const dense = [
    { x: 10, y: 10 },
    { x: 15, y: 10.05 },
    { x: 20, y: 10 },
    { x: 25, y: 9.95 },
    { x: 30, y: 10 },
    { x: 30, y: 20 },
    { x: 30, y: 30 },
    { x: 20, y: 30 },
    { x: 10, y: 30 },
    { x: 10, y: 20 },
  ];
  const simplified = simplifyPolygon(dense, 0.5);
  assert.ok(simplified.length <= 5, `expected <=5 vertices, got ${simplified.length}`);
  assert.ok(simplified.length >= 3);
});

test('smoothPolygon applies Chaikin corner cutting cleanly', () => {
  const tri = [
    { x: 20, y: 20 },
    { x: 60, y: 20 },
    { x: 40, y: 60 },
  ];
  const smoothed = smoothPolygon(tri, 1);
  assert.equal(smoothed.length, 6);
  assert.ok(polygonAreaPercent(smoothed) < polygonAreaPercent(tri));
});

test('snapPointToTerritories snaps first to vertex, else to shared border edge, else free inside', () => {
  const kingdom = [
    { x: 10, y: 10 },
    { x: 50, y: 10 },
    { x: 50, y: 50 },
    { x: 10, y: 50 },
  ];

  // Near top-right vertex (50, 10)
  const vSnap = snapPointToTerritories({ x: 50.8, y: 10.5 }, [kingdom], 1.6, 1.2);
  assert.equal(vSnap.snapped, 'vertex');
  assert.equal(vSnap.x, 50);
  assert.equal(vSnap.y, 10);

  // Near right edge x=50 at y=30
  const eSnap = snapPointToTerritories({ x: 50.6, y: 30 }, [kingdom], 1.6, 1.2);
  assert.equal(eSnap.snapped, 'edge');
  assert.equal(eSnap.x, 50);
  assert.equal(eSnap.y, 30);

  // Nested point well inside the kingdom does NOT snap or get blocked
  const free = snapPointToTerritories({ x: 30, y: 30 }, [kingdom], 1.6, 1.2);
  assert.equal(free.snapped, null);
  assert.equal(free.x, 30);
  assert.equal(free.y, 30);
  assert.equal(isPointInPolygon(free, kingdom), true);
  assert.equal(isPointInPolygon({ x: 80, y: 80 }, kingdom), false);
});

test('territoryToSvgPath formats closed SVG path string', () => {
  const path = territoryToSvgPath([
    { x: 10, y: 10 },
    { x: 20, y: 10 },
    { x: 15, y: 20 },
  ]);
  assert.equal(path, 'M 10 10 L 20 10 L 15 20 Z');
});

test('polygon history undoes Smooth, Simplify, and vertex additions step-by-step', () => {
  const p1 = { x: 20, y: 20 };
  const p2 = { x: 40, y: 20 };
  const p3 = { x: 40, y: 40 };
  const p4 = { x: 20, y: 40 };

  let hist = createPolygonHistory();
  assert.equal(canUndoPolygon(hist), false);

  // Place 4 points
  hist = commitPolygonChange(hist, [p1]);
  hist = commitPolygonChange(hist, [p1, p2]);
  hist = commitPolygonChange(hist, [p1, p2, p3]);
  hist = commitPolygonChange(hist, [p1, p2, p3, p4]);
  assert.equal(hist.present.length, 4);
  assert.equal(hist.past.length, 4);

  // Smooth #1 doubles 4 points -> 8 points
  const smoothedOnce = smoothPolygon(hist.present, 1);
  hist = commitPolygonChange(hist, smoothedOnce);
  assert.equal(hist.present.length, 8);

  // Smooth #2 doubles 8 points -> 16 points
  const smoothedTwice = smoothPolygon(hist.present, 1);
  hist = commitPolygonChange(hist, smoothedTwice);
  assert.equal(hist.present.length, 16);

  // Simplify (UI epsilon 1.1) reduces 16 points -> fewer points
  const simplified = simplifyPolygon(hist.present, 1.1);
  hist = commitPolygonChange(hist, simplified);
  assert.ok(hist.present.length < 16);

  // No-op commit does not pollute undo history
  const depthBeforeNoop = hist.past.length;
  hist = commitPolygonChange(hist, hist.present);
  assert.equal(hist.past.length, depthBeforeNoop);

  // Undo #1 reverses Simplify -> back to 16 smoothed points
  hist = undoPolygonChange(hist);
  assert.equal(arePolygonsEqual(hist.present, smoothedTwice), true);

  // Undo #2 reverses Smooth #2 -> back to 8 smoothed points
  hist = undoPolygonChange(hist);
  assert.equal(arePolygonsEqual(hist.present, smoothedOnce), true);

  // Undo #3 reverses Smooth #1 -> back to exact 4 original corners
  hist = undoPolygonChange(hist);
  assert.equal(arePolygonsEqual(hist.present, [p1, p2, p3, p4]), true);

  // Undo #4 reverses last placed corner -> back to 3 corners
  hist = undoPolygonChange(hist);
  assert.equal(arePolygonsEqual(hist.present, [p1, p2, p3]), true);
});
