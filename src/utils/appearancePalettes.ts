/**
 * Pure Appearance, Story Palette, Contrast Adaptation, Semantic Relation Styling,
 * and Cartographic Map Coloring Engine.
 */

import type {
  ActiveLinkView,
  BadgeStyle,
  ColorVibrancy,
  Entry,
  Kind,
  LineStyle,
  MapBackdropStyle,
  RelationType,
  Story,
  StoryMap,
  StoryMapPin,
  TerritoryCartoStyle,
  ThemeMode,
} from '../types/chronicle';
import { polygonsShareBorder } from './mapGeometry';

export type RelationSemanticGroup = 'bond' | 'conflict' | 'hierarchy' | 'mystery' | 'neutral';
export type KindSemanticCategory = 'person' | 'place' | 'group' | 'item' | 'event' | 'abstract';

export function inferKindSemanticCategory(
  kind: Pick<Kind, 'name' | 'plural' | 'icon' | 'nature' | 'isGroup' | 'isLocation' | 'isTimeline'>,
): KindSemanticCategory {
  if (kind.isGroup) return 'group';
  if (kind.isLocation) return 'place';
  if (kind.isTimeline) return 'event';
  const text = `${kind.name} ${kind.plural ?? ''} ${kind.icon ?? ''}`.toLowerCase();
  if (/\b(character|person|people|hero|npc|protagonist|user)\b/.test(text)) return 'person';
  if (/\b(location|place|city|town|realm|kingdom|world|region|country|mappin|compass)\b/.test(text)) return 'place';
  if (/\b(faction|group|guild|church|order|clan|house|organization|team|crew|users|shield)\b/.test(text)) return 'group';
  if (/\b(event|battle|arc|scene|war|incident|calendar|clock)\b/.test(text)) return 'event';
  if (/\b(item|artifact|object|weapon|relic|potion|book|gem|sword|package|key)\b/.test(text)) return 'item';
  return kind.nature === 'abstract' ? 'abstract' : 'person';
}

export interface StoryPaletteDefinition {
  id: string;
  name: string;
  tagline: string;
  accent: string;
  preview: [string, string, string, string, string];
  kindByCategory: Record<KindSemanticCategory, string>;
  kindExtras: string[];
  relationBySemantic: Record<RelationSemanticGroup, { color: string; lineStyle: LineStyle }>;
  territoryColors: string[];
}

