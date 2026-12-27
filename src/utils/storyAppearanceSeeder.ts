/**
 * Curated per-story visual identities for Chronicle's built-in stories.
 *
 * Applies distinct Story Palettes, per-story accent colors (with `useStoryAccent: true`),
 * harmonized Kind colors, semantic Relation line styles (solid/dashed/dotted),
 * and cartographic map styling (backdrops, territory styles, hatch/dot fill patterns)
 * safely and idempotently — never overwriting stories a user has already styled.
 */
import type {
  AtlasSettings,
  ChronicleDatabase,
  Story,
  StoryAppearanceConfig,
  TerritoryFillPattern,
} from '../types/chronicle';
import { normalizeName } from '../engine/normalize';
import { buildPaletteAssignmentsForStory } from './appearancePalettes';

export interface BuiltinTerritoryStyleOverride {
  colorOverride?: string;
  fillPattern?: TerritoryFillPattern;
  fillOpacity?: number;
}

export interface BuiltinStoryAppearanceProfile {
  key: string;
  matchTemplateOrigins: string[];
  matchNamePrefixes: string[];
  appearance: StoryAppearanceConfig;
  atlasDefaults: Partial<AtlasSettings>;
  /** Optional per-territory style tweaks keyed by normalized entry name */
  territoryStylesByEntryName?: Record<string, BuiltinTerritoryStyleOverride>;
}

export const BUILTIN_STORY_APPEARANCE_PROFILES: BuiltinStoryAppearanceProfile[] = [
  {
    key: 'lotm_vol1',
    matchTemplateOrigins: ['Relational Power System (Pathways & Sequences)'],
    matchNamePrefixes: ['lord of the mysteries — vol. 1', 'lord of the mysteries - vol. 1'],
    appearance: {
      paletteId: 'victorian',
      accentColor: '#881337',
      useStoryAccent: true,
    },
    atlasDefaults: {
      mapBackdrop: 'parchment',
      territoryStyle: 'parchment',
      territoryColorMode: 'custom',
    },
  },
  {
    key: 'lotm_book1_complete',
    matchTemplateOrigins: ['Lord of the Mysteries — Book 1 (Complete)'],
    matchNamePrefixes: ['lord of the mysteries — book 1', 'lord of the mysteries - book 1'],
    appearance: {
      paletteId: 'jewel',
      accentColor: '#6D28D9',
      useStoryAccent: true,
    },
    atlasDefaults: {
      mapBackdrop: 'muted',
      territoryStyle: 'classic',
      territoryColorMode: 'custom',
    },
    territoryStylesByEntryName: {
      'loen kingdom': { colorOverride: '#1D4ED8', fillPattern: 'solid' },
      'intis republic': { colorOverride: '#EA580C', fillPattern: 'solid' },
      'feysac empire': { colorOverride: '#E11D48', fillPattern: 'solid' },
      'feynapotter kingdom': { colorOverride: '#059669', fillPattern: 'solid' },
      'southern continent': { colorOverride: '#D97706', fillPattern: 'dots', fillOpacity: 0.24 },
      'forsaken land of the gods': { colorOverride: '#6D28D9', fillPattern: 'hatch', fillOpacity: 0.28 },
      'empress borough': { colorOverride: '#1D4ED8', fillPattern: 'solid' },
      'hillston borough': { colorOverride: '#6D28D9', fillPattern: 'solid' },
      'west borough': { colorOverride: '#0284C7', fillPattern: 'solid' },
      'cherwood borough': { colorOverride: '#059669', fillPattern: 'solid' },
      'east borough': { colorOverride: '#E11D48', fillPattern: 'hatch', fillOpacity: 0.26 },
      'backlund bridge area': { colorOverride: '#D97706', fillPattern: 'solid' },
      'st. george borough': { colorOverride: '#0D9488', fillPattern: 'dots', fillOpacity: 0.22 },
    },
  },
  {
    key: 'magus_of_the_library',
    matchTemplateOrigins: ['Magus of the Library (Atlatonan Chronicle)'],
    matchNamePrefixes: ['magus of the library'],
    appearance: {
      paletteId: 'botanical',
      accentColor: '#166534',
      useStoryAccent: true,
    },
    atlasDefaults: {
      mapBackdrop: 'parchment',
      territoryStyle: 'parchment',
      territoryColorMode: 'custom',
    },
    territoryStylesByEntryName: {
      'hyron autonomous region': { colorOverride: '#166534', fillPattern: 'solid' },
      'creyak autonomous region': { colorOverride: '#0E7490', fillPattern: 'solid' },
      'rakta autonomous region': { colorOverride: '#9D174D', fillPattern: 'solid' },
      'hydiah autonomous region': { colorOverride: '#CA8A04', fillPattern: 'solid' },
      'cauicha autonomous region': { colorOverride: '#C2410C', fillPattern: 'solid' },
      'central library precinct': { colorOverride: '#166534', fillPattern: 'dots', fillOpacity: 0.22 },
    },
  },
  {
    key: 'ashen_coast',
    matchTemplateOrigins: ['Tabletop Campaign'],
    matchNamePrefixes: ['ashen coast'],
    appearance: {
      paletteId: 'archival',
      accentColor: '#0F766E',
      useStoryAccent: true,
    },
    atlasDefaults: {
      mapBackdrop: 'original',
      territoryStyle: 'contrast',
      territoryColorMode: 'custom',
    },
  },
  {
    key: 'golden_kamuy',
    matchTemplateOrigins: ['Golden Kamuy (Hokkaido Gold Hunt)'],
    matchNamePrefixes: ['golden kamuy'],
    appearance: {
      paletteId: 'archival',
      accentColor: '#B45309',
      useStoryAccent: true,
    },
    atlasDefaults: {
      mapBackdrop: 'parchment',
      territoryStyle: 'parchment',
      territoryColorMode: 'custom',
      territoryFillOpacity: 0.24,
      showOccupantPortraitsOnMap: true,
    },
    territoryStylesByEntryName: {
      hokkaido: { colorOverride: '#B45309', fillPattern: 'solid', fillOpacity: 0.2 },
      karafuto: { colorOverride: '#0284C7', fillPattern: 'hatch', fillOpacity: 0.26 },
      'abashiri prison': { colorOverride: '#7F1D1D', fillPattern: 'dots', fillOpacity: 0.24 },
      'goryokaku star fort': { colorOverride: '#D97706', fillPattern: 'solid', fillOpacity: 0.26 },
    },
  },
];

