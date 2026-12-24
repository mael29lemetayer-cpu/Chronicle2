import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex, getEntrySnapshot } from '../engine/storyIndex';
import type { StoryMap } from '../types/chronicle';
import {
  computeEntryJourney,
  computePinOccupantsAtChapter,
  getPinnableLocationEntries,
  resolveLocationRelationIds,
} from './atlasJourney';

function setupSeed() {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId) ?? db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id);
  const index = buildStoryIndex(story.id, db.logs, relationTypes);
  return { db, story, kinds, relationTypes, entries, index };
}

test('resolveLocationRelationIds detects roleMap.location and honors custom atlasSettings overrides', () => {
  const { story, kinds, relationTypes } = setupSeed();
  const autoIds = resolveLocationRelationIds(story, kinds, relationTypes);
  assert.ok(autoIds.length > 0, 'should auto-detect at least one location relation');
  if (story.roleMap.location) {
    assert.ok(autoIds.includes(story.roleMap.location));
  }

  const otherRel = relationTypes.find((r) => !r.archived && r.id !== story.roleMap.location);
  assert.ok(otherRel);
  const customStory = {
    ...story,
    atlasSettings: { locationRelationIds: [otherRel.id] },
  };
  assert.deepEqual(resolveLocationRelationIds(customStory, kinds, relationTypes), [otherRel.id]);
});

test('getPinnableLocationEntries returns Place/Setting kinds by default and all kinds when allowAnyKindPins is true', () => {
  const { story, kinds, relationTypes, entries } = setupSeed();
  const defaultPinnable = getPinnableLocationEntries(story, kinds, entries, relationTypes);
  const allActive = entries.filter((e) => e.deletedAt === null);
  assert.ok(defaultPinnable.length > 0);
  assert.ok(defaultPinnable.length < allActive.length, 'should filter to location kinds by default');

  const anyKindStory = {
    ...story,
    atlasSettings: { allowAnyKindPins: true },
  };
  assert.equal(
    getPinnableLocationEntries(anyKindStory, kinds, entries, relationTypes).length,
    allActive.length,
  );
});

test('computePinOccupantsAtChapter and computeEntryJourney trace location movement across chapters', () => {
  const { story, kinds, relationTypes, entries, index } = setupSeed();
  const pinnable = getPinnableLocationEntries(story, kinds, entries, relationTypes);
  assert.ok(pinnable.length > 0);

  const testMap: StoryMap = {
    id: 'map_test',
    storyId: story.id,
    name: 'World Map',
    pins: pinnable.map((loc, idx) => ({
      id: `pin_${idx}`,
      entryId: loc.id,
      x: 15 + ((idx * 17) % 70),
      y: 20 + ((idx * 23) % 60),
    })),
    sort: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    deletedAt: null,
  };

  const locRelIds = new Set(resolveLocationRelationIds(story, kinds, relationTypes));
  const locLink = index.linkIntervals.find((iv) => locRelIds.has(iv.relationTypeId));
  assert.ok(locLink, 'seed story should contain at least one location link');

  const occupants = computePinOccupantsAtChapter({
    map: testMap,
    story,
    kinds,
    relationTypes,
    entries,
    index,
    viewChapter: locLink.start,
  });
  const atTarget = occupants.get(locLink.toId) ?? [];
  assert.ok(
    atTarget.some((o) => o.entryId === locLink.fromId),
    'occupants at the pinned location should include the linked entry at its start chapter',
  );

  const journey = computeEntryJourney({
    entryId: locLink.fromId,
    map: testMap,
    story,
    kinds,
    relationTypes,
    entries,
    index,
    upToChapter: index.maxChapter,
  });
  assert.ok(journey.stops.length >= 1, 'journey should record at least one visited location');
  assert.ok(journey.onMapStops.length >= 1, 'visited location should resolve to its map pin');
  assert.ok(journey.currentStop !== null, 'journey should identify the latest stop up to chapter');
});

