import type {
  AppSettings,
  ChronicleDatabase,
  Entry,
  Kind,
  KindPreset,
  LayoutPosition,
  LogOp,
  MediaItem,
  NoteItem,
  RelationPreset,
  RelationType,
  Story,
  StoryMap,
  StoryTemplate,
} from '../types/chronicle';

export type CloudChunkBucket = 'entries' | 'logs' | 'notes';

export interface CloudWorkspacePayload {
  activeStoryId: string;
  settings: AppSettings;
  userTemplates: StoryTemplate[];
  userKindPresets: KindPreset[];
  userRelationPresets: RelationPreset[];
  workspaceHash: string;
}

export interface CloudStoryChunkPayload {
  chunkId: string;
  storyId: string;
  bucket: CloudChunkBucket;
  chunkIndex: number;
  items: Record<string, unknown>[];
}

export interface CloudStoryPayload {
  storyId: string;
  title: string;
  story: Record<string, unknown>;
  kinds: Record<string, unknown>[];
  relationTypes: Record<string, unknown>[];
  storyMaps: Record<string, unknown>[];
  layouts: Record<string, unknown>[];
  media: Record<string, unknown>[];
  contentHash: string;
  entryChunkCount: number;
  logChunkCount: number;
  noteChunkCount: number;
  deleted: boolean;
  chunks: CloudStoryChunkPayload[];
}

export interface CloudPulledStoryDoc {
  storyId: string;
  title: string;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  storyMaps: StoryMap[];
  layouts: LayoutPosition[];
  media: MediaItem[];
  contentHash: string;
  entryChunkCount: number;
  logChunkCount: number;
  noteChunkCount: number;
  deleted: boolean;
}

export interface CloudPulledChunkDoc {
  chunkId: string;
  storyId: string;
  bucket: CloudChunkBucket;
  chunkIndex: number;
  items: unknown[];
}

export interface CloudPulledWorkspaceDoc {
  activeStoryId: string;
  settings: AppSettings;
  userTemplates: StoryTemplate[];
  userKindPresets: KindPreset[];
  userRelationPresets: RelationPreset[];
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const SAFE_RASTER_DATA_URL_REGEX = /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i;
const MAX_CHUNK_ITEMS = 220;
const MAX_CHUNK_BYTES = 220_000; // ~220KB ceiling keeps every chunk well under Firestore's 1MB limit

export function isSafeImageDataUrl(url: unknown): boolean {
  return typeof url === 'string' && SAFE_RASTER_DATA_URL_REGEX.test(url);
}

export function isSafeImageSource(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (SAFE_RASTER_DATA_URL_REGEX.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return trimmed.startsWith('/');
  }
}

/**
 * Ensures any document ID or ID field strictly satisfies `^[a-zA-Z0-9_\-]+$` (1..128 chars),
 * matching firebase-blueprint.json and firestore.rules verbatim.
 */
export function sanitizeFirestoreId(raw: string, fallback = 'item'): string {
  const trimmed = (raw || '').trim();
  if (trimmed.length >= 1 && trimmed.length <= 128 && VALID_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  const cleaned = trimmed.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  const base = cleaned || fallback;
  return base.slice(0, 128);
}

/**
 * Deterministic compact FNV-1a digest matching `^[a-zA-Z0-9_\-]+$` (<= 64 chars).
 */
export function computeContentHash(value: unknown): string {
  const str = JSON.stringify(value) ?? '';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  const lenPart = str.length.toString(36);
  return `h_${part1}_${part2}_${lenPart}`.slice(0, 64);
}

/**
 * Recursively strips `undefined` values (which Firestore rejects) and strips
 * oversized inline `data:` base64 image blobs so documents never exceed Firestore's 1MB limit.
 */
export function sanitizeForFirestore<T>(value: T, stripDataUrls = true): T {
  if (value === null || value === undefined) return null as unknown as T;
  if (typeof value === 'string') {
    if (stripDataUrls && value.startsWith('data:') && value.length > 256) {
      return '' as unknown as T;
    }
    return value;
  }
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value) {
      if (item === undefined) continue;
      out.push(sanitizeForFirestore(item, stripDataUrls));
    }
    return out as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v, stripDataUrls);
    }
    return out as unknown as T;
  }
  return null as unknown as T;
}

/**
 * Splits a list of records into bounded native-array chunks respecting both
 * item-count (`<= MAX_CHUNK_ITEMS`, well under rules' 500 cap) and byte budget (`<= 220KB`).
 */
