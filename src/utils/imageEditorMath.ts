/**
 * Pure image crop, rotation, flip, straighten, zoom, and tone-filter engine
 * for Chronicle's PDF-style Image Crop & Edit Studio.
 * Zero React/DOM dependencies for all geometry math; fast CPU-safe 2D canvas export.
 */
import type { CompressedImageResult } from '../data/mediaStore';

export type CropAspectKey = 'free' | '1:1' | '3:4' | '4:3' | '16:9';

export type ImageTonePreset = 'original' | 'manga_bw' | 'warm_ink' | 'high_contrast';

export type CropHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' | 'move';

/** Normalized crop rectangle in [0, 1] space relative to the oriented image stage */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageEditState {
  crop: CropRect;
  aspect: CropAspectKey;
  /** Coarse 90-degree rotation (0, 90, 180, 270) */
  rotate90: 0 | 90 | 180 | 270;
  /** Fine straighten angle in degrees (-45..+45) */
  straighten: number;
  flipX: boolean;
  flipY: boolean;
  /** Zoom multiplier inside crop stage (1..3) */
  zoom: number;
  /** Brightness percentage (50..150, default 100) */
  brightness: number;
  /** Contrast percentage (50..160, default 100) */
  contrast: number;
  /** Saturation percentage (0..180, default 100) */
  saturation: number;
  /** Grayscale percentage (0..100, default 0) */
  grayscale: number;
  /** Sepia percentage (0..100, default 0) */
  sepia: number;
  preset: ImageTonePreset;
}

export const MIN_CROP_SIZE = 0.08;

export const ASPECT_RATIOS: Record<CropAspectKey, { label: string; ratio: number | null }> = {
  free: { label: 'Free', ratio: null },
  '1:1': { label: '1:1', ratio: 1 },
  '3:4': { label: '3:4', ratio: 3 / 4 },
  '4:3': { label: '4:3', ratio: 4 / 3 },
  '16:9': { label: '16:9', ratio: 16 / 9 },
};

export const TONE_PRESETS: Record<
  ImageTonePreset,
  {
    label: string;
    brightness: number;
    contrast: number;
    saturation: number;
    grayscale: number;
    sepia: number;
  }
> = {
  original: {
    label: 'Original',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    grayscale: 0,
    sepia: 0,
  },
  manga_bw: {
    label: 'Manga B&W',
    brightness: 104,
    contrast: 132,
    saturation: 0,
    grayscale: 100,
    sepia: 0,
  },
  warm_ink: {
    label: 'Warm Ink',
    brightness: 102,
    contrast: 112,
    saturation: 82,
    grayscale: 0,
    sepia: 28,
  },
  high_contrast: {
    label: 'Crisp Scan',
    brightness: 106,
    contrast: 126,
    saturation: 108,
    grayscale: 0,
    sepia: 0,
  },
};

