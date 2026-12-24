import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import {
  buildGitHubMediaPath,
  buildGitHubStoryPath,
  buildGitHubVaultStoryPayload,
  buildGitHubVaultWorkspacePayload,
  decodeBytesBase64,
  decodeUtf8Base64,
  encodeBytesBase64,
  encodeUtf8Base64,
  formatGitHubVaultError,
  mergeLocalAndGitHubVault,
  parseGitHubRepoInput,
  planGitHubMediaSync,
  reassembleDatabaseFromGitHubVault,
} from './githubVaultCodec';

test('parseGitHubRepoInput handles shorthand, URLs, .git suffix, and rejects invalid hosts', () => {
  assert.deepEqual(parseGitHubRepoInput('alex/chronicle-vault'), {
    owner: 'alex',
    repo: 'chronicle-vault',
  });
  assert.deepEqual(parseGitHubRepoInput('https://github.com/alex/chronicle-vault.git'), {
    owner: 'alex',
    repo: 'chronicle-vault',
  });
  assert.deepEqual(parseGitHubRepoInput('https://www.github.com/alex/my.vault/tree/main'), {
    owner: 'alex',
    repo: 'my.vault',
  });
  assert.deepEqual(parseGitHubRepoInput('github.com/alex/story_db/'), {
    owner: 'alex',
    repo: 'story_db',
  });
  assert.equal(parseGitHubRepoInput('https://gitlab.com/alex/vault'), null);
  assert.equal(parseGitHubRepoInput('just-one-segment'), null);
  assert.equal(parseGitHubRepoInput(''), null);
});

test('UTF-8 and binary Base64 encode/decode round-trip cleanly including >32KB buffers', () => {
  const sample = 'Élodie & 剣士 — Chapter 42 ✨🔥';
  const encoded = encodeUtf8Base64(sample);
  // Simulate GitHub API newline wrapping every 60 chars
  const wrapped = encoded.replace(/(.{12})/g, '$1\n');
  assert.equal(decodeUtf8Base64(wrapped), sample);

  const big = new Uint8Array(70_000);
  for (let i = 0; i < big.length; i++) {
    big[i] = (i * 31) & 0xff;
  }
  const decoded = decodeBytesBase64(encodeBytesBase64(big));
  assert.equal(decoded.length, big.length);
  assert.equal(decoded[0], big[0]);
  assert.equal(decoded[69_999], big[69_999]);
});

test('buildGitHubMediaPath and buildGitHubStoryPath sanitize paths and map extensions', () => {
  assert.equal(buildGitHubMediaPath('portrait_01', 'image/png'), 'chronicle/media/portrait_01.png');
  assert.equal(buildGitHubMediaPath('map/world 2', 'image/webp'), 'chronicle/media/map_world_2.webp');
  assert.equal(buildGitHubMediaPath('cover_a', 'image/jpeg'), 'chronicle/media/cover_a.jpg');
  assert.equal(buildGitHubStoryPath('story-demo'), 'chronicle/stories/story-demo.json');
});

test('planGitHubMediaSync partitions toUpload, toDownload, and alreadySynced accurately', () => {
  const required = new Set(['img_synced', 'img_local_only', 'img_remote_only', 'img_missing_both']);
  const local = new Set(['img_synced', 'img_local_only']);
  const manifest = {
    img_synced: { path: 'chronicle/media/img_synced.jpg', mimeType: 'image/jpeg', size: 1200 },
    img_remote_only: { path: 'chronicle/media/img_remote_only.png', mimeType: 'image/png', size: 4200 },
  };
  const plan = planGitHubMediaSync(required, local, manifest);
  assert.deepEqual(plan.toUpload, ['img_local_only']);
  assert.deepEqual(
    plan.toDownload.map((d) => d.blobKey),
    ['img_remote_only'],
  );
  assert.deepEqual(plan.alreadySynced, ['img_synced']);
});

test('workspace + story payloads round-trip and merge preserves custom local stories', () => {
  const remoteDb = createInitialDatabase();
  const wsPayload = buildGitHubVaultWorkspacePayload(remoteDb);
  const storyPayloads = remoteDb.stories.map((s) => buildGitHubVaultStoryPayload(remoteDb, s));

  const localDb = createInitialDatabase();
  const seededIds = new Set(localDb.stories.map((s) => s.id));
  const customStory = {
    ...localDb.stories[0],
    id: 'story_custom_phone',
    name: 'Captured on Phone APK',
  };
  localDb.stories.push(customStory);
  localDb.activeStoryId = customStory.id;

  const reassembled = reassembleDatabaseFromGitHubVault(localDb, wsPayload, storyPayloads);
  assert.equal(reassembled.stories.length, remoteDb.stories.length);
  assert.equal(
    reassembled.stories.some((s) => s.id === 'story_custom_phone'),
    false,
  );

  const merged = mergeLocalAndGitHubVault(localDb, wsPayload, storyPayloads, seededIds);
  assert.equal(merged.stories.length, remoteDb.stories.length + 1);
  assert.equal(
    merged.stories.some((s) => s.id === 'story_custom_phone'),
    true,
  );
});

test('formatGitHubVaultError translates common GitHub HTTP status codes clearly', () => {
  assert.match(formatGitHubVaultError(new Error('GitHub 401: Bad credentials')), /401/);
  assert.match(formatGitHubVaultError(new Error('GitHub 403: Resource not accessible')), /Contents: Read and write/);
  assert.match(formatGitHubVaultError(new Error('GitHub 403: API rate limit exceeded')), /rate limit/i);
  assert.match(formatGitHubVaultError(new Error('GitHub 404: Not Found')), /404/);
  assert.match(formatGitHubVaultError(new Error('GitHub 409: conflict')), /Another device/i);
  assert.match(formatGitHubVaultError(new TypeError('Failed to fetch')), /internet connection/i);
});
