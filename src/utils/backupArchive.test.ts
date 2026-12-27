import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildZipArchive, parseZipArchive } from '../engine/zipBuilder';
import {
  buildFullDatabaseZip,
  buildObsidianVaultZip,
  buildSingleStoryZip,
  extractSingleStoryBundle,
  mergeSingleStoryBundleIntoDb,
  parseBackupZip,
} from './backupArchive';
import { buildEntrySpoilerSafeHtml } from './spoilerSafeExport';
import { buildStoryIndex, getActiveLinks, getEntrySnapshot } from '../engine/storyIndex';

test('buildZipArchive and parseZipArchive round-trip UTF-8 text and binary files with CRC check', async () => {
  const textBytes = new TextEncoder().encode('Chronicle — 日本語 & émojis 📚');
  const binBytes = new Uint8Array([0, 1, 2, 255, 128, 64, 32, 16]);

  const zip = buildZipArchive([
    { path: 'notes/readme.txt', content: textBytes },
    { path: 'media/sample.webp', content: binBytes },
  ]);

  const parsed = await parseZipArchive(zip);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].path, 'notes/readme.txt');
  assert.equal(new TextDecoder().decode(parsed[0].content), 'Chronicle — 日本語 & émojis 📚');
  assert.deepEqual(Array.from(parsed[1].content), Array.from(binBytes));

  // Flip a byte inside the first file's stored payload (right after 30-byte header + 16-byte filename)
  const corrupted = zip.slice();
  corrupted[50] ^= 0xff;
  await assert.rejects(() => parseZipArchive(corrupted), /CRC|Corrupted|Invalid/i);
});

test('Full database .zip backup round-trips DB + binary media blobs without base64 bloat', async () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  const fakeImageBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x20, 0x30, 0x40]);

  const dbWithMedia = {
    ...base,
    media: [
      ...base.media,
      {
        id: 'm_zip_test',
        storyId: story.id,
        entryId: base.entries[0].id,
        chapter: 1,
        caption: 'Hero Portrait',
        dataUrl: 'data:image/webp;base64,UklGRhAgMEA=',
        blobKey: 'portrait_zip_test',
        mimeType: 'image/webp',
        createdAt: 1000,
        deletedAt: null,
      },
    ],
  };

  const zipBytes = buildFullDatabaseZip(dbWithMedia, [
    { key: 'portrait_zip_test', bytes: fakeImageBytes, mimeType: 'image/webp', width: 256, height: 256 },
  ]);

  const restored = await parseBackupZip(zipBytes);
  assert.equal(restored.scope, 'full');
  assert.ok(restored.database);
  assert.equal(restored.database.stories.length, dbWithMedia.stories.length);
  assert.equal(restored.mediaBlobs.length, 1);
  assert.equal(restored.mediaBlobs[0].key, 'portrait_zip_test');
  assert.deepEqual(Array.from(restored.mediaBlobs[0].bytes), Array.from(fakeImageBytes));

  // Verify base64 was stripped from database.json when binary blob was packaged
  const restoredMedia = restored.database.media.find((m) => m.id === 'm_zip_test');
  assert.equal(restoredMedia?.dataUrl, '');
});

test('Single-story .zip export & merge-import preserves all other stories and remaps IDs cleanly on collision', async () => {
  const base = createInitialDatabase();
  const storyToExport = base.stories[0];
  const otherStory = base.stories[1];
  const bundle = extractSingleStoryBundle(base, storyToExport.id);
  assert.ok(bundle);

  const imgBytes = new Uint8Array([1, 2, 3, 4, 5]);
  const bundleWithMedia = {
    ...bundle,
    media: [
      ...bundle.media,
      {
        id: 'media_s1',
        storyId: storyToExport.id,
        entryId: bundle.entries[0].id,
        chapter: 1,
        caption: 'Cover',
        dataUrl: '',
        blobKey: 'blob_story_cover',
        createdAt: 1,
        deletedAt: null,
      },
    ],
  };

  const zip = buildSingleStoryZip(bundleWithMedia, [
    { key: 'blob_story_cover', bytes: imgBytes, mimeType: 'image/webp' },
  ]);
  const parsed = await parseBackupZip(zip);
  assert.equal(parsed.scope, 'story');
  assert.ok(parsed.storyBundle);

  // Merge back into the SAME database (collision!) -> should create a remapped copy without touching existing stories
  const merged = mergeSingleStoryBundleIntoDb(base, parsed.storyBundle, { suffix: 'copy1' });
  assert.equal(merged.importedAsCopy, true);
  assert.equal(merged.db.stories.length, base.stories.length + 1);
  assert.ok(merged.db.stories.some((s) => s.id === otherStory.id));
  assert.ok(merged.db.stories.some((s) => s.id === storyToExport.id));
  assert.ok(merged.db.stories.some((s) => s.id === merged.importedStoryId));
  assert.equal(merged.blobKeyRemap.get('blob_story_cover'), 'blob_story_cover_copy1');

  // Every imported entry points to a remapped Kind belonging to the imported story
  const importedKinds = new Set(
    merged.db.kinds.filter((k) => k.storyId === merged.importedStoryId).map((k) => k.id),
  );
  const importedEntries = merged.db.entries.filter((e) => e.storyId === merged.importedStoryId);
  assert.ok(importedEntries.length > 0);
  for (const e of importedEntries) {
    assert.ok(importedKinds.has(e.kindId), 'remapped entry must reference remapped Kind');
  }
});

test('buildObsidianVaultZip exports multi-file vault with README, per-entry notes, list fields, chapters, and wikilinks', async () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  const vaultZip = buildObsidianVaultZip(base, story.id, Math.max(5, story.readingChapter));
  const files = await parseZipArchive(vaultZip);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('README.md'), 'vault must contain README.md');
  assert.ok(
    paths.some((p) => p.includes('/') && p.endsWith('.md') && !p.startsWith('Chapters/')),
    'vault must contain per-entry markdown files inside Kind folders',
  );
  assert.ok(
    paths.some((p) => p.startsWith('Chapters/') && p.endsWith('.md')),
    'vault must contain per-chapter markdown files',
  );

  const readme = new TextDecoder().decode(files.find((f) => f.path === 'README.md')!.content);
  assert.match(readme, /\[\[.+\]\]/, 'README must contain Obsidian [[wikilinks]]');
});

test('buildEntrySpoilerSafeHtml strips ephemeral blob: URLs and preserves portable inline data: URLs', () => {
  const base = createInitialDatabase();
  const story = base.stories[0];
  const kinds = base.kinds.filter((k) => k.storyId === story.id);
  const rels = base.relationTypes.filter((r) => r.storyId === story.id);
  const entries = base.entries.filter((e) => e.storyId === story.id);
  const index = buildStoryIndex(story.id, base.logs, rels);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(rels.map((r) => [r.id, r]));
  const snap = getEntrySnapshot(index, entriesById, kindsById, entries[0].id, story.readingChapter)!;
  const activeLinks = getActiveLinks(index, story.readingChapter);

  const htmlWithBlob = buildEntrySpoilerSafeHtml({
    story,
    snapshot: snap,
    chapter: story.readingChapter,
    activeLinks,
    entriesById,
    relationTypesById: relsById,
    portraitUrl: 'blob:https://example.com/1234-5678',
    coverUrl: 'data:image/webp;base64,AAAA',
  });

  assert.equal(htmlWithBlob.includes('blob:'), false, 'HTML export must never embed broken blob: URLs');
  assert.equal(
    htmlWithBlob.includes('data:image/webp;base64,AAAA'),
    true,
    'HTML export must preserve inline data:image/ URLs',
  );
});
