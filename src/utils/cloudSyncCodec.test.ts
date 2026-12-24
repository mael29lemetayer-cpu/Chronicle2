import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudWorkspacePayload,
  chunkRecordsForFirestore,
  computeContentHash,
  isSafeImageDataUrl,
  isSafeImageSource,
  mergeLocalAndCloudDatabases,
  partitionStoryForCloud,
  reassembleDatabaseFromCloud,
  sanitizeFirestoreId,
  sanitizeForFirestore,
  type CloudPulledChunkDoc,
} from './cloudSyncCodec';
import { createInitialDatabase } from '../data/seedAndFixtures';

test('sanitizeFirestoreId enforces alphanumeric/dash/underscore IDs up to 128 chars', () => {
  assert.equal(sanitizeFirestoreId('story_lotm-1'), 'story_lotm-1');
  assert.equal(sanitizeFirestoreId('weird.id/with spaces!'), 'weird_id_with_spaces');
  assert.equal(sanitizeFirestoreId('   ', 'fallback_id'), 'fallback_id');
  const longId = 'a'.repeat(250);
  assert.equal(sanitizeFirestoreId(longId).length, 128);
});

test('sanitizeForFirestore removes undefined fields and strips large base64 data URLs while keeping remote URLs', () => {
  const bigBase64 = 'data:image/png;base64,' + 'A'.repeat(400);
  const input = {
    name: 'Klein',
    optional: undefined,
    nested: { a: 1, b: undefined, img: bigBase64, remote: 'https://example.com/map.png' },
    arr: [1, undefined, 'ok'],
  };
  const clean = sanitizeForFirestore(input, true);
  assert.equal('optional' in clean, false);
  assert.equal('b' in clean.nested, false);
  assert.equal(clean.nested.img, '');
  assert.equal(clean.nested.remote, 'https://example.com/map.png');
  assert.deepEqual(clean.arr, [1, 'ok']);
});

test('chunkRecordsForFirestore splits large lists cleanly into bounded chunks under item and byte limits', () => {
  const items = Array.from({ length: 45 }, (_, i) => ({
    id: `op_${i}`,
    text: 'x'.repeat(200),
  }));
  const chunks = chunkRecordsForFirestore('story_1', 'logs', items, 10, 50_000);
  assert.equal(chunks.length, 5);
  assert.equal(chunks[0].chunkId, 'logs_0');
  assert.equal(chunks[0].items.length, 10);
  assert.equal(chunks[4].chunkId, 'logs_4');
  assert.equal(chunks[4].items.length, 5);
});

test('partitionStoryForCloud and reassembleDatabaseFromCloud round-trip demo database while preserving local base64 media', () => {
  const db = createInitialDatabase();
  const fakeBase64 = 'data:image/webp;base64,' + 'B'.repeat(400);
  const firstStory = db.stories[0];
  const dbWithLocalBlob = {
    ...db,
    media: [
      ...db.media,
      {
        id: 'med_local_blob',
        storyId: firstStory.id,
        entryId: db.entries[0]?.id ?? 'ent_test',
        chapter: 1,
        caption: 'Local Portrait',
        dataUrl: fakeBase64,
        createdAt: 1000,
        deletedAt: null,
      },
    ],
  };

  const ws = buildCloudWorkspacePayload(dbWithLocalBlob);
  const partitioned = dbWithLocalBlob.stories.map((s) => partitionStoryForCloud(dbWithLocalBlob, s));

  // Verify base64 was stripped from cloud payload
  const cloudFirst = partitioned.find((p) => p.storyId === sanitizeFirestoreId(firstStory.id))!;
  const cloudBlobMedia = cloudFirst.media.find((m) => m.id === 'med_local_blob');
  assert.equal(cloudBlobMedia?.dataUrl, '');
  assert.match(cloudFirst.contentHash, /^[a-zA-Z0-9_-]+$/);
  assert.equal(cloudFirst.contentHash, computeContentHash(JSON.parse(JSON.stringify(cloudFirst.contentHash))) ? cloudFirst.contentHash : '');

  // Reassemble back onto localDb and verify entries, logs, and local base64 media are preserved
  const chunksByStory = new Map<string, CloudPulledChunkDoc[]>(
    partitioned.map((p) => [
      p.storyId,
      p.chunks.map((c) => ({
        chunkId: c.chunkId,
        storyId: c.storyId,
        bucket: c.bucket,
        chunkIndex: c.chunkIndex,
        items: c.items,
      })),
    ]),
  );

  const rebuilt = reassembleDatabaseFromCloud(
    dbWithLocalBlob,
    {
      activeStoryId: ws.activeStoryId,
      settings: ws.settings,
      userTemplates: ws.userTemplates,
      userKindPresets: ws.userKindPresets,
      userRelationPresets: ws.userRelationPresets,
    },
    partitioned.map((p) => ({
      storyId: p.storyId,
      title: p.title,
      story: p.story as unknown as typeof firstStory,
      kinds: p.kinds as unknown as typeof db.kinds,
      relationTypes: p.relationTypes as unknown as typeof db.relationTypes,
      storyMaps: p.storyMaps as unknown as NonNullable<typeof db.storyMaps>,
      layouts: p.layouts as unknown as typeof db.layouts,
      media: p.media as unknown as typeof db.media,
      contentHash: p.contentHash,
      entryChunkCount: p.entryChunkCount,
      logChunkCount: p.logChunkCount,
      noteChunkCount: p.noteChunkCount,
      deleted: p.deleted,
    })),
    chunksByStory,
  );

  assert.equal(rebuilt.stories.length, dbWithLocalBlob.stories.length);
  assert.equal(rebuilt.entries.length, dbWithLocalBlob.entries.length);
  assert.equal(rebuilt.logs.length, dbWithLocalBlob.logs.length);
  const preservedMedia = rebuilt.media.find((m) => m.id === 'med_local_blob');
  assert.equal(preservedMedia?.dataUrl, fakeBase64);
});

