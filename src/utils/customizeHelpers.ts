import type {
  AtlasSettings,
  BadgeStyle,
  ColorVibrancy,
  KindPreset,
  LineStyle,
  MapBackdropStyle,
  MapNodeShape,
  StoryMapPin,
  TerritoryCartoStyle,
  TerritoryColorMode,
} from '../types/chronicle';
import { CURATED_SWATCH_ROWS, STORY_PALETTES } from './appearancePalettes';

export interface CustomizeUndoStack<T> {
  past: T[];
  maxDepth: number;
}

function cloneSnapshot<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}

export function createCustomizeUndo<T>(maxDepth = 35): CustomizeUndoStack<T> {
  return { past: [], maxDepth };
}

export function pushCustomizeUndo<T>(
  stack: CustomizeUndoStack<T>,
  snapshot: T,
): CustomizeUndoStack<T> {
  const nextPast = [...stack.past, cloneSnapshot(snapshot)];
  if (nextPast.length > stack.maxDepth) {
    nextPast.splice(0, nextPast.length - stack.maxDepth);
  }
  return { past: nextPast, maxDepth: stack.maxDepth };
}

export function popCustomizeUndo<T>(
  stack: CustomizeUndoStack<T>,
): { value: T; stack: CustomizeUndoStack<T> } | null {
  if (stack.past.length === 0) return null;
  const value = cloneSnapshot(stack.past[stack.past.length - 1]);
  return {
    value,
    stack: {
      past: stack.past.slice(0, -1),
      maxDepth: stack.maxDepth,
    },
  };
}

export function canPopCustomizeUndo<T>(stack: CustomizeUndoStack<T>): boolean {
  return stack.past.length > 0;
}

export function clearCustomizeUndo<T>(stack: CustomizeUndoStack<T>): CustomizeUndoStack<T> {
  return { past: [], maxDepth: stack.maxDepth };
}

/** Curated, legible palette pool for smart randomization (avoids muddy or near-white tones). */
export const CURATED_RANDOM_COLORS: string[] = Array.from(
  new Set([
    ...CURATED_SWATCH_ROWS.flatMap((row) => row.colors),
    ...STORY_PALETTES.flatMap((p) => p.preview),
  ]),
).map((c) => c.toUpperCase());

function pickDistinct<T>(items: readonly T[], current?: T, rng: () => number = Math.random): T {
  if (items.length === 0) {
    throw new Error('Cannot pick from an empty array');
  }
  if (items.length === 1) return items[0];
  const candidates = current !== undefined ? items.filter((item) => item !== current) : items;
  const pool = candidates.length > 0 ? candidates : items;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx];
}

