/**
 * Portable Backup & Export Archive Engine:
 * 1. Full Database .zip Archive (database.json + binary media/* files, zero base64 bloat)
 * 2. Single-Story Export & Non-Destructive Merge-Import (.zip with images or .json)
 * 3. Complete Obsidian Vault .zip Export (one .md per entry + list fields + notes + chapter logs + [[wikilinks]])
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
  UnitNumber,
} from '../types/chronicle';
import { buildZipArchive, parseZipArchive, type ZipFileEntry } from '../engine/zipBuilder';
import { buildStoryIndex, getActiveLinks, getVisibleEntrySnapshots } from '../engine/storyIndex';
import { formatUnitLabel } from '../engine/normalize';
import {
  CURRENT_DB_SCHEMA_VERSION,
  migrateAndNormalizeDatabase,
} from './dbMigrationAndHealth';

export interface ArchiveMediaBlob {
  key: string;
  bytes: Uint8Array;
  mimeType: string;
  width?: number;
  height?: number;
}

export interface BackupArchiveManifest {
  format: 'chronicle-backup';
  scope: 'full' | 'story';
  schemaVersion: number;
  exportedAt: number;
  storyCount: number;
  storyTitle?: string;
  media: Record<
    string,
    {
      path: string;
      mimeType: string;
      size: number;
      width?: number;
      height?: number;
    }
  >;
}

export interface ChronicleSingleStoryBundle {
  format: 'chronicle-story';
  version: number;
  exportedAt: number;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  logs: LogOp[];
  notes: NoteItem[];
  media: MediaItem[];
  storyMaps: StoryMap[];
  layouts: LayoutPosition[];
  dumpMetrics?: DumpQualityMetric[];
  recentFormulas?: string[];
  draft?: string;
}

export interface ParsedBackupArchive {
  scope: 'full' | 'story';
  database?: ChronicleDatabase;
  storyBundle?: ChronicleSingleStoryBundle;
  mediaBlobs: ArchiveMediaBlob[];
  repairs: string[];
  warnings: string[];
}

function extensionForMime(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('avif')) return 'avif';
  if (m.includes('svg')) return 'svg';
  return 'jpg';
}

function mimeForExtension(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
}

function safeMediaArchivePath(blobKey: string, mimeType?: string): string {
  const cleanKey = blobKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = extensionForMime(mimeType);
  return `media/${cleanKey}.${ext}`;
}

export function collectStoryMediaBlobKeys(
  db: ChronicleDatabase,
  storyId: string,
): Set<string> {
  const keys = new Set<string>();
  for (const m of db.media) {
    if (m.storyId === storyId && m.blobKey) keys.add(m.blobKey);
  }
  for (const sm of db.storyMaps ?? []) {
    if (sm.storyId === storyId && sm.imageBlobKey) keys.add(sm.imageBlobKey);
  }
  return keys;
}

/**
 * Strips redundant inline `data:` base64 URLs when a corresponding binary blob is packaged in the ZIP,
 * keeping `database.json` compact and fast.
 */
function stripPackagedDataUrls<T extends { media: MediaItem[]; storyMaps?: StoryMap[] }>(
  target: T,
  packagedBlobKeys: Set<string>,
): T {
  return {
    ...target,
    media: target.media.map((m) =>
      m.blobKey && packagedBlobKeys.has(m.blobKey) && m.dataUrl?.startsWith('data:')
        ? { ...m, dataUrl: '' }
        : m,
    ),
    storyMaps: (target.storyMaps ?? []).map((sm) =>
      sm.imageBlobKey &&
      packagedBlobKeys.has(sm.imageBlobKey) &&
      sm.imageDataUrl?.startsWith('data:')
        ? { ...sm, imageDataUrl: undefined }
        : sm,
    ),
  };
}

/**
 * Builds a complete lossless `.zip` backup of the entire Chronicle database + all portrait/cover/map binaries.
 */
