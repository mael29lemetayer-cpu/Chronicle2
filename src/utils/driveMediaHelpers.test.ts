import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import {
  buildMultipartDriveUploadBody,
  collectDatabaseMediaKeys,
  encodeDriveMediaFilename,
  extractBlobKeyFromDriveFile,
  formatDriveErrorMessage,
  planDriveMediaSync,
  type DriveMediaFileMeta,
} from './driveMediaHelpers';

test('collectDatabaseMediaKeys collects active portrait and map blobKeys while ignoring deleted items', () => {
  const db = createInitialDatabase();
  const activeStory = db.stories[0];
  const activeEntry = db.entries.find((e) => e.storyId === activeStory.id)!;

  db.media.push(
    {
      id: 'med_live',
      storyId: activeStory.id,
      entryId: activeEntry.id,
      chapter: 1,
      dataUrl: '',
      blobKey: 'blob_portrait_live',
      caption: 'Live Portrait',
      createdAt: 1,
      deletedAt: null,
    },
    {
      id: 'med_deleted',
      storyId: activeStory.id,
      entryId: activeEntry.id,
      chapter: 1,
      dataUrl: '',
      blobKey: 'blob_portrait_deleted',
      caption: 'Deleted Portrait',
      createdAt: 1,
      deletedAt: 999,
    },
  );

  db.storyMaps = [
    ...(db.storyMaps ?? []),
    {
      id: 'map_live',
      storyId: activeStory.id,
      name: 'Live Map',
      imageBlobKey: 'blob_map_live',
      pins: [],
      sort: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
    {
      id: 'map_deleted',
      storyId: activeStory.id,
      name: 'Deleted Map',
      imageBlobKey: 'blob_map_deleted',
      pins: [],
      sort: 1,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: 999,
    },
  ];

  const keys = collectDatabaseMediaKeys(db);
  assert.equal(keys.has('blob_portrait_live'), true);
  assert.equal(keys.has('blob_map_live'), true);
  assert.equal(keys.has('blob_portrait_deleted'), false);
  assert.equal(keys.has('blob_map_deleted'), false);
});

test('encodeDriveMediaFilename and extractBlobKeyFromDriveFile round-trip reliably', () => {
  const filename = encodeDriveMediaFilename('med_1234-abc', 'image/webp');
  assert.equal(filename, 'chronicle_blob__med_1234-abc.webp');
  assert.equal(extractBlobKeyFromDriveFile({ name: filename }), 'med_1234-abc');

  // appProperties takes precedence for exact key fidelity
  assert.equal(
    extractBlobKeyFromDriveFile({
      name: 'chronicle_blob__sanitized.jpg',
      appProperties: { chronicleBlobKey: 'exact:key/1' },
    }),
    'exact:key/1',
  );

  // Unrelated files are ignored cleanly
  assert.equal(extractBlobKeyFromDriveFile({ name: 'other_app_config.json' }), null);
});

test('planDriveMediaSync computes exact uploads, downloads, already-synced, and non-destructive orphans', () => {
  const required = new Set(['k_synced', 'k_upload', 'k_download']);
  const local = new Set(['k_synced', 'k_upload', 'k_local_unused']);
  const remote = new Map<string, DriveMediaFileMeta>([
    [
      'k_synced',
      { id: 'f1', name: 'chronicle_blob__k_synced.jpg', blobKey: 'k_synced', mimeType: 'image/jpeg', size: 100 },
    ],
    [
      'k_download',
      { id: 'f2', name: 'chronicle_blob__k_download.jpg', blobKey: 'k_download', mimeType: 'image/jpeg', size: 200 },
    ],
    [
      'k_orphan',
      { id: 'f3', name: 'chronicle_blob__k_orphan.jpg', blobKey: 'k_orphan', mimeType: 'image/jpeg', size: 300 },
    ],
  ]);

  const plan = planDriveMediaSync(required, local, remote);
  assert.deepEqual(plan.toUpload, ['k_upload']);
  assert.deepEqual(plan.toDownload.map((f) => f.blobKey), ['k_download']);
  assert.deepEqual(plan.alreadySynced, ['k_synced']);
  assert.deepEqual(plan.orphansOnDrive.map((f) => f.blobKey), ['k_orphan']);
});

test('buildMultipartDriveUploadBody formats valid multipart/related payload with appDataFolder parent', async () => {
  const sampleBlob = new Blob(['IMAGE_BYTES'], { type: 'image/jpeg' });
  const { body, contentType } = buildMultipartDriveUploadBody(
    {
      name: 'chronicle_blob__med_1.jpg',
      mimeType: 'image/jpeg',
      parents: ['appDataFolder'],
      appProperties: { chronicleBlobKey: 'med_1' },
    },
    sampleBlob,
    'test_boundary',
  );

  assert.equal(contentType, 'multipart/related; boundary=test_boundary');
  const text = await body.text();
  assert.ok(text.includes('"parents":["appDataFolder"]'));
  assert.ok(text.includes('"chronicleBlobKey":"med_1"'));
  assert.ok(text.includes('IMAGE_BYTES'));
  assert.ok(text.endsWith('--test_boundary--'));
});

test('formatDriveErrorMessage turns auth and popup errors into plain user messages', () => {
  assert.match(formatDriveErrorMessage(new Error('401 expired')), /reconnect|Connect Google Drive/i);
  assert.match(formatDriveErrorMessage(new Error('auth/popup-blocked')), /pop-up/i);
});
