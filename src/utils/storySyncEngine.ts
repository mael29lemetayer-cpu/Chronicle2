/**
 * Unified Story Sync Reconciliation, Deduplication & 30-Day Bin Lifecycle Engine.
 *
 * Shared by BOTH Private GitHub Vault and Firebase Cloud Sync so:
 * - Built-in showcase stories never duplicate across PC, Phone APK, or app updates.
 * - Soft-deleted stories stay in a synced 30-day Story Bin across devices.
 * - Permanently purged stories (or 30-day auto-expired ones) record tombstones so
 *   GitHub Vault, Firebase Cloud, and other devices actually delete them instead of
 *   resurrecting or re-seeding them.
 */
import type {
  ChronicleDatabase,
  LayoutPosition,
  LogOp,
  PurgedStoryTombstone,
  Story,
} from '../types/chronicle';
import {
  GOLDEN_KAMUY_SEED_ORIGIN,
  LOTM_BOOK1_SEED_ORIGIN,
  MAGUS_SEED_ORIGIN,
} from '../data/storyFactory';

export const LOTM_VOL1_SEED_ORIGIN = 'Lord of the Mysteries — Vol. 1: Clown';
export const ASHEN_COAST_SEED_ORIGIN = 'Ashen Coast Campaign';

export const CANONICAL_SEED_STORY_IDS = {
  lotmVol1: 'story_seed_lotm_vol1',
  ashenCoast: 'story_seed_ashen_coast',
  magus: 'story_seed_magus_library',
  lotmBook1: 'story_seed_lotm_book1',
  goldenKamuy: 'story_seed_golden_kamuy',
} as const;

const MAX_TOMBSTONES = 100;

function normalizeTitle(raw: string | undefined | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014]+/g, '-')
    .replace(/\s+/g, ' ');
}

const KNOWN_SEED_TITLES: Record<string, string> = {
  [normalizeTitle(LOTM_VOL1_SEED_ORIGIN)]: LOTM_VOL1_SEED_ORIGIN,
  [normalizeTitle(ASHEN_COAST_SEED_ORIGIN)]: ASHEN_COAST_SEED_ORIGIN,
  [normalizeTitle('Magus of the Library')]: MAGUS_SEED_ORIGIN,
  [normalizeTitle(MAGUS_SEED_ORIGIN)]: MAGUS_SEED_ORIGIN,
  [normalizeTitle(LOTM_BOOK1_SEED_ORIGIN)]: LOTM_BOOK1_SEED_ORIGIN,
  [normalizeTitle('Golden Kamuy')]: GOLDEN_KAMUY_SEED_ORIGIN,
  [normalizeTitle(GOLDEN_KAMUY_SEED_ORIGIN)]: GOLDEN_KAMUY_SEED_ORIGIN,
};

const KNOWN_SEED_ORIGINS = new Set<string>([
  LOTM_VOL1_SEED_ORIGIN,
  ASHEN_COAST_SEED_ORIGIN,
  MAGUS_SEED_ORIGIN,
  LOTM_BOOK1_SEED_ORIGIN,
  GOLDEN_KAMUY_SEED_ORIGIN,
]);

/**
 * Resolves a story's canonical built-in showcase seed origin (even for older databases
 * where `templateOrigin` was left generic like "Lord of the Mysteries" or "Tabletop Campaign").
 */
export function resolveCanonicalSeedOrigin(story: Pick<Story, 'name' | 'templateOrigin'>): string | null {
  const normalizedName = normalizeTitle(story.name);
  const byTitle = KNOWN_SEED_TITLES[normalizedName];
  if (byTitle) return byTitle;
  // If a story has a known seed templateOrigin AND no custom title (or its title wasn't renamed to a custom story),
  // only treat it as that seed when the title isn't a distinct user-renamed copy.
  if (story.templateOrigin && KNOWN_SEED_ORIGINS.has(story.templateOrigin) && !normalizedName) {
    return story.templateOrigin;
  }
  return null;
}

