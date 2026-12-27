import type { ChronicleDatabase, PurgedStoryTombstone } from '../types/chronicle';
import {
  mergeDismissedSeedOrigins,
  mergeTombstones,
  resolveCanonicalSeedOrigin,
} from './storySyncEngine';

export interface CompactionStats {
  purgedStories: number;
  purgedEntries: number;
  purgedLogs: number;
  purgedNotes: number;
  purgedMedia: number;
  purgedMaps: number;
  strippedDuplicateDataUrls: number;
  prunedOrphanStoryKeys: number;
}

export interface CompactionResult {
  db: ChronicleDatabase;
  changed: boolean;
  stats: CompactionStats;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Collects every IndexedDB media `blobKey` that must NOT be pruned:
 * - Portraits, covers, and Atlas maps in active stories
 * - Portraits, covers, and Atlas maps in 30-day Binned stories & soft-deleted items (so Bin restore keeps images!)
 * - Portraits, covers, and Atlas maps referenced by any stored Safety Restore Point snapshot
 */
export function collectActiveMediaBlobKeys(
  db: ChronicleDatabase,
  extraSnapshots: ChronicleDatabase[] = [],
): Set<string> {
  const active = new Set<string>();

  const collectFromDb = (target: ChronicleDatabase) => {
    const knownStoryIds = new Set(target.stories.map((s) => s.id));
    for (const m of target.media ?? []) {
      if (knownStoryIds.has(m.storyId) && m.blobKey) {
        active.add(m.blobKey);
      }
    }
    for (const mp of target.storyMaps ?? []) {
      if (knownStoryIds.has(mp.storyId) && mp.imageBlobKey) {
        active.add(mp.imageBlobKey);
      }
    }
  };

  collectFromDb(db);
  for (const snap of extraSnapshots) {
    collectFromDb(snap);
  }

  return active;
}

/**
 * Safely compacts a ChronicleDatabase without losing any active user data:
 * 1. Permanently purges soft-deleted stories, entries, logs, notes, media, and maps whose
 *    `deletedAt` timestamp is older than `db.settings.binRetentionDays` (default 30 days).
 * 2. Strips redundant inline base64 `dataUrl` / `imageDataUrl` duplicates on MediaItems and
 *    StoryMaps that already have a verified `blobKey` / `imageBlobKey` in IndexedDB,
 *    preventing 2x image storage.
 * 3. Prunes orphaned `drafts` and `recentFormulas` keys belonging to purged stories.
 *
 * Returns the exact same `db` reference (`changed: false`) when nothing needs compaction
 * so callers can skip unnecessary React updates and IndexedDB writes.
 */
export function compactDatabase(
  db: ChronicleDatabase,
  nowMs: number = Date.now(),
): CompactionResult {
  const stats: CompactionStats = {
    purgedStories: 0,
    purgedEntries: 0,
    purgedLogs: 0,
    purgedNotes: 0,
    purgedMedia: 0,
    purgedMaps: 0,
    strippedDuplicateDataUrls: 0,
    prunedOrphanStoryKeys: 0,
  };

  const retentionDays = Math.max(1, db.settings?.binRetentionDays ?? 30);
  const cutoff = nowMs - retentionDays * MS_PER_DAY;
  const isExpired = (deletedAt: number | null | undefined): boolean =>
    typeof deletedAt === 'number' && deletedAt > 0 && deletedAt < cutoff;

  // Never purge the last remaining story
  const activeStories = db.stories.filter((s) => s.deletedAt === null);
  const purgedStoryIds = new Set<string>();
  const expiredTombstones: PurgedStoryTombstone[] = [];
  const expiredSeedOrigins: string[] = [];
  const nextStories = db.stories.filter((s) => {
    if (activeStories.length > 0 && isExpired(s.deletedAt)) {
      purgedStoryIds.add(s.id);
      stats.purgedStories++;
      const seedOrigin = resolveCanonicalSeedOrigin(s);
      const hasOtherCopy =
        seedOrigin !== null &&
        db.stories.some((other) => other.id !== s.id && resolveCanonicalSeedOrigin(other) === seedOrigin);
      expiredTombstones.push({
        storyId: s.id,
        title: s.name,
        templateOrigin: hasOtherCopy ? null : seedOrigin,
        purgedAt: nowMs,
      });
      if (seedOrigin && !hasOtherCopy) {
        expiredSeedOrigins.push(seedOrigin);
      }
      return false;
    }
    return true;
  });

  const liveStoryIds = new Set(nextStories.map((s) => s.id));

  const nextEntries = db.entries.filter((e) => {
    if (!liveStoryIds.has(e.storyId) || isExpired(e.deletedAt)) {
      stats.purgedEntries++;
      return false;
    }
    return true;
  });

  const referencedKindIds = new Set(nextEntries.map((e) => e.kindId));
  const nextKinds = db.kinds.filter((k) => {
    if (!liveStoryIds.has(k.storyId)) return false;
    // Only purge a soft-deleted Kind after retention expires AND no remaining entry still references it
    if (isExpired(k.deletedAt) && !referencedKindIds.has(k.id)) return false;
    return true;
  });

  const nextRelationTypes =
    purgedStoryIds.size > 0
      ? db.relationTypes.filter((r) => liveStoryIds.has(r.storyId))
      : db.relationTypes;

  const nextLayouts =
    purgedStoryIds.size > 0
      ? db.layouts.filter((l) => liveStoryIds.has(l.storyId))
      : db.layouts;

  const nextLogs = db.logs.filter((l) => {
    if (!liveStoryIds.has(l.storyId) || isExpired(l.deletedAt)) {
      stats.purgedLogs++;
      return false;
    }
    return true;
  });

  const nextNotes = db.notes.filter((n) => {
    if (!liveStoryIds.has(n.storyId) || isExpired(n.deletedAt)) {
      stats.purgedNotes++;
      return false;
    }
    return true;
  });

  const nextMedia = [];
  for (const m of db.media) {
    if (!liveStoryIds.has(m.storyId) || isExpired(m.deletedAt)) {
      stats.purgedMedia++;
      continue;
    }
    if (m.blobKey && m.dataUrl && m.dataUrl.startsWith('data:image/')) {
      stats.strippedDuplicateDataUrls++;
      nextMedia.push({ ...m, dataUrl: '' });
    } else {
      nextMedia.push(m);
    }
  }

  let nextStoryMaps = db.storyMaps;
  if (Array.isArray(db.storyMaps)) {
    const compactedMaps = [];
    let mapsChanged = false;
    for (const mp of db.storyMaps) {
      if (!liveStoryIds.has(mp.storyId) || isExpired(mp.deletedAt)) {
        stats.purgedMaps++;
        mapsChanged = true;
        continue;
      }
      if (mp.imageBlobKey && mp.imageDataUrl && mp.imageDataUrl.startsWith('data:image/')) {
        stats.strippedDuplicateDataUrls++;
        mapsChanged = true;
        compactedMaps.push({ ...mp, imageDataUrl: '' });
      } else {
        compactedMaps.push(mp);
      }
    }
    if (mapsChanged) {
      nextStoryMaps = compactedMaps;
    }
  }

  let nextDrafts = db.drafts;
  for (const key of Object.keys(db.drafts ?? {})) {
    if (!liveStoryIds.has(key) || !db.drafts[key]?.trim()) {
      if (nextDrafts === db.drafts) nextDrafts = { ...db.drafts };
      delete nextDrafts[key];
      stats.prunedOrphanStoryKeys++;
    }
  }

  let nextRecentFormulas = db.recentFormulas;
  for (const key of Object.keys(db.recentFormulas ?? {})) {
    if (
      !liveStoryIds.has(key) ||
      !Array.isArray(db.recentFormulas[key]) ||
      db.recentFormulas[key].length === 0
    ) {
      if (nextRecentFormulas === db.recentFormulas) {
        nextRecentFormulas = { ...db.recentFormulas };
      }
      delete nextRecentFormulas[key];
      stats.prunedOrphanStoryKeys++;
    }
  }

  const changed =
    stats.purgedStories > 0 ||
    stats.purgedEntries > 0 ||
    stats.purgedLogs > 0 ||
    stats.purgedNotes > 0 ||
    stats.purgedMedia > 0 ||
    stats.purgedMaps > 0 ||
    stats.strippedDuplicateDataUrls > 0 ||
    stats.prunedOrphanStoryKeys > 0;

  if (!changed) {
    return { db, changed: false, stats };
  }

  const nextSettings =
    expiredTombstones.length > 0 || expiredSeedOrigins.length > 0
      ? {
          ...db.settings,
          purgedStoryTombstones: mergeTombstones(
            db.settings?.purgedStoryTombstones,
            expiredTombstones,
          ),
          dismissedSeedOrigins: mergeDismissedSeedOrigins(
            db.settings?.dismissedSeedOrigins,
            expiredSeedOrigins,
          ),
        }
      : db.settings;

  return {
    changed: true,
    stats,
    db: {
      ...db,
      stories: nextStories,
      kinds: nextKinds,
      relationTypes: nextRelationTypes,
      layouts: nextLayouts,
      entries: nextEntries,
      logs: nextLogs,
      notes: nextNotes,
      media: nextMedia,
      storyMaps: nextStoryMaps,
      drafts: nextDrafts,
      recentFormulas: nextRecentFormulas,
      settings: nextSettings,
    },
  };
}
