import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createStoryFromTemplate } from '../data/storyFactory';
import type { ChronicleDatabase } from '../types/chronicle';
import { collectActiveMediaBlobKeys, compactDatabase } from './storageCompaction';

function makeMinimalDb(): ChronicleDatabase {
  const s1 = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'Active Story' });
  const s2 = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'Expired Deleted Story' });
  const now = 1_750_000_000_000;
  const expiredTs = now - 45 * 24 * 60 * 60 * 1000; // 45 days ago
  const recentTs = now - 5 * 24 * 60 * 60 * 1000; // 5 days ago (still recoverable)

  s2.story.deletedAt = expiredTs;

  return {
    version: 4,
    activeStoryId: s1.story.id,
    stories: [s1.story, s2.story],
    kinds: [...s1.kinds, ...s2.kinds],
    relationTypes: [...s1.relationTypes, ...s2.relationTypes],
    entries: [
      {
        id: 'e_live',
        storyId: s1.story.id,
        kindId: s1.kinds[0].id,
        name: 'Sugimoto',
        pinned: false,
        minor: false,
        createdAt: now,
        deletedAt: null,
      },
      {
        id: 'e_recent_del',
        storyId: s1.story.id,
        kindId: s1.kinds[0].id,
        name: 'Recently Deleted',
        pinned: false,
        minor: false,
        createdAt: now,
        deletedAt: recentTs,
      },
      {
        id: 'e_expired_del',
        storyId: s1.story.id,
        kindId: s1.kinds[0].id,
        name: 'Expired Deleted',
        pinned: false,
        minor: false,
        createdAt: now,
        deletedAt: expiredTs,
      },
    ],
    logs: [],
    notes: [],
    media: [
      {
        id: 'm_dup',
        storyId: s1.story.id,
        entryId: 'e_live',
        chapter: 1,
        blobKey: 'portrait_live',
        dataUrl: 'data:image/jpeg;base64,/9j/redundant_copy',
        caption: 'Ch 1',
        createdAt: now,
        deletedAt: null,
      },
      {
        id: 'm_story_cover',
        storyId: s1.story.id,
        entryId: '',
        chapter: 0,
        blobKey: 'cover_active',
        dataUrl: '',
        caption: 'Active Story cover banner',
        createdAt: now,
        deletedAt: null,
      },
      {
        id: 'm_deleted_story_cover',
        storyId: s2.story.id,
        entryId: '',
        chapter: 0,
        blobKey: 'cover_deleted_story',
        dataUrl: '',
        caption: 'Deleted story cover',
        createdAt: now,
        deletedAt: null,
      },
      {
        id: 'm_expired',
        storyId: s1.story.id,
        entryId: 'e_live',
        chapter: 2,
        blobKey: 'portrait_expired',
        dataUrl: '',
        caption: 'Old',
        createdAt: now,
        deletedAt: expiredTs,
      },
    ],
    storyMaps: [
      {
        id: 'map_live',
        storyId: s1.story.id,
        name: 'Hokkaido',
        imageBlobKey: 'map_blob_1',
        imageDataUrl: 'data:image/webp;base64,redundant_map_copy',
        pins: [],
        sort: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: 'map_expired',
        storyId: s1.story.id,
        name: 'Deleted Map',
        imageBlobKey: 'map_blob_expired',
        pins: [],
        sort: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: expiredTs,
      },
    ],
    layouts: [],
    userTemplates: [],
    recentFormulas: {
      [s1.story.id]: ['@Sugimoto'],
      [s2.story.id]: ['@Ghost'],
      orphan_story: ['@Orphan'],
    },
    drafts: {
      [s1.story.id]: 'draft text',
      [s2.story.id]: 'deleted draft',
      empty_draft_story: '   ',
    },
    dumpMetrics: [],
    settings: {
      theme: 'light',
      showFutureEntries: false,
      binRetentionDays: 30,
      floatingArrowEnabled: true,
      floatingArrowSide: 'right',
      floatingArrowYPercent: 52,
      floatingArrowCompact: true,
      floatingArrowOpacity: 0.92,
      aiLastTestedAt: null,
      aiLastTestOk: false,
    },
  };
}

test('collectActiveMediaBlobKeys protects active and binned blobs until expired items are compacted', () => {
  const db = makeMinimalDb();
  const keysBefore = collectActiveMediaBlobKeys(db);
  // Before compaction, even binned/soft-deleted items are protected so 30-day Bin restore keeps images intact
  assert.deepEqual(Array.from(keysBefore).sort(), [
    'cover_active',
    'cover_deleted_story',
    'map_blob_1',
    'map_blob_expired',
    'portrait_expired',
    'portrait_live',
  ]);

  // After compactDatabase purges items older than 30 days, only live/retained blobs remain protected
  const res = compactDatabase(db, 1_750_000_000_000);
  const keysAfter = collectActiveMediaBlobKeys(res.db);
  assert.deepEqual(Array.from(keysAfter).sort(), ['cover_active', 'map_blob_1', 'portrait_live']);
  assert.equal(keysAfter.has('portrait_expired'), false);
  assert.equal(keysAfter.has('cover_deleted_story'), false);
  assert.equal(keysAfter.has('map_blob_expired'), false);
});

test('compactDatabase purges expired bin items, strips duplicate media/map base64 dataUrls, and is idempotent', () => {
  const now = 1_750_000_000_000;
  const db = makeMinimalDb();

  const res = compactDatabase(db, now);
  assert.equal(res.changed, true);
  assert.equal(res.stats.purgedStories, 1);
  assert.equal(res.stats.purgedEntries, 1);
  assert.equal(res.stats.purgedMedia, 2); // expired media + media of purged story
  assert.equal(res.stats.purgedMaps, 1);
  assert.equal(res.stats.strippedDuplicateDataUrls, 2); // portrait + map
  assert.ok(res.stats.prunedOrphanStoryKeys >= 3);

  // Recent soft-deleted entry (5 days old) is preserved within 30-day retention
  assert.ok(res.db.entries.some((e) => e.id === 'e_recent_del'));
  assert.equal(res.db.entries.some((e) => e.id === 'e_expired_del'), false);

  // Live media and map retain their blobKey while redundant base64 copy is stripped
  const liveMedia = res.db.media.find((m) => m.id === 'm_dup');
  assert.equal(liveMedia?.blobKey, 'portrait_live');
  assert.equal(liveMedia?.dataUrl, '');

  const liveMap = res.db.storyMaps?.find((m) => m.id === 'map_live');
  assert.equal(liveMap?.imageBlobKey, 'map_blob_1');
  assert.equal(liveMap?.imageDataUrl, '');

  // Second run returns identical object reference with changed=false
  const res2 = compactDatabase(res.db, now);
  assert.equal(res2.changed, false);
  assert.equal(res2.db, res.db);
});
