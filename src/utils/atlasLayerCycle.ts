export type AtlasLayerMode = 'all' | 'territory' | 'point' | 'none';

export const ATLAS_LAYER_CYCLE_ORDER: readonly AtlasLayerMode[] = [
  'all',
  'territory',
  'point',
  'none',
] as const;

export interface AtlasLayerModeMeta {
  mode: AtlasLayerMode;
  label: string;
  shortLabel: string;
  nextLabel: string;
  showTerritories: boolean;
  showLocations: boolean;
  showJourneys: boolean;
}

const META_BY_MODE: Record<AtlasLayerMode, AtlasLayerModeMeta> = {
  all: {
    mode: 'all',
    label: 'All',
    shortLabel: 'All',
    nextLabel: 'Territories only',
    showTerritories: true,
    showLocations: true,
    showJourneys: true,
  },
  territory: {
    mode: 'territory',
    label: 'Territories',
    shortLabel: 'Territories',
    nextLabel: 'Locations only',
    showTerritories: true,
    showLocations: false,
    showJourneys: true,
  },
  point: {
    mode: 'point',
    label: 'Locations',
    shortLabel: 'Locations',
    nextLabel: 'Nothing (clean map)',
    showTerritories: false,
    showLocations: true,
    showJourneys: true,
  },
  none: {
    mode: 'none',
    label: 'None',
    shortLabel: 'None',
    nextLabel: 'All',
    showTerritories: false,
    showLocations: false,
    showJourneys: false,
  },
};

export function normalizeAtlasLayerMode(raw: unknown): AtlasLayerMode {
  if (raw === 'all' || raw === 'territory' || raw === 'point' || raw === 'none') {
    return raw;
  }
  return 'all';
}

export function getNextAtlasLayerMode(current: AtlasLayerMode): AtlasLayerMode {
  const idx = ATLAS_LAYER_CYCLE_ORDER.indexOf(current);
  if (idx < 0) return 'all';
  return ATLAS_LAYER_CYCLE_ORDER[(idx + 1) % ATLAS_LAYER_CYCLE_ORDER.length];
}

export function getAtlasLayerMeta(mode: AtlasLayerMode): AtlasLayerModeMeta {
  return META_BY_MODE[normalizeAtlasLayerMode(mode)];
}

export function isPinVisibleInLayerMode(
  isTerritory: boolean,
  mode: AtlasLayerMode,
): boolean {
  switch (mode) {
    case 'all':
      return true;
    case 'territory':
      return isTerritory;
    case 'point':
      return !isTerritory;
    case 'none':
      return false;
  }
}
