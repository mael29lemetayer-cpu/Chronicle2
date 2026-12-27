import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialDatabase,
  seedGoldenKamuyIntoDb,
  seedLotmBook1CompleteIntoDb,
  seedMagusOfTheLibraryIntoDb,
} from '../data/seedAndFixtures';
import { duplicateStory } from '../data/storyFactory';
import { compactDatabase } from './storageCompaction';
import {
  buildGitHubVaultStoryPayload,
  buildGitHubVaultWorkspacePayload,
  mergeLocalAndGitHubVault,
  reassembleDatabaseFromGitHubVault,
} from './githubVaultCodec';
import {
  buildCloudWorkspacePayload,
  mergeLocalAndCloudDatabases,
  partitionStoryForCloud,
  reassembleDatabaseFromCloud,
  type CloudPulledChunkDoc,
  type CloudPulledStoryDoc,
} from './cloudSyncCodec';
import {
  CANONICAL_SEED_STORY_IDS,
  deduplicateDatabaseStories,
  findDuplicateStoryGroups,
  getRemainingBinDays,
  isSeedStorySuppressed,
  permanentlyPurgeStoryFromDb,
  reconcileDatabasesForSync,
  restoreStoryFromBinInDb,
  softDeleteStoryInDb,
} from './storySyncEngine';
import type { ChronicleDatabase } from '../types/chronicle';

function cloneDbWithRandomStoryIds(db: ChronicleDatabase, suffix: string): ChronicleDatabase {
  const idMap = new Map<string, string>();
  for (const s of db.stories) {
    idMap.set(s.id, `story_${suffix}_${s.id}`);
  }
  const mapStoryId = (sid: string) => idMap.get(sid) ?? sid;
  return {
    ...db,
    activeStoryId: mapStoryId(db.activeStoryId),
    stories: db.stories.map((s) => ({ ...s, id: mapStoryId(s.id) })),
    kinds: db.kinds.map((k) => ({ ...k, storyId: mapStoryId(k.storyId) })),
    relationTypes: db.relationTypes.map((r) => ({ ...r, storyId: mapStoryId(r.storyId) })),
    entries: db.entries.map((e) => ({ ...e, storyId: mapStoryId(e.storyId) })),
    logs: db.logs.map((l) => ({ ...l, storyId: mapStoryId(l.storyId) })),
    notes: db.notes.map((n) => ({ ...n, storyId: mapStoryId(n.storyId) })),
    media: db.media.map((m) => ({ ...m, storyId: mapStoryId(m.storyId) })),
    storyMaps: (db.storyMaps ?? []).map((m) => ({ ...m, storyId: mapStoryId(m.storyId) })),
    layouts: db.layouts.map((l) => ({ ...l, storyId: mapStoryId(l.storyId) })),
    recentFormulas: Object.fromEntries(
      Object.entries(db.recentFormulas).map(([sid, val]) => [mapStoryId(sid), val]),
    ),
  };
}

function buildPulledCloudSnapshotFromDb(db: ChronicleDatabase): {
  stories: CloudPulledStoryDoc[];
  chunksByStoryId: Map<string, CloudPulledChunkDoc[]>;
} {
  const stories: CloudPulledStoryDoc[] = [];
  const chunksByStoryId = new Map<string, CloudPulledChunkDoc[]>();
  for (const s of db.stories) {
    const payload = partitionStoryForCloud(db, s);
    stories.push({
      storyId: payload.storyId,
      title: payload.title,
      story: payload.story as unknown as CloudPulledStoryDoc['story'],
      kinds: payload.kinds as unknown as CloudPulledStoryDoc['kinds'],
      relationTypes: payload.relationTypes as unknown as CloudPulledStoryDoc['relationTypes'],
      storyMaps: payload.storyMaps as unknown as CloudPulledStoryDoc['storyMaps'],
      layouts: payload.layouts as unknown as CloudPulledStoryDoc['layouts'],
      media: payload.media as unknown as CloudPulledStoryDoc['media'],
      contentHash: payload.contentHash,
      deleted: payload.deleted,
      entryChunkCount: payload.entryChunkCount,
      logChunkCount: payload.logChunkCount,
      noteChunkCount: payload.noteChunkCount,
    });
    chunksByStoryId.set(
      payload.storyId,
      payload.chunks.map((c) => ({
        chunkId: c.chunkId,
        storyId: c.storyId,
        bucket: c.bucket,
        chunkIndex: c.chunkIndex,
        items: c.items,
      })),
    );
  }
  return { stories, chunksByStoryId };
}