export function chunkRecordsForFirestore<T>(
  storyId: string,
  bucket: CloudChunkBucket,
  items: T[],
  maxItems = MAX_CHUNK_ITEMS,
  maxBytes = MAX_CHUNK_BYTES,
): CloudStoryChunkPayload[] {
  const safeStoryId = sanitizeFirestoreId(storyId, 'story');
  const chunks: CloudStoryChunkPayload[] = [];
  let current: Record<string, unknown>[] = [];
  let currentBytes = 2;

  const flush = () => {
    if (current.length === 0) return;
    const idx = chunks.length;
    chunks.push({
      chunkId: `${bucket}_${idx}`,
      storyId: safeStoryId,
      bucket,
      chunkIndex: idx,
      items: current,
    });
    current = [];
    currentBytes = 2;
  };

  for (const rawItem of items) {
    const sanitized = sanitizeForFirestore(rawItem, true) as Record<string, unknown>;
    const sizeEst = (JSON.stringify(sanitized)?.length ?? 0) + 2;
    if (
      current.length > 0 &&
      (current.length >= maxItems || currentBytes + sizeEst > maxBytes)
    ) {
      flush();
    }
    current.push(sanitized);
    currentBytes += sizeEst;
  }
  flush();

  return chunks;
}

/**
 * Builds the compact, rule-compliant Workspace payload for `/users/{uid}/private/workspace`.
 */
export function buildCloudWorkspacePayload(db: ChronicleDatabase): CloudWorkspacePayload {
  const activeStoryId = sanitizeFirestoreId(
    db.activeStoryId || db.stories[0]?.id || 'story_default',
    'story_default',
  );
  const settings = sanitizeForFirestore(db.settings, true);
  const userTemplates = sanitizeForFirestore((db.userTemplates ?? []).slice(0, 50), true);
  const userKindPresets = sanitizeForFirestore((db.userKindPresets ?? []).slice(0, 100), true);
  const userRelationPresets = sanitizeForFirestore(
    (db.userRelationPresets ?? []).slice(0, 100),
    true,
  );
  const workspaceHash = computeContentHash({
    activeStoryId,
    settings,
    userTemplates,
    userKindPresets,
    userRelationPresets,
  });

  return {
    activeStoryId,
    settings,
    userTemplates,
    userKindPresets,
    userRelationPresets,
    workspaceHash,
  };
}

/**
 * Partitions a single story from `ChronicleDatabase` into its parent `CloudStory` document
 * and bounded native-list subcollection chunks (`entries_*`, `logs_*`, `notes_*`).
 */
export function partitionStoryForCloud(
  db: ChronicleDatabase,
  story: Story,
): CloudStoryPayload {
  const safeStoryId = sanitizeFirestoreId(story.id, 'story');
  const title = (story.name || 'Untitled Story').trim().slice(0, 200) || 'Untitled Story';
  const sanitizedStory = sanitizeForFirestore(story, true) as unknown as Record<string, unknown>;

  const kinds = sanitizeForFirestore(
    db.kinds.filter((k) => k.storyId === story.id).slice(0, 200),
    true,
  ) as unknown as Record<string, unknown>[];

  const relationTypes = sanitizeForFirestore(
    db.relationTypes.filter((r) => r.storyId === story.id).slice(0, 200),
    true,
  ) as unknown as Record<string, unknown>[];

  const storyMaps = sanitizeForFirestore(
    (db.storyMaps ?? []).filter((m) => m.storyId === story.id).slice(0, 100),
    true,
  ) as unknown as Record<string, unknown>[];

  const layouts = sanitizeForFirestore(
    db.layouts.filter((l) => l.storyId === story.id).slice(0, 5000),
    true,
  ) as unknown as Record<string, unknown>[];

  const media = sanitizeForFirestore(
    db.media.filter((m) => m.storyId === story.id).slice(0, 1000),
    true,
  ) as unknown as Record<string, unknown>[];

  const entries = db.entries.filter((e) => e.storyId === story.id);
  const logs = db.logs.filter((l) => l.storyId === story.id);
  const notes = db.notes.filter((n) => n.storyId === story.id);

  const entryChunks = chunkRecordsForFirestore(safeStoryId, 'entries', entries).slice(0, 100);
  const logChunks = chunkRecordsForFirestore(safeStoryId, 'logs', logs).slice(0, 200);
  const noteChunks = chunkRecordsForFirestore(safeStoryId, 'notes', notes).slice(0, 100);
  const chunks = [...entryChunks, ...logChunks, ...noteChunks];

  const deleted = story.deletedAt !== null;
  const contentHash = computeContentHash({
    story: sanitizedStory,
    kinds,
    relationTypes,
    storyMaps,
    layouts,
    media,
    entryChunks: entryChunks.map((c) => c.items),
    logChunks: logChunks.map((c) => c.items),
    noteChunks: noteChunks.map((c) => c.items),
    deleted,
  });

  return {
    storyId: safeStoryId,
    title,
    story: sanitizedStory,
    kinds,
    relationTypes,
    storyMaps,
    layouts,
    media,
    contentHash,
    entryChunkCount: entryChunks.length,
    logChunkCount: logChunks.length,
    noteChunkCount: noteChunks.length,
    deleted,
    chunks,
  };
}

