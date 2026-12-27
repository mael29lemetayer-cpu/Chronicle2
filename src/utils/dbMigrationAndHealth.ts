/**
 * Versioned schema migration, normalization, integrity repair, and database health audit.
 * Guarantees older/future backups and IndexedDB records load safely without silent data loss.
 */
import type {
  AppSettings,
  ChronicleDatabase,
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

export const CURRENT_DB_SCHEMA_VERSION = 4;

export interface DatabaseMigrationResult {
  db: ChronicleDatabase | null;
  migratedFromVersion: number | null;
  repairs: string[];
  warnings: string[];
  error?: string;
}

export interface DatabaseHealthIssue {
  severity: 'error' | 'warning';
  code:
    | 'orphan_entries_missing_kind'
    | 'orphan_records_missing_story'
    | 'missing_media_blobs'
    | 'missing_map_blobs'
    | 'duplicate_ids'
    | 'story_without_active_kind'
    | 'dangling_active_story';
  message: string;
  count: number;
}

export interface DatabaseHealthReport {
  status: 'healthy' | 'warning' | 'needs_repair';
  checkedAt: number;
  summary: {
    activeStories: number;
    binnedStories: number;
    activeEntries: number;
    binnedEntries: number;
    activeLogs: number;
    activeNotes: number;
    activeMedia: number;
    activeMaps: number;
    missingMediaBlobs: number;
    orphanEntries: number;
    duplicateIds: number;
  };
  issues: DatabaseHealthIssue[];
}

function dedupeById<T extends { id: string }>(
  items: T[],
  label: string,
  repairs: string[],
): T[] {
  const seen = new Map<string, T>();
  let dupes = 0;
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    if (seen.has(item.id)) {
      dupes += 1;
    }
    seen.set(item.id, item);
  }
  if (dupes > 0) {
    repairs.push(`Removed ${dupes} duplicate ${label} record(s) with colliding IDs.`);
  }
  return Array.from(seen.values());
}

function buildFallbackRecoveredKind(storyId: string): Kind {
  return {
    id: `kind_recovered_${storyId}`,
    storyId,
    name: 'Recovered Entry',
    plural: 'Recovered Entries',
    icon: 'bookmark',
    color: '#6b7280',
    shape: 'rounded',
    sigil: 'R',
    nature: 'physical',
    isGroup: false,
    linkable: true,
    isTimeline: false,
    allowPortrait: true,
    fields: [],
    statusFieldId: null,
    summaryFieldId: null,
    librarySubtitleFieldId: null,
    inactiveValues: [],
    roleOptions: [],
    captureLayout: ['fields', 'relations', 'notes', 'description'],
    sheetLayout: [
      { id: 'sec_header', type: 'header', hidden: false, collapsed: false },
      { id: 'sec_desc', type: 'description', hidden: false, collapsed: false },
      { id: 'sec_fields', type: 'fields', hidden: false, collapsed: false },
      { id: 'sec_links', type: 'links', hidden: false, collapsed: false },
      { id: 'sec_notes', type: 'notes', hidden: false, collapsed: false },
      { id: 'sec_log', type: 'log', hidden: false, collapsed: false },
    ],
    peekLayout: [
      { type: 'status' },
      { type: 'summary' },
      { type: 'last_seen' },
    ],
    aiHint: '',
    sort: 999,
    deletedAt: null,
  };
}

function defaultSettings(): AppSettings {
  return {
    theme: 'light',
    showFutureEntries: false,
    binRetentionDays: 30,
    floatingArrowEnabled: true,
    floatingArrowSide: 'right',
    floatingArrowYPercent: 52,
    floatingArrowCompact: false,
    floatingArrowOpacity: 0.92,
    aiLastTestedAt: null,
    aiLastTestOk: false,
    mediaMaxPortraitPx: 512,
    mediaMaxMapPx: 2200,
    mediaQuality: 0.82,
    mediaIncludeInExport: false,
    mediaFolderName: null,
  };
}

/**
 * Safely migrates any v1–v4 ChronicleDatabase payload (or forward-compatible newer version)
 * to CURRENT_DB_SCHEMA_VERSION, normalizing missing collections and repairing broken references.
 */