test('createInitialDatabase assigns canonical deterministic seed story IDs', () => {
  const db1 = createInitialDatabase();
  const db2 = createInitialDatabase();
  const ids1 = db1.stories.map((s) => s.id).sort();
  const ids2 = db2.stories.map((s) => s.id).sort();
  assert.deepEqual(ids1, ids2);
  assert.ok(ids1.includes(CANONICAL_SEED_STORY_IDS.lotmVol1));
  assert.ok(ids1.includes(CANONICAL_SEED_STORY_IDS.goldenKamuy));
});

test('deduplicateDatabaseStories collapses 8 duplicated stories (2x of 4 showcases) into 4 richest copies', () => {
  const base = createInitialDatabase();
  const pcDb = cloneDbWithRandomStoryIds(base, 'pc');
  const phoneDb = cloneDbWithRandomStoryIds(base, 'phone');

  // Make the phone copy of Golden Kamuy richer (extra note)
  const phoneGk = phoneDb.stories.find((s) => s.name === 'Golden Kamuy');
  assert.ok(phoneGk);
  phoneDb.notes.push({
    id: 'note_extra_gk',
    storyId: phoneGk.id,
    chapter: 10,
    text: 'Phone-only extra reading note',
    mentionEntryIds: [],
    source: 'quick',
    sourceApp: null,
    status: 'processed',
    processedAt: Date.now(),
    createdAt: Date.now(),
    deletedAt: null,
  });

  // Simulate an old broken 8-story merged DB
  const eightStoryDb: ChronicleDatabase = {
    ...pcDb,
    stories: [...pcDb.stories, ...phoneDb.stories],
    kinds: [...pcDb.kinds, ...phoneDb.kinds],
    relationTypes: [...pcDb.relationTypes, ...phoneDb.relationTypes],
    entries: [...pcDb.entries, ...phoneDb.entries],
    logs: [...pcDb.logs, ...phoneDb.logs],
    notes: [...pcDb.notes, ...phoneDb.notes],
    media: [...pcDb.media, ...phoneDb.media],
    storyMaps: [...(pcDb.storyMaps ?? []), ...(phoneDb.storyMaps ?? [])],
    layouts: [...pcDb.layouts, ...phoneDb.layouts],
  };

  assert.equal(eightStoryDb.stories.length, base.stories.length * 2);
  const groups = findDuplicateStoryGroups(eightStoryDb);
  assert.equal(groups.length, base.stories.length);

  const deduped = deduplicateDatabaseStories(eightStoryDb, { recordTombstones: true });
  assert.equal(deduped.removedCount, base.stories.length);
  assert.equal(deduped.db.stories.length, base.stories.length);

  // Kept phone's richer Golden Kamuy copy
  assert.ok(deduped.db.stories.some((s) => s.id === phoneGk.id));
  assert.ok(deduped.db.notes.some((n) => n.id === 'note_extra_gk'));
  // Recorded storyId-only tombstones (no templateOrigin) so remote duplicate files are deleted
  // without suppressing the surviving showcase story
  const tombstones = deduped.db.settings.purgedStoryTombstones ?? [];
  assert.equal(tombstones.length, base.stories.length);
  assert.ok(tombstones.every((t) => !t.templateOrigin));
});

test('reconcileDatabasesForSync merges PC + Phone random-ID showcases with zero duplicates and keeps custom stories', () => {
  const base = createInitialDatabase();
  const pcDb = cloneDbWithRandomStoryIds(base, 'pc');
  const phoneDb = cloneDbWithRandomStoryIds(base, 'phone');

  // Add a unique custom story on phone
  const customDup = duplicateStory(phoneDb, phoneDb.stories[0].id, {
    name: 'My Custom Novel',
    scope: 'structure',
  });
  const phoneWithCustom = customDup.db;

  const merged = reconcileDatabasesForSync(pcDb, phoneWithCustom);
  const activeStories = merged.stories.filter((s) => s.deletedAt === null);
  assert.equal(activeStories.length, base.stories.length + 1);
  assert.ok(activeStories.some((s) => s.name === 'My Custom Novel'));
});

