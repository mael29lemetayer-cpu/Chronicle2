import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from './seedAndFixtures';
import {
  assembleDatabaseFromParts,
  computeStorySliceFingerprint,
  retainRecentSnapshots,
  splitDatabaseByStory,
} from './storage';

test('splitDatabaseByStory and assembleDatabaseFromParts round-trip multi-story database losslessly', () => {
  const db = createInitialDatabase();
  const { meta, slices } = splitDatabaseByStory(db);

  assert.equal(meta.schemaVersion, 2);
  assert.equal(slices.size, db.stories.length);

  const reassembled = assembleDatabaseFromParts(meta, Array.from(slices.values()));
  assert.ok(reassembled);
  assert.equal(reassembled.stories.length, db.stories.length);
  assert.equal(reassembled.entries.length, db.entries.length);
  assert.equal(reassembled.logs.length, db.logs.length);
  assert.equal(reassembled.kinds.length, db.kinds.length);
  assert.equal(reassembled.relationTypes.length, db.relationTypes.length);
  assert.equal((reassembled.storyMaps ?? []).length, (db.storyMaps ?? []).length);
  assert.equal(reassembled.layouts.length, db.layouts.length);
  assert.equal(reassembled.dumpMetrics.length, db.dumpMetrics.length);
  assert.equal(reassembled.activeStoryId, db.activeStoryId);
});

test('computeStorySliceFingerprint changes only for the modified story', () => {
  const db = createInitialDatabase();
  const { slices: before } = splitDatabaseByStory(db);
  const [firstId, secondId] = Array.from(before.keys());
  assert.ok(firstId && secondId);

  const fp1Before = computeStorySliceFingerprint(before.get(firstId)!);
  const fp2Before = computeStorySliceFingerprint(before.get(secondId)!);

  const mutated = {
    ...db,
    stories: db.stories.map((s) =>
      s.id === firstId ? { ...s, viewChapter: s.viewChapter + 1 } : s,
    ),
  };
  const { slices: after } = splitDatabaseByStory(mutated);
  const fp1After = computeStorySliceFingerprint(after.get(firstId)!);
  const fp2After = computeStorySliceFingerprint(after.get(secondId)!);

  assert.notEqual(fp1Before, fp1After);
  assert.equal(fp2Before, fp2After);
});

test('retainRecentSnapshots keeps newest N snapshots and identifies pruned IDs', () => {
  const existing = [
    { id: 's1', createdAt: 100 },
    { id: 's2', createdAt: 200 },
    { id: 's3', createdAt: 300 },
    { id: 's4', createdAt: 400 },
    { id: 's5', createdAt: 500 },
  ];
  const { kept, prunedIds } = retainRecentSnapshots(existing, { id: 's6', createdAt: 600 }, 5);
  assert.deepEqual(
    kept.map((x) => x.id),
    ['s6', 's5', 's4', 's3', 's2'],
  );
  assert.deepEqual(prunedIds, ['s1']);
});