/**
 * Checks if a built-in showcase story should NOT be auto-seeded on startup because the user
 * already has it (active or in the 30-day Story Bin) or previously deleted/dismissed it.
 */
export function isSeedStorySuppressed(db: ChronicleDatabase, seedOrigin: string): boolean {
  if (db.stories.some((s) => resolveCanonicalSeedOrigin(s) === seedOrigin)) {
    return true;
  }
  const dismissed = db.settings?.dismissedSeedOrigins ?? [];
  if (dismissed.includes(seedOrigin)) {
    return true;
  }
  const tombstones = db.settings?.purgedStoryTombstones ?? [];
  if (tombstones.some((t) => t.templateOrigin === seedOrigin)) {
    return true;
  }
  return false;
}

/**
 * Computes a richness score for a story so deduplication always keeps the copy with
 * more user progress, entries, logs, maps, portraits, and notes.
 */
export function getStoryContentScore(db: ChronicleDatabase, storyId: string): number {
  const story = db.stories.find((s) => s.id === storyId);
  const entryCount = db.entries.filter((e) => e.storyId === storyId && e.deletedAt === null).length;
  const logCount = db.logs.filter((l) => l.storyId === storyId && l.deletedAt === null).length;
  const noteCount = db.notes.filter((n) => n.storyId === storyId && n.deletedAt === null).length;
  const mediaCount = db.media.filter((m) => m.storyId === storyId && m.deletedAt === null).length;
  const mapCount = (db.storyMaps ?? []).filter(
    (sm) => sm.storyId === storyId && sm.deletedAt === null,
  ).length;
  const folioCount = story?.folioBoards?.length ?? 0;
  const presetCount = story?.capturePresets?.length ?? 0;
  const readingBonus = Math.min(500, story?.readingChapter ?? 0);
  const activeBonus = db.activeStoryId === storyId ? 1 : 0;

  return (
    entryCount * 20 +
    logCount * 2 +
    noteCount * 8 +
    mediaCount * 15 +
    mapCount * 25 +
    folioCount * 15 +
    presetCount * 5 +
    readingBonus +
    activeBonus
  );
}

function getStoryEntrySignature(db: ChronicleDatabase, storyId: string): Set<string> {
  const names = new Set<string>();
  for (const e of db.entries) {
    if (e.storyId === storyId && e.deletedAt === null) {
      names.add(normalizeTitle(e.name));
    }
  }
  return names;
}

function areStoriesNearIdenticalClones(
  db: ChronicleDatabase,
  a: Story,
  b: Story,
): boolean {
  const seedA = resolveCanonicalSeedOrigin(a);
  const seedB = resolveCanonicalSeedOrigin(b);
  if (seedA && seedB && seedA === seedB) return true;

  if (normalizeTitle(a.name) !== normalizeTitle(b.name)) return false;

  const entriesA = getStoryEntrySignature(db, a.id);
  const entriesB = getStoryEntrySignature(db, b.id);

  // Two identically-named stories that are both empty with same Kind names are sync clones
  if (entriesA.size === 0 && entriesB.size === 0) {
    const kindsA = db.kinds
      .filter((k) => k.storyId === a.id)
      .map((k) => normalizeTitle(k.name))
      .sort()
      .join('|');
    const kindsB = db.kinds
      .filter((k) => k.storyId === b.id)
      .map((k) => normalizeTitle(k.name))
      .sort()
      .join('|');
    return kindsA === kindsB;
  }

  if (entriesA.size === 0 || entriesB.size === 0) return false;

  let overlap = 0;
  for (const name of entriesA) {
    if (entriesB.has(name)) overlap++;
  }
  const smaller = Math.min(entriesA.size, entriesB.size);
  return smaller > 0 && overlap / smaller >= 0.7;
}

export interface DuplicateStoryGroup {
  key: string;
  reason: 'seed_origin' | 'matching_content';
  keepStory: Story;
  duplicates: Story[];
}

