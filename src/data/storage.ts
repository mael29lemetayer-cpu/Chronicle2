/**
 * Local-first persistence using IndexedDB with per-story sharded storage (v2)
 * and automatic Safety Restore Points (up to 5 snapshots), with seamless
 * backward-compatible migration from legacy single-blob v1 records and
 * localStorage fallback.
 */
import type {
  ChronicleDatabase,
  DumpQualityMetric,
  Entry,
  Kind,
  LayoutPosition,
  LogOp,
  MediaItem,
  NoteItem,
  RelationType,
  Story,
  StoryMap,
} from '../types/chronicle';
import { migrateAndNormalizeDatabase } from '../utils/dbMigrationAndHealth';

export interface SaveDatabaseResult {
  ok: boolean;
  backend: 'indexeddb' | 'localStorage' | 'none';
  error?: string;
}

export interface BrowserStoragePersistenceInfo {
  supported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

type StorageErrorListener = (errorMessage: string) => void;
let storageErrorListener: StorageErrorListener | null = null;
let lastStorageError: string | null = null;

export function setStorageErrorListener(listener: StorageErrorListener | null): void {
  storageErrorListener = listener;
}

export function getLastStorageError(): string | null {
  return lastStorageError;
}

function reportStorageError(message: string): void {
  lastStorageError = message;
  try {
    storageErrorListener?.(message);
  } catch {
    // ignore listener error
  }
}

export function clearLastStorageError(): void {
  lastStorageError = null;
}

/**
 * Requests durable browser storage (`navigator.storage.persist()`) so mobile/desktop browsers
 * do not silently evict IndexedDB under disk pressure, and returns current quota usage.
 */
export async function requestPersistentBrowserStorage(): Promise<BrowserStoragePersistenceInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false, usageBytes: null, quotaBytes: null };
  }
  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // estimate unavailable
  }
  return { supported: true, persisted, usageBytes, quotaBytes };
}

const DB_NAME = 'chronicle_local_v4';
const DB_VERSION = 2;
const STATE_STORE = 'state';
const STORIES_STORE = 'stories';
const SNAPSHOTS_STORE = 'snapshots';

const LEGACY_RECORD_KEY = 'database';
const META_RECORD_KEY = 'meta_v2';
const LS_FALLBACK_KEY = 'chronicle_local_v4_fallback';
const LS_SNAPSHOTS_FALLBACK_KEY = 'chronicle_safety_snapshots_v1';

export const MAX_SAFETY_SNAPSHOTS = 5;

export interface StoredStorySlice {
  storyId: string;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  logs: LogOp[];
  notes: NoteItem[];
  media: MediaItem[];
  storyMaps: StoryMap[];
  layouts: LayoutPosition[];
  dumpMetrics: DumpQualityMetric[];
}

export interface StoredDatabaseMeta {
  schemaVersion: 2;
  version: number;
  savedAt: number;
  storyOrder: string[];
  activeStoryId: string;
  settings: ChronicleDatabase['settings'];
  userTemplates: ChronicleDatabase['userTemplates'];
  userKindPresets?: ChronicleDatabase['userKindPresets'];
  userRelationPresets?: ChronicleDatabase['userRelationPresets'];
  drafts: ChronicleDatabase['drafts'];
  recentFormulas: ChronicleDatabase['recentFormulas'];
  appMemory?: ChronicleDatabase['appMemory'];
}

export interface SafetySnapshotMeta {
  id: string;
  createdAt: number;
  reason: string;
  storyCount: number;
  entryCount: number;
  logCount: number;
}

export interface SafetySnapshotRecord extends SafetySnapshotMeta {
  db: ChronicleDatabase;
}

/**
 * Pure helper: splits a full ChronicleDatabase into compact workspace metadata
 * plus one independent slice per story for incremental IndexedDB persistence.
 */