export const STORY_PALETTES: StoryPaletteDefinition[] = [
  {
    id: 'archival',
    name: 'Archival Ink',
    tagline: 'Refined editorial paper & ink tones',
    accent: '#3730A3',
    preview: ['#3730A3', '#0F766E', '#B45309', '#BE123C', '#7C3AED'],
    kindByCategory: {
      person: '#3730A3',
      place: '#0F766E',
      group: '#B45309',
      item: '#7C3AED',
      event: '#BE123C',
      abstract: '#475569',
    },
    kindExtras: ['#0369A1', '#15803D', '#C2410C', '#6D28D9', '#0E7490'],
    relationBySemantic: {
      bond: { color: '#0F766E', lineStyle: 'solid' },
      conflict: { color: '#BE123C', lineStyle: 'dashed' },
      hierarchy: { color: '#3730A3', lineStyle: 'solid' },
      mystery: { color: '#7C3AED', lineStyle: 'dotted' },
      neutral: { color: '#475569', lineStyle: 'solid' },
    },
    territoryColors: [
      '#0F766E',
      '#B45309',
      '#3730A3',
      '#BE123C',
      '#15803D',
      '#7C3AED',
      '#0369A1',
      '#C2410C',
    ],
  },
  {
    id: 'victorian',
    name: 'Victorian Fog',
    tagline: 'Burgundy, tarnished brass, slate & verdigris',
    accent: '#881337',
    preview: ['#881337', '#115E59', '#A16207', '#334155', '#581C87'],
    kindByCategory: {
      person: '#334155',
      place: '#115E59',
      group: '#881337',
      item: '#A16207',
      event: '#9A3412',
      abstract: '#581C87',
    },
    kindExtras: ['#1E3A5F', '#3F6212', '#701A75', '#78350F', '#155E75'],
    relationBySemantic: {
      bond: { color: '#115E59', lineStyle: 'solid' },
      conflict: { color: '#9F1239', lineStyle: 'dashed' },
      hierarchy: { color: '#334155', lineStyle: 'solid' },
      mystery: { color: '#6B21A8', lineStyle: 'dotted' },
      neutral: { color: '#78350F', lineStyle: 'solid' },
    },
    territoryColors: [
      '#115E59',
      '#881337',
      '#A16207',
      '#1E3A5F',
      '#581C87',
      '#3F6212',
      '#9A3412',
      '#475569',
    ],
  },
  {
    id: 'botanical',
    name: 'Botanical Parchment',
    tagline: 'Moss, terracotta, river blue & warm ochre',
    accent: '#166534',
    preview: ['#166534', '#C2410C', '#0E7490', '#CA8A04', '#9D174D'],
    kindByCategory: {
      person: '#C2410C',
      place: '#166534',
      group: '#0E7490',
      item: '#CA8A04',
      event: '#9D174D',
      abstract: '#57534E',
    },
    kindExtras: ['#3F6212', '#B45309', '#1D4ED8', '#7E22CE', '#0F766E'],
    relationBySemantic: {
      bond: { color: '#15803D', lineStyle: 'solid' },
      conflict: { color: '#B91C1C', lineStyle: 'dashed' },
      hierarchy: { color: '#0E7490', lineStyle: 'solid' },
      mystery: { color: '#A16207', lineStyle: 'dotted' },
      neutral: { color: '#57534E', lineStyle: 'solid' },
    },
    territoryColors: [
      '#15803D',
      '#C2410C',
      '#0E7490',
      '#CA8A04',
      '#9D174D',
      '#3F6212',
      '#1D4ED8',
      '#78716C',
    ],
  },
  {
    id: 'jewel',
    name: 'Arcane Jewel',
    tagline: 'Rich sapphire, emerald, amethyst & ruby',
    accent: '#6D28D9',
    preview: ['#6D28D9', '#1D4ED8', '#059669', '#E11D48', '#D97706'],
    kindByCategory: {
      person: '#1D4ED8',
      place: '#059669',
      group: '#6D28D9',
      item: '#D97706',
      event: '#E11D48',
      abstract: '#0284C7',
    },
    kindExtras: ['#9333EA', '#0D9488', '#EA580C', '#4F46E5', '#DB2777'],
    relationBySemantic: {
      bond: { color: '#059669', lineStyle: 'solid' },
      conflict: { color: '#E11D48', lineStyle: 'dashed' },
      hierarchy: { color: '#1D4ED8', lineStyle: 'solid' },
      mystery: { color: '#7C3AED', lineStyle: 'dotted' },
      neutral: { color: '#0284C7', lineStyle: 'solid' },
    },
    territoryColors: [
      '#059669',
      '#6D28D9',
      '#D97706',
      '#1D4ED8',
      '#E11D48',
      '#0D9488',
      '#EA580C',
      '#9333EA',
    ],
  },
  {
    id: 'colorblind',
    name: 'Okabe–Ito Safe',
    tagline: 'Distinct high-clarity colorblind-safe hues',
    accent: '#0072B2',
    preview: ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00'],
    kindByCategory: {
      person: '#0072B2',
      place: '#009E73',
      group: '#D55E00',
      item: '#E69F00',
      event: '#CC79A7',
      abstract: '#56B4E9',
    },
    kindExtras: ['#332288', '#882255', '#117733', '#44AA99', '#999933'],
    relationBySemantic: {
      bond: { color: '#009E73', lineStyle: 'solid' },
      conflict: { color: '#D55E00', lineStyle: 'dashed' },
      hierarchy: { color: '#0072B2', lineStyle: 'solid' },
      mystery: { color: '#CC79A7', lineStyle: 'dotted' },
      neutral: { color: '#56B4E9', lineStyle: 'solid' },
    },
    territoryColors: [
      '#0072B2',
      '#E69F00',
      '#009E73',
      '#CC79A7',
      '#D55E00',
      '#56B4E9',
      '#332288',
      '#882255',
    ],
  },
  {
    id: 'minimal',
    name: 'Minimal Ink',
    tagline: 'Quiet monochrome with one crisp accent',
    accent: '#334155',
    preview: ['#334155', '#52525B', '#64748B', '#475569', '#0F766E'],
    kindByCategory: {
      person: '#334155',
      place: '#0F766E',
      group: '#475569',
      item: '#57534E',
      event: '#7F1D1D',
      abstract: '#52525B',
    },
    kindExtras: ['#64748B', '#44403C', '#3F3F46', '#1E293B', '#0E7490'],
    relationBySemantic: {
      bond: { color: '#0F766E', lineStyle: 'solid' },
      conflict: { color: '#991B1B', lineStyle: 'dashed' },
      hierarchy: { color: '#334155', lineStyle: 'solid' },
      mystery: { color: '#52525B', lineStyle: 'dotted' },
      neutral: { color: '#64748B', lineStyle: 'solid' },
    },
    territoryColors: [
      '#475569',
      '#0F766E',
      '#57534E',
      '#334155',
      '#78716C',
      '#1E3A5F',
      '#64748B',
      '#3F6212',
    ],
  },
];