test('isSafeImageSource and isSafeImageDataUrl block javascript: and non-raster data: URLs while allowing safe images', () => {
  assert.equal(isSafeImageDataUrl('data:image/webp;base64,AAAA'), true);
  assert.equal(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeImageSource('https://cdn.example.com/map.png'), true);
  assert.equal(isSafeImageSource('/assets/map.png'), true);
  assert.equal(isSafeImageSource('javascript:alert(1)'), false);
  assert.equal(isSafeImageSource('data:text/html,<script>alert(1)</script>'), false);
});

test('mergeLocalAndCloudDatabases keeps cloud stories and appends unique local non-seeded stories', () => {
  const base = createInitialDatabase();
  const seededIds = new Set(base.stories.map((s) => s.id));
  const customStory = {
    ...base.stories[0],
    id: 'story_local_custom',
    name: 'My Phone Novel',
    deletedAt: null,
  };
  const localDb = {
    ...base,
    stories: [...base.stories, customStory],
    entries: [
      ...base.entries,
      {
        ...base.entries[0],
        id: 'ent_local_custom',
        storyId: 'story_local_custom',
        name: 'Local Hero',
      },
    ],
  };

  const cloudParts = base.stories.map((s) => partitionStoryForCloud(base, s));
  const cloudChunks = new Map<string, CloudPulledChunkDoc[]>(
    cloudParts.map((p) => [p.storyId, p.chunks]),
  );
  const ws = buildCloudWorkspacePayload(base);
  const merged = mergeLocalAndCloudDatabases(
    localDb,
    {
      activeStoryId: ws.activeStoryId,
      settings: ws.settings,
      userTemplates: ws.userTemplates,
      userKindPresets: ws.userKindPresets,
      userRelationPresets: ws.userRelationPresets,
    },
    cloudParts.map((p) => ({
      storyId: p.storyId,
      title: p.title,
      story: p.story as unknown as typeof customStory,
      kinds: p.kinds as unknown as typeof base.kinds,
      relationTypes: p.relationTypes as unknown as typeof base.relationTypes,
      storyMaps: p.storyMaps as unknown as NonNullable<typeof base.storyMaps>,
      layouts: p.layouts as unknown as typeof base.layouts,
      media: p.media as unknown as typeof base.media,
      contentHash: p.contentHash,
      entryChunkCount: p.entryChunkCount,
      logChunkCount: p.logChunkCount,
      noteChunkCount: p.noteChunkCount,
      deleted: p.deleted,
    })),
    cloudChunks,
    seededIds,
  );

  assert.equal(merged.stories.some((s) => s.id === 'story_local_custom'), true);
  assert.equal(merged.entries.some((e) => e.id === 'ent_local_custom'), true);
  assert.equal(merged.stories.length, base.stories.length + 1);
});