/**
 * Detects duplicate stories in the active library (e.g., 2x showcase copies from PC + Phone merges).
 */
export function findDuplicateStoryGroups(db: ChronicleDatabase): DuplicateStoryGroup[] {
  const activeStories = db.stories.filter((s) => s.deletedAt === null);
  if (activeStories.length <= 1) return [];

  const visited = new Set<string>();
  const groups: DuplicateStoryGroup[] = [];

  for (let i = 0; i < activeStories.length; i++) {
    const base = activeStories[i];
    if (visited.has(base.id)) continue;

    const cluster: Story[] = [base];
    const baseSeed = resolveCanonicalSeedOrigin(base);
    let reason: 'seed_origin' | 'matching_content' = baseSeed ? 'seed_origin' : 'matching_content';

    for (let j = i + 1; j < activeStories.length; j++) {
      const candidate = activeStories[j];
      if (visited.has(candidate.id)) continue;
      if (areStoriesNearIdenticalClones(db, base, candidate)) {
        cluster.push(candidate);
        visited.add(candidate.id);
        if (!baseSeed || resolveCanonicalSeedOrigin(candidate) !== baseSeed) {
          reason = 'matching_content';
        }
      }
    }

    visited.add(base.id);

    if (cluster.length > 1) {
      // Pick the richest copy (ties prefer currently active story, then canonical seed ID, then oldest created)
      cluster.sort((a, b) => {
        const scoreDiff = getStoryContentScore(db, b.id) - getStoryContentScore(db, a.id);
        if (scoreDiff !== 0) return scoreDiff;
        const aCanonical = a.id.startsWith('story_seed_') ? 1 : 0;
        const bCanonical = b.id.startsWith('story_seed_') ? 1 : 0;
        if (aCanonical !== bCanonical) return bCanonical - aCanonical;
        return a.createdAt - b.createdAt;
      });
      groups.push({
        key: baseSeed ?? `title:${normalizeTitle(base.name)}`,
        reason,
        keepStory: cluster[0],
        duplicates: cluster.slice(1),
      });
    }
  }

  return groups;
}

export function mergeTombstones(
  a: PurgedStoryTombstone[] = [],
  b: PurgedStoryTombstone[] = [],
): PurgedStoryTombstone[] {
  const map = new Map<string, PurgedStoryTombstone>();
  for (const item of [...a, ...b]) {
    if (!item || !item.storyId) continue;
    const prev = map.get(item.storyId);
    if (!prev || item.purgedAt > prev.purgedAt) {
      map.set(item.storyId, {
        storyId: item.storyId,
        title: (item.title || 'Deleted Story').slice(0, 120),
        templateOrigin: item.templateOrigin ?? null,
        purgedAt: typeof item.purgedAt === 'number' ? item.purgedAt : Date.now(),
      });
    }
  }
  return Array.from(map.values())
    .sort((x, y) => y.purgedAt - x.purgedAt)
    .slice(0, MAX_TOMBSTONES);
}

export function mergeDismissedSeedOrigins(
  a: string[] = [],
  b: string[] = [],
): string[] {
  return Array.from(new Set([...a, ...b].filter(Boolean))).slice(0, 50);
}

/**
 * Strips one or more story IDs completely from every collection in a ChronicleDatabase.
 */