export const CURATED_SWATCH_ROWS: { label: string; colors: string[] }[] = [
  {
    label: 'Editorial',
    colors: [
      '#3730A3',
      '#1D4ED8',
      '#0E7490',
      '#0F766E',
      '#15803D',
      '#B45309',
      '#C2410C',
      '#BE123C',
      '#7C3AED',
      '#334155',
    ],
  },
  {
    label: 'Muted & Classic',
    colors: [
      '#4F46E5',
      '#0369A1',
      '#115E59',
      '#3F6212',
      '#A16207',
      '#9A3412',
      '#881337',
      '#6B21A8',
      '#57534E',
      '#64748B',
    ],
  },
];

export function getStoryPaletteById(id?: string | null): StoryPaletteDefinition {
  return STORY_PALETTES.find((p) => p.id === id) ?? STORY_PALETTES[0];
}

// ============================================================
// Color Math & Automatic Dark / Vibrancy Adaptation
// ============================================================

export function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hh < 1) [r1, g1, b1] = [c, x, 0];
  else if (hh < 2) [r1, g1, b1] = [x, c, 0];
  else if (hh < 3) [r1, g1, b1] = [0, c, x];
  else if (hh < 4) [r1, g1, b1] = [0, x, c];
  else if (hh < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  const m = ln - c / 2;
  return {
    r: (r1 + m) * 255,
    g: (g1 + m) * 255,
    b: (b1 + m) * 255,
  };
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(rgb.r) + 0.7152 * toLin(rgb.g) + 0.0722 * toLin(rgb.b);
}

/**
 * Automatically adapts a raw hex color for the current theme and vibrancy mode:
 * - In Dark / AMOLED mode (when autoDarkContrast is enabled), lifts deep colors
 *   so text, lines, and icons remain crisp and readable on dark surfaces.
 * - Adjusts saturation smoothly for 'soft' (calm editorial) vs 'vivid' modes.
 */