test('chapter-based portraits preserve history in logs, switch on chapter time-travel, and respect firstSeen spoiler safety', () => {
  const { db, story, kinds, relationTypes, entries } = setupSeed();
  const charEntry = entries.find((e) => e.deletedAt === null);
  assert.ok(charEntry);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));

  // Add a portrait at Ch 5 and an updated portrait at Ch 50 while keeping both in logs
  const now = Date.now();
  const pic1Op = {
    id: 'op_pic_1',
    storyId: story.id,
    chapter: 5,
    seq: 9001,
    sub: 0,
    batchId: 'b_pic_1',
    statementId: 'stmt_pic_1',
    op: 'PICTURE' as const,
    entryId: charEntry.id,
    targetId: null,
    payload: { mediaId: 'med_ch5', text: 'Early look' },
    source: 'tap' as const,
    formulaText: `PICTURE(@${charEntry.name}, "Early look")`,
    createdAt: now,
    editedAt: null,
    deletedAt: null,
  };
  const pic2Op = {
    id: 'op_pic_2',
    storyId: story.id,
    chapter: 50,
    seq: 9002,
    sub: 0,
    batchId: 'b_pic_2',
    statementId: 'stmt_pic_2',
    op: 'PICTURE' as const,
    entryId: charEntry.id,
    targetId: null,
    payload: { mediaId: 'med_ch50', text: 'Vol 2 look' },
    source: 'tap' as const,
    formulaText: `PICTURE(@${charEntry.name}, "Vol 2 look")`,
    createdAt: now + 1,
    editedAt: null,
    deletedAt: null,
  };

  const nextLogs = [...db.logs, pic1Op, pic2Op];
  const idx = buildStoryIndex(story.id, nextLogs, relationTypes);

  const snapCh1 = idx.entryTimelines.get(charEntry.id);
  assert.ok(snapCh1);
  assert.equal(snapCh1.pictures.length, 2, 'both portraits should stay recorded in timeline memory');

  const s4 = getEntrySnapshot(idx, entriesById, kindsById, charEntry.id, 4, { showFuture: true });
  const s10 = getEntrySnapshot(idx, entriesById, kindsById, charEntry.id, 10, { showFuture: true });
  const s50 = getEntrySnapshot(idx, entriesById, kindsById, charEntry.id, 50, { showFuture: true });
  const s200 = getEntrySnapshot(idx, entriesById, kindsById, charEntry.id, 200, { showFuture: true });

  assert.equal(s4?.pictureId, null, 'before Ch 5 portrait, pictureId should be null');
  assert.equal(s10?.pictureId, 'med_ch5', 'at Ch 10, Ch 5 portrait should be active');
  assert.equal(s50?.pictureId, 'med_ch50', 'at Ch 50, updated portrait should take over');
  assert.equal(s200?.pictureId, 'med_ch50', 'at Ch 200, latest portrait stays active');

  // Verify Ch 0 baseline portrait does NOT spoil firstSeen for a future character introduced at Ch 80
  const futureEntryId = 'ent_future_spoiler';
  const futureLogs = [
    ...nextLogs,
    {
      ...pic1Op,
      id: 'op_pic_ch0_future',
      chapter: 0,
      seq: 9003,
      entryId: futureEntryId,
      payload: { mediaId: 'med_ch0_future', text: 'Baseline' },
    },
    {
      ...pic1Op,
      id: 'op_new_ch80_future',
      op: 'NEW' as const,
      chapter: 80,
      seq: 9004,
      entryId: futureEntryId,
      payload: { name: 'Future Boss' },
    },
  ];
  const idxFuture = buildStoryIndex(story.id, futureLogs, relationTypes);
  const futureTl = idxFuture.entryTimelines.get(futureEntryId);
  assert.ok(futureTl);
  assert.equal(futureTl.firstSeen, 80, 'Ch 0 portrait must not drag firstSeen down to 0');
});