export function splitDatabaseByStory(db: ChronicleDatabase): {
  meta: StoredDatabaseMeta;
  slices: Map<string, StoredStorySlice>;
} {
  const slices = new Map<string, StoredStorySlice>();
  const storyOrder: string[] = [];

  for (const story of db.stories) {
    storyOrder.push(story.id);
    slices.set(story.id, {
      storyId: story.id,
      story,
      kinds: [],
      relationTypes: [],
      entries: [],
      logs: [],
      notes: [],
      media: [],
      storyMaps: [],
      layouts: [],
      dumpMetrics: [],
    });
  }

  for (const k of db.kinds ?? []) slices.get(k.storyId)?.kinds.push(k);
  for (const r of db.relationTypes ?? []) slices.get(r.storyId)?.relationTypes.push(r);
  for (const e of db.entries ?? []) slices.get(e.storyId)?.entries.push(e);
  for (const l of db.logs ?? []) slices.get(l.storyId)?.logs.push(l);
  for (const n of db.notes ?? []) slices.get(n.storyId)?.notes.push(n);
  for (const m of db.media ?? []) slices.get(m.storyId)?.media.push(m);
  for (const mp of db.storyMaps ?? []) slices.get(mp.storyId)?.storyMaps.push(mp);
  for (const lp of db.layouts ?? []) slices.get(lp.storyId)?.layouts.push(lp);
  for (const dm of db.dumpMetrics ?? []) slices.get(dm.storyId)?.dumpMetrics.push(dm);

  const meta: StoredDatabaseMeta = {
    schemaVersion: 2,
    version: db.version,
    savedAt: Date.now(),
    storyOrder,
    activeStoryId: db.activeStoryId,
    settings: db.settings,
    userTemplates: db.userTemplates ?? [],
    userKindPresets: db.userKindPresets,
    userRelationPresets: db.userRelationPresets,
    drafts: db.drafts ?? {},
    recentFormulas: db.recentFormulas ?? {},
    appMemory: db.appMemory,
  };

  return { meta, slices };
}

/**
 * Pure helper: reassembles a ChronicleDatabase from compact workspace metadata
 * and per-story slices while preserving storyOrder.
 */
export function assembleDatabaseFromParts(
  meta: StoredDatabaseMeta,
  slices: StoredStorySlice[],
): ChronicleDatabase | null {
  if (!meta || typeof meta.version !== 'number' || meta.version < 1 || slices.length === 0) {
    return null;
  }

  const byId = new Map(slices.map((s) => [s.storyId, s]));
  const orderedSlices: StoredStorySlice[] = [];
  const seen = new Set<string>();

  for (const sid of meta.storyOrder ?? []) {
    const found = byId.get(sid);
    if (found) {
      orderedSlices.push(found);
      seen.add(sid);
    }
  }
  for (const s of slices) {
    if (!seen.has(s.storyId)) {
      orderedSlices.push(s);
    }
  }

  if (orderedSlices.length === 0) return null;

  const stories: Story[] = [];
  const kinds: Kind[] = [];
  const relationTypes: RelationType[] = [];
  const entries: Entry[] = [];
  const logs: LogOp[] = [];
  const notes: NoteItem[] = [];
  const media: MediaItem[] = [];
  const storyMaps: StoryMap[] = [];
  const layouts: LayoutPosition[] = [];
  const dumpMetrics: DumpQualityMetric[] = [];

  for (const slice of orderedSlices) {
    stories.push(slice.story);
    kinds.push(...(slice.kinds ?? []));
    relationTypes.push(...(slice.relationTypes ?? []));
    entries.push(...(slice.entries ?? []));
    logs.push(...(slice.logs ?? []));
    notes.push(...(slice.notes ?? []));
    media.push(...(slice.media ?? []));
    storyMaps.push(...(slice.storyMaps ?? []));
    layouts.push(...(slice.layouts ?? []));
    dumpMetrics.push(...(slice.dumpMetrics ?? []));
  }

  const assembled: ChronicleDatabase = {
    version: meta.version,
    activeStoryId: meta.activeStoryId,
    settings: meta.settings,
    stories,
    kinds,
    relationTypes,
    entries,
    logs,
    notes,
    media,
    storyMaps,
    layouts,
    dumpMetrics,
    userTemplates: meta.userTemplates ?? [],
    userKindPresets: meta.userKindPresets ?? [],
    userRelationPresets: meta.userRelationPresets ?? [],
    drafts: meta.drafts ?? {},
    recentFormulas: meta.recentFormulas ?? {},
    appMemory: meta.appMemory,
  };
  return migrateAndNormalizeDatabase(assembled).db;
}

/**
 * Computes a deterministic structural fingerprint for a story slice so
 * incremental saves only write stories whose data actually changed.
 */