export function createDefaultImageEditState(aspect: CropAspectKey = 'free'): ImageEditState {
  return {
    crop: { x: 0, y: 0, w: 1, h: 1 },
    aspect,
    rotate90: 0,
    straighten: 0,
    flipX: false,
    flipY: false,
    zoom: 1,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    grayscale: 0,
    sepia: 0,
    preset: 'original',
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

const IMAGE_FILE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i;

/**
 * Validates whether a File/Blob picked from desktop, mobile, or Android WebView
 * is a usable image. Android `content://` pickers frequently report an empty
 * `file.type` or `application/octet-stream`, so those are accepted safely.
 */
export function isLikelyImageFile(
  file: { type?: string | null; name?: string | null } | null | undefined,
): boolean {
  if (!file) return false;
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (mime === '' || mime === 'application/octet-stream') return true;
  const name = (file.name ?? '').trim();
  if (name && IMAGE_FILE_EXT_RE.test(name)) return true;
  return false;
}

export function getOrientedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  rotate90: 0 | 90 | 180 | 270,
): { width: number; height: number; aspect: number } {
  const nw = Math.max(1, Math.round(naturalWidth || 1));
  const nh = Math.max(1, Math.round(naturalHeight || 1));
  const swapped = rotate90 === 90 || rotate90 === 270;
  const width = swapped ? nh : nw;
  const height = swapped ? nw : nh;
  return { width, height, aspect: width / height };
}

export function normalizeCropRect(rect: CropRect): CropRect {
  const w = clamp(rect.w, MIN_CROP_SIZE, 1);
  const h = clamp(rect.h, MIN_CROP_SIZE, 1);
  const x = clamp(rect.x, 0, Math.max(0, 1 - w));
  const y = clamp(rect.y, 0, Math.max(0, 1 - h));
  return { x, y, w, h };
}

/**
 * Computes the largest centered crop box inside [0,1]x[0,1] matching the target aspect ratio
 * on a stage whose natural oriented aspect is `stageAspect = width / height`.
 */
export function fitCenteredCropForAspect(
  aspectKey: CropAspectKey,
  stageAspect: number,
): CropRect {
  const targetRatio = ASPECT_RATIOS[aspectKey]?.ratio ?? null;
  if (!targetRatio || !Number.isFinite(stageAspect) || stageAspect <= 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  // Normalized w/h must satisfy: (w * stageW) / (h * stageH) = targetRatio
  // => w / h = targetRatio / stageAspect
  const normRatio = targetRatio / stageAspect;
  let w = 1;
  let h = 1;
  if (normRatio >= 1) {
    w = 1;
    h = clamp(1 / normRatio, MIN_CROP_SIZE, 1);
  } else {
    h = 1;
    w = clamp(normRatio, MIN_CROP_SIZE, 1);
  }
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  };
}

/**
 * Applies a pointer drag delta (in normalized [0..1] stage coordinates) to a starting CropRect.
 * Preserves aspect ratio whenever `aspectKey !== 'free'`.
 */
export function applyCropHandleDrag(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  aspectKey: CropAspectKey,
  stageAspect: number,
): CropRect {
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, 1 - start.w),
      y: clamp(start.y + dy, 0, 1 - start.h),
      w: start.w,
      h: start.h,
    };
  }

  let left = start.x;
  let right = start.x + start.w;
  let top = start.y;
  let bottom = start.y + start.h;

  const hasW = handle.includes('w');
  const hasE = handle.includes('e');
  const hasN = handle.includes('n');
  const hasS = handle.includes('s');

  if (hasW) left = clamp(left + dx, 0, right - MIN_CROP_SIZE);
  if (hasE) right = clamp(right + dx, left + MIN_CROP_SIZE, 1);
  if (hasN) top = clamp(top + dy, 0, bottom - MIN_CROP_SIZE);
  if (hasS) bottom = clamp(bottom + dy, top + MIN_CROP_SIZE, 1);

  const targetRatio = ASPECT_RATIOS[aspectKey]?.ratio ?? null;
  if (!targetRatio || !Number.isFinite(stageAspect) || stageAspect <= 0) {
    return normalizeCropRect({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  }

  // Constrain to locked aspect ratio: w / h = targetRatio / stageAspect
  const normRatio = targetRatio / stageAspect;
  let w = right - left;
  let h = bottom - top;

  const horizontalPrimary =
    handle === 'e' || handle === 'w' || (Math.abs(dx) >= Math.abs(dy) && (hasE || hasW));

  if (horizontalPrimary) {
    h = w / normRatio;
    if (hasN && !hasS) {
      top = bottom - h;
      if (top < 0) {
        top = 0;
        h = bottom;
        w = h * normRatio;
        if (hasW) left = right - w;
        else right = left + w;
      }
    } else if (hasS && !hasN) {
      bottom = top + h;
      if (bottom > 1) {
        bottom = 1;
        h = 1 - top;
        w = h * normRatio;
        if (hasW) left = right - w;
        else right = left + w;
      }
    } else {
      // Edge-only E/W drag: expand symmetrically vertically
      const cy = (start.y + start.y + start.h) / 2;
      const maxHalfH = Math.min(cy, 1 - cy);
      if (h / 2 > maxHalfH) {
        h = Math.max(MIN_CROP_SIZE, maxHalfH * 2);
        w = h * normRatio;
        if (hasW) left = right - w;
        else right = left + w;
      }
      top = clamp(cy - h / 2, 0, 1 - h);
      bottom = top + h;
    }
  } else {
    w = h * normRatio;
    if (hasW && !hasE) {
      left = right - w;
      if (left < 0) {
        left = 0;
        w = right;
        h = w / normRatio;
        if (hasN) top = bottom - h;
        else bottom = top + h;
      }
    } else if (hasE && !hasW) {
      right = left + w;
      if (right > 1) {
        right = 1;
        w = 1 - left;
        h = w / normRatio;
        if (hasN) top = bottom - h;
        else bottom = top + h;
      }
    } else {
      // Edge-only N/S drag: expand symmetrically horizontally
      const cx = (start.x + start.x + start.w) / 2;
      const maxHalfW = Math.min(cx, 1 - cx);
      if (w / 2 > maxHalfW) {
        w = Math.max(MIN_CROP_SIZE, maxHalfW * 2);
        h = w / normRatio;
        if (hasN) top = bottom - h;
        else bottom = top + h;
      }
      left = clamp(cx - w / 2, 0, 1 - w);
      right = left + w;
    }
  }

  return normalizeCropRect({
    x: left,
    y: top,
    w: right - left,
    h: bottom - top,
  });
}

export function rotateStep90(current: 0 | 90 | 180 | 270, dir: 1 | -1): 0 | 90 | 180 | 270 {
  const next = (((current + dir * 90) % 360) + 360) % 360;
  return next as 0 | 90 | 180 | 270;
}

export function applyTonePreset(
  state: ImageEditState,
  preset: ImageTonePreset,
): ImageEditState {
  const cfg = TONE_PRESETS[preset] ?? TONE_PRESETS.original;
  return {
    ...state,
    preset,
    brightness: cfg.brightness,
    contrast: cfg.contrast,
    saturation: cfg.saturation,
    grayscale: cfg.grayscale,
    sepia: cfg.sepia,
  };
}

export function buildCssFilterString(state: Pick<
  ImageEditState,
  'brightness' | 'contrast' | 'saturation' | 'grayscale' | 'sepia'
>): string {
  const parts: string[] = [];
  if (state.brightness !== 100) parts.push(`brightness(${state.brightness}%)`);
  if (state.contrast !== 100) parts.push(`contrast(${state.contrast}%)`);
  if (state.saturation !== 100) parts.push(`saturate(${state.saturation}%)`);
  if (state.grayscale > 0) parts.push(`grayscale(${state.grayscale}%)`);
  if (state.sepia > 0) parts.push(`sepia(${state.sepia}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function computeOutputDimensions(
  naturalWidth: number,
  naturalHeight: number,
  state: Pick<ImageEditState, 'crop' | 'rotate90'>,
  maxPx: number,
): {
  stageW: number;
  stageH: number;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  outW: number;
  outH: number;
} {
  const oriented = getOrientedDimensions(naturalWidth, naturalHeight, state.rotate90);
  const stageW = oriented.width;
  const stageH = oriented.height;
  const crop = normalizeCropRect(state.crop);
  const cropX = Math.round(crop.x * stageW);
  const cropY = Math.round(crop.y * stageH);
  const cropW = Math.max(1, Math.round(crop.w * stageW));
  const cropH = Math.max(1, Math.round(crop.h * stageH));
  const safeMax = Math.max(64, Math.min(4096, Math.round(maxPx || 1024)));
  const scale = Math.min(1, safeMax / Math.max(cropW, cropH));
  return {
    stageW,
    stageH,
    cropX,
    cropY,
    cropW,
    cropH,
    outW: Math.max(1, Math.round(cropW * scale)),
    outH: Math.max(1, Math.round(cropH * scale)),
  };
}

export function isImageEditModified(state: ImageEditState): boolean {
  const c = state.crop;
  const cropped =
    Math.abs(c.x) > 0.002 ||
    Math.abs(c.y) > 0.002 ||
    Math.abs(c.w - 1) > 0.002 ||
    Math.abs(c.h - 1) > 0.002;
  return (
    cropped ||
    state.rotate90 !== 0 ||
    Math.abs(state.straighten) > 0.05 ||
    state.flipX ||
    state.flipY ||
    Math.abs(state.zoom - 1) > 0.01 ||
    state.brightness !== 100 ||
    state.contrast !== 100 ||
    state.saturation !== 100 ||
    state.grayscale !== 0 ||
    state.sepia !== 0
  );
}

/**
 * Renders the edited & cropped image using CPU-friendly 2D canvases (`willReadFrequently: true`)
 * and fast JPEG encoding so saves finish in ~50–120ms even in software-rendered browsers.
 */
export async function renderEditedImage(
  sourceUrl: string,
  state: ImageEditState,
  options: { maxPx: number; quality: number; originalBytes?: number },
): Promise<CompressedImageResult> {
  const quality = clamp(options.quality || 0.85, 0.45, 0.96);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    if (/^https?:\/\//i.test(sourceUrl)) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image for editing'));
    el.src = sourceUrl;
  });

  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const dims = computeOutputDimensions(natW, natH, state, options.maxPx);

  // Limit intermediate stage canvas to at most 2048px on longest edge for speed & memory safety
  const stageScale = Math.min(1, 2048 / Math.max(dims.stageW, dims.stageH));
  const sW = Math.max(1, Math.round(dims.stageW * stageScale));
  const sH = Math.max(1, Math.round(dims.stageH * stageScale));

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = sW;
  stageCanvas.height = sH;
  const stageCtx = stageCanvas.getContext('2d', { willReadFrequently: true });
  if (!stageCtx) {
    throw new Error('2D canvas context unavailable');
  }

  stageCtx.imageSmoothingEnabled = true;
  stageCtx.imageSmoothingQuality = 'high';
  const filterStr = buildCssFilterString(state);
  if (filterStr !== 'none') {
    stageCtx.filter = filterStr;
  }

  stageCtx.save();
  stageCtx.translate(sW / 2, sH / 2);
  const totalRad = ((state.rotate90 + state.straighten) * Math.PI) / 180;
  if (totalRad !== 0) stageCtx.rotate(totalRad);
  const scaleX = (state.flipX ? -1 : 1) * clamp(state.zoom, 1, 3);
  const scaleY = (state.flipY ? -1 : 1) * clamp(state.zoom, 1, 3);
  if (scaleX !== 1 || scaleY !== 1) stageCtx.scale(scaleX, scaleY);

  const drawW = natW * stageScale;
  const drawH = natH * stageScale;
  stageCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  stageCtx.restore();

  // Extract cropped region into final output canvas
  const outCanvas = document.createElement('canvas');
  outCanvas.width = dims.outW;
  outCanvas.height = dims.outH;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) {
    throw new Error('2D output canvas context unavailable');
  }

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  const sx = Math.max(0, Math.round(state.crop.x * sW));
  const sy = Math.max(0, Math.round(state.crop.y * sH));
  const sw = Math.max(1, Math.min(sW - sx, Math.round(state.crop.w * sW)));
  const sh = Math.max(1, Math.min(sH - sy, Math.round(state.crop.h * sH)));
  outCtx.drawImage(stageCanvas, sx, sy, sw, sh, 0, 0, dims.outW, dims.outH);

  let blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
  );
  let mimeType = 'image/jpeg';
  if (!blob) {
    blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob((b) => resolve(b), 'image/png'),
    );
    mimeType = 'image/png';
  }
  if (!blob) {
    throw new Error('Failed to encode edited image');
  }

  return {
    blob,
    mimeType,
    byteSize: blob.size,
    width: dims.outW,
    height: dims.outH,
    originalBytes: options.originalBytes ?? blob.size,
    objectUrl: URL.createObjectURL(blob),
  };
}