export function buildFullDatabaseZip(
  db: ChronicleDatabase,
  mediaBlobs: ArchiveMediaBlob[],
): Uint8Array {
  const encoder = new TextEncoder();
  const packagedKeys = new Set(mediaBlobs.map((b) => b.key));
  const cleanDb = stripPackagedDataUrls(db, packagedKeys);

  const mediaManifest: BackupArchiveManifest['media'] = {};
  const zipEntries: ZipFileEntry[] = [];

  for (const blob of mediaBlobs) {
    const path = safeMediaArchivePath(blob.key, blob.mimeType);
    mediaManifest[blob.key] = {
      path,
      mimeType: blob.mimeType || 'image/webp',
      size: blob.bytes.length,
      width: blob.width,
      height: blob.height,
    };
    zipEntries.push({ path, content: blob.bytes });
  }

  const manifest: BackupArchiveManifest = {
    format: 'chronicle-backup',
    scope: 'full',
    schemaVersion: CURRENT_DB_SCHEMA_VERSION,
    exportedAt: Date.now(),
    storyCount: db.stories.filter((s) => s.deletedAt === null).length,
    media: mediaManifest,
  };

  zipEntries.unshift(
    { path: 'manifest.json', content: encoder.encode(JSON.stringify(manifest, null, 2)) },
    { path: 'database.json', content: encoder.encode(JSON.stringify(cleanDb, null, 2)) },
  );

  return buildZipArchive(zipEntries);
}

/**
 * Extracts a single story and all of its associated Kinds, Relations, Entries, Logs, Notes, Media, Maps & Layouts.
 */
export function extractSingleStoryBundle(
  db: ChronicleDatabase,
  storyId: string,
): ChronicleSingleStoryBundle | null {
  const story = db.stories.find((s) => s.id === storyId);
  if (!story) return null;
  return {
    format: 'chronicle-story',
    version: CURRENT_DB_SCHEMA_VERSION,
    exportedAt: Date.now(),
    story,
    kinds: db.kinds.filter((k) => k.storyId === storyId),
    relationTypes: db.relationTypes.filter((r) => r.storyId === storyId),
    entries: db.entries.filter((e) => e.storyId === storyId),
    logs: db.logs.filter((l) => l.storyId === storyId),
    notes: db.notes.filter((n) => n.storyId === storyId),
    media: db.media.filter((m) => m.storyId === storyId),
    storyMaps: (db.storyMaps ?? []).filter((sm) => sm.storyId === storyId),
    layouts: db.layouts.filter((lp) => lp.storyId === storyId),
    dumpMetrics: (db.dumpMetrics ?? []).filter((dm) => dm.storyId === storyId),
    recentFormulas: db.recentFormulas?.[storyId] ?? [],
    draft: db.drafts?.[storyId] ?? '',
  };
}

/**
 * Builds a portable `.zip` archive for a single story including all of its portrait, cover, and map binaries.
 */
export function buildSingleStoryZip(
  bundle: ChronicleSingleStoryBundle,
  mediaBlobs: ArchiveMediaBlob[],
): Uint8Array {
  const encoder = new TextEncoder();
  const packagedKeys = new Set(mediaBlobs.map((b) => b.key));
  const cleanBundle = stripPackagedDataUrls(bundle, packagedKeys);

  const mediaManifest: BackupArchiveManifest['media'] = {};
  const zipEntries: ZipFileEntry[] = [];

  for (const blob of mediaBlobs) {
    const path = safeMediaArchivePath(blob.key, blob.mimeType);
    mediaManifest[blob.key] = {
      path,
      mimeType: blob.mimeType || 'image/webp',
      size: blob.bytes.length,
      width: blob.width,
      height: blob.height,
    };
    zipEntries.push({ path, content: blob.bytes });
  }

  const manifest: BackupArchiveManifest = {
    format: 'chronicle-backup',
    scope: 'story',
    schemaVersion: CURRENT_DB_SCHEMA_VERSION,
    exportedAt: Date.now(),
    storyCount: 1,
    storyTitle: bundle.story.name,
    media: mediaManifest,
  };

  zipEntries.unshift(
    { path: 'manifest.json', content: encoder.encode(JSON.stringify(manifest, null, 2)) },
    { path: 'story.json', content: encoder.encode(JSON.stringify(cleanBundle, null, 2)) },
  );

  return buildZipArchive(zipEntries);
}

/**
 * Parses either a Full Database `.zip` or a Single-Story `.zip` archive back into structured data + binary blobs.
 */