/**
 * Reassembles a complete `ChronicleDatabase` from cloud workspace + story docs + chunks,
 * preserving local-only base64 image blobs (from IndexedDB / local media) so syncing
 * across devices never wipes out locally uploaded portraits or map images.
 */
export function reassembleDatabaseFromCloud(
  localDb: ChronicleDatabase,
  cloudWorkspace: CloudPulledWorkspaceDoc | null,
  cloudStories: CloudPulledStoryDoc[],
  chunksByStoryId: Map<string, CloudPulledChunkDoc[]>,
): ChronicleDatabase {
  const activeCloudStories = cloudStories.filter((cs) => !cs.deleted && cs.story);
  if (activeCloudStories.length === 0) {
    return localDb;
  }

  // Index local inline image data URLs so we preserve them if cloud stripped `data:` blobs
  const localMediaDataById = new Map<string, string>();
  for (const m of localDb.media) {
    if (m.dataUrl && m.dataUrl.startsWith('data:')) {
      localMediaDataById.set(m.id, m.dataUrl);
    }
  }
  const localMapDataById = new Map<string, string>();
  for (const sm of localDb.storyMaps ?? []) {
    if (sm.imageDataUrl && sm.imageDataUrl.startsWith('data:')) {
      localMapDataById.set(sm.id, sm.imageDataUrl);
    }
  }

  const stories: Story[] = [];
  const kinds: Kind[] = [];
  const relationTypes: RelationType[] = [];
  const entries: Entry[] = [];
  const logs: LogOp[] = [];
  const notes: NoteItem[] = [];
  const media: MediaItem[] = [];
  const storyMaps: StoryMap[] = [];
  const layouts: LayoutPosition[] = [];

  for (const cs of activeCloudStories) {
    stories.push(cs.story);
    if (Array.isArray(cs.kinds)) kinds.push(...cs.kinds);
    if (Array.isArray(cs.relationTypes)) relationTypes.push(...cs.relationTypes);
    if (Array.isArray(cs.layouts)) layouts.push(...cs.layouts);

    if (Array.isArray(cs.media)) {
      for (const m of cs.media) {
        const cleanRemote = isSafeImageSource(m.dataUrl) ? m.dataUrl : '';
        const localData = !cleanRemote ? localMediaDataById.get(m.id) : undefined;
        media.push({
          ...m,
          dataUrl: localData && isSafeImageDataUrl(localData) ? localData : cleanRemote,
        });
      }
    }

    if (Array.isArray(cs.storyMaps)) {
      for (const sm of cs.storyMaps) {
        const cleanRemote = isSafeImageSource(sm.imageDataUrl) ? sm.imageDataUrl : undefined;
        const localImg = !cleanRemote ? localMapDataById.get(sm.id) : undefined;
        storyMaps.push({
          ...sm,
          imageDataUrl: localImg && isSafeImageDataUrl(localImg) ? localImg : cleanRemote,
        });
      }
    }

    const chunks = (chunksByStoryId.get(cs.storyId) ?? []).slice().sort((a, b) => a.chunkIndex - b.chunkIndex);
    for (const chunk of chunks) {
      if (!Array.isArray(chunk.items)) continue;
      if (chunk.bucket === 'entries') {
        entries.push(...(chunk.items as Entry[]));
      } else if (chunk.bucket === 'logs') {
        logs.push(...(chunk.items as LogOp[]));
      } else if (chunk.bucket === 'notes') {
        notes.push(...(chunk.items as NoteItem[]));
      }
    }
  }

  const mergedSettings: AppSettings = cloudWorkspace?.settings
    ? {
        ...localDb.settings,
        ...cloudWorkspace.settings,
        // Keep device-local File System Access folder name intact
        mediaFolderName: localDb.settings.mediaFolderName,
      }
    : localDb.settings;

  const preferredActive = cloudWorkspace?.activeStoryId || localDb.activeStoryId;
  const activeStoryId = stories.some((s) => s.id === preferredActive && s.deletedAt === null)
    ? preferredActive
    : stories.find((s) => s.deletedAt === null)?.id ?? stories[0].id;

  return {
    ...localDb,
    version: 4,
    activeStoryId,
    stories,
    kinds,
    relationTypes,
    entries,
    logs,
    notes,
    media,
    storyMaps,
    layouts,
    userTemplates: cloudWorkspace?.userTemplates ?? localDb.userTemplates,
    userKindPresets: cloudWorkspace?.userKindPresets ?? localDb.userKindPresets,
    userRelationPresets: cloudWorkspace?.userRelationPresets ?? localDb.userRelationPresets,
    settings: mergedSettings,
  };
}