export function adaptColorForTheme(
  hex: string,
  theme: ThemeMode = 'light',
  vibrancy: ColorVibrancy = 'balanced',
  autoDarkContrast = true,
): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  let { h, s, l } = hsl;

  // Vibrancy tuning
  if (vibrancy === 'soft') {
    s = s * 0.72;
  } else if (vibrancy === 'vivid') {
    s = Math.min(94, s * 1.18 + 4);
  }

  // Dark / AMOLED optical lift so dark inks like #3730A3 or #334155 pop cleanly
  const isDark = theme === 'dark' || theme === 'amoled';
  if (isDark && autoDarkContrast) {
    if (l < 62) {
      l = Math.min(76, 58 + (l / 62) * 16);
    }
    if (s > 18) {
      s = Math.min(92, Math.max(s, 48));
    }
  } else if (theme === 'sepia') {
    // Slightly deepen overly bright colors on warm sepia paper
    if (l > 52) {
      l = Math.max(36, l - 10);
    }
  }

  const out = hslToRgb(h, s, l);
  return rgbToHex(out.r, out.g, out.b);
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(79, 70, 229, ${alpha})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Computes consistent inline badge style (background, border, text color) honoring
 * BadgeStyle ('tint' | 'outline' | 'solid') + ThemeMode + ColorVibrancy.
 */
export function getBadgeSurfaceStyle(
  rawColor: string,
  opts?: {
    theme?: ThemeMode;
    vibrancy?: ColorVibrancy;
    badgeStyle?: BadgeStyle;
    autoDarkContrast?: boolean;
  },
): { backgroundColor: string; borderColor: string; color: string } {
  const theme = opts?.theme ?? 'light';
  const vibrancy = opts?.vibrancy ?? 'balanced';
  const badgeStyle = opts?.badgeStyle ?? 'tint';
  const autoDark = opts?.autoDarkContrast !== false;
  const adapted = adaptColorForTheme(rawColor, theme, vibrancy, autoDark);
  const isDark = theme === 'dark' || theme === 'amoled';

  if (badgeStyle === 'solid') {
    const lum = relativeLuminance(adapted);
    return {
      backgroundColor: adapted,
      borderColor: adapted,
      color: lum > 0.42 ? '#111827' : '#FFFFFF',
    };
  }
  if (badgeStyle === 'outline') {
    return {
      backgroundColor: 'transparent',
      borderColor: hexToRgba(adapted, isDark ? 0.55 : 0.45),
      color: adapted,
    };
  }
  // 'tint' (default refined editorial)
  const bgAlpha = vibrancy === 'soft' ? (isDark ? 0.14 : 0.08) : vibrancy === 'vivid' ? (isDark ? 0.24 : 0.16) : isDark ? 0.18 : 0.11;
  return {
    backgroundColor: hexToRgba(adapted, bgAlpha),
    borderColor: hexToRgba(adapted, isDark ? 0.34 : 0.24),
    color: adapted,
  };
}

// ============================================================
// Semantic Relation Classification & Story Palette Application
// ============================================================

const BOND_PATTERNS =
  /\b(all(?:y|ies|ied)|friend\w*|family|sibling\w*|brother\w*|sister\w*|parent\w*|mother|father|child\w*|son|daughter|spouse|married|lover\w*|romanc\w*|loves?|mentor\w*|teacher\w*|student\w*|apprentice\w*|protect\w*|trust\w*|partner\w*|companion\w*|comrade\w*|sworn)\b/i;
const CONFLICT_PATTERNS =
  /\b(enem(?:y|ies)|rival\w*|hates?|oppos\w*|betray\w*|kill\w*|murder\w*|fought|fight\w*|war\w*|hostil\w*|nemes(?:is|es)|hunt\w*|feud\w*|curs\w*|corrupt\w*|antagonist\w*|against)\b/i;
const HIERARCHY_PATTERNS =
  /\b(member\w*|belong\w*|lead\w*|ruler\w*|rules?|serv\w*|locat\w*|lives?|in|at|own\w*|carr(?:y|ies)|wield\w*|control\w*|vassal\w*|part of|inside|capital|faction\w*|guild\w*|church\w*|order\w*|organization\w*|born in|work\w*|employ\w*|subordinat\w*|command\w*)\b/i;