export async function parseBackupZip(bytes: Uint8Array): Promise<ParsedBackupArchive> {
  const entries = await parseZipArchive(bytes);
  const byPath = new Map(entries.map((e) => [e.path, e.content]));
  const decoder = new TextDecoder();

  const manifestBytes = byPath.get('manifest.json');
  const manifest = manifestBytes
    ? (JSON.parse(decoder.decode(manifestBytes)) as Partial<BackupArchiveManifest>)
    : null;

  const mediaBlobs: ArchiveMediaBlob[] = [];
  const loadedPaths = new Set<string>();

  if (manifest?.media && typeof manifest.media === 'object') {
    for (const [blobKey, meta] of Object.entries(manifest.media)) {
      if (!meta?.path) continue;
      const content = byPath.get(meta.path);
      if (!content) continue;
      loadedPaths.add(meta.path);
      mediaBlobs.push({
        key: blobKey,
        bytes: content,
        mimeType: meta.mimeType || mimeForExtension(meta.path),
        width: meta.width,
        height: meta.height,
      });
    }
  }

  // Fallback for any media/* files not listed in manifest
  for (const e of entries) {
    if (e.path.startsWith('media/') && !loadedPaths.has(e.path)) {
      const filename = e.path.slice('media/'.length);
      const key = filename.replace(/\.[a-z0-9]+$/i, '');
      if (key) {
        mediaBlobs.push({
          key,
          bytes: e.content,
          mimeType: mimeForExtension(e.path),
        });
      }
    }
  }

  const dbBytes = byPath.get('database.json');
  if (dbBytes) {
    const raw = JSON.parse(decoder.decode(dbBytes));
    const migrated = migrateAndNormalizeDatabase(raw);
    if (!migrated.db) {
      throw new Error(migrated.error || 'Invalid database.json inside ZIP archive.');
    }
    return {
      scope: 'full',
      database: migrated.db,
      mediaBlobs,
      repairs: migrated.repairs,
      warnings: migrated.warnings,
    };
  }

  const storyBytes = byPath.get('story.json');
  if (storyBytes) {
    const raw = JSON.parse(decoder.decode(storyBytes)) as Partial<ChronicleSingleStoryBundle>;
    if (!raw || !raw.story || typeof raw.story.id !== 'string') {
      throw new Error('Invalid story.json inside ZIP archive.');
    }
    const bundle: ChronicleSingleStoryBundle = {
      format: 'chronicle-story',
      version: typeof raw.version === 'number' ? raw.version : CURRENT_DB_SCHEMA_VERSION,
      exportedAt: typeof raw.exportedAt === 'number' ? raw.exportedAt : Date.now(),
      story: raw.story,
      kinds: Array.isArray(raw.kinds) ? raw.kinds : [],
      relationTypes: Array.isArray(raw.relationTypes) ? raw.relationTypes : [],
      entries: Array.isArray(raw.entries) ? raw.entries : [],
      logs: Array.isArray(raw.logs) ? raw.logs : [],
      notes: Array.isArray(raw.notes) ? raw.notes : [],
      media: Array.isArray(raw.media) ? raw.media : [],
      storyMaps: Array.isArray(raw.storyMaps) ? raw.storyMaps : [],
      layouts: Array.isArray(raw.layouts) ? raw.layouts : [],
      dumpMetrics: Array.isArray(raw.dumpMetrics) ? raw.dumpMetrics : [],
      recentFormulas: Array.isArray(raw.recentFormulas) ? raw.recentFormulas : [],
      draft: typeof raw.draft === 'string' ? raw.draft : '',
    };
    return {
      scope: 'story',
      storyBundle: bundle,
      mediaBlobs,
      repairs: [],
      warnings: [],
    };
  }

  throw new Error('ZIP archive is not a recognized Chronicle backup (missing database.json or story.json).');
}

export function isSingleStoryBundle(raw: unknown): raw is ChronicleSingleStoryBundle {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    r.format === 'chronicle-story' &&
    Boolean(r.story) &&
    typeof (r.story as Story).id === 'string' &&
    Array.isArray(r.kinds) &&
    Array.isArray(r.entries)
  );
}

/**
 * Safely merges a single imported story into an existing ChronicleDatabase WITHOUT overwriting any other stories.
 * If a story with the same ID already exists:
 * - `mode: 'keep_or_copy'` (default): creates a clean remapped copy ("Title (Imported)") with new IDs & preserved cross-refs.
 * - `mode: 'replace_existing'`: updates only that story in-place while leaving all other stories untouched.
 */