test('soft-deleted story enters 30-day Story Bin, syncs across GitHub Vault & Cloud, suppresses re-seeding, and restores cleanly', () => {
  const base = createInitialDatabase();
  const gk = base.stories.find((s) => s.name === 'Golden Kamuy');
  assert.ok(gk);

  const now = 1_750_000_000_000;
  const binnedDb = softDeleteStoryInDb(base, gk.id, now);
  const binnedStory = binnedDb.stories.find((s) => s.id === gk.id);
  assert.equal(binnedStory?.deletedAt, now);
  assert.equal(getRemainingBinDays(now, 30, now + 5 * 86_400_000), 25);

  // Suppressed from being re-seeded on updates
  assert.equal(isSeedStorySuppressed(binnedDb, gk.templateOrigin!), true);
  assert.equal(seedGoldenKamuyIntoDb(binnedDb).stories.length, binnedDb.stories.length);

  // Preserved in GitHub Vault reassembly
  const ghWs = buildGitHubVaultWorkspacePayload(binnedDb);
  const ghFiles = binnedDb.stories.map((s) => buildGitHubVaultStoryPayload(binnedDb, s));
  const pulledGh = reassembleDatabaseFromGitHubVault(base, ghWs, ghFiles);
  assert.equal(pulledGh.stories.find((s) => s.id === gk.id)?.deletedAt, now);

  // Preserved in Firebase Cloud Sync reassembly
  const cloudWs = buildCloudWorkspacePayload(binnedDb);
  const cloudSnap = buildPulledCloudSnapshotFromDb(binnedDb);
  const pulledCloud = reassembleDatabaseFromCloud(
    base,
    cloudWs,
    cloudSnap.stories,
    cloudSnap.chunksByStoryId,
  );
  assert.equal(pulledCloud.stories.find((s) => s.id === gk.id)?.deletedAt, now);

  // Restoring removes deletedAt and allows normal use again
  const restored = restoreStoryFromBinInDb(pulledGh, gk.id);
  assert.equal(restored.stories.find((s) => s.id === gk.id)?.deletedAt, null);
});

test('permanentlyPurgeStoryFromDb removes story + child data, propagates tombstone across GitHub & Cloud merges, and blocks re-seeding', () => {
  const pcDb = createInitialDatabase();
  const phoneDb = createInitialDatabase();
  const gk = pcDb.stories.find((s) => s.name === 'Golden Kamuy');
  assert.ok(gk);

  const purgedPc = permanentlyPurgeStoryFromDb(pcDb, gk.id, 1_750_000_000_000).db;
  assert.equal(purgedPc.stories.some((s) => s.id === gk.id), false);
  assert.equal(purgedPc.entries.some((e) => e.storyId === gk.id), false);
  assert.equal(purgedPc.logs.some((l) => l.storyId === gk.id), false);
  assert.equal(isSeedStorySuppressed(purgedPc, gk.templateOrigin!), true);

  // Re-running showcase seeders on app update MUST NOT resurrect Golden Kamuy
  const afterUpdate = seedGoldenKamuyIntoDb(
    seedLotmBook1CompleteIntoDb(seedMagusOfTheLibraryIntoDb(purgedPc)),
  );
  assert.equal(afterUpdate.stories.some((s) => s.name === 'Golden Kamuy'), false);

  // Merging purged PC with an older Phone that still has Golden Kamuy removes it from the merged result
  const ghWs = buildGitHubVaultWorkspacePayload(purgedPc);
  const ghFiles = purgedPc.stories.map((s) => buildGitHubVaultStoryPayload(purgedPc, s));
  const mergedGh = mergeLocalAndGitHubVault(phoneDb, ghWs, ghFiles);
  assert.equal(mergedGh.stories.some((s) => s.name === 'Golden Kamuy'), false);

  const cloudWs = buildCloudWorkspacePayload(purgedPc);
  const cloudSnap = buildPulledCloudSnapshotFromDb(purgedPc);
  const mergedCloud = mergeLocalAndCloudDatabases(
    phoneDb,
    cloudWs,
    cloudSnap.stories,
    cloudSnap.chunksByStoryId,
  );
  assert.equal(mergedCloud.stories.some((s) => s.name === 'Golden Kamuy'), false);
});