export function removeStoriesFromDb(
  db: ChronicleDatabase,
  storyIdsToRemove: Set<string>,
  remapActiveToId?: string,
): ChronicleDatabase {
  if (storyIdsToRemove.size === 0) return db;

  const stories = db.stories.filter((s) => !storyIdsToRemove.has(s.id));
  const nextDrafts = { ...db.drafts };
  const nextRecent = { ...db.recentFormulas };
  for (const id of storyIdsToRemove) {
    delete nextDrafts[id];
    delete nextRecent[id];
  }

  let nextActiveId = db.activeStoryId;
  if (storyIdsToRemove.has(nextActiveId)) {
    if (remapActiveToId && stories.some((s) => s.id === remapActiveToId && s.deletedAt === null)) {
      nextActiveId = remapActiveToId;
    } else {
      nextActiveId =
        stories.find((s) => s.deletedAt === null)?.id ?? stories[0]?.id ?? db.activeStoryId;
    }
  }

  return {
    ...db,
    activeStoryId: nextActiveId,
    stories,
    kinds: db.kinds.filter((k) => !storyIdsToRemove.has(k.storyId)),
    relationTypes: db.relationTypes.filter((r) => !storyIdsToRemove.has(r.storyId)),
    entries: db.entries.filter((e) => !storyIdsToRemove.has(e.storyId)),
    logs: db.logs.filter((l) => !storyIdsToRemove.has(l.storyId)),
    notes: db.notes.filter((n) => !storyIdsToRemove.has(n.storyId)),
    media: db.media.filter((m) => !storyIdsToRemove.has(m.storyId)),
    storyMaps: (db.storyMaps ?? []).filter((sm) => !storyIdsToRemove.has(sm.storyId)),
    layouts: db.layouts.filter((l) => !storyIdsToRemove.has(l.storyId)),
    drafts: nextDrafts,
    recentFormulas: nextRecent,
  };
}

/**
 * Collapses duplicate active stories down to the richest copy of each.
 * Optionally records tombstones for removed duplicate story IDs so GitHub Vault & Cloud Sync
 * also delete those duplicate files instead of re-importing them on next sync.
 */
