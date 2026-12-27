import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase, duplicateStory } from '../data/seedAndFixtures';
import { buildStoryIndex, getVisibleEntrySnapshots } from '../engine/storyIndex';
import {
  buildEntryChapterDiff,
  buildPreviouslyOnRecap,
  buildSwimlaneMatrix,
  clampChapterForSpoilerLock,
  findAbsentEntries,
  getChapterCast,
  getEffectiveMaxChapter,
  isEntryDiscoveredAt,
  shouldShowFutureNodesOnMindmap,
  stepSpoilerLockChapter,
} from './temporalAnalytics';
import { evaluateConsoleInput } from './mathConsoleEngine';

test('Spoiler Lock enforces chapter ceiling across max chapter and clamp helpers', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const rels = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const unlockedMax = getEffectiveMaxChapter(story, index);
  assert.ok(unlockedMax >= 10);

  const lockedStory = {
    ...story,
    readingChapter: 12,
    workspaceSettings: {
      spoilerLocked: true,
      spoilerMaxChapter: 12,
      fogOfWarMode: 'hide' as const,
      defaultOpenBehavior: 'peek' as const,
      enableHoverPreviews: true,
      enableEditorialBanners: true,
      libraryViewByKind: {},
      boardGroupByKind: {},
      recapLookbackChapters: 5,
      overviewWidgets: {
        heroBanner: true,
        recap: true,
        chapterCast: true,
        quickMap: true,
        pinnedFavorites: true,
        recentChanges: true,
      },
    },
  };

  assert.equal(getEffectiveMaxChapter(lockedStory, index), 12);
  assert.equal(clampChapterForSpoilerLock(lockedStory, 99), 12);
  assert.equal(clampChapterForSpoilerLock(lockedStory, 5), 5);

  // Stepping spoiler lock up from cap advances viewChapter when at cap
  const storyAtCap = { ...lockedStory, viewChapter: 12 };
  const steppedUp = stepSpoilerLockChapter(storyAtCap, 1);
  assert.equal(steppedUp.nextCap, 13);
  assert.equal(steppedUp.nextViewChapter, 13);

  // Stepping spoiler lock down below viewChapter clamps viewChapter to the new cap
  const storyAt13 = {
    ...storyAtCap,
    viewChapter: 13,
    workspaceSettings: { ...storyAtCap.workspaceSettings, spoilerMaxChapter: 13 },
  };
  const steppedDown = stepSpoilerLockChapter(storyAt13, -3);
  assert.equal(steppedDown.nextCap, 10);
  assert.equal(steppedDown.nextViewChapter, 10);

  // Never steps below chapter 0
  const floored = stepSpoilerLockChapter(storyAt13, -999);
  assert.equal(floored.nextCap, 0);
  assert.equal(floored.nextViewChapter, 0);
});

test('Previously On recap, Entry Chapter Diff, Swimlanes, Fog of War & Absence detection work deterministically', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const maxCh = Math.max(20, index.maxChapter);
  const recap = buildPreviouslyOnRecap(story, index, entries, kinds, rels, 1, Math.min(25, maxCh));
  assert.ok(recap.newEntries.length > 0);
  assert.ok(recap.headlineSummary.length > 5);

  const cast = getChapterCast(index, entries, kinds, 1);
  assert.ok(cast.length > 0);

  // Fog of War: an entry first seen later should be undiscovered at chapter 1
  const lateEntry = entries.find((e) => {
    const tl = index.entryTimelines.get(e.id);
    return tl && tl.firstSeen > 20;
  });
  if (lateEntry) {
    assert.equal(isEntryDiscoveredAt(index, lateEntry.id, 1), false);
    assert.equal(isEntryDiscoveredAt(index, lateEntry.id, maxCh), true);
  }

  // Entry Chapter Diff for protagonist
  const hero = entries.find((e) => e.name.toLowerCase().includes('klein')) ?? entries[0];
  const diff = buildEntryChapterDiff(index, entries, kinds, rels, hero.id, 1, maxCh);
  assert.ok(diff);
  assert.equal(diff.entryId, hero.id);
  assert.ok(diff.fieldDiffs.length > 0 || diff.addedLinks.length > 0 || diff.eventsBetween.length > 0);

  // Swimlane Matrix
  const matrix = buildSwimlaneMatrix(story, index, entries, kinds, rels, maxCh, { maxRows: 15 });
  assert.ok(matrix.columns.length > 0);
  assert.ok(matrix.rows.length > 0);

  // Absent entries check
  const absent = findAbsentEntries(index, entries, kinds, maxCh, 10);
  assert.ok(Array.isArray(absent));
});

