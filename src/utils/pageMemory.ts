import type { AppRoute, UnitNumber } from '../types/chronicle';
import type { ViewportCamera } from './viewportZoom';
import type { AtlasLayerMode } from './atlasLayerCycle';

export interface TimelinePageMemory {
  viewMode: 'swimlanes' | 'feed' | 'matrix' | 'diff';
  orderMode: 'reading' | 'chronological';
  sortDirection: 'asc' | 'desc';
  rangePreset: 'all' | 'last1' | 'last5' | 'last10' | 'last25';
  pinnedOnly: boolean;
  matrixSort: 'active' | 'recent' | 'absent' | 'name';
  showChanges: boolean;
  mobileSwimlaneLayout: 'cards' | 'chart';
  zoom: number;
  laneKindId: string;
  selectedArcId: string;
  searchQuery: string;
  pinnedEntryIds: string[];
  laneLimit: number;
  collapsedArcIds: string[];
}

export interface AtlasPageMemory {
  activeMapId: string;
  camera: ViewportCamera;
  trackedEntryIds: string[];
  journeyOnlyMode: boolean;
  pinSearch: string;
  selectedPinId: string | null;
  kindFilterId: string;
  pinTypeFilter: AtlasLayerMode;
  occupiedOnly: boolean;
  hideTheories: boolean;
  mapReturnStack: Array<{ mapId: string; mapName: string }>;
}

export interface LibraryPageMemory {
  selectedKindId: string | null;
  filterText: string;
  visibleLimit: number;
}

export interface MindmapCameraMemory {
  camera: ViewportCamera;
  selectedNodeId: string | null;
}

export interface LastStoryRouteMemory {
  route: AppRoute;
  openEntryId: string | null;
  openChapterNum: UnitNumber;
}

export interface InboxPageMemory {
  section: 'proposals' | 'notes' | 'theories';
  originFilter: string;
  noteFilter: 'inbox' | 'all';
}

export interface LogsPageMemory {
  query: string;
  opType: string;
  kindId: string;
  entryId: string;
  chapterFilter: string;
  showDeleted: boolean;
  sort: string;
}

export interface StoryPageMemory {
  lastRoute?: LastStoryRouteMemory;
  timeline?: Partial<TimelinePageMemory>;
  atlas?: Partial<AtlasPageMemory>;
  library?: Partial<LibraryPageMemory>;
  inbox?: Partial<InboxPageMemory>;
  logs?: Partial<LogsPageMemory>;
  mindmapCamera?: MindmapCameraMemory;
  consoleTab?: string;
  settingsTab?: string;
  entryHistorySortDirection?: 'asc' | 'desc';
  scrollByRoute?: Record<string, number>;
}

const STORAGE_PREFIX = 'chronicle.pageMemory.v1.';

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return null;
}

export function loadStoryPageMemory(storyId: string, storageOverride?: Pick<Storage, 'getItem'>): StoryPageMemory {
  if (!storyId) return {};
  const store = storageOverride ?? getStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(`${STORAGE_PREFIX}${storyId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as StoryPageMemory;
    }
  } catch {
    // Corrupted JSON falls back cleanly
  }
  return {};
}

export function saveStoryPageMemoryPatch(
  storyId: string,
  patch: Partial<StoryPageMemory>,
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): StoryPageMemory {
  if (!storyId) return {};
  const store = storageOverride ?? getStorage();
  const prev = loadStoryPageMemory(storyId, store ?? undefined);
  const next: StoryPageMemory = {
    ...prev,
    ...patch,
    timeline: patch.timeline ? { ...(prev.timeline ?? {}), ...patch.timeline } : prev.timeline,
    atlas: patch.atlas ? { ...(prev.atlas ?? {}), ...patch.atlas } : prev.atlas,
    library: patch.library ? { ...(prev.library ?? {}), ...patch.library } : prev.library,
    inbox: patch.inbox ? { ...(prev.inbox ?? {}), ...patch.inbox } : prev.inbox,
    logs: patch.logs ? { ...(prev.logs ?? {}), ...patch.logs } : prev.logs,
    scrollByRoute: patch.scrollByRoute
      ? { ...(prev.scrollByRoute ?? {}), ...patch.scrollByRoute }
      : prev.scrollByRoute,
  };
  if (store) {
    try {
      store.setItem(`${STORAGE_PREFIX}${storyId}`, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function makeRouteScrollKey(
  route: AppRoute,
  openEntryId?: string | null,
  openChapterNum?: UnitNumber,
): string {
  if (route === 'entry' && openEntryId) return `entry:${openEntryId}`;
  if (route === 'chapter' && openChapterNum !== undefined) return `chapter:${openChapterNum}`;
  return route;
}

export function saveRouteScrollY(
  storyId: string,
  route: AppRoute,
  scrollY: number,
  openEntryId?: string | null,
  openChapterNum?: UnitNumber,
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): void {
  const key = makeRouteScrollKey(route, openEntryId, openChapterNum);
  const safeY = Math.max(0, Math.round(scrollY));
  saveStoryPageMemoryPatch(storyId, { scrollByRoute: { [key]: safeY } }, storageOverride);
}

export function loadRouteScrollY(
  storyId: string,
  route: AppRoute,
  openEntryId?: string | null,
  openChapterNum?: UnitNumber,
  storageOverride?: Pick<Storage, 'getItem'>,
): number {
  const mem = loadStoryPageMemory(storyId, storageOverride);
  const key = makeRouteScrollKey(route, openEntryId, openChapterNum);
  return mem.scrollByRoute?.[key] ?? 0;
}
