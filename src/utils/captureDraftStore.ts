/**
 * Pure persistence helpers for auto-saving Capture Batch drafts and Tap Staging items
 * per story in localStorage so switching tabs, closing drawers, or refreshing never
 * loses unfinished capture work.
 */
import type { BatchEntryDraft, BatchLinkDraft } from '../engine/workspaceHelpers';
import { STORAGE_KEYS } from './storageKeys';

export interface PersistedStagedItem {
  id: string;
  formula: string;
  summary: string;
  certainty: 'confirmed' | 'suspected';
}

export interface PersistedBatchDraftState {
  version: 1;
  savedAt: number;
  chapter?: number;
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  eventTitle: string;
  locationRef: string;
  sharedRelId: string;
  sharedTargetRef: string;
  sharedRole: string;
  sharedLinkNote: string;
  sharedLinkMode: 'link' | 'unlink';
  sharedNote: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hasMeaningfulBatchDraft(state: {
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  eventTitle?: string;
  locationRef?: string;
  sharedTargetRef?: string;
  sharedNote?: string;
}): boolean {
  if ((state.eventTitle ?? '').trim()) return true;
  if ((state.locationRef ?? '').trim()) return true;
  if ((state.sharedTargetRef ?? '').trim()) return true;
  if ((state.sharedNote ?? '').trim()) return true;
  if (state.links.some((l) => l.fromRef && l.toRef && l.relationTypeId)) return true;

  for (const d of state.drafts) {
    if (d.name.trim()) return true;
    if (d.description.trim()) return true;
    if (d.aliases.some((a) => a.trim())) return true;
    if (Object.values(d.fields ?? {}).some((v) => String(v ?? '').trim())) return true;
    if ((d.quotes ?? []).some((q) => q.trim())) return true;
    if ((d.notes ?? []).some((n) => n.trim())) return true;
    if ((d.unlinks ?? []).length > 0) return true;
    if ((d.renameTo ?? '').trim()) return true;
    if (d.isExisting) return true;
  }
  return false;
}

export function saveBatchDraft(
  storyId: string,
  state: Omit<PersistedBatchDraftState, 'version' | 'savedAt'>,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage || !storyId) return false;
  const key = STORAGE_KEYS.captureBatchDraft(storyId);
  if (!hasMeaningfulBatchDraft(state)) {
    try {
      storage.removeItem(key);
    } catch {
      // ignore storage quota / privacy errors
    }
    return false;
  }
  const payload: PersistedBatchDraftState = {
    version: 1,
    savedAt: Date.now(),
    ...state,
  };
  try {
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadBatchDraft(
  storyId: string,
  storage: StorageLike | null = getDefaultStorage(),
): PersistedBatchDraftState | null {
  if (!storage || !storyId) return null;
  try {
    const raw = storage.getItem(STORAGE_KEYS.captureBatchDraft(storyId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedBatchDraftState> | null;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.drafts)) return null;
    const sanitized: PersistedBatchDraftState = {
      version: 1,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      chapter: typeof parsed.chapter === 'number' ? parsed.chapter : undefined,
      drafts: parsed.drafts.filter(
        (d): d is BatchEntryDraft =>
          Boolean(d) && typeof d.tempId === 'string' && typeof d.kindId === 'string',
      ),
      links: Array.isArray(parsed.links)
        ? parsed.links.filter(
            (l): l is BatchLinkDraft => Boolean(l) && typeof l.id === 'string',
          )
        : [],
      eventTitle: typeof parsed.eventTitle === 'string' ? parsed.eventTitle : '',
      locationRef: typeof parsed.locationRef === 'string' ? parsed.locationRef : '',
      sharedRelId: typeof parsed.sharedRelId === 'string' ? parsed.sharedRelId : '',
      sharedTargetRef: typeof parsed.sharedTargetRef === 'string' ? parsed.sharedTargetRef : '',
      sharedRole: typeof parsed.sharedRole === 'string' ? parsed.sharedRole : '',
      sharedLinkNote: typeof parsed.sharedLinkNote === 'string' ? parsed.sharedLinkNote : '',
      sharedLinkMode: parsed.sharedLinkMode === 'unlink' ? 'unlink' : 'link',
      sharedNote: typeof parsed.sharedNote === 'string' ? parsed.sharedNote : '',
    };
    return hasMeaningfulBatchDraft(sanitized) ? sanitized : null;
  } catch {
    return null;
  }
}

export function clearBatchDraft(
  storyId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage || !storyId) return;
  try {
    storage.removeItem(STORAGE_KEYS.captureBatchDraft(storyId));
  } catch {
    // ignore
  }
}

export function saveTapStaged(
  storyId: string,
  items: PersistedStagedItem[],
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage || !storyId) return false;
  const key = STORAGE_KEYS.captureTapStaged(storyId);
  if (items.length === 0) {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
    return false;
  }
  try {
    storage.setItem(key, JSON.stringify({ version: 1, savedAt: Date.now(), items }));
    return true;
  } catch {
    return false;
  }
}

export function loadTapStaged(
  storyId: string,
  storage: StorageLike | null = getDefaultStorage(),
): PersistedStagedItem[] {
  if (!storage || !storyId) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.captureTapStaged(storyId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { version?: number; items?: unknown[] } | null;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.items)) return [];
    return parsed.items.filter(
      (item): item is PersistedStagedItem =>
        Boolean(item) &&
        typeof (item as PersistedStagedItem).id === 'string' &&
        typeof (item as PersistedStagedItem).formula === 'string' &&
        typeof (item as PersistedStagedItem).summary === 'string',
    );
  } catch {
    return [];
  }
}

export function clearTapStaged(
  storyId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage || !storyId) return;
  try {
    storage.removeItem(STORAGE_KEYS.captureTapStaged(storyId));
  } catch {
    // ignore
  }
}