export function deduplicateDatabaseStories(
  db: ChronicleDatabase,
  options?: { recordTombstones?: boolean; nowMs?: number },
): {
  db: ChronicleDatabase;
  removedStoryIds: string[];
  removedCount: number;
  groups: DuplicateStoryGroup[];
} {
  const groups = findDuplicateStoryGroups(db);
  if (groups.length === 0) {
    return { db, removedStoryIds: [], removedCount: 0, groups: [] };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const removeIds = new Set<string>();
  const newTombstones: PurgedStoryTombstone[] = [];
  let remapActiveToId: string | undefined;

  for (const g of groups) {
    for (const dup of g.duplicates) {
      removeIds.add(dup.id);
      if (db.activeStoryId === dup.id) {
        remapActiveToId = g.keepStory.id;
      }
      if (options?.recordTombstones) {
        // Record storyId tombstone ONLY (templateOrigin: null) because the winning copy is kept!
        newTombstones.push({
          storyId: dup.id,
          title: dup.name,
          templateOrigin: null,
          purgedAt: nowMs,
        });
      }
    }
  }

  let nextDb = removeStoriesFromDb(db, removeIds, remapActiveToId);
  if (options?.recordTombstones && newTombstones.length > 0) {
    nextDb = {
      ...nextDb,
      settings: {
        ...nextDb.settings,
        purgedStoryTombstones: mergeTombstones(
          nextDb.settings.purgedStoryTombstones,
          newTombstones,
        ),
      },
    };
  }

  return {
    db: nextDb,
    removedStoryIds: Array.from(removeIds),
    removedCount: removeIds.size,
    groups,
  };
}

/**
 * Moves a story into the 30-day Story Bin (synced across GitHub Vault & Firebase Cloud).
 */
export function softDeleteStoryInDb(
  db: ChronicleDatabase,
  storyId: string,
  nowMs: number = Date.now(),
): ChronicleDatabase {
  const target = db.stories.find((s) => s.id === storyId);
  if (!target) return db;

  const remaining = db.stories.filter((s) => s.id !== storyId && s.deletedAt === null);
  const seedOrigin = resolveCanonicalSeedOrigin(target);
  const otherLiveCopy =
    seedOrigin !== null &&
    remaining.some((s) => resolveCanonicalSeedOrigin(s) === seedOrigin);

  const nextDismissed =
    seedOrigin && !otherLiveCopy
      ? mergeDismissedSeedOrigins(db.settings.dismissedSeedOrigins, [seedOrigin])
      : db.settings.dismissedSeedOrigins;

  return {
    ...db,
    activeStoryId:
      db.activeStoryId === storyId && remaining[0] ? remaining[0].id : db.activeStoryId,
    stories: db.stories.map((s) =>
      s.id === storyId ? { ...s, deletedAt: nowMs } : s,
    ),
    settings:
      nextDismissed !== db.settings.dismissedSeedOrigins
        ? { ...db.settings, dismissedSeedOrigins: nextDismissed }
        : db.settings,
  };
}

/**
 * Restores a soft-deleted story from the 30-day Story Bin.
 */
export function restoreStoryFromBinInDb(
  db: ChronicleDatabase,
  storyId: string,
): ChronicleDatabase {
  const target = db.stories.find((s) => s.id === storyId);
  if (!target) return db;

  const seedOrigin = resolveCanonicalSeedOrigin(target);
  const nextDismissed = seedOrigin
    ? (db.settings.dismissedSeedOrigins ?? []).filter((o) => o !== seedOrigin)
    : db.settings.dismissedSeedOrigins;
  const nextTombstones = (db.settings.purgedStoryTombstones ?? []).filter(
    (t) => t.storyId !== storyId && (!seedOrigin || t.templateOrigin !== seedOrigin),
  );

  return {
    ...db,
    stories: db.stories.map((s) =>
      s.id === storyId ? { ...s, deletedAt: null } : s,
    ),
    settings: {
      ...db.settings,
      dismissedSeedOrigins: nextDismissed,
      purgedStoryTombstones: nextTombstones,
    },
  };
}

/**
 * Permanently purges a story from the local database AND records a synced tombstone so
 * GitHub Vault, Firebase Cloud, and other devices delete it cleanly instead of resurrecting it.
 */
export function permanentlyPurgeStoryFromDb(
  db: ChronicleDatabase,
  storyId: string,
  nowMs: number = Date.now(),
): { db: ChronicleDatabase; purged: boolean; tombstone: PurgedStoryTombstone | null } {
  const target = db.stories.find((s) => s.id === storyId);
  if (!target) return { db, purged: false, tombstone: null };

  // Safety guard: never purge the last active story
  const remainingActive = db.stories.filter((s) => s.id !== storyId && s.deletedAt === null);
  if (target.deletedAt === null && remainingActive.length === 0) {
    return { db, purged: false, tombstone: null };
  }

  const seedOrigin = resolveCanonicalSeedOrigin(target);
  const hasAnotherCopyOfSeed =
    seedOrigin !== null &&
    db.stories.some((s) => s.id !== storyId && resolveCanonicalSeedOrigin(s) === seedOrigin);

  const tombstone: PurgedStoryTombstone = {
    storyId: target.id,
    title: target.name,
    templateOrigin: hasAnotherCopyOfSeed ? null : seedOrigin,
    purgedAt: nowMs,
  };

  let nextDb = removeStoriesFromDb(db, new Set([storyId]));
  nextDb = {
    ...nextDb,
    settings: {
      ...nextDb.settings,
      dismissedSeedOrigins:
        seedOrigin && !hasAnotherCopyOfSeed
          ? mergeDismissedSeedOrigins(nextDb.settings.dismissedSeedOrigins, [seedOrigin])
          : nextDb.settings.dismissedSeedOrigins,
      purgedStoryTombstones: mergeTombstones(nextDb.settings.purgedStoryTombstones, [tombstone]),
    },
  };

  return { db: nextDb, purged: true, tombstone };
}

/**
 * Computes remaining retention days for a soft-deleted story in the Story Bin.
 */
export function getRemainingBinDays(
  deletedAt: number,
  retentionDays: number = 30,
  nowMs: number = Date.now(),
): number {
  const safeRetention = Math.max(1, retentionDays || 30);
  const elapsedMs = Math.max(0, nowMs - deletedAt);
  const remainingMs = safeRetention * 24 * 60 * 60 * 1000 - elapsedMs;
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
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

function mergeLogsById(primary: LogOp[], secondary: LogOp[]): LogOp[] {
  const byId = new Map<string, LogOp>();
  for (const l of primary) byId.set(l.id, l);
  for (const l of secondary) {
    const existing = byId.get(l.id);
    if (!existing) {
      byId.set(l.id, l);
    } else {
      const existingTs = Math.max(existing.editedAt ?? 0, existing.deletedAt ?? 0);
      const incomingTs = Math.max(l.editedAt ?? 0, l.deletedAt ?? 0);
      if (incomingTs > existingTs) {
        byId.set(l.id, l);
      }
    }
  }
  return Array.from(byId.values());
}

function mergeSoftDeletableById<T extends { id: string; deletedAt?: number | null; updatedAt?: number }>(
  primary: T[],
  secondary: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const item of primary) byId.set(item.id, item);
  for (const item of secondary) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
    } else {
      const existingTs = Math.max(existing.updatedAt ?? 0, existing.deletedAt ?? 0);
      const incomingTs = Math.max(item.updatedAt ?? 0, item.deletedAt ?? 0);
      if (incomingTs > existingTs) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values());
}

