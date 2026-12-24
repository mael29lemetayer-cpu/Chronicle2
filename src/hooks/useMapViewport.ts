import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import {
  MINDMAP_MAX_ZOOM,
  MINDMAP_MIN_ZOOM,
  clientToViewportCenter,
  wheelDeltaToZoomFactor,
  zoomCameraAtFocalPoint,
  type ViewportCamera,
} from '../utils/viewportZoom';

export const MIN_ZOOM = MINDMAP_MIN_ZOOM;
export const MAX_ZOOM = MINDMAP_MAX_ZOOM;

export type MapCamera = ViewportCamera;

export function useMapViewport(
  containerRef: RefObject<HTMLDivElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  setCamera: Dispatch<SetStateAction<MapCamera>>,
) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pinchingRef = useRef(false);

  // Track container dimensions so canvas stays crisp without layout thrashing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize((prev) =>
        prev.width === Math.round(rect.width) && prev.height === Math.round(rect.height)
          ? prev
          : { width: Math.round(rect.width), height: Math.round(rect.height) },
      );
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [containerRef]);

  // Smooth exponential wheel & trackpad-pinch zoom anchored directly under the cursor.
  // Two-finger touch pinch & single-finger pan share unified Pointer Events in MindmapView
  // so there is zero pointer/touch conflict and zero jump when lifting a finger.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const focal = clientToViewportCenter(e.clientX, e.clientY, rect);
      const factor = wheelDeltaToZoomFactor(e.deltaY, e.deltaMode, e.ctrlKey);

      setCamera((prev) =>
        zoomCameraAtFocalPoint(
          prev,
          prev.zoom * factor,
          focal.x,
          focal.y,
          MIN_ZOOM,
          MAX_ZOOM,
        ),
      );
    };

    // Guard against iOS Safari browser-level pinch zoom while gesture is on canvas
    const onTouchMoveGuard = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchmove', onTouchMoveGuard, { passive: false });

    return () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchmove', onTouchMoveGuard);
    };
  }, [canvasRef, setCamera]);

  return { size, pinchingRef };
}