test('Console supports recap, cast, and absent commands and duplicateStory preserves workspaceSettings', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const ctx = { story, kinds, relationTypes: rels, entries, index };
  const recapRes = evaluateConsoleInput('recap 1..20', ctx);
  assert.equal(recapRes.kind, 'diff');

  const castRes = evaluateConsoleInput('cast ch 1', ctx);
  assert.equal(castRes.kind, 'entries');
  assert.ok(castRes.rows.length > 0);

  const absentRes = evaluateConsoleInput('absent 10', ctx);
  assert.equal(absentRes.kind, 'entries');

  // Verify duplicateStory preserves & remaps workspaceSettings
  const firstKindId = kinds[0].id;
  const dbWithWs = {
    ...db,
    stories: db.stories.map((s) =>
      s.id === story.id
        ? {
            ...s,
            workspaceSettings: {
              spoilerLocked: true,
              spoilerMaxChapter: 15,
              fogOfWarMode: 'dim' as const,
              defaultOpenBehavior: 'peek' as const,
              enableHoverPreviews: true,
              enableEditorialBanners: true,
              libraryViewByKind: { [firstKindId]: 'table' as const },
              boardGroupByKind: { [firstKindId]: 'status' },
              recapLookbackChapters: 7,
              overviewWidgets: {
                heroBanner: true,
                recap: true,
                chapterCast: true,
                quickMap: true,
                pinnedFavorites: true,
                recentChanges: true,
              },
            },
          }
        : s,
    ),
  };
  const dup = duplicateStory(dbWithWs, story.id, { name: 'Copy WS', scope: 'everything' });
  const copiedStory = dup.db.stories.find((s) => s.id === dup.newStoryId)!;
  assert.equal(copiedStory.workspaceSettings?.spoilerLocked, true);
  assert.equal(copiedStory.workspaceSettings?.fogOfWarMode, 'dim');
  assert.equal(copiedStory.workspaceSettings?.recapLookbackChapters, 7);
  const copiedKinds = dup.db.kinds.filter((k) => k.storyId === dup.newStoryId);
  assert.equal(copiedStory.workspaceSettings?.libraryViewByKind[copiedKinds[0].id], 'table');
});

test('shouldShowFutureNodesOnMindmap prevents future entries from leaking at chapter 0 by default', () => {
  assert.equal(shouldShowFutureNodesOnMindmap('off', false), false);
  assert.equal(shouldShowFutureNodesOnMindmap('off', true), true);
  assert.equal(shouldShowFutureNodesOnMindmap('dim', false), true);
  assert.equal(shouldShowFutureNodesOnMindmap('dim', true), true);
  assert.equal(shouldShowFutureNodesOnMindmap('hide', false), false);
  assert.equal(shouldShowFutureNodesOnMindmap('hide', true), false);

  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const ch0Visible = getVisibleEntrySnapshots(index, entries, kinds, 0, {
    showFuture: shouldShowFutureNodesOnMindmap('off', false),
  });
  for (const snap of ch0Visible) {
    assert.ok(snap.firstSeen <= 0, `Expected ${snap.name} firstSeen <= 0, got ${snap.firstSeen}`);
  }
  assert.equal(ch0Visible.length, 0);
});