export function migrateAndNormalizeDatabase(
  raw: unknown,
  fallbackSettings?: Partial<AppSettings>,
): DatabaseMigrationResult {
  const repairs: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return {
      db: null,
      migratedFromVersion: null,
      repairs,
      warnings,
      error: 'Database payload is empty or not an object.',
    };
  }

  const d = raw as Record<string, unknown>;
  const rawVersion = typeof d.version === 'number' && Number.isFinite(d.version) ? d.version : null;

  if (rawVersion === null || rawVersion < 1) {
    return {
      db: null,
      migratedFromVersion: null,
      repairs,
      warnings,
      error: 'Unrecognized database version.',
    };
  }

  if (rawVersion > CURRENT_DB_SCHEMA_VERSION) {
    warnings.push(
      `This backup was created with a newer schema version (v${rawVersion}). Loaded in compatibility mode; some newer fields may not be displayed yet.`,
    );
  }

  const rawStories = Array.isArray(d.stories) ? (d.stories as Story[]) : [];
  if (rawStories.length === 0) {
    return {
      db: null,
      migratedFromVersion: rawVersion,
      repairs,
      warnings,
      error: 'Database contains no stories.',
    };
  }

  const migratedFromVersion = rawVersion !== CURRENT_DB_SCHEMA_VERSION ? rawVersion : null;
  if (rawVersion < CURRENT_DB_SCHEMA_VERSION) {
    repairs.push(`Migrated database schema from v${rawVersion} to v${CURRENT_DB_SCHEMA_VERSION}.`);
  }

  // Normalize stories & chapter numbers
  const stories = dedupeById(rawStories, 'story', repairs).map((s) => {
    const readingChapter =
      typeof s.readingChapter === 'number' && Number.isFinite(s.readingChapter) && s.readingChapter >= 0
        ? s.readingChapter
        : 0;
    const viewChapter =
      typeof s.viewChapter === 'number' && Number.isFinite(s.viewChapter) && s.viewChapter >= 0
        ? s.viewChapter
        : readingChapter;
    return {
      ...s,
      readingChapter,
      viewChapter,
      deletedAt: typeof s.deletedAt === 'number' ? s.deletedAt : null,
      archived: Boolean(s.archived),
      liveFollow: s.liveFollow !== false,
    };
  });

  const storyIds = new Set(stories.map((s) => s.id));

  let kinds = dedupeById(
    Array.isArray(d.kinds) ? (d.kinds as Kind[]) : [],
    'kind',
    repairs,
  ).map((k) => ({
    ...k,
    fields: Array.isArray(k.fields) ? k.fields : [],
    inactiveValues: Array.isArray(k.inactiveValues) ? k.inactiveValues : [],
    roleOptions: Array.isArray(k.roleOptions) ? k.roleOptions : [],
    deletedAt: typeof k.deletedAt === 'number' ? k.deletedAt : null,
  }));

  const relationTypes = dedupeById(
    Array.isArray(d.relationTypes) ? (d.relationTypes as RelationType[]) : [],
    'relation type',
    repairs,
  );
  let entries = dedupeById(
    Array.isArray(d.entries) ? (d.entries as Entry[]) : [],
    'entry',
    repairs,
  );
  const logs = dedupeById(
    Array.isArray(d.logs) ? (d.logs as LogOp[]) : [],
    'log operation',
    repairs,
  );
  const notes = dedupeById(
    Array.isArray(d.notes) ? (d.notes as NoteItem[]) : [],
    'note',
    repairs,
  );
  const media = dedupeById(
    Array.isArray(d.media) ? (d.media as MediaItem[]) : [],
    'media item',
    repairs,
  );
  const storyMaps = dedupeById(
    Array.isArray(d.storyMaps) ? (d.storyMaps as StoryMap[]) : [],
    'story map',
    repairs,
  );
  const layouts = Array.isArray(d.layouts) ? (d.layouts as LayoutPosition[]) : [];

  // Repair any entries referencing a missing kindId so they never become invisible orphans
  const kindById = new Map(kinds.map((k) => [k.id, k]));
  const firstActiveKindByStory = new Map<string, string>();
  for (const k of kinds) {
    if (!k.deletedAt && !firstActiveKindByStory.has(k.storyId)) {
      firstActiveKindByStory.set(k.storyId, k.id);
    }
  }

  let repairedOrphanEntries = 0;
  entries = entries.map((e) => {
    if (!storyIds.has(e.storyId)) return e;
    if (kindById.has(e.kindId)) return e;
    repairedOrphanEntries += 1;
    let fallbackKindId = firstActiveKindByStory.get(e.storyId);
    if (!fallbackKindId) {
      const recovered = buildFallbackRecoveredKind(e.storyId);
      const recoveredNormalized = { ...recovered, deletedAt: null as number | null };
      kinds = [...kinds, recoveredNormalized];
      kindById.set(recoveredNormalized.id, recoveredNormalized);
      firstActiveKindByStory.set(e.storyId, recoveredNormalized.id);
      fallbackKindId = recoveredNormalized.id;
    }
    return { ...e, kindId: fallbackKindId };
  });
  if (repairedOrphanEntries > 0) {
    repairs.push(
      `Reattached ${repairedOrphanEntries} orphaned entry(s) whose Kind had been removed.`,
    );
  }

  // Ensure activeStoryId points to an existing non-deleted story (or first story)
  const rawActiveId = typeof d.activeStoryId === 'string' ? d.activeStoryId : '';
  const activeStoryValid = stories.some((s) => s.id === rawActiveId && s.deletedAt === null);
  const activeStoryId = activeStoryValid
    ? rawActiveId
    : stories.find((s) => s.deletedAt === null)?.id ?? stories[0].id;
  if (rawActiveId && rawActiveId !== activeStoryId) {
    repairs.push('Reset active story pointer to an available story.');
  }

  const rawSettings =
    d.settings && typeof d.settings === 'object' ? (d.settings as Partial<AppSettings>) : {};
  const mergedSettings: AppSettings = {
    ...defaultSettings(),
    ...(fallbackSettings ?? {}),
    ...rawSettings,
  };

  const normalized: ChronicleDatabase = {
    version: CURRENT_DB_SCHEMA_VERSION,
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
    userTemplates: Array.isArray(d.userTemplates) ? (d.userTemplates as ChronicleDatabase['userTemplates']) : [],
    userKindPresets: Array.isArray(d.userKindPresets)
      ? (d.userKindPresets as ChronicleDatabase['userKindPresets'])
      : [],
    userRelationPresets: Array.isArray(d.userRelationPresets)
      ? (d.userRelationPresets as ChronicleDatabase['userRelationPresets'])
      : [],
    recentFormulas:
      d.recentFormulas && typeof d.recentFormulas === 'object'
        ? (d.recentFormulas as Record<string, string[]>)
        : {},
    drafts:
      d.drafts && typeof d.drafts === 'object' ? (d.drafts as Record<string, string>) : {},
    dumpMetrics: Array.isArray(d.dumpMetrics)
      ? (d.dumpMetrics as ChronicleDatabase['dumpMetrics'])
      : [],
    appMemory:
      d.appMemory && typeof d.appMemory === 'object'
        ? (d.appMemory as ChronicleDatabase['appMemory'])
        : undefined,
    settings: mergedSettings,
  };

  return {
    db: normalized,
    migratedFromVersion,
    repairs,
    warnings,
  };
}

