import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_MAX_ZOOM,
  ATLAS_MIN_ZOOM,
  MINDMAP_MAX_ZOOM,
  MINDMAP_MIN_ZOOM,
  clampAtlasPan,
  clampZoom,
  clientToViewportCenter,
  computePinchCamera,
  createPanAnchor,
  wheelDeltaToZoomFactor,
  zoomCameraAtFocalPoint,
} from './viewportZoom.ts';

function screenToWorld(cam: { x: number; y: number; zoom: number }, sx: number, sy: number) {
  return {
    x: (sx - cam.x) / cam.zoom,
    y: (sy - cam.y) / cam.zoom,
  };
}

test('zoomCameraAtFocalPoint keeps the exact world point under cursor stationary', () => {
  const cam = { x: 42, y: -18, zoom: 1.4 };
  const focalX = 120;
  const focalY = -75;

  const worldBefore = screenToWorld(cam, focalX, focalY);
  const zoomedIn = zoomCameraAtFocalPoint(cam, 3.2, focalX, focalY, ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM);
  const worldAfter = screenToWorld(zoomedIn, focalX, focalY);

  assert.ok(Math.abs(worldAfter.x - worldBefore.x) < 1e-9);
  assert.ok(Math.abs(worldAfter.y - worldBefore.y) < 1e-9);
  assert.equal(zoomedIn.zoom, 3.2);
});

test('zoomCameraAtFocalPoint clamps gracefully at Mindmap extended bounds (5% to 600%)', () => {
  assert.equal(MINDMAP_MIN_ZOOM, 0.05);
  assert.equal(MINDMAP_MAX_ZOOM, 6.0);

  const cam = { x: 0, y: 0, zoom: 1 };
  const wayOut = zoomCameraAtFocalPoint(cam, 0.001, 50, 50, MINDMAP_MIN_ZOOM, MINDMAP_MAX_ZOOM);
  assert.equal(wayOut.zoom, MINDMAP_MIN_ZOOM);

  const wayIn = zoomCameraAtFocalPoint(cam, 50, 50, 50, MINDMAP_MIN_ZOOM, MINDMAP_MAX_ZOOM);
  assert.equal(wayIn.zoom, MINDMAP_MAX_ZOOM);
});

test('computePinchCamera keeps pinch midpoint anchored during simultaneous zoom and pan', () => {
  const startCam = { x: -30, y: 24, zoom: 1.5 };
  const startMid = { x: 40, y: -20 };
  const worldUnderStartMid = screenToWorld(startCam, startMid.x, startMid.y);

  // User spreads fingers 2x wider AND moves midpoint right by 60px, down by 35px
  const currentMid = { x: 100, y: 15 };
  const nextCam = computePinchCamera(
    startCam,
    startMid,
    100,
    currentMid,
    200,
    ATLAS_MIN_ZOOM,
    ATLAS_MAX_ZOOM,
  );

  assert.equal(nextCam.zoom, 3.0);
  const worldUnderCurrentMid = screenToWorld(nextCam, currentMid.x, currentMid.y);
  assert.ok(Math.abs(worldUnderCurrentMid.x - worldUnderStartMid.x) < 1e-9);
  assert.ok(Math.abs(worldUnderCurrentMid.y - worldUnderStartMid.y) < 1e-9);
});

test('two-finger pinch to one-finger pan handoff produces zero jump', () => {
  const startCam = { x: 0, y: 0, zoom: 1 };
  const mid1 = { x: 10, y: -15 };
  const mid2 = { x: 35, y: 20 };
  const pinchedCam = computePinchCamera(
    startCam,
    mid1,
    100,
    mid2,
    220,
    ATLAS_MIN_ZOOM,
    ATLAS_MAX_ZOOM,
  );

  // One finger lifts, remaining finger is at client (210, 340)
  const remainingFinger = { x: 210, y: 340 };
  const anchor = createPanAnchor(remainingFinger, pinchedCam);

  // Remaining finger moves by (+5, -3)
  const nextX = anchor.origX + (215 - anchor.startX);
  const nextY = anchor.origY + (337 - anchor.startY);

  assert.ok(Math.abs(nextX - (pinchedCam.x + 5)) < 1e-9);
  assert.ok(Math.abs(nextY - (pinchedCam.y - 3)) < 1e-9);
});

test('wheelDeltaToZoomFactor scales smoothly for wheel, trackpad, and ctrl-pinch', () => {
  const zoomInWheel = wheelDeltaToZoomFactor(-100, 0, false);
  const zoomOutWheel = wheelDeltaToZoomFactor(100, 0, false);
  assert.ok(zoomInWheel > 1.05 && zoomInWheel < 1.4);
  assert.ok(zoomOutWheel < 0.95 && zoomOutWheel > 0.7);
  // Symmetric inversion
  assert.ok(Math.abs(zoomInWheel * zoomOutWheel - 1) < 1e-9);

  // Tiny trackpad scroll is gentle
  const microTrackpad = wheelDeltaToZoomFactor(-8, 0, false);
  assert.ok(microTrackpad > 1.0 && microTrackpad < 1.03);

  // Huge sudden wheel spike is clamped
  const hugeSpike = wheelDeltaToZoomFactor(-5000, 0, false);
  assert.ok(hugeSpike < 1.5);
});

test('clientToViewportCenter and clampAtlasPan keep maps recoverable on screen', () => {
  const center = clientToViewportCenter(250, 200, {
    left: 50,
    top: 100,
    width: 400,
    height: 200,
  });
  assert.deepEqual(center, { x: 0, y: 0 });

  const clamped = clampAtlasPan({ x: 99999, y: -99999 }, 2, 390, 420, 390, 260);
  assert.ok(clamped.x < 1000 && clamped.x > 0);
  assert.ok(clamped.y > -1000 && clamped.y < 0);
  assert.equal(clampZoom(NaN, 0.4, 8), 1);
});