const MYSTERY_PATTERNS =
  /\b(secret\w*|suspect\w*|myster\w*|theor\w*|investigat\w*|hidden|disguis\w*|alias\w*|impersonat\w*|knows about|rumor\w*|prophec\w*|vision\w*|occult|ritual\w*|pathway\w*|sequence\w*|sealed)\b/i;

export function classifyRelationSemantic(
  rel: Pick<RelationType, 'name' | 'phrases'>,
): RelationSemanticGroup {
  const text = [rel.name, ...(rel.phrases ?? [])].join(' ').toLowerCase();
  if (CONFLICT_PATTERNS.test(text)) return 'conflict';
  if (BOND_PATTERNS.test(text)) return 'bond';
  if (MYSTERY_PATTERNS.test(text)) return 'mystery';
  if (HIERARCHY_PATTERNS.test(text)) return 'hierarchy';
  return 'neutral';
}

export interface ApplyPaletteOptions {
  applyKinds?: boolean;
  applyRelations?: boolean;
  applyRelationLineStyles?: boolean;
}

export function buildPaletteAssignmentsForStory(
  paletteId: string,
  kinds: Kind[],
  relationTypes: RelationType[],
  options: ApplyPaletteOptions = {},
): {
  palette: StoryPaletteDefinition;
  kinds: Kind[];
  relationTypes: RelationType[];
} {
  const palette = getStoryPaletteById(paletteId);
  const applyKinds = options.applyKinds !== false;
  const applyRelations = options.applyRelations !== false;
  const applyRelationLineStyles = options.applyRelationLineStyles !== false;

  const usedCategoryCount: Record<string, number> = {};
  let extraIdx = 0;

  const nextKinds = kinds.map((k) => {
    if (!applyKinds) return k;
    const cat = inferKindSemanticCategory(k);
    const seen = usedCategoryCount[cat] ?? 0;
    usedCategoryCount[cat] = seen + 1;
    const color =
      seen === 0
        ? palette.kindByCategory[cat] ?? palette.kindExtras[extraIdx++ % palette.kindExtras.length]
        : palette.kindExtras[extraIdx++ % palette.kindExtras.length];
    return { ...k, color };
  });

  const semanticCount: Record<RelationSemanticGroup, number> = {
    bond: 0,
    conflict: 0,
    hierarchy: 0,
    mystery: 0,
    neutral: 0,
  };

  const nextRelations = relationTypes.map((r) => {
    if (!applyRelations || r.archived) return r;
    const group = classifyRelationSemantic(r);
    const spec = palette.relationBySemantic[group];
    const nth = semanticCount[group];
    semanticCount[group] = nth + 1;

    // Slightly rotate hue for 2nd/3rd relations in the same semantic family so lines stay distinct
    let color = spec.color;
    if (nth > 0) {
      const rgb = parseHexRgb(spec.color);
      if (rgb) {
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        const shift = nth % 2 === 1 ? 14 : -14;
        const shifted = hslToRgb(hsl.h + shift * Math.ceil(nth / 2), hsl.s, hsl.l);
        color = rgbToHex(shifted.r, shifted.g, shifted.b);
      }
    }

    return {
      ...r,
      color,
      lineStyle: applyRelationLineStyles ? spec.lineStyle : r.lineStyle,
    };
  });

  return {
    palette,
    kinds: nextKinds,
    relationTypes: nextRelations,
  };
}

/**
 * Collects unique colors currently used across a story's active Kinds, Relations, and Map Pins
 * so the Smart Color Picker always surfaces "In This Story" swatches first.
 */
export function collectStoryUsedColors(
  kinds: Kind[],
  relationTypes: RelationType[],
  maps: StoryMap[] = [],
  maxCount = 12,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (c?: string) => {
    if (!c) return;
    const norm = c.trim().toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(norm) || seen.has(norm)) return;
    seen.add(norm);
    out.push(norm);
  };

  for (const k of kinds) {
    add(k.color);
  }
  for (const r of relationTypes) {
    if (!r.archived) add(r.color);
  }
  for (const m of maps) {
    if (m.deletedAt !== null) continue;
    for (const p of m.pins) add(p.colorOverride);
  }
  return out.slice(0, maxCount);
}