/**
 * Pure database integrity audit (optionally verifying every image blob key against IndexedDB).
 */
export function analyzeDatabaseHealth(
  db: ChronicleDatabase,
  storedBlobKeys?: Set<string>,
): DatabaseHealthReport {
  const issues: DatabaseHealthIssue[] = [];
  const storyIds = new Set(db.stories.map((s) => s.id));
  const kindIds = new Set(db.kinds.map((k) => k.id));

  const activeStories = db.stories.filter((s) => s.deletedAt === null);
  const binnedStories = db.stories.filter((s) => s.deletedAt !== null);
  const activeEntries = db.entries.filter((e) => e.deletedAt === null);
  const binnedEntries = db.entries.filter((e) => e.deletedAt !== null);
  const activeLogs = db.logs.filter((l) => l.deletedAt === null);
  const activeNotes = db.notes.filter((n) => n.deletedAt === null);
  const activeMedia = db.media.filter((m) => m.deletedAt === null);
  const activeMaps = (db.storyMaps ?? []).filter((m) => m.deletedAt === null);

  // 1. Check activeStoryId validity
  if (!db.stories.some((s) => s.id === db.activeStoryId && s.deletedAt === null)) {
    issues.push({
      severity: 'error',
      code: 'dangling_active_story',
      message: 'Active story pointer does not match an active story.',
      count: 1,
    });
  }

  // 2. Check entries missing a valid kindId
  let orphanEntries = 0;
  for (const e of db.entries) {
    if (storyIds.has(e.storyId) && !kindIds.has(e.kindId)) {
      orphanEntries += 1;
    }
  }
  if (orphanEntries > 0) {
    issues.push({
      severity: 'error',
      code: 'orphan_entries_missing_kind',
      message: `${orphanEntries} entry(s) reference a missing Kind definition.`,
      count: orphanEntries,
    });
  }

  // 3. Check records belonging to non-existent stories
  let orphanStoryRecords = 0;
  for (const e of db.entries) if (!storyIds.has(e.storyId)) orphanStoryRecords += 1;
  for (const l of db.logs) if (!storyIds.has(l.storyId)) orphanStoryRecords += 1;
  for (const n of db.notes) if (!storyIds.has(n.storyId)) orphanStoryRecords += 1;
  if (orphanStoryRecords > 0) {
    issues.push({
      severity: 'warning',
      code: 'orphan_records_missing_story',
      message: `${orphanStoryRecords} record(s) belong to a story that no longer exists.`,
      count: orphanStoryRecords,
    });
  }

  // 4. Check duplicate IDs
  const countDupes = (arr: Array<{ id: string }>) => {
    const s = new Set<string>();
    let d = 0;
    for (const item of arr) {
      if (s.has(item.id)) d += 1;
      s.add(item.id);
    }
    return d;
  };
  const duplicateIds =
    countDupes(db.stories) +
    countDupes(db.kinds) +
    countDupes(db.relationTypes) +
    countDupes(db.entries) +
    countDupes(db.logs) +
    countDupes(db.notes) +
    countDupes(db.media) +
    countDupes(db.storyMaps ?? []);
  if (duplicateIds > 0) {
    issues.push({
      severity: 'error',
      code: 'duplicate_ids',
      message: `${duplicateIds} duplicate record ID(s) detected.`,
      count: duplicateIds,
    });
  }

  // 5. Check active stories without any non-deleted Kind
  let storiesWithoutKind = 0;
  for (const st of activeStories) {
    const hasActiveKind = db.kinds.some((k) => k.storyId === st.id && !k.deletedAt);
    if (!hasActiveKind) storiesWithoutKind += 1;
  }
  if (storiesWithoutKind > 0) {
    issues.push({
      severity: 'error',
      code: 'story_without_active_kind',
      message: `${storiesWithoutKind} active story(s) have no active Kind definitions.`,
      count: storiesWithoutKind,
    });
  }

  // 6. Check missing image blobs (when storedBlobKeys provided)
  let missingMediaBlobs = 0;
  let missingMapBlobs = 0;
  if (storedBlobKeys) {
    for (const m of activeMedia) {
      if (m.blobKey && !storedBlobKeys.has(m.blobKey) && !m.dataUrl) {
        missingMediaBlobs += 1;
      }
    }
    for (const mp of activeMaps) {
      if (mp.imageBlobKey && !storedBlobKeys.has(mp.imageBlobKey) && !mp.imageDataUrl) {
        missingMapBlobs += 1;
      }
    }
    if (missingMediaBlobs > 0) {
      issues.push({
        severity: 'warning',
        code: 'missing_media_blobs',
        message: `${missingMediaBlobs} portrait/cover image(s) are missing their local image file (re-sync or re-import backup with images).`,
        count: missingMediaBlobs,
      });
    }
    if (missingMapBlobs > 0) {
      issues.push({
        severity: 'warning',
        code: 'missing_map_blobs',
        message: `${missingMapBlobs} Atlas map(s) are missing their local image file.`,
        count: missingMapBlobs,
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  return {
    status: hasError ? 'needs_repair' : hasWarning ? 'warning' : 'healthy',
    checkedAt: Date.now(),
    summary: {
      activeStories: activeStories.length,
      binnedStories: binnedStories.length,
      activeEntries: activeEntries.length,
      binnedEntries: binnedEntries.length,
      activeLogs: activeLogs.length,
      activeNotes: activeNotes.length,
      activeMedia: activeMedia.length,
      activeMaps: activeMaps.length,
      missingMediaBlobs: missingMediaBlobs + missingMapBlobs,
      orphanEntries,
      duplicateIds,
    },
    issues,
  };
}