export function mergeSingleStoryBundleIntoDb(
  db: ChronicleDatabase,
  bundle: ChronicleSingleStoryBundle,
  options?: { mode?: 'keep_or_copy' | 'replace_existing'; suffix?: string },
): {
  db: ChronicleDatabase;
  importedStoryId: string;
  importedAsCopy: boolean;
  blobKeyRemap: Map<string, string>;
} {
  const mode = options?.mode ?? 'keep_or_copy';
  const existingStory = db.stories.some((s) => s.id === bundle.story.id);
  const blobKeyRemap = new Map<string, string>();

  if (existingStory && mode === 'replace_existing') {
    const sid = bundle.story.id;
    const nextDrafts = { ...db.drafts };
    if (bundle.draft) nextDrafts[sid] = bundle.draft;
    const nextRecent = { ...db.recentFormulas };
    if (bundle.recentFormulas && bundle.recentFormulas.length > 0) {
      nextRecent[sid] = bundle.recentFormulas;
    }
    const nextDb: ChronicleDatabase = {
      ...db,
      activeStoryId: bundle.story.deletedAt === null ? sid : db.activeStoryId,
      stories: db.stories.map((s) => (s.id === sid ? { ...bundle.story, deletedAt: null } : s)),
      kinds: [...db.kinds.filter((k) => k.storyId !== sid), ...bundle.kinds],
      relationTypes: [
        ...db.relationTypes.filter((r) => r.storyId !== sid),
        ...bundle.relationTypes,
      ],
      entries: [...db.entries.filter((e) => e.storyId !== sid), ...bundle.entries],
      logs: [...db.logs.filter((l) => l.storyId !== sid), ...bundle.logs],
      notes: [...db.notes.filter((n) => n.storyId !== sid), ...bundle.notes],
      media: [...db.media.filter((m) => m.storyId !== sid), ...bundle.media],
      storyMaps: [
        ...(db.storyMaps ?? []).filter((sm) => sm.storyId !== sid),
        ...bundle.storyMaps,
      ],
      layouts: [...db.layouts.filter((lp) => lp.storyId !== sid), ...bundle.layouts],
      drafts: nextDrafts,
      recentFormulas: nextRecent,
    };
    return { db: nextDb, importedStoryId: sid, importedAsCopy: false, blobKeyRemap };
  }

  if (!existingStory) {
    const sid = bundle.story.id;
    const nextDrafts = { ...db.drafts };
    if (bundle.draft) nextDrafts[sid] = bundle.draft;
    const nextRecent = { ...db.recentFormulas };
    if (bundle.recentFormulas && bundle.recentFormulas.length > 0) {
      nextRecent[sid] = bundle.recentFormulas;
    }
    const nextDb: ChronicleDatabase = {
      ...db,
      activeStoryId: sid,
      stories: [...db.stories, { ...bundle.story, deletedAt: null }],
      kinds: [...db.kinds, ...bundle.kinds],
      relationTypes: [...db.relationTypes, ...bundle.relationTypes],
      entries: [...db.entries, ...bundle.entries],
      logs: [...db.logs, ...bundle.logs],
      notes: [...db.notes, ...bundle.notes],
      media: [...db.media, ...bundle.media],
      storyMaps: [...(db.storyMaps ?? []), ...bundle.storyMaps],
      layouts: [...db.layouts, ...bundle.layouts],
      drafts: nextDrafts,
      recentFormulas: nextRecent,
    };
    return { db: nextDb, importedStoryId: sid, importedAsCopy: false, blobKeyRemap };
  }

  // Collision with existing story in `keep_or_copy` mode: remap all IDs deterministically so nothing collides!
  const tag = options?.suffix ?? `imp_${Date.now().toString(36)}`;
  const newStoryId = `${bundle.story.id}_${tag}`;

  const kindIdMap = new Map<string, string>();
  const relIdMap = new Map<string, string>();
  const entryIdMap = new Map<string, string>();
  const mediaIdMap = new Map<string, string>();
  const mapIdMap = new Map<string, string>();

  for (const k of bundle.kinds) kindIdMap.set(k.id, `${k.id}_${tag}`);
  for (const r of bundle.relationTypes) relIdMap.set(r.id, `${r.id}_${tag}`);
  for (const e of bundle.entries) entryIdMap.set(e.id, `${e.id}_${tag}`);
  for (const m of bundle.media) mediaIdMap.set(m.id, `${m.id}_${tag}`);
  for (const sm of bundle.storyMaps) mapIdMap.set(sm.id, `${sm.id}_${tag}`);

  const mapKind = (id: string | null | undefined) => (id ? kindIdMap.get(id) ?? id : id);
  const mapRel = (id: string | null | undefined) => (id ? relIdMap.get(id) ?? id : id);
  const mapEntry = (id: string | null | undefined) => (id ? entryIdMap.get(id) ?? id : id);
  const mapMedia = (id: string | null | undefined) => (id ? mediaIdMap.get(id) ?? id : id);

  const remappedStory: Story = {
    ...bundle.story,
    id: newStoryId,
    name: `${bundle.story.name} (Imported)`,
    deletedAt: null,
    roleMap: {
      membership: mapRel(bundle.story.roleMap?.membership) ?? null,
      ownership: mapRel(bundle.story.roleMap?.ownership) ?? null,
      location: mapRel(bundle.story.roleMap?.location) ?? null,
      participation: mapRel(bundle.story.roleMap?.participation) ?? null,
    },
  };

  const remappedKinds: Kind[] = bundle.kinds.map((k) => ({
    ...k,
    id: kindIdMap.get(k.id)!,
    storyId: newStoryId,
    fields: k.fields.map((f) => ({
      ...f,
      entryKindId: f.entryKindId ? (kindIdMap.get(f.entryKindId) ?? f.entryKindId) : null,
    })),
  }));

  const remappedRels: RelationType[] = bundle.relationTypes.map((r) => ({
    ...r,
    id: relIdMap.get(r.id)!,
    storyId: newStoryId,
    allowedSourceKindIds: r.allowedSourceKindIds.map((kid) => kindIdMap.get(kid) ?? kid),
    allowedTargetKindIds: r.allowedTargetKindIds.map((kid) => kindIdMap.get(kid) ?? kid),
  }));

  const remappedEntries: Entry[] = bundle.entries.map((e) => ({
    ...e,
    id: entryIdMap.get(e.id)!,
    storyId: newStoryId,
    kindId: kindIdMap.get(e.kindId) ?? e.kindId,
    coverMediaId: e.coverMediaId ? (mediaIdMap.get(e.coverMediaId) ?? e.coverMediaId) : undefined,
  }));

  const remappedLogs: LogOp[] = bundle.logs.map((l) => {
    const p = l.payload ?? {};
    const nextPayload = {
      ...p,
      byId: p.byId ? (entryIdMap.get(p.byId) ?? p.byId) : undefined,
      relationTypeId: p.relationTypeId ? (relIdMap.get(p.relationTypeId) ?? p.relationTypeId) : undefined,
      targetId: p.targetId ? (entryIdMap.get(p.targetId) ?? p.targetId) : undefined,
      absorbedId: p.absorbedId ? (entryIdMap.get(p.absorbedId) ?? p.absorbedId) : undefined,
      atId: p.atId ? (entryIdMap.get(p.atId) ?? p.atId) : undefined,
      mediaId: p.mediaId ? (mediaIdMap.get(p.mediaId) ?? p.mediaId) : undefined,
    };
    const next: LogOp = {
      ...l,
      id: `${l.id}_${tag}`,
      storyId: newStoryId,
      statementId: `${l.statementId}_${tag}`,
      entryId: l.entryId ? (entryIdMap.get(l.entryId) ?? l.entryId) : null,
      targetId: l.targetId ? (entryIdMap.get(l.targetId) ?? l.targetId) : null,
      payload: nextPayload,
    };
    return next;
  });

  const remappedNotes: NoteItem[] = bundle.notes.map((n) => ({
    ...n,
    id: `${n.id}_${tag}`,
    storyId: newStoryId,
    mentionEntryIds: (n.mentionEntryIds ?? []).map((eid) => entryIdMap.get(eid) ?? eid),
  }));

  const remappedMedia: MediaItem[] = bundle.media.map((m) => {
    const nextBlobKey = m.blobKey ? `${m.blobKey}_${tag}` : undefined;
    if (m.blobKey && nextBlobKey) {
      blobKeyRemap.set(m.blobKey, nextBlobKey);
    }
    return {
      ...m,
      id: mapMedia(m.id)!,
      storyId: newStoryId,
      entryId: m.entryId ? (entryIdMap.get(m.entryId) ?? m.entryId) : '',
      blobKey: nextBlobKey,
    };
  });

  const remappedMaps: StoryMap[] = bundle.storyMaps.map((sm) => {
    const nextBlobKey = sm.imageBlobKey ? `${sm.imageBlobKey}_${tag}` : undefined;
    if (sm.imageBlobKey && nextBlobKey) {
      blobKeyRemap.set(sm.imageBlobKey, nextBlobKey);
    }
    return {
      ...sm,
      id: mapIdMap.get(sm.id)!,
      storyId: newStoryId,
      imageBlobKey: nextBlobKey,
      pins: (sm.pins ?? []).map((p) => ({
        ...p,
        entryId: entryIdMap.get(p.entryId) ?? p.entryId,
        linkedMapId: p.linkedMapId ? (mapIdMap.get(p.linkedMapId) ?? p.linkedMapId) : undefined,
      })),
    };
  });

  const remappedLayouts: LayoutPosition[] = bundle.layouts.map((lp) => ({
    ...lp,
    storyId: newStoryId,
    entryId: entryIdMap.get(lp.entryId) ?? lp.entryId,
  }));

  const nextDrafts = { ...db.drafts };
  if (bundle.draft) nextDrafts[newStoryId] = bundle.draft;
  const nextRecent = { ...db.recentFormulas };
  if (bundle.recentFormulas && bundle.recentFormulas.length > 0) {
    nextRecent[newStoryId] = bundle.recentFormulas;
  }

  return {
    db: {
      ...db,
      activeStoryId: newStoryId,
      stories: [...db.stories, remappedStory],
      kinds: [...db.kinds, ...remappedKinds],
      relationTypes: [...db.relationTypes, ...remappedRels],
      entries: [...db.entries, ...remappedEntries],
      logs: [...db.logs, ...remappedLogs],
      notes: [...db.notes, ...remappedNotes],
      media: [...db.media, ...remappedMedia],
      storyMaps: [...(db.storyMaps ?? []), ...remappedMaps],
      layouts: [...db.layouts, ...remappedLayouts],
      drafts: nextDrafts,
      recentFormulas: nextRecent,
    },
    importedStoryId: newStoryId,
    importedAsCopy: true,
    blobKeyRemap,
  };
}

function sanitizeObsidianFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|#^\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Untitled';
}

function yamlEscape(val: string): string {
  return `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Builds a complete, spoiler-safe Obsidian Vault `.zip` with one `.md` note per entry,
 * real `[[wikilinks]]`, scalar + list fields, quotes, entry notes, and per-chapter logs.
 */
export function buildObsidianVaultZip(
  db: ChronicleDatabase,
  storyId: string,
  chapter: UnitNumber,
): Uint8Array {
  const story = db.stories.find((s) => s.id === storyId);
  if (!story) return buildZipArchive([]);

  const encoder = new TextEncoder();
  const kinds = db.kinds.filter((k) => k.storyId === storyId && !k.deletedAt);
  const rels = db.relationTypes.filter((r) => r.storyId === storyId);
  const entries = db.entries.filter((e) => e.storyId === storyId && e.deletedAt === null);
  const index = buildStoryIndex(storyId, db.logs, rels);
  const snaps = getVisibleEntrySnapshots(index, entries, kinds, chapter);
  const links = getActiveLinks(index, chapter);
  const relsById = new Map(rels.map((r) => [r.id, r]));

  // Assign unique Obsidian note titles (handles rare duplicate display names across kinds)
  const usedNoteTitles = new Set<string>();
  const noteTitleByEntryId = new Map<string, string>();
  const folderByEntryId = new Map<string, string>();

  for (const snap of snaps) {
    const folder = sanitizeObsidianFilename(snap.kind.plural || snap.kind.name || 'Entries');
    folderByEntryId.set(snap.entry.id, folder);
    let base = sanitizeObsidianFilename(snap.entry.name);
    if (usedNoteTitles.has(base.toLowerCase())) {
      base = sanitizeObsidianFilename(`${snap.entry.name} (${snap.kind.name})`);
    }
    let finalTitle = base;
    let suffix = 2;
    while (usedNoteTitles.has(finalTitle.toLowerCase())) {
      finalTitle = `${base} ${suffix++}`;
    }
    usedNoteTitles.add(finalTitle.toLowerCase());
    noteTitleByEntryId.set(snap.entry.id, finalTitle);
  }

  const unitLabel = story.vocabulary.unitSingular;
  const chLabel = formatUnitLabel(unitLabel, chapter);
  const zipEntries: ZipFileEntry[] = [];

  // 1. Entry notes (one .md file per visible entry, grouped by Kind folder)
  const storyNotes = db.notes.filter(
    (n) => n.storyId === storyId && n.deletedAt === null && n.chapter <= chapter,
  );
  const notesByEntryId = new Map<string, NoteItem[]>();
  const generalNotes: NoteItem[] = [];
  for (const n of storyNotes) {
    if (n.mentionEntryIds && n.mentionEntryIds.length > 0) {
      for (const eid of n.mentionEntryIds) {
        const list = notesByEntryId.get(eid) ?? [];
        list.push(n);
        notesByEntryId.set(eid, list);
      }
    } else {
      generalNotes.push(n);
    }
  }

  const entryNotesGroupedByKind = new Map<string, string[]>();

  for (const snap of snaps) {
    const noteTitle = noteTitleByEntryId.get(snap.entry.id) ?? sanitizeObsidianFilename(snap.entry.name);
    const folder = folderByEntryId.get(snap.entry.id) ?? 'Entries';
    const list = entryNotesGroupedByKind.get(folder) ?? [];
    list.push(noteTitle);
    entryNotesGroupedByKind.set(folder, list);

    const fm: string[] = [
      '---',
      `kind: ${yamlEscape(snap.kind.name)}`,
      `story: ${yamlEscape(story.name)}`,
      `spoiler_cap: ${yamlEscape(chLabel)}`,
      `first_seen: ${snap.firstSeen}`,
      `last_seen: ${snap.lastSeen}`,
    ];
    if (snap.status) fm.push(`status: ${yamlEscape(snap.status)}`);
    if (snap.aliases.length > 0) {
      fm.push('aliases:');
      for (const a of snap.aliases) fm.push(`  - ${yamlEscape(a.name)}`);
    }
    fm.push('---', '');

    const lines: string[] = [...fm, `# ${snap.entry.name}`, ''];
    if (snap.description) {
      lines.push(snap.description, '');
    }

    // Scalar + List fields
    const detailLines: string[] = [];
    for (const f of snap.kind.fields) {
      if (f.archived) continue;
      if (f.type === 'list') {
        const vals = snap.listFields[f.id];
        if (vals && vals.length > 0) {
          detailLines.push(`- **${f.label}:** ${vals.join(', ')}`);
        }
      } else {
        const val = snap.fields[f.id]?.value;
        if (val) {
          detailLines.push(`- **${f.label}:** ${val}`);
        }
      }
    }
    if (detailLines.length > 0) {
      lines.push('## Attributes', ...detailLines, '');
    }

    // Active connections
    const entryLinks = links.filter(
      (l) => l.fromId === snap.entry.id || l.toId === snap.entry.id,
    );
    if (entryLinks.length > 0) {
      lines.push('## Connections');
      for (const l of entryLinks) {
        const rel = relsById.get(l.relationTypeId);
        const isOut = l.fromId === snap.entry.id;
        const otherId = isOut ? l.toId : l.fromId;
        const otherTitle = noteTitleByEntryId.get(otherId);
        if (!rel || !otherTitle) continue;
        const label = isOut || !rel.directed ? rel.name : rel.reverseName || rel.name;
        lines.push(`- ${label} [[${otherTitle}]]${l.role ? ` (${l.role})` : ''}`);
      }
      lines.push('');
    }

    // Quotes
    if (snap.quotes.length > 0) {
      lines.push('## Quotes');
      for (const q of snap.quotes) {
        lines.push(`> "${q.text}" — *${formatUnitLabel(unitLabel, q.chapter)}*`);
      }
      lines.push('');
    }

    // Entry notes (from logs + Quick Notes attached to this entry)
    const attachedQuickNotes = notesByEntryId.get(snap.entry.id) ?? [];
    if (snap.logNotes.length > 0 || attachedQuickNotes.length > 0) {
      lines.push('## Notes');
      for (const n of snap.logNotes) {
        lines.push(`- **${formatUnitLabel(unitLabel, n.chapter)}:** ${n.text}`);
      }
      for (const qn of attachedQuickNotes) {
        lines.push(`- **${formatUnitLabel(unitLabel, qn.chapter)}:** ${qn.text}`);
      }
      lines.push('');
    }

    // Timeline events involving this entry up to chapter
    const entryEvents = index.events.filter(
      (ev) => ev.chapter <= chapter && ev.entryId === snap.entry.id,
    );
    if (entryEvents.length > 0) {
      lines.push('## Timeline');
      for (const ev of entryEvents) {
        const desc = ev.note ? `${ev.title} — ${ev.note}` : ev.title;
        lines.push(`- **${formatUnitLabel(unitLabel, ev.chapter)}:** ${desc}`);
      }
      lines.push('');
    }

    zipEntries.push({
      path: `${folder}/${noteTitle}.md`,
      content: encoder.encode(lines.join('\n')),
    });
  }

  // 2. Chapter timeline notes
  const eventsByChapter = new Map<number, typeof index.events>();
  for (const ev of index.events) {
    if (ev.chapter > chapter) continue;
    const list = eventsByChapter.get(ev.chapter) ?? [];
    list.push(ev);
    eventsByChapter.set(ev.chapter, list);
  }
  const sortedChapters = Array.from(eventsByChapter.keys()).sort((a, b) => a - b);
  for (const ch of sortedChapters) {
    const chEvents = eventsByChapter.get(ch) ?? [];
    const chTitle = `${unitLabel} ${ch}`;
    const lines: string[] = [`# ${chTitle}`, ''];
    for (const ev of chEvents) {
      const targetTitle = ev.entryId ? noteTitleByEntryId.get(ev.entryId) : null;
      const desc = ev.note ? `${ev.title} — ${ev.note}` : ev.title;
      lines.push(targetTitle ? `- [[${targetTitle}]]: ${desc}` : `- ${desc}`);
    }
    lines.push('');
    zipEntries.push({
      path: `Chapters/${sanitizeObsidianFilename(chTitle)}.md`,
      content: encoder.encode(lines.join('\n')),
    });
  }

  // 3. General unattached story notes
  if (generalNotes.length > 0) {
    const noteLines: string[] = [`# ${story.name} — Reading Notes`, ''];
    for (const n of generalNotes.slice().sort((a, b) => a.chapter - b.chapter)) {
      noteLines.push(`- **${formatUnitLabel(unitLabel, n.chapter)}:** ${n.text}`);
    }
    noteLines.push('');
    zipEntries.push({
      path: 'Notes/Story Notes.md',
      content: encoder.encode(noteLines.join('\n')),
    });
  }

  // 4. Vault README index with wikilinks
  const readme: string[] = [
    `# ${story.name}`,
    '',
    `> Obsidian Vault exported from Chronicle (Spoiler-safe as of **${chLabel}**)`,
    '',
    `- **Visible Entries:** ${snaps.length}`,
    `- **Active Connections:** ${links.length}`,
    `- **Logged ${story.vocabulary.unitPlural}:** ${sortedChapters.length}`,
    '',
  ];
  for (const [folder, titles] of entryNotesGroupedByKind.entries()) {
    readme.push(`## ${folder} (${titles.length})`);
    for (const t of titles.sort((a, b) => a.localeCompare(b))) {
      readme.push(`- [[${t}]]`);
    }
    readme.push('');
  }
  if (sortedChapters.length > 0) {
    readme.push(`## ${story.vocabulary.unitPlural}`);
    for (const ch of sortedChapters) {
      readme.push(`- [[${sanitizeObsidianFilename(`${unitLabel} ${ch}`)}]]`);
    }
    readme.push('');
  }
  if (generalNotes.length > 0) {
    readme.push('## Notes', '- [[Story Notes]]', '');
  }

  zipEntries.unshift({
    path: 'README.md',
    content: encoder.encode(readme.join('\n')),
  });

  return buildZipArchive(zipEntries);
}