export function pickRandomColor(
  currentHex?: string,
  extraPool: string[] = [],
  rng: () => number = Math.random,
): string {
  const normCurrent = (currentHex || '').trim().toUpperCase();
  const pool = Array.from(
    new Set([
      ...CURATED_RANDOM_COLORS,
      ...extraPool.map((c) => c.trim().toUpperCase()).filter((c) => /^#[0-9A-F]{6}$/.test(c)),
    ]),
  );
  return pickDistinct(pool, normCurrent || undefined, rng);
}

const KIND_SHAPES: readonly MapNodeShape[] = [
  'circle',
  'rounded',
  'square',
  'diamond',
  'hexagon',
  'pentagon',
  'octagon',
  'triangle',
  'star',
  'shield',
];

const KIND_ICONS: readonly string[] = [
  'user',
  'crown',
  'shield',
  'map-pin',
  'compass',
  'sparkles',
  'scroll',
  'book',
  'sword',
  'gem',
  'flame',
  'moon',
  'sun',
  'star',
  'feather',
  'eye',
  'key',
  'castle',
  'mountain',
  'flag',
];

const LINE_STYLES: readonly LineStyle[] = ['solid', 'dashed', 'dotted'];
const FILL_PATTERNS: readonly ('solid' | 'hatch' | 'dots')[] = ['solid', 'hatch', 'dots'];
const PIN_SIZES: readonly ('sm' | 'md' | 'lg')[] = ['sm', 'md', 'lg'];
const MAP_BACKDROPS: readonly MapBackdropStyle[] = ['original', 'muted', 'parchment', 'night'];
const TERRITORY_STYLES: readonly TerritoryCartoStyle[] = [
  'classic',
  'parchment',
  'outline',
  'contrast',
];
const TERRITORY_COLOR_MODES: readonly TerritoryColorMode[] = ['custom', 'faction', 'kind'];
const VIBRANCIES: readonly ColorVibrancy[] = ['soft', 'balanced', 'vivid'];
const BADGE_STYLES: readonly BadgeStyle[] = ['tint', 'outline', 'solid'];

export function randomizeKindAppearance(
  current: { color: string; shape: MapNodeShape; icon?: string },
  opts: { includeIcon?: boolean; storyColors?: string[] } = {},
  rng: () => number = Math.random,
): { color: string; shape: MapNodeShape; icon?: string } {
  const color = pickRandomColor(current.color, opts.storyColors, rng);
  const shape = pickDistinct(KIND_SHAPES, current.shape, rng);
  const icon = opts.includeIcon ? pickDistinct(KIND_ICONS, current.icon, rng) : current.icon;
  return { color, shape, icon };
}

export function randomizeRelationAppearance(
  current: { color: string; lineStyle: LineStyle },
  storyColors: string[] = [],
  rng: () => number = Math.random,
): { color: string; lineStyle: LineStyle } {
  const color = pickRandomColor(current.color, storyColors, rng);
  const lineStyle = pickDistinct(LINE_STYLES, current.lineStyle, rng);
  return { color, lineStyle };
}

export function randomizePinAppearance(
  pin: StoryMapPin,
  isTerritory: boolean,
  storyColors: string[] = [],
  rng: () => number = Math.random,
): Partial<StoryMapPin> {
  const colorOverride = pickRandomColor(pin.colorOverride, storyColors, rng);
  if (isTerritory) {
    const borderStyle = pickDistinct(LINE_STYLES, pin.borderStyle ?? 'solid', rng);
    const fillPattern = pickDistinct(FILL_PATTERNS, pin.fillPattern ?? 'solid', rng);
    const opacities = [0.16, 0.22, 0.28, 0.34, 0.4];
    const fillOpacity = pickDistinct(opacities, pin.fillOpacity, rng);
    return {
      colorOverride,
      colorLocked: true,
      borderStyle,
      fillPattern,
      fillOpacity,
    };
  }
  const size = pickDistinct(PIN_SIZES, pin.size ?? 'md', rng);
  return {
    colorOverride,
    size,
  };
}

export function randomizeAtlasDisplaySettings(
  current?: AtlasSettings,
  rng: () => number = Math.random,
): Partial<AtlasSettings> {
  const mapBackdrop = pickDistinct(MAP_BACKDROPS, current?.mapBackdrop ?? 'original', rng);
  const territoryStyle = pickDistinct(TERRITORY_STYLES, current?.territoryStyle ?? 'classic', rng);
  const pinStyle = (current?.pinStyle ?? 'icon') === 'icon' ? 'dot' : 'icon';
  const territoryColorMode = pickDistinct(
    TERRITORY_COLOR_MODES,
    current?.territoryColorMode ?? 'custom',
    rng,
  );
  const fillChoices = [0.16, 0.22, 0.28, 0.34];
  const widthChoices = [1.5, 2.0, 2.5, 3.5];
  return {
    mapBackdrop,
    territoryStyle,
    pinStyle,
    territoryColorMode,
    territoryFillOpacity: pickDistinct(fillChoices, current?.territoryFillOpacity, rng),
    territoryBorderWidth: pickDistinct(widthChoices, current?.territoryBorderWidth, rng),
  };
}

export function randomizeStoryAppearanceCombo(
  current: {
    paletteId?: string;
    colorVibrancy?: ColorVibrancy;
    badgeStyle?: BadgeStyle;
  },
  rng: () => number = Math.random,
): {
  paletteId: string;
  colorVibrancy: ColorVibrancy;
  badgeStyle: BadgeStyle;
} {
  const paletteIds = STORY_PALETTES.map((p) => p.id);
  return {
    paletteId: pickDistinct(paletteIds, current.paletteId ?? 'archival', rng),
    colorVibrancy: pickDistinct(VIBRANCIES, current.colorVibrancy ?? 'balanced', rng),
    badgeStyle: pickDistinct(BADGE_STYLES, current.badgeStyle ?? 'tint', rng),
  };
}

/**
 * Inserts or updates a saved Kind Preset cleanly by case-insensitive label match
 * so saving edits to the same Kind replaces the previous preset instead of creating duplicates.
 */
export function upsertUserKindPreset(
  existing: KindPreset[],
  incoming: KindPreset,
): { presets: KindPreset[]; updated: boolean } {
  const targetKey = incoming.label.trim().toLowerCase();
  const matchIdx = existing.findIndex((p) => p.label.trim().toLowerCase() === targetKey);
  if (matchIdx >= 0) {
    const updatedPreset: KindPreset = {
      ...incoming,
      id: existing[matchIdx].id,
    };
    const next = [updatedPreset, ...existing.filter((_, i) => i !== matchIdx)];
    return { presets: next, updated: true };
  }
  return { presets: [incoming, ...existing], updated: false };
}