test('compactDatabase auto-purges stories older than 30 days and records tombstones for cloud/GitHub sync', () => {
  const base = createInitialDatabase();
  const gk = base.stories.find((s) => s.name === 'Golden Kamuy');
  assert.ok(gk);

  const deletedAt = Date.now() - 35 * 86_400_000;
  const oldBinned = softDeleteStoryInDb(base, gk.id, deletedAt);
  const compacted = compactDatabase(oldBinned);

  assert.equal(compacted.db.stories.some((s) => s.id === gk.id), false);
  assert.ok(
    (compacted.db.settings.purgedStoryTombstones ?? []).some((t) => t.storyId === gk.id),
  );
  assert.equal(isSeedStorySuppressed(compacted.db, gk.templateOrigin!), true);
});

test('reconcileDatabasesForSync losslessly merges concurrent offline edits on the same story', () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  assert.ok(story);
  const kind = base.kinds.find((k) => k.storyId === story.id);
  assert.ok(kind);
  const now = Date.now();

  const pcDb: ChronicleDatabase = {
    ...base,
    stories: base.stories.map((s) =>
      s.id === story.id ? { ...s, updatedAt: now + 1000, readingChapter: s.readingChapter + 1 } : s,
    ),
    entries: [
      ...base.entries,
      {
        id: 'ent_pc_offline',
        storyId: story.id,
        kindId: kind.id,
        name: 'PC Offline Hero',
        pinned: false,
        minor: false,
        createdAt: now + 500,
        deletedAt: null,
      },
    ],
    logs: [
      ...base.logs,
      {
        id: 'log_pc_offline',
        statementId: 'stmt_pc_offline',
        batchId: 'batch_pc',
        storyId: story.id,
        chapter: 2,
        seq: 9991,
        sub: 0,
        op: 'SET',
        entryId: 'ent_pc_offline',
        targetId: null,
        payload: { key: 'status', value: 'Active on PC' },
        source: 'text',
        formulaText: '[PC Offline Hero].status = Active on PC',
        createdAt: now + 600,
        editedAt: null,
        deletedAt: null,
      },
    ],
  };

  const phoneDb: ChronicleDatabase = {
    ...base,
    stories: base.stories.map((s) =>
      s.id === story.id ? { ...s, updatedAt: now + 2000, readingChapter: s.readingChapter + 2 } : s,
    ),
    entries: [
      ...base.entries,
      {
        id: 'ent_phone_offline',
        storyId: story.id,
        kindId: kind.id,
        name: 'Phone Offline Rival',
        pinned: false,
        minor: false,
        createdAt: now + 1500,
        deletedAt: null,
      },
    ],
    logs: [
      ...base.logs,
      {
        id: 'log_phone_offline',
        statementId: 'stmt_phone_offline',
        batchId: 'batch_phone',
        storyId: story.id,
        chapter: 3,
        seq: 9992,
        sub: 0,
        op: 'SET',
        entryId: 'ent_phone_offline',
        targetId: null,
        payload: { key: 'status', value: 'Active on Phone' },
        source: 'text',
        formulaText: '[Phone Offline Rival].status = Active on Phone',
        createdAt: now + 1600,
        editedAt: null,
        deletedAt: null,
      },
    ],
  };

  const merged = reconcileDatabasesForSync(pcDb, phoneDb);
  // Both PC and Phone offline entries & logs must survive (no whole-story overwrite!)
  assert.ok(merged.entries.some((e) => e.id === 'ent_pc_offline'));
  assert.ok(merged.entries.some((e) => e.id === 'ent_phone_offline'));
  assert.ok(merged.logs.some((l) => l.id === 'log_pc_offline'));
  assert.ok(merged.logs.some((l) => l.id === 'log_phone_offline'));
});

