import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  ZoomIn,
} from 'lucide-react';
import type { CompressedImageResult } from '../data/mediaStore';
import {
  ASPECT_RATIOS,
  TONE_PRESETS,
  applyCropHandleDrag,
  applyTonePreset,
  buildCssFilterString,
  computeOutputDimensions,
  createDefaultImageEditState,
  fitCenteredCropForAspect,
  getOrientedDimensions,
  isImageEditModified,
  renderEditedImage,
  rotateStep90,
  type CropAspectKey,
  type CropHandle,
  type CropRect,
  type ImageEditState,
  type ImageTonePreset,
} from '../utils/imageEditorMath';

interface ImageCropEditorProps {
  sourceUrl: string;
  originalBytes?: number;
  initialAspect?: CropAspectKey;
  maxPx?: number;
  quality?: number;
  confirmLabel?: string;
  cancelLabel?: string;
  stageMaxHeight?: number;
  onConfirm: (result: CompressedImageResult) => void | Promise<void>;
  onCancel?: () => void;
}

const ASPECT_ORDER: CropAspectKey[] = ['free', '1:1', '3:4', '4:3', '16:9'];
const PRESET_ORDER: ImageTonePreset[] = ['original', 'manga_bw', 'warm_ink', 'high_contrast'];

export function ImageCropEditor({
  sourceUrl,
  originalBytes,
  initialAspect = 'free',
  maxPx = 1024,
  quality = 0.86,
  confirmLabel = 'Apply Crop',
  cancelLabel = 'Cancel',
  stageMaxHeight = 300,
  onConfirm,
  onCancel,
}: ImageCropEditorProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [editState, setEditState] = useState<ImageEditState>(() =>
    createDefaultImageEditState(initialAspect),
  );
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dragRef = useRef<{
    handle: CropHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropRect;
    stageRect: DOMRect;
  } | null>(null);

  // Hydrate naturalSize immediately if image is already cached/complete
  useEffect(() => {
    setNaturalSize(null);
    setError(null);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && el.naturalHeight > 0) {
      const nw = el.naturalWidth;
      const nh = el.naturalHeight;
      setNaturalSize({ w: nw, h: nh });
      setEditState((prev) => {
        const oriented = getOrientedDimensions(nw, nh, prev.rotate90);
        return {
          ...prev,
          crop: fitCenteredCropForAspect(prev.aspect, oriented.aspect),
        };
      });
    }
  }, [sourceUrl]);

  const oriented = useMemo(
    () =>
      getOrientedDimensions(
        naturalSize?.w ?? 4,
        naturalSize?.h ?? 3,
        editState.rotate90,
      ),
    [naturalSize, editState.rotate90],
  );

  const outputDims = useMemo(
    () =>
      naturalSize
        ? computeOutputDimensions(naturalSize.w, naturalSize.h, editState, maxPx)
        : null,
    [naturalSize, editState, maxPx],
  );

  const filterCss = useMemo(() => buildCssFilterString(editState), [editState]);
  const modified = useMemo(() => isImageEditModified(editState), [editState]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const nw = e.currentTarget.naturalWidth || 1;
    const nh = e.currentTarget.naturalHeight || 1;
    setNaturalSize({ w: nw, h: nh });
    setEditState((prev) => {
      const nextOriented = getOrientedDimensions(nw, nh, prev.rotate90);
      return {
        ...prev,
        crop: fitCenteredCropForAspect(prev.aspect, nextOriented.aspect),
      };
    });
  };

  const handleSelectAspect = (aspect: CropAspectKey) => {
    setEditState((prev) => {
      const nextOriented = getOrientedDimensions(
        naturalSize?.w ?? 4,
        naturalSize?.h ?? 3,
        prev.rotate90,
      );
      return {
        ...prev,
        aspect,
        crop: fitCenteredCropForAspect(aspect, nextOriented.aspect),
      };
    });
  };

  const handleRotate = (dir: 1 | -1) => {
    setEditState((prev) => {
      const nextRot = rotateStep90(prev.rotate90, dir);
      const nextOriented = getOrientedDimensions(
        naturalSize?.w ?? 4,
        naturalSize?.h ?? 3,
        nextRot,
      );
      return {
        ...prev,
        rotate90: nextRot,
        crop: fitCenteredCropForAspect(prev.aspect, nextOriented.aspect),
      };
    });
  };

  const handleReset = () => {
    const base = createDefaultImageEditState(initialAspect);
    if (naturalSize) {
      const nextOriented = getOrientedDimensions(naturalSize.w, naturalSize.h, 0);
      base.crop = fitCenteredCropForAspect(initialAspect, nextOriented.aspect);
    }
    setEditState(base);
    setError(null);
  };

  const startDrag = (handle: CropHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: editState.crop,
      stageRect: rect,
    };

    const onMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (moveEvent.clientX - drag.startClientX) / drag.stageRect.width;
      const dy = (moveEvent.clientY - drag.startClientY) / drag.stageRect.height;
      setEditState((prev) => ({
        ...prev,
        crop: applyCropHandleDrag(
          drag.startCrop,
          drag.handle,
          dx,
          dy,
          prev.aspect,
          oriented.aspect,
        ),
      }));
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleApply = async () => {
    if (!naturalSize) return;
    setApplying(true);
    setError(null);
    try {
      const result = await renderEditedImage(sourceUrl, editState, {
        maxPx,
        quality,
        originalBytes,
      });
      await onConfirm(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply crop.');
    } finally {
      setApplying(false);
    }
  };

  // Visual transform for the preview image inside the oriented stage
  const isQuarterTurn = editState.rotate90 === 90 || editState.rotate90 === 270;
  const imgTransform = [
    `rotate(${editState.rotate90 + editState.straighten}deg)`,
    `scale(${(editState.flipX ? -1 : 1) * editState.zoom}, ${(editState.flipY ? -1 : 1) * editState.zoom})`,
  ].join(' ');

  const stageStyle: React.CSSProperties = {
    aspectRatio: `${oriented.width} / ${oriented.height}`,
    width: `min(100%, ${Math.max(160, Math.round(stageMaxHeight * oriented.aspect))}px)`,
    maxHeight: `${stageMaxHeight}px`,
  };

  const crop = editState.crop;

  return (
    <div className="space-y-3" data-testid="image-crop-editor">
      {/* Top Aspect Ratio & Quick Transform Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5"
          role="group"
          aria-label="Crop aspect ratio"
        >
          {ASPECT_ORDER.map((key) => {
            const active = editState.aspect === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectAspect(key)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {ASPECT_RATIOS[key].label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Rotate 90° left"
            aria-label="Rotate 90 degrees left"
            onClick={() => handleRotate(-1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Rotate 90° right"
            aria-label="Rotate 90 degrees right"
            onClick={() => handleRotate(1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Flip horizontal"
            aria-label="Flip horizontal"
            aria-pressed={editState.flipX}
            onClick={() => setEditState((p) => ({ ...p, flipX: !p.flipX }))}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              editState.flipX
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Flip vertical"
            aria-label="Flip vertical"
            aria-pressed={editState.flipY}
            onClick={() => setEditState((p) => ({ ...p, flipY: !p.flipY }))}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              editState.flipY
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
          {modified && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] whitespace-nowrap cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Interactive Crop Stage — sized strictly to oriented image aspect so zero black sidebars appear */}
      <div className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-neutral-950/90 p-2.5 sm:p-3 overflow-hidden">
        <div
          ref={stageRef}
          style={stageStyle}
          className="relative overflow-hidden select-none touch-none rounded-md bg-neutral-900 shadow-inner"
        >
          {/* Oriented, filtered, zoomed image */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
            <img
              ref={imgRef}
              src={sourceUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={handleImageLoad}
              style={{
                width: isQuarterTurn ? `${(oriented.height / oriented.width) * 100}%` : '100%',
                height: isQuarterTurn ? `${(oriented.width / oriented.height) * 100}%` : '100%',
                maxWidth: 'none',
                maxHeight: 'none',
                objectFit: 'contain',
                transform: imgTransform,
                filter: filterCss === 'none' ? undefined : filterCss,
              }}
            />
          </div>

          {/* Darkened outer scrim using 4 non-overlapping bands around crop rect */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 bg-black/55"
            style={{ height: `${crop.y * 100}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 bottom-0 bg-black/55"
            style={{ height: `${Math.max(0, (1 - crop.y - crop.h) * 100)}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 bg-black/55"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.h * 100}%`,
              width: `${crop.x * 100}%`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bg-black/55"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.h * 100}%`,
              width: `${Math.max(0, (1 - crop.x - crop.w) * 100)}%`,
            }}
          />

          {/* Draggable Crop Box + Rule of Thirds Grid + 8 Resize Handles */}
          <div
            onPointerDown={(e) => startDrag('move', e)}
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
            }}
            className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)] cursor-move"
          >
            {/* Subtle rule-of-thirds overlay */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
            </div>

            {/* 4 Corner Handles */}
            <button
              type="button"
              aria-label="Resize top left"
              onPointerDown={(e) => startDrag('nw', e)}
              className="absolute -left-2 -top-2 h-4 w-4 rounded-sm border-2 border-white bg-[var(--accent)] shadow cursor-nwse-resize"
            />
            <button
              type="button"
              aria-label="Resize top right"
              onPointerDown={(e) => startDrag('ne', e)}
              className="absolute -right-2 -top-2 h-4 w-4 rounded-sm border-2 border-white bg-[var(--accent)] shadow cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom left"
              onPointerDown={(e) => startDrag('sw', e)}
              className="absolute -left-2 -bottom-2 h-4 w-4 rounded-sm border-2 border-white bg-[var(--accent)] shadow cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom right"
              onPointerDown={(e) => startDrag('se', e)}
              className="absolute -right-2 -bottom-2 h-4 w-4 rounded-sm border-2 border-white bg-[var(--accent)] shadow cursor-nwse-resize"
            />

            {/* 4 Edge Handles */}
            <button
              type="button"
              aria-label="Resize top edge"
              onPointerDown={(e) => startDrag('n', e)}
              className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-2.5 w-7 rounded-full border border-white/90 bg-neutral-900/80 shadow cursor-ns-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom edge"
              onPointerDown={(e) => startDrag('s', e)}
              className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 h-2.5 w-7 rounded-full border border-white/90 bg-neutral-900/80 shadow cursor-ns-resize"
            />
            <button
              type="button"
              aria-label="Resize left edge"
              onPointerDown={(e) => startDrag('w', e)}
              className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-7 rounded-full border border-white/90 bg-neutral-900/80 shadow cursor-ew-resize"
            />
            <button
              type="button"
              aria-label="Resize right edge"
              onPointerDown={(e) => startDrag('e', e)}
              className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-7 rounded-full border border-white/90 bg-neutral-900/80 shadow cursor-ew-resize"
            />
          </div>
        </div>
      </div>

      {/* Straighten + Zoom Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5">
        <label className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 font-medium">
              <Crop className="w-3 h-3 text-[var(--accent)]" />
              Straighten
            </span>
            <span className="font-mono-code tabular-nums">
              {editState.straighten > 0 ? `+${editState.straighten}°` : `${editState.straighten}°`}
            </span>
          </div>
          <input
            type="range"
            min={-45}
            max={45}
            step={1}
            value={editState.straighten}
            onChange={(e) =>
              setEditState((p) => ({ ...p, straighten: Number(e.target.value) }))
            }
            className="w-full accent-[var(--accent)]"
          />
        </label>

        <label className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 font-medium">
              <ZoomIn className="w-3 h-3 text-[var(--accent)]" />
              Zoom
            </span>
            <span className="font-mono-code tabular-nums">{editState.zoom.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={editState.zoom}
            onChange={(e) =>
              setEditState((p) => ({ ...p, zoom: Number(e.target.value) }))
            }
            className="w-full accent-[var(--accent)]"
          />
        </label>
      </div>

      {/* Tone Presets + Fine Adjustments Disclosure */}
      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tone presets">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] mr-0.5" />
            {PRESET_ORDER.map((preset) => {
              const active = editState.preset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setEditState((prev) => applyTonePreset(prev, preset))}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {TONE_PRESETS[preset].label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowAdjustments((v) => !v)}
            aria-expanded={showAdjustments}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            {showAdjustments ? 'Hide Fine Tune' : 'Fine Tune'}
          </button>
        </div>

        {showAdjustments && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--border)]">
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <span>Brightness</span>
                <span className="font-mono-code tabular-nums">{editState.brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={1}
                value={editState.brightness}
                onChange={(e) =>
                  setEditState((p) => ({ ...p, brightness: Number(e.target.value) }))
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <span>Contrast</span>
                <span className="font-mono-code tabular-nums">{editState.contrast}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={160}
                step={1}
                value={editState.contrast}
                onChange={(e) =>
                  setEditState((p) => ({ ...p, contrast: Number(e.target.value) }))
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                <span>Saturation</span>
                <span className="font-mono-code tabular-nums">{editState.saturation}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={180}
                step={1}
                value={editState.saturation}
                onChange={(e) =>
                  setEditState((p) => ({
                    ...p,
                    saturation: Number(e.target.value),
                    grayscale: Number(e.target.value) > 0 ? 0 : p.grayscale,
                  }))
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-400/60 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Footer Info & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)]">
          {outputDims
            ? `Output: ${outputDims.outW} × ${outputDims.outH} px`
            : 'Loading image…'}
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap cursor-pointer"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            disabled={!naturalSize || applying}
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {applying ? 'Applying…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