// ============================================================
// Cartographic Map Coloring: Smart Neighbor Coloring & Faction Lens
// ============================================================

/**
 * Graph-colors all drawn territories on a map using the palette's territory colors
 * so touching/bordering regions never share the same color.
 * Respects pins with `colorLocked === true` when `respectLocked` is true.
 */
export function autoColorTerritories(
  pins: StoryMapPin[],
  paletteColors: string[],
  respectLocked = true,
): StoryMapPin[] {
  const colors = paletteColors.length > 0 ? paletteColors : STORY_PALETTES[0].territoryColors;
  const terrIndices: number[] = [];
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    if (p.kind === 'territory' && Array.isArray(p.polygon) && p.polygon.length >= 3) {
      terrIndices.push(i);
    }
  }
  if (terrIndices.length === 0) return pins;

  // Build adjacency list between territories sharing a border
  const adj = new Map<number, Set<number>>();
  for (const idx of terrIndices) adj.set(idx, new Set());
  for (let a = 0; a < terrIndices.length; a++) {
    const idxA = terrIndices[a];
    const polyA = pins[idxA].polygon!;
    for (let b = a + 1; b < terrIndices.length; b++) {
      const idxB = terrIndices[b];
      const polyB = pins[idxB].polygon!;
      if (polygonsShareBorder(polyA, polyB, 2.2)) {
        adj.get(idxA)!.add(idxB);
        adj.get(idxB)!.add(idxA);
      }
    }
  }

  // Welsh-Powell ordering: highest-degree territories first for optimal minimal collisions
  const ordered = [...terrIndices].sort(
    (i, j) => (adj.get(j)?.size ?? 0) - (adj.get(i)?.size ?? 0),
  );

  const assigned = new Map<number, string>();
  if (respectLocked) {
    for (const idx of terrIndices) {
      const p = pins[idx];
      if (p.colorLocked && p.colorOverride) {
        assigned.set(idx, p.colorOverride.toUpperCase());
      }
    }
  }

  const colorUseCount = new Map<string, number>();
  for (const c of assigned.values()) {
    colorUseCount.set(c, (colorUseCount.get(c) ?? 0) + 1);
  }

  for (const idx of ordered) {
    if (assigned.has(idx)) continue;
    const neighborColors = new Set<string>();
    for (const nIdx of adj.get(idx) ?? []) {
      const nc = assigned.get(nIdx);
      if (nc) neighborColors.add(nc.toUpperCase());
    }

    // Pick least-used available color not used by any adjacent territory
    let chosen: string | null = null;
    let bestUse = Infinity;
    for (const c of colors) {
      const norm = c.toUpperCase();
      if (neighborColors.has(norm)) continue;
      const uses = colorUseCount.get(norm) ?? 0;
      if (uses < bestUse) {
        bestUse = uses;
        chosen = c;
      }
    }
    if (!chosen) {
      chosen = colors[idx % colors.length];
    }
    assigned.set(idx, chosen.toUpperCase());
    colorUseCount.set(chosen.toUpperCase(), (colorUseCount.get(chosen.toUpperCase()) ?? 0) + 1);
  }

  return pins.map((pin, idx) => {
    const c = assigned.get(idx);
    if (!c) return pin;
    if (respectLocked && pin.colorLocked && pin.colorOverride) return pin;
    return { ...pin, colorOverride: c };
  });
}