export function computeStorySliceFingerprint(slice: StoredStorySlice): string {
  const storySig = JSON.stringify(slice.story);
  const kindsSig = JSON.stringify(slice.kinds);
  const relsSig = JSON.stringify(slice.relationTypes);
  const entriesSig = slice.entries
    .map(
      (e) =>
        `${e.id}:${e.kindId}:${e.name}:${e.pinned ? 1 : 0}:${e.minor ? 1 : 0}:${e.coverMediaId ?? ''}:${e.deletedAt ?? 0}:${e.roleHierarchy ? JSON.stringify(e.roleHierarchy) : ''}`,
    )
    .join(';');
  const logsSig = slice.logs
    .map(
      (l) =>
        `${l.id}:${l.chapter}:${l.op}:${l.editedAt ?? 0}:${l.deletedAt ?? 0}:${l.formulaText}`,
    )
    .join(';');
  const notesSig = slice.notes
    .map((n) => `${n.id}:${n.status}:${n.deletedAt ?? 0}:${n.chapter}:${n.text}`)
    .join(';');
  const mediaSig = slice.media
    .map(
      (m) =>
        `${m.id}:${m.deletedAt ?? 0}:${m.entryId}:${m.chapter}:${m.caption}:${m.blobKey ?? ''}:${m.focalX ?? ''}:${m.focalY ?? ''}:${m.dataUrl?.length ?? 0}`,
    )
    .join(';');
  const mapsSig = slice.storyMaps
    .map(
      (mp) =>
        `${mp.id}:${mp.deletedAt ?? 0}:${mp.updatedAt}:${mp.name}:${mp.pins.length}:${mp.imageBlobKey ?? ''}:${mp.imageDataUrl?.length ?? 0}:${JSON.stringify(mp.pins)}`,
    )
    .join(';');
  const layoutsSig = slice.layouts
    .map((lp) => `${lp.entryId}:${Math.round(lp.x)}:${Math.round(lp.y)}:${lp.pinned ? 1 : 0}`)
    .join(';');
  const metricsSig = slice.dumpMetrics
    .map((dm) => `${dm.id}:${dm.appliedUnedited}:${dm.appliedEdited}:${dm.rejected}`)
    .join(';');

  return [
    storySig,
    kindsSig,
    relsSig,
    entriesSig,
    logsSig,
    notesSig,
    mediaSig,
    mapsSig,
    layoutsSig,
    metricsSig,
  ].join('\n');
}

/**
 * Pure snapshot retention helper: prepends a new snapshot and returns
 * the retained list (newest-first, capped at maxCount) plus IDs to prune.
 */