export function matchBuiltinAppearanceProfile(
  story: Pick<Story, 'name' | 'templateOrigin'>,
): BuiltinStoryAppearanceProfile | null {
  const origin = (story.templateOrigin ?? '').trim().toLowerCase();
  const name = story.name.trim().toLowerCase();
  for (const profile of BUILTIN_STORY_APPEARANCE_PROFILES) {
    if (origin && profile.matchTemplateOrigins.some((m) => m.toLowerCase() === origin)) {
      return profile;
    }
    if (profile.matchNamePrefixes.some((p) => name.startsWith(p))) {
      return profile;
    }
  }
  return null;
}

/**
 * Safely applies curated per-story palettes, semantic relation line styles,
 * accents, and cartographic map treatments to built-in stories that do not
 * yet have an explicit `story.appearance` configured.
 *
 * Returns the exact same `db` reference if all built-in stories are already
 * configured, making it zero-cost and completely idempotent on app reload.
 */
export function applySeedStoryAppearances(db: ChronicleDatabase): ChronicleDatabase {
  const pendingByStoryId = new Map<string, BuiltinStoryAppearanceProfile>();

  for (const story of db.stories) {
    if (story.deletedAt !== null) continue;
    if (story.appearance) continue;
    const profile = matchBuiltinAppearanceProfile(story);
    if (profile) {
      pendingByStoryId.set(story.id, profile);
    }
  }

  if (pendingByStoryId.size === 0) {
    return db;
  }

  const kindColorUpdates = new Map<string, string>();
  const relUpdates = new Map<string, { color: string; lineStyle: 'solid' | 'dashed' | 'dotted' }>();

  for (const [storyId, profile] of pendingByStoryId.entries()) {
    const storyKinds = db.kinds.filter((k) => k.storyId === storyId);
    const storyRels = db.relationTypes.filter((r) => r.storyId === storyId && !r.archived);
    const assignments = buildPaletteAssignmentsForStory(
      profile.appearance.paletteId ?? 'archival',
      storyKinds,
      storyRels,
      {
        applyKinds: true,
        applyRelations: true,
        applyRelationLineStyles: true,
      },
    );
    for (const k of assignments.kinds) {
      kindColorUpdates.set(k.id, k.color);
    }
    for (const r of assignments.relationTypes) {
      relUpdates.set(r.id, { color: r.color, lineStyle: r.lineStyle });
    }
  }

  const entryNameById = new Map<string, string>();
  for (const entry of db.entries) {
    if (pendingByStoryId.has(entry.storyId)) {
      entryNameById.set(entry.id, normalizeName(entry.name));
    }
  }

  const nextStories = db.stories.map((story) => {
    const profile = pendingByStoryId.get(story.id);
    if (!profile) return story;
    const nextAtlasSettings: AtlasSettings = {
      ...profile.atlasDefaults,
      ...(story.atlasSettings ?? {}),
    };
    return {
      ...story,
      color: profile.appearance.accentColor ?? story.color,
      appearance: { ...profile.appearance },
      atlasSettings: nextAtlasSettings,
    };
  });

  const nextKinds = db.kinds.map((kind) => {
    const nextColor = kindColorUpdates.get(kind.id);
    if (!nextColor || nextColor === kind.color) return kind;
    return { ...kind, color: nextColor };
  });

  const nextRels = db.relationTypes.map((rel) => {
    const patch = relUpdates.get(rel.id);
    if (!patch) return rel;
    return {
      ...rel,
      color: patch.color,
      lineStyle: patch.lineStyle,
    };
  });

  const nextStoryMaps = (db.storyMaps ?? []).map((map) => {
    const profile = pendingByStoryId.get(map.storyId);
    if (!profile?.territoryStylesByEntryName) return map;
    let changed = false;
    const nextPins = map.pins.map((pin) => {
      if (pin.kind !== 'territory' || pin.colorLocked) return pin;
      const eName = entryNameById.get(pin.entryId);
      if (!eName) return pin;
      const override = profile.territoryStylesByEntryName?.[eName];
      if (!override) return pin;
      changed = true;
      return {
        ...pin,
        colorOverride: override.colorOverride ?? pin.colorOverride,
        fillPattern: pin.fillPattern ?? override.fillPattern,
        fillOpacity: override.fillOpacity ?? pin.fillOpacity,
      };
    });
    return changed ? { ...map, pins: nextPins } : map;
  });

  return {
    ...db,
    stories: nextStories,
    kinds: nextKinds,
    relationTypes: nextRels,
    storyMaps: db.storyMaps ? nextStoryMaps : db.storyMaps,
  };
}