function hashStringDeterministic(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Resolves a controlling Group / Faction color for a pinned location/territory
 * using active chapter links (so "Color Territories By: Faction" creates an instant
 * time-scrubbable political map!).
 */
export function resolveTerritoryFactionInfo(
  entryId: string,
  activeLinks: ActiveLinkView[],
  entriesById: Map<string, Entry>,
  kindsById: Map<string, Kind>,
  story: Pick<Story, 'roleMap'>,
  paletteColors: string[],
): { factionId: string; factionName: string; color: string } | null {
  const colors = paletteColors.length > 0 ? paletteColors : STORY_PALETTES[0].territoryColors;
  const candidates: Array<{ faction: Entry; priority: number }> = [];

  for (const link of activeLinks) {
    let otherId: string | null = null;
    if (link.fromId === entryId) otherId = link.toId;
    else if (link.toId === entryId) otherId = link.fromId;
    if (!otherId) continue;

    const other = entriesById.get(otherId);
    if (!other || other.deletedAt !== null) continue;
    const otherKind = kindsById.get(other.kindId);
    if (!otherKind) continue;

    if (otherKind.isGroup) {
      const isMembershipRel = story.roleMap?.membership === link.relationTypeId;
      candidates.push({ faction: other, priority: isMembershipRel ? 2 : 1 });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.priority - a.priority || a.faction.name.localeCompare(b.faction.name));
  const best = candidates[0].faction;
  const color = colors[hashStringDeterministic(best.id) % colors.length];
  return {
    factionId: best.id,
    factionName: best.name,
    color,
  };
}

/**
 * Returns CSS filter string for the Map Backdrop treatment so busy map artwork
 * never drowns out pins, territories, or dark-mode eyes.
 */
export function getMapBackdropFilter(backdrop: MapBackdropStyle | undefined, theme: ThemeMode): string {
  switch (backdrop) {
    case 'muted':
      return theme === 'dark' || theme === 'amoled'
        ? 'saturate(0.45) brightness(0.76) contrast(0.94)'
        : 'saturate(0.42) brightness(1.04) contrast(0.92)';
    case 'parchment':
      return 'sepia(0.38) saturate(0.85) contrast(0.96) brightness(0.98)';
    case 'night':
      return 'brightness(0.58) contrast(1.12) saturate(0.62)';
    default:
      return 'none';
  }
}

/**
 * Returns effective territory rendering parameters for a Cartographic Style preset.
 */
export function getCartographicTerritoryMetrics(
  style: TerritoryCartoStyle | undefined,
  baseFillOpacity: number,
  baseBorderWidth: number,
): {
  fillOpacity: number;
  borderWidth: number;
  forceDash: string | undefined;
  haloOpacity: number;
  labelVariant: 'default' | 'parchment' | 'contrast';
} {
  const safeBase = Math.max(0, Math.min(1, Number.isFinite(baseFillOpacity) ? baseFillOpacity : 0.22));
  const safeBorder = Math.max(0.5, Math.min(10, Number.isFinite(baseBorderWidth) ? baseBorderWidth : 2.5));

  switch (style) {
    case 'parchment':
      return {
        fillOpacity: safeBase === 0 ? 0 : Number((safeBase * 0.78).toFixed(3)),
        borderWidth: Math.max(1.5, safeBorder * 0.85),
        forceDash: '6 3',
        haloOpacity: 0.45,
        labelVariant: 'parchment',
      };
    case 'outline':
      return {
        fillOpacity: safeBase === 0 ? 0 : Number((safeBase * 0.28).toFixed(3)),
        borderWidth: Math.max(2.2, safeBorder * 1.15),
        forceDash: undefined,
        haloOpacity: 0.35,
        labelVariant: 'default',
      };
    case 'contrast':
      return {
        fillOpacity: safeBase === 0 ? 0 : Math.min(1, Number((safeBase + 0.12).toFixed(3))),
        borderWidth: Math.min(10, safeBorder + 1.2),
        forceDash: undefined,
        haloOpacity: 0.7,
        labelVariant: 'contrast',
      };
    default:
      return {
        fillOpacity: safeBase,
        borderWidth: safeBorder,
        forceDash: undefined,
        haloOpacity: 0.2,
        labelVariant: 'default',
      };
  }
}