export function retainRecentSnapshots<T extends { id: string; createdAt: number }>(
  existing: T[],
  incoming: T,
  maxCount = MAX_SAFETY_SNAPSHOTS,
): { kept: T[]; prunedIds: string[] } {
  const combined = [incoming, ...existing.filter((x) => x.id !== incoming.id)].sort(
    (a, b) => b.createdAt - a.createdAt,
  );
  const kept = combined.slice(0, maxCount);
  const prunedIds = combined.slice(maxCount).map((x) => x.id);
  return { kept, prunedIds };
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;
const lastSavedSlices = new Map<string, StoredStorySlice>();
let lastSavedStoryIds = new Set<string>();

function areArraysEqualByRef<T>(a: T[], b: T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areStorySlicesEqualByRef(a: StoredStorySlice, b: StoredStorySlice): boolean {
  return (
    a.story === b.story &&
    areArraysEqualByRef(a.kinds, b.kinds) &&
    areArraysEqualByRef(a.relationTypes, b.relationTypes) &&
    areArraysEqualByRef(a.entries, b.entries) &&
    areArraysEqualByRef(a.logs, b.logs) &&
    areArraysEqualByRef(a.notes, b.notes) &&
    areArraysEqualByRef(a.media, b.media) &&
    areArraysEqualByRef(a.storyMaps, b.storyMaps) &&
    areArraysEqualByRef(a.layouts, b.layouts) &&
    areArraysEqualByRef(a.dumpMetrics, b.dumpMetrics)
  );
}

function openIdb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(STATE_STORE)) {
        idb.createObjectStore(STATE_STORE);
      }
      if (!idb.objectStoreNames.contains(STORIES_STORE)) {
        idb.createObjectStore(STORIES_STORE, { keyPath: 'storyId' });
      }
      if (!idb.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        idb.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const idb = req.result;
      idb.onclose = () => {
        cachedDbPromise = null;
      };
      idb.onversionchange = () => {
        idb.close();
        cachedDbPromise = null;
      };
      resolve(idb);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

function isValidDatabase(data: unknown): data is ChronicleDatabase {
  const d = data as ChronicleDatabase | null | undefined;
  return Boolean(
    d &&
      typeof d.version === 'number' &&
      d.version >= 1 &&
      Array.isArray(d.stories) &&
      d.stories.length > 0,
  );
}

export async function loadDatabase(): Promise<ChronicleDatabase | null> {
  try {
    const idb = await openIdb();
    const loaded = await new Promise<ChronicleDatabase | null>((resolve, reject) => {
      const tx = idb.transaction([STATE_STORE, STORIES_STORE], 'readonly');
      const stateStore = tx.objectStore(STATE_STORE);
      const storiesStore = tx.objectStore(STORIES_STORE);

      const metaReq = stateStore.get(META_RECORD_KEY);
      const slicesReq = storiesStore.getAll();
      const legacyReq = stateStore.get(LEGACY_RECORD_KEY);

      tx.oncomplete = () => {
        const meta = metaReq.result as StoredDatabaseMeta | undefined;
        const slices = (slicesReq.result as StoredStorySlice[] | undefined) ?? [];
        if (meta && meta.schemaVersion === 2 && slices.length > 0) {
          const assembled = assembleDatabaseFromParts(meta, slices);
          if (isValidDatabase(assembled)) {
            lastSavedSlices.clear();
            lastSavedStoryIds = new Set();
            for (const sl of slices) {
              lastSavedSlices.set(sl.storyId, sl);
              lastSavedStoryIds.add(sl.storyId);
            }
            resolve(assembled);
            return;
          }
        }
        const legacy = legacyReq.result as ChronicleDatabase | undefined;
        if (isValidDatabase(legacy)) {
          const migrated = migrateAndNormalizeDatabase(legacy).db;
          if (migrated) {
            resolve(migrated);
            return;
          }
        }
        resolve(null);
      };
      tx.onerror = () => reject(tx.error);
    });
    if (loaded) return loaded;
  } catch {
    // Fallback to localStorage
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChronicleDatabase;
        if (isValidDatabase(parsed)) {
          return migrateAndNormalizeDatabase(parsed).db;
        }
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export async function saveDatabase(
  db: ChronicleDatabase,
  options?: { forceFullWrite?: boolean },
): Promise<SaveDatabaseResult> {
  const { meta, slices } = splitDatabaseByStory(db);
  const forceAll = options?.forceFullWrite === true || lastSavedStoryIds.size === 0;
  let idbErrorMsg = '';

  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction([STATE_STORE, STORIES_STORE], 'readwrite');
      const stateStore = tx.objectStore(STATE_STORE);
      const storiesStore = tx.objectStore(STORIES_STORE);

      stateStore.put(meta, META_RECORD_KEY);

      const nextSlices = new Map<string, StoredStorySlice>();
      const nextIds = new Set<string>();

      for (const [storyId, slice] of slices.entries()) {
        nextIds.add(storyId);
        nextSlices.set(storyId, slice);
        const prev = lastSavedSlices.get(storyId);
        if (forceAll || !prev || !areStorySlicesEqualByRef(prev, slice)) {
          storiesStore.put(slice);
        }
      }

      // Delete stories that were permanently purged
      for (const oldId of lastSavedStoryIds) {
        if (!nextIds.has(oldId)) {
          storiesStore.delete(oldId);
        }
      }

      tx.oncomplete = () => {
        lastSavedSlices.clear();
        for (const [k, v] of nextSlices.entries()) {
          lastSavedSlices.set(k, v);
        }
        lastSavedStoryIds = nextIds;
        resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
    clearLastStorageError();
    return { ok: true, backend: 'indexeddb' };
  } catch (err) {
    idbErrorMsg = err instanceof Error ? err.message : String(err || 'IndexedDB write failed');
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(db));
      clearLastStorageError();
      return { ok: true, backend: 'localStorage' };
    }
  } catch (lsErr) {
    const lsMsg = lsErr instanceof Error ? lsErr.message : String(lsErr || 'Storage quota exceeded');
    const combined = `Could not save changes to browser storage (${idbErrorMsg || lsMsg}). Export a backup immediately and free disk space.`;
    reportStorageError(combined);
    return { ok: false, backend: 'none', error: combined };
  }

  const msg = `Could not save changes to browser storage (${idbErrorMsg || 'unavailable'}). Export a backup immediately.`;
  reportStorageError(msg);
  return { ok: false, backend: 'none', error: msg };
}

export function resetStorageWriteCache(): void {
  lastSavedSlices.clear();
  lastSavedStoryIds = new Set();
}

/* ========================================================================== *
 * Automatic Safety Restore Points (last 5 snapshots in IndexedDB)            *
 * ========================================================================== */

function buildSnapshotRecord(db: ChronicleDatabase, reason: string): SafetySnapshotRecord {
  const activeStories = db.stories.filter((s) => s.deletedAt === null);
  const activeEntries = db.entries.filter((e) => e.deletedAt === null);
  const activeLogs = db.logs.filter((l) => l.deletedAt === null);
  const createdAt = Date.now();
  return {
    id: `snap_${createdAt}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt,
    reason: reason.trim() || 'Manual safety snapshot',
    storyCount: activeStories.length,
    entryCount: activeEntries.length,
    logCount: activeLogs.length,
    db: structuredClone(db),
  };
}

function toSnapshotMeta(rec: SafetySnapshotRecord): SafetySnapshotMeta {
  return {
    id: rec.id,
    createdAt: rec.createdAt,
    reason: rec.reason,
    storyCount: rec.storyCount,
    entryCount: rec.entryCount,
    logCount: rec.logCount,
  };
}

export async function createSafetySnapshot(
  db: ChronicleDatabase,
  reason: string,
): Promise<SafetySnapshotMeta | null> {
  const record = buildSnapshotRecord(db, reason);
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(SNAPSHOTS_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOTS_STORE);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existing = (getAllReq.result as SafetySnapshotRecord[] | undefined) ?? [];
        const { prunedIds } = retainRecentSnapshots(existing, record, MAX_SAFETY_SNAPSHOTS);
        store.put(record);
        for (const pid of prunedIds) {
          store.delete(pid);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return toSnapshotMeta(record);
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LS_SNAPSHOTS_FALLBACK_KEY);
        const existing = raw ? (JSON.parse(raw) as SafetySnapshotRecord[]) : [];
        const { kept } = retainRecentSnapshots(existing, record, 2);
        localStorage.setItem(LS_SNAPSHOTS_FALLBACK_KEY, JSON.stringify(kept));
        return toSnapshotMeta(record);
      }
    } catch {
      // ignore quota error
    }
    return null;
  }
}

export async function listSafetySnapshots(): Promise<SafetySnapshotMeta[]> {
  try {
    const idb = await openIdb();
    const records = await new Promise<SafetySnapshotRecord[]>((resolve, reject) => {
      const tx = idb.transaction(SNAPSHOTS_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as SafetySnapshotRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error);
    });
    return records.sort((a, b) => b.createdAt - a.createdAt).map(toSnapshotMeta);
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LS_SNAPSHOTS_FALLBACK_KEY);
        const existing = raw ? (JSON.parse(raw) as SafetySnapshotRecord[]) : [];
        return existing.sort((a, b) => b.createdAt - a.createdAt).map(toSnapshotMeta);
      }
    } catch {
      // ignore
    }
    return [];
  }
}

export async function loadSafetySnapshot(snapshotId: string): Promise<ChronicleDatabase | null> {
  try {
    const idb = await openIdb();
    const rec = await new Promise<SafetySnapshotRecord | undefined>((resolve, reject) => {
      const tx = idb.transaction(SNAPSHOTS_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOTS_STORE).get(snapshotId);
      req.onsuccess = () => resolve(req.result as SafetySnapshotRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (rec && isValidDatabase(rec.db)) return rec.db;
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LS_SNAPSHOTS_FALLBACK_KEY);
        const existing = raw ? (JSON.parse(raw) as SafetySnapshotRecord[]) : [];
        const found = existing.find((s) => s.id === snapshotId);
        if (found && isValidDatabase(found.db)) return found.db;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function deleteSafetySnapshot(snapshotId: string): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(SNAPSHOTS_STORE, 'readwrite');
      tx.objectStore(SNAPSHOTS_STORE).delete(snapshotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return;
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LS_SNAPSHOTS_FALLBACK_KEY);
        const existing = raw ? (JSON.parse(raw) as SafetySnapshotRecord[]) : [];
        localStorage.setItem(
          LS_SNAPSHOTS_FALLBACK_KEY,
          JSON.stringify(existing.filter((s) => s.id !== snapshotId)),
        );
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Loads all stored Safety Restore Point databases so orphan media pruning never deletes
 * portraits or maps that are still referenced by a restorable snapshot.
 */
export async function loadAllSafetySnapshotDbs(): Promise<ChronicleDatabase[]> {
  try {
    const idb = await openIdb();
    const records = await new Promise<SafetySnapshotRecord[]>((resolve, reject) => {
      const tx = idb.transaction(SNAPSHOTS_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as SafetySnapshotRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error);
    });
    return records.filter((r) => isValidDatabase(r.db)).map((r) => r.db);
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LS_SNAPSHOTS_FALLBACK_KEY);
        const existing = raw ? (JSON.parse(raw) as SafetySnapshotRecord[]) : [];
        return existing.filter((r) => isValidDatabase(r.db)).map((r) => r.db);
      }
    } catch {
      // ignore
    }
    return [];
  }
}