function mergeUniqueById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const seen = new Set(primary.map((item) => item.id));
  const out = [...primary];
  for (const item of secondary) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/**
 * Merges a pulled cloud library with unique local stories & presets so users who created
 * stories on two devices before signing in never lose work from either device.
 */
export function mergeLocalAndCloudDatabases(
  localDb: ChronicleDatabase,
  cloudWorkspace: CloudPulledWorkspaceDoc | null,
  cloudStories: CloudPulledStoryDoc[],
  chunksByStoryId: Map<string, CloudPulledChunkDoc[]>,
  seededStoryIds: Set<string> = new Set(),
): ChronicleDatabase {
  const cloudDb = reassembleDatabaseFromCloud(
    localDb,
    cloudWorkspace,
    cloudStories,
    chunksByStoryId,
  );
  const cloudStoryIds = new Set(cloudDb.stories.map((s) => s.id));
  const uniqueLocalStories = localDb.stories.filter(
    (s) => s.deletedAt === null && !cloudStoryIds.has(s.id) && !seededStoryIds.has(s.id),
  );
  if (uniqueLocalStories.length === 0) {
    return {
      ...cloudDb,
      userTemplates: mergeUniqueById(cloudDb.userTemplates ?? [], localDb.userTemplates ?? []),
      userKindPresets: mergeUniqueById(
        cloudDb.userKindPresets ?? [],
        localDb.userKindPresets ?? [],
      ),
      userRelationPresets: mergeUniqueById(
        cloudDb.userRelationPresets ?? [],
        localDb.userRelationPresets ?? [],
      ),
    };
  }

  const uniqueIds = new Set(uniqueLocalStories.map((s) => s.id));
  return {
    ...cloudDb,
    stories: [...cloudDb.stories, ...uniqueLocalStories],
    kinds: [...cloudDb.kinds, ...localDb.kinds.filter((k) => uniqueIds.has(k.storyId))],
    relationTypes: [
      ...cloudDb.relationTypes,
      ...localDb.relationTypes.filter((r) => uniqueIds.has(r.storyId)),
    ],
    entries: [...cloudDb.entries, ...localDb.entries.filter((e) => uniqueIds.has(e.storyId))],
    logs: [...cloudDb.logs, ...localDb.logs.filter((l) => uniqueIds.has(l.storyId))],
    notes: [...cloudDb.notes, ...localDb.notes.filter((n) => uniqueIds.has(n.storyId))],
    media: [...cloudDb.media, ...localDb.media.filter((m) => uniqueIds.has(m.storyId))],
    storyMaps: [
      ...(cloudDb.storyMaps ?? []),
      ...(localDb.storyMaps ?? []).filter((sm) => uniqueIds.has(sm.storyId)),
    ],
    layouts: [...cloudDb.layouts, ...localDb.layouts.filter((l) => uniqueIds.has(l.storyId))],
    userTemplates: mergeUniqueById(cloudDb.userTemplates ?? [], localDb.userTemplates ?? []),
    userKindPresets: mergeUniqueById(
      cloudDb.userKindPresets ?? [],
      localDb.userKindPresets ?? [],
    ),
    userRelationPresets: mergeUniqueById(
      cloudDb.userRelationPresets ?? [],
      localDb.userRelationPresets ?? [],
    ),
  };
}
