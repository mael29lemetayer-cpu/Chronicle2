/**
 * Pure, deterministic camera math for centered-origin 2D pan & zoom viewports
 * (shared by Atlas Map and Mindmap).
 *
 * Coordinate convention:
 *   Screen coordinates (sx, sy) are measured relative to the viewport center.
 *   A world point (wx, wy) projects to:
 *     sx = cam.x + wx * cam.zoom
 *     sy = cam.y + wy * cam.zoom
 */

export interface ViewportCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export const ATLAS_MIN_ZOOM = 0.4;
export const ATLAS_MAX_ZOOM = 8.0;

export const MINDMAP_MIN_ZOOM = 0.05;
export const MINDMAP_MAX_ZOOM = 6.0;

export const MIN_PINCH_DISTANCE = 12;

export function clampZoom(zoom: number, minZoom: number, maxZoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(minZoom, Math.min(maxZoom, zoom));
}

/**
 * Converts a wheel event's deltaY into a smooth exponential zoom multiplier.
 * Handles mouse wheel ticks, high-precision trackpad scrolls, and browser
 * pinch-wheel (ctrlKey) events without harsh jumps or inverted speed.
 */
export function wheelDeltaToZoomFactor(
  deltaY: number,
  deltaMode: number = 0,
  ctrlKey: boolean = false,
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 1;
  // Normalize line/page scroll modes to approximate pixel delta
  let pxDelta = deltaY;
  if (deltaMode === 1) {
    pxDelta = deltaY * 32;
  } else if (deltaMode === 2) {
    pxDelta = deltaY * 240;
  }
  // Cap single-event delta so fast flicks stay smooth & controllable
  const clamped = Math.max(-180, Math.min(180, pxDelta));
  const sensitivity = ctrlKey ? 0.0065 : 0.0018;
  return Math.exp(-clamped * sensitivity);
}

/**
 * Zooms the camera to `desiredZoom` while keeping the exact world point under
 * `(focalX, focalY)` (viewport-center-relative) stationary on screen.
 */
export function zoomCameraAtFocalPoint(
  cam: ViewportCamera,
  desiredZoom: number,
  focalX: number,
  focalY: number,
  minZoom: number,
  maxZoom: number,
): ViewportCamera {
  const safeZoom = cam.zoom > 0 && Number.isFinite(cam.zoom) ? cam.zoom : 1;
  const nextZoom = clampZoom(desiredZoom, minZoom, maxZoom);
  const ratio = nextZoom / safeZoom;
  return {
    zoom: nextZoom,
    x: focalX - (focalX - cam.x) * ratio,
    y: focalY - (focalY - cam.y) * ratio,
  };
}

/**
 * Computes simultaneous pan + focal-point zoom from two-finger pinch endpoints.
 * Keeps the exact world point that started under `startMid` pinned beneath
 * `currentMid` at all zoom levels.
 */
export function computePinchCamera(
  startCam: ViewportCamera,
  startMid: Point2D,
  startDist: number,
  currentMid: Point2D,
  currentDist: number,
  minZoom: number,
  maxZoom: number,
): ViewportCamera {
  const safeStartDist = Math.max(MIN_PINCH_DISTANCE, startDist);
  const safeCurrentDist = Math.max(MIN_PINCH_DISTANCE, currentDist);
  const scale = safeCurrentDist / safeStartDist;
  const safeStartZoom = startCam.zoom > 0 && Number.isFinite(startCam.zoom) ? startCam.zoom : 1;
  const nextZoom = clampZoom(safeStartZoom * scale, minZoom, maxZoom);
  const ratio = nextZoom / safeStartZoom;

  return {
    zoom: nextZoom,
    x: currentMid.x - (startMid.x - startCam.x) * ratio,
    y: currentMid.y - (startMid.y - startCam.y) * ratio,
  };
}

export function getMidpoint(a: Point2D, b: Point2D): Point2D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

export function getDistance(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Computes the screen-center-relative point for a client pointer coordinate
 * inside a bounding rect.
 */
export function clientToViewportCenter(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Point2D {
  return {
    x: clientX - rect.left - rect.width / 2,
    y: clientY - rect.top - rect.height / 2,
  };
}

/**
 * Re-anchors a single-pointer pan gesture after a two-finger pinch releases one
 * finger, ensuring zero sudden jump on the next move event.
 */
export function createPanAnchor(
  pointerClient: Point2D,
  currentCam: ViewportCamera,
): { startX: number; startY: number; origX: number; origY: number } {
  return {
    startX: pointerClient.x,
    startY: pointerClient.y,
    origX: currentCam.x,
    origY: currentCam.y,
  };
}

/**
 * Softly clamps Atlas Map pan so the map image can never drift completely out
 * of sight, while still allowing every corner of the map to be brought to the
 * center of the viewport at any zoom level.
 */
export function clampAtlasPan(
  pan: Point2D,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
  baseStageWidth: number,
  baseStageHeight: number,
): Point2D {
  if (
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    baseStageWidth <= 0 ||
    baseStageHeight <= 0
  ) {
    return pan;
  }
  const scaledW = baseStageWidth * zoom;
  const scaledH = baseStageHeight * zoom;
  // Keep at least 20% of the viewport overlapping the map edge
  const maxPanX = Math.max(viewportWidth * 0.35, scaledW / 2 + viewportWidth * 0.28);
  const maxPanY = Math.max(viewportHeight * 0.35, scaledH / 2 + viewportHeight * 0.28);
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, pan.x)),
    y: Math.max(-maxPanY, Math.min(maxPanY, pan.y)),
  };
}
