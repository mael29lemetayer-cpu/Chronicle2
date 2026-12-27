import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import {
  analyzeDatabaseHealth,
  CURRENT_DB_SCHEMA_VERSION,
  migrateAndNormalizeDatabase,
} from './dbMigrationAndHealth';
import { collectActiveMediaBlobKeys, compactDatabase } from './storageCompaction';
import type { ChronicleDatabase } from '../types/chronicle';

test('migrateAndNormalizeDatabase migrates v3 backups, repairs orphan entries, dedupes IDs, and fixes activeStoryId', () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  const entry = base.entries.find((e) => e.storyId === story.id)!;

  const legacyV3 = {
    ...base,
    version: 3,
    activeStoryId: 'non_existent_story',
    entries: [
      ...base.entries,
      // Duplicate ID
      { ...entry },
      // Entry pointing to deleted/missing kindId
      {
        ...entry,
        id: 'entry_orphan_test',
        name: 'Orphaned Character',
        kindId: 'kind_does_not_exist',
      },
    ],
  };

  const res = migrateAndNormalizeDatabase(legacyV3);
  assert.ok(res.db, 'v3 database should migrate cleanly');
  assert.equal(res.db.version, CURRENT_DB_SCHEMA_VERSION);
  assert.equal(res.migratedFromVersion, 3);
  assert.equal(res.db.activeStoryId, story.id);
  assert.ok(res.repairs.length >= 3, 'should log migration, dedupe, orphan, and activeStory repairs');

  const repairedOrphan = res.db.entries.find((e) => e.id === 'entry_orphan_test');
  assert.ok(repairedOrphan);
  assert.notEqual(repairedOrphan.kindId, 'kind_does_not_exist');
  assert.ok(
    res.db.kinds.some((k) => k.id === repairedOrphan.kindId),
    'repaired orphan entry must point to a real Kind',
  );
});

test('migrateAndNormalizeDatabase loads future schema version with compatibility warning instead of wiping data', () => {
  const base = createInitialDatabase();
  const future = { ...base, version: CURRENT_DB_SCHEMA_VERSION + 1 };
  const res = migrateAndNormalizeDatabase(future);
  assert.ok(res.db);
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /newer schema version/i);
});

test('analyzeDatabaseHealth detects missing blobs, orphan entries, and reports healthy when clean', () => {
  const base = createInitialDatabase();
  const story = base.stories[0];

  const cleanReport = analyzeDatabaseHealth(base, new Set());
  assert.equal(cleanReport.status, 'healthy');
  assert.equal(cleanReport.issues.length, 0);

  const brokenDb: ChronicleDatabase = {
    ...base,
    entries: [
      ...base.entries,
      {
        id: 'entry_bad_kind',
        storyId: story.id,
        kindId: 'missing_kind_id',
        name: 'Ghost',
        pinned: false,
        minor: false,
        createdAt: Date.now(),
        deletedAt: null,
      },
    ],
    media: [
      ...base.media,
      {
        id: 'media_missing_blob',
        storyId: story.id,
        entryId: base.entries[0].id,
        chapter: 1,
        caption: 'Lost Portrait',
        dataUrl: '',
        blobKey: 'portrait_missing_123',
        createdAt: Date.now(),
        deletedAt: null,
      },
    ],
  };

  const brokenReport = analyzeDatabaseHealth(brokenDb, new Set(['some_other_key']));
  assert.equal(brokenReport.status, 'needs_repair');
  assert.equal(brokenReport.summary.orphanEntries, 1);
  assert.equal(brokenReport.summary.missingMediaBlobs, 1);
  assert.ok(brokenReport.issues.some((i) => i.code === 'orphan_entries_missing_kind'));
  assert.ok(brokenReport.issues.some((i) => i.code === 'missing_media_blobs'));
});

test('collectActiveMediaBlobKeys protects binned stories, soft-deleted media, and Safety Restore Points from pruning', () => {
  const base = createInitialDatabase();
  const activeStory = base.stories[0];
  const binnedStory = { ...base.stories[1], deletedAt: Date.now() - 1000 };

  const currentDb: ChronicleDatabase = {
    ...base,
    stories: [activeStory, binnedStory],
    media: [
      {
        id: 'm_active',
        storyId: activeStory.id,
        entryId: 'e1',
        chapter: 1,
        caption: 'Active',
        dataUrl: '',
        blobKey: 'blob_active',
        createdAt: 1,
        deletedAt: null,
      },
      {
        id: 'm_soft_deleted',
        storyId: activeStory.id,
        entryId: 'e1',
        chapter: 1,
        caption: 'In Bin',
        dataUrl: '',
        blobKey: 'blob_binned_item',
        createdAt: 1,
        deletedAt: Date.now() - 500,
      },
      {
        id: 'm_binned_story',
        storyId: binnedStory.id,
        entryId: 'e2',
        chapter: 1,
        caption: 'Binned Story Portrait',
        dataUrl: '',
        blobKey: 'blob_binned_story',
        createdAt: 1,
        deletedAt: null,
      },
    ],
  };

  const safetySnapshotDb: ChronicleDatabase = {
    ...base,
    media: [
      {
        id: 'm_snap_only',
        storyId: activeStory.id,
        entryId: 'e1',
        chapter: 1,
        caption: 'Old Portrait in Snapshot',
        dataUrl: '',
        blobKey: 'blob_snapshot_only',
        createdAt: 1,
        deletedAt: null,
      },
    ],
  };

  const protectedKeys = collectActiveMediaBlobKeys(currentDb, [safetySnapshotDb]);
  assert.equal(protectedKeys.has('blob_active'), true);
  assert.equal(protectedKeys.has('blob_binned_item'), true);
  assert.equal(protectedKeys.has('blob_binned_story'), true);
  assert.equal(protectedKeys.has('blob_snapshot_only'), true);
});

test('compactDatabase preserves soft-deleted Kinds while binned entries exist and purges them after retention expires', () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  const targetKind = base.kinds.find((k) => k.storyId === story.id)!;
  const now = Date.now();
  const recentDelete = now - 2 * 24 * 60 * 60 * 1000;
  const expiredDelete = now - 45 * 24 * 60 * 60 * 1000;

  const recentDb: ChronicleDatabase = {
    ...base,
    kinds: base.kinds.map((k) => (k.id === targetKind.id ? { ...k, deletedAt: recentDelete } : k)),
    entries: base.entries.map((e) =>
      e.kindId === targetKind.id ? { ...e, deletedAt: recentDelete } : e,
    ),
  };

  const kept = compactDatabase(recentDb, now);
  assert.ok(
    kept.db.kinds.some((k) => k.id === targetKind.id),
    'Soft-deleted Kind must remain recoverable while binned entries are within retention window',
  );

  const expiredDb: ChronicleDatabase = {
    ...base,
    kinds: base.kinds.map((k) => (k.id === targetKind.id ? { ...k, deletedAt: expiredDelete } : k)),
    entries: base.entries.map((e) =>
      e.kindId === targetKind.id ? { ...e, deletedAt: expiredDelete } : e,
    ),
  };

  const purged = compactDatabase(expiredDb, now);
  assert.equal(
    purged.db.kinds.some((k) => k.id === targetKind.id),
    false,
    'Expired soft-deleted Kind with no remaining entries should compact cleanly',
  );
});