function mergeLayoutsByEntry(
  primary: LayoutPosition[],
  secondary: LayoutPosition[],
): LayoutPosition[] {
  const seen = new Set(primary.map((l) => `${l.storyId}:${l.entryId}`));
  const out = [...primary];
  for (const item of secondary) {
    const k = `${item.storyId}:${item.entryId}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(item);
    }
  }
  return out;
}

function mergeSharedStoryMetadata(remoteStory: Story, localStory: Story): Story {
  // Keep remote as primary while preserving any unique local boards, presets, views, and higher reading progress
  return {
    ...remoteStory,
    readingChapter: Math.max(remoteStory.readingChapter ?? 0, localStory.readingChapter ?? 0),
    capturePresets: mergeUniqueById(
      remoteStory.capturePresets ?? [],
      localStory.capturePresets ?? [],
    ),
    savedViews: mergeUniqueById(remoteStory.savedViews ?? [], localStory.savedViews ?? []),
    folioFolders: mergeUniqueById(remoteStory.folioFolders ?? [], localStory.folioFolders ?? []),
    folioBoards: mergeUniqueById(remoteStory.folioBoards ?? [], localStory.folioBoards ?? []),
    savedConsoleQueries: mergeUniqueById(
      remoteStory.savedConsoleQueries ?? [],
      localStory.savedConsoleQueries ?? [],
    ),
  };
}

/**
 * Unified bi-directional sync reconciliation shared by BOTH GitHub Vault and Firebase Cloud Sync.
 *
 * Rules:
 * 1. Tombstones propagate everywhere: if either device permanently purged a story ID
 *    (or dismissed a showcase seed origin and has no active copy), the other device drops it.
 * 2. Soft-deleted stories (30-day Story Bin) are preserved and synced across devices.
 * 3. Matching stories (same storyId) perform lossless op-level & record-level merging so
 *    offline edits made on BOTH PC and Phone to the same story are preserved without overwrite!
 * 4. Matching clones / canonical seed stories are NEVER duplicated—only one copy survives.
 * 5. Truly unique local stories (not on remote and not tombstoned/freshly-seeded) are kept.
 */
export function reconcileDatabasesForSync(
  localDb: ChronicleDatabase,
  remoteDb: ChronicleDatabase,
  options?: { seededStoryIds?: Set<string>; nowMs?: number },
): ChronicleDatabase {
  const seededStoryIds = options?.seededStoryIds ?? new Set<string>();
  const nowMs = options?.nowMs ?? Date.now();

  // 1. Merge tombstones & dismissed seed origins from both sides
  const unifiedTombstones = mergeTombstones(
    remoteDb.settings?.purgedStoryTombstones,
    localDb.settings?.purgedStoryTombstones,
  );
  const tombstonedIds = new Set(unifiedTombstones.map((t) => t.storyId));

  const remoteActiveSeeds = new Set(
    remoteDb.stories
      .filter((s) => s.deletedAt === null && !tombstonedIds.has(s.id))
      .map((s) => resolveCanonicalSeedOrigin(s))
      .filter((o): o is string => Boolean(o)),
  );
  const localActiveSeeds = new Set(
    localDb.stories
      .filter((s) => s.deletedAt === null && !tombstonedIds.has(s.id))
      .map((s) => resolveCanonicalSeedOrigin(s))
      .filter((o): o is string => Boolean(o)),
  );
  const tombstonedSeedOrigins = new Set(
    unifiedTombstones
      .map((t) => t.templateOrigin)
      .filter((o): o is string => Boolean(o)),
  );
  const unifiedDismissedSeeds = mergeDismissedSeedOrigins(
    remoteDb.settings?.dismissedSeedOrigins,
    localDb.settings?.dismissedSeedOrigins,
  );

  // Filter remote stories against permanent tombstones
  const keptRemoteStories = remoteDb.stories.filter((s) => !tombstonedIds.has(s.id));
  const remoteStoryIds = new Set(keptRemoteStories.map((s) => s.id));
  const remoteSeedOrigins = new Set(
    keptRemoteStories
      .map((s) => resolveCanonicalSeedOrigin(s))
      .filter((o): o is string => Boolean(o)),
  );

  // Start from remoteDb (pruned of tombstoned story IDs)
  const removedFromRemote = new Set(
    remoteDb.stories.filter((s) => tombstonedIds.has(s.id)).map((s) => s.id),
  );
  const baseDb = removeStoriesFromDb(remoteDb, removedFromRemote);

  // Identify shared story IDs present on both devices (non-tombstoned) for lossless op-level merging
  const localStoryById = new Map(localDb.stories.map((s) => [s.id, s]));
  const sharedStoryIds = new Set(
    baseDb.stories
      .filter((rs) => localStoryById.has(rs.id) && !seededStoryIds.has(rs.id))
      .map((rs) => rs.id),
  );

  const mergedBaseStories = baseDb.stories.map((rs) => {
    const ls = sharedStoryIds.has(rs.id) ? localStoryById.get(rs.id) : undefined;
    if (!ls || rs.deletedAt !== null || ls.deletedAt !== null) return rs;
    return mergeSharedStoryMetadata(rs, ls);
  });

  // Preserve truly unique local active/binned stories that aren't duplicates of any remote story
  const uniqueLocalStories = localDb.stories.filter((localStory) => {
    if (tombstonedIds.has(localStory.id)) return false;
    if (remoteStoryIds.has(localStory.id)) return false;
    if (seededStoryIds.has(localStory.id)) return false;

    const seedOrigin = resolveCanonicalSeedOrigin(localStory);
    if (seedOrigin) {
      if (remoteSeedOrigins.has(seedOrigin)) return false;
      if (
        tombstonedSeedOrigins.has(seedOrigin) ||
        (remoteDb.settings?.dismissedSeedOrigins ?? []).includes(seedOrigin)
      ) {
        return false;
      }
    }

    const isCloneOfRemote = keptRemoteStories.some((rs) => {
      if (normalizeTitle(rs.name) !== normalizeTitle(localStory.name)) return false;
      const localEntryNames = getStoryEntrySignature(localDb, localStory.id);
      const remoteEntryNames = getStoryEntrySignature(remoteDb, rs.id);
      if (localEntryNames.size === 0 && remoteEntryNames.size === 0) return true;
      if (localEntryNames.size === 0 || remoteEntryNames.size === 0) return false;
      let overlap = 0;
      for (const n of localEntryNames) {
        if (remoteEntryNames.has(n)) overlap++;
      }
      return overlap / Math.min(localEntryNames.size, remoteEntryNames.size) >= 0.7;
    });
    if (isCloneOfRemote) return false;

    return true;
  });

  const mergeableLocalStoryIds = new Set<string>([
    ...Array.from(sharedStoryIds),
    ...uniqueLocalStories.map((s) => s.id),
  ]);
  const combinedStories = [...mergedBaseStories, ...uniqueLocalStories];

  // Clean up dismissedSeedOrigins if a seed is actually active in the final combined list
  const finalActiveSeeds = new Set(
    combinedStories
      .filter((s) => s.deletedAt === null)
      .map((s) => resolveCanonicalSeedOrigin(s))
      .filter((o): o is string => Boolean(o)),
  );
  const finalDismissedSeeds = unifiedDismissedSeeds.filter((o) => !finalActiveSeeds.has(o));
  for (const s of combinedStories) {
    if (s.deletedAt !== null) {
      const origin = resolveCanonicalSeedOrigin(s);
      if (origin && !finalActiveSeeds.has(origin) && !finalDismissedSeeds.includes(origin)) {
        finalDismissedSeeds.push(origin);
      }
    }
  }
  void remoteActiveSeeds;
  void localActiveSeeds;

  const preferredActive = baseDb.activeStoryId || localDb.activeStoryId;
  const activeStoryId = combinedStories.some(
    (s) => s.id === preferredActive && s.deletedAt === null,
  )
    ? preferredActive
    : combinedStories.find((s) => s.deletedAt === null)?.id ??
      combinedStories[0]?.id ??
      localDb.activeStoryId;

  const merged: ChronicleDatabase = {
    ...baseDb,
    activeStoryId,
    stories: combinedStories,
    kinds: mergeSoftDeletableById(
      baseDb.kinds,
      localDb.kinds.filter((k) => mergeableLocalStoryIds.has(k.storyId)),
    ),
    relationTypes: mergeUniqueById(
      baseDb.relationTypes,
      localDb.relationTypes.filter((r) => mergeableLocalStoryIds.has(r.storyId)),
    ),
    entries: mergeSoftDeletableById(
      baseDb.entries,
      localDb.entries.filter((e) => mergeableLocalStoryIds.has(e.storyId)),
    ),
    logs: mergeLogsById(
      baseDb.logs,
      localDb.logs.filter((l) => mergeableLocalStoryIds.has(l.storyId)),
    ),
    notes: mergeSoftDeletableById(
      baseDb.notes,
      localDb.notes.filter((n) => mergeableLocalStoryIds.has(n.storyId)),
    ),
    media: mergeSoftDeletableById(
      baseDb.media,
      localDb.media.filter((m) => mergeableLocalStoryIds.has(m.storyId)),
    ),
    storyMaps: mergeSoftDeletableById(
      baseDb.storyMaps ?? [],
      (localDb.storyMaps ?? []).filter((sm) => mergeableLocalStoryIds.has(sm.storyId)),
    ),
    layouts: mergeLayoutsByEntry(
      baseDb.layouts,
      localDb.layouts.filter((l) => mergeableLocalStoryIds.has(l.storyId)),
    ),
    userTemplates: mergeUniqueById(baseDb.userTemplates ?? [], localDb.userTemplates ?? []),
    userKindPresets: mergeUniqueById(baseDb.userKindPresets ?? [], localDb.userKindPresets ?? []),
    userRelationPresets: mergeUniqueById(
      baseDb.userRelationPresets ?? [],
      localDb.userRelationPresets ?? [],
    ),
    settings: {
      ...baseDb.settings,
      dismissedSeedOrigins: finalDismissedSeeds,
      purgedStoryTombstones: unifiedTombstones,
    },
  };

  // Final invariant pass: collapse any duplicate copies that slipped in from legacy syncs
  return deduplicateDatabaseStories(merged, { recordTombstones: true, nowMs }).db;
}
