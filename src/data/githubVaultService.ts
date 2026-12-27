/**
 * Client-side Private GitHub Repository Vault Sync Engine.
 * - Works identically in the offline Android APK WebView AND on PC browsers (pure HTTPS fetch)
 * - Syncs both stories (incrementally per changed story) AND portrait/map images
 * - Supports >1MB high-res maps seamlessly via the Git Blobs API fallback
 * - 100% free, zero credit card, never pauses for inactivity
 */
import type { ChronicleDatabase } from '../types/chronicle';
import {
  listAllStoredBlobs,
  loadMediaBlob,
  saveMediaBlob,
} from './mediaStore';
import { collectDatabaseMediaKeys } from '../utils/driveMediaHelpers';
import {
  buildGitHubMediaPath,
  buildGitHubStoryPath,
  buildGitHubVaultStoryPayload,
  buildGitHubVaultWorkspacePayload,
  decodeBytesBase64,
  decodeUtf8Base64,
  encodeBytesBase64,
  encodeUtf8Base64,
  GITHUB_MANIFEST_PATH,
  GITHUB_WORKSPACE_PATH,
  planGitHubMediaSync,
  type GitHubVaultConfig,
  type GitHubVaultManifest,
  type GitHubVaultMediaMeta,
  type GitHubVaultStoryFile,
  type GitHubVaultWorkspaceFile,
} from '../utils/githubVaultCodec';

const GITHUB_API = 'https://api.github.com';
const VAULT_STORAGE_KEY = 'chronicle_github_vault_cfg_v1';

export interface GitHubVaultProgress {
  phase:
    | 'checking'
    | 'uploading_stories'
    | 'deleting_stories'
    | 'downloading_stories'
    | 'uploading_media'
    | 'downloading_media';
  completed: number;
  total: number;
}

export interface GitHubVaultTracker {
  revision: number;
  workspaceHash: string | null;
  storyHashes: Map<string, string>;
  knownStoryIds: Set<string>;
  fileShas: Map<string, string>;
  mediaKeys: Record<string, GitHubVaultMediaMeta>;
}

export interface GitHubVaultPullResult {
  hasVaultData: boolean;
  manifest: GitHubVaultManifest | null;
  workspace: GitHubVaultWorkspaceFile | null;
  storyFiles: GitHubVaultStoryFile[];
  downloadedImages: number;
  tracker: GitHubVaultTracker;
}

export interface GitHubVaultPushResult {
  wroteStories: number;
  deletedStories: number;
  uploadedImages: number;
  downloadedImages: number;
  revision: number;
  totalMediaCount: number;
  totalMediaBytes: number;
}

export function createEmptyGitHubTracker(): GitHubVaultTracker {
  return {
    revision: 0,
    workspaceHash: null,
    storyHashes: new Map(),
    knownStoryIds: new Set(),
    fileShas: new Map(),
    mediaKeys: {},
  };
}

export function loadGitHubVaultConfig(): GitHubVaultConfig | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GitHubVaultConfig>;
    if (!parsed.owner || !parsed.repo || !parsed.token) return null;
    return {
      owner: String(parsed.owner).trim(),
      repo: String(parsed.repo).trim(),
      branch: String(parsed.branch || 'main').trim() || 'main',
      token: String(parsed.token).trim(),
      autoSync: parsed.autoSync !== false,
      syncImages: parsed.syncImages !== false,
    };
  } catch {
    return null;
  }
}

export function saveGitHubVaultConfig(config: GitHubVaultConfig): void {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function clearGitHubVaultConfig(): void {
  try {
    localStorage.removeItem(VAULT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// Runtime in-memory cache for lazy `mediaStore` image hydration
let activeVaultConfig: GitHubVaultConfig | null = null;
let cachedManifestMediaKeys: Record<string, GitHubVaultMediaMeta> = {};
const githubDownloadInFlight = new Map<string, Promise<{ blob: Blob; mimeType: string } | null>>();
const githubUploadInFlight = new Map<string, Promise<GitHubVaultMediaMeta | null>>();

export function setActiveGitHubVaultRuntime(
  config: GitHubVaultConfig | null,
  mediaKeys?: Record<string, GitHubVaultMediaMeta>,
): void {
  activeVaultConfig = config;
  if (mediaKeys) {
    cachedManifestMediaKeys = { ...mediaKeys };
  } else if (!config) {
    cachedManifestMediaKeys = {};
    githubDownloadInFlight.clear();
    githubUploadInFlight.clear();
  }
}

export function getActiveGitHubVaultConfig(): GitHubVaultConfig | null {
  return activeVaultConfig;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function ghFetch(
  config: GitHubVaultConfig,
  apiPath: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${config.token}`);
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  return fetch(`${GITHUB_API}${apiPath}`, {
    ...init,
    headers,
    cache: 'no-store',
  });
}

interface GitHubContentResponse {
  sha: string;
  size: number;
  content?: string;
  encoding?: string;
}

async function getRepoFile(
  config: GitHubVaultConfig,
  filePath: string,
): Promise<{ sha: string; bytes: Uint8Array } | null> {
  const encoded = encodePathSegments(filePath);
  const res = await ghFetch(
    config,
    `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encoded}?ref=${encodeURIComponent(config.branch)}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`GitHub ${res.status}: ${errBody.slice(0, 200)}`);
  }
  const data = (await res.json()) as GitHubContentResponse;

  // Files <= 1MB return inline base64 content; larger files (high-res maps) use the Git Blobs API
  if (data.content && data.encoding === 'base64') {
    return { sha: data.sha, bytes: decodeBytesBase64(data.content) };
  }

  const blobRes = await ghFetch(
    config,
    `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/git/blobs/${encodeURIComponent(data.sha)}`,
  );
  if (!blobRes.ok) {
    const errBody = await blobRes.text().catch(() => '');
    throw new Error(`GitHub blob ${blobRes.status}: ${errBody.slice(0, 200)}`);
  }
  const blobJson = (await blobRes.json()) as { content?: string; encoding?: string };
  if (!blobJson.content) return null;
  return { sha: data.sha, bytes: decodeBytesBase64(blobJson.content) };
}

async function getRepoJsonFile<T>(
  config: GitHubVaultConfig,
  filePath: string,
): Promise<{ sha: string; data: T } | null> {
  const file = await getRepoFile(config, filePath);
  if (!file) return null;
  const text = new TextDecoder().decode(file.bytes);
  return { sha: file.sha, data: JSON.parse(text) as T };
}

async function putRepoFileBase64(
  config: GitHubVaultConfig,
  filePath: string,
  base64Content: string,
  commitMessage: string,
  knownSha?: string,
): Promise<string> {
  const encoded = encodePathSegments(filePath);
  const urlPath = `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encoded}`;

  const attemptPut = async (sha?: string): Promise<Response> => {
    const payload: Record<string, unknown> = {
      message: commitMessage,
      content: base64Content,
      branch: config.branch,
    };
    if (sha) payload.sha = sha;
    return ghFetch(config, urlPath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  };

  let shaToUse = knownSha;
  let res = await attemptPut(shaToUse);

  // If file already exists or SHA drifted (409/422), fetch latest SHA once and retry cleanly
  if (res.status === 409 || res.status === 422) {
    const existing = await ghFetch(
      config,
      `${urlPath}?ref=${encodeURIComponent(config.branch)}`,
    );
    if (existing.ok) {
      const existingData = (await existing.json()) as { sha?: string };
      if (existingData.sha) {
        shaToUse = existingData.sha;
        res = await attemptPut(shaToUse);
      }
    }
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`GitHub ${res.status}: ${errBody.slice(0, 220)}`);
  }
  const out = (await res.json()) as { content?: { sha?: string } };
  return out.content?.sha || shaToUse || '';
}

async function deleteRepoFile(
  config: GitHubVaultConfig,
  filePath: string,
  commitMessage: string,
  knownSha?: string,
): Promise<boolean> {
  const encoded = encodePathSegments(filePath);
  const urlPath = `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encoded}`;

  let shaToUse = knownSha;
  if (!shaToUse) {
    const existing = await ghFetch(
      config,
      `${urlPath}?ref=${encodeURIComponent(config.branch)}`,
    );
    if (existing.status === 404) return false;
    if (!existing.ok) {
      const errBody = await existing.text().catch(() => '');
      throw new Error(`GitHub ${existing.status}: ${errBody.slice(0, 200)}`);
    }
    const existingData = (await existing.json()) as { sha?: string };
    shaToUse = existingData.sha;
  }
  if (!shaToUse) return false;

  const attemptDelete = async (sha: string): Promise<Response> =>
    ghFetch(config, urlPath, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: commitMessage,
        sha,
        branch: config.branch,
      }),
    });

  let res = await attemptDelete(shaToUse);
  if (res.status === 404) return false;

  // Retry once on SHA drift
  if (res.status === 409 || res.status === 422) {
    const existing = await ghFetch(
      config,
      `${urlPath}?ref=${encodeURIComponent(config.branch)}`,
    );
    if (existing.status === 404) return false;
    if (existing.ok) {
      const existingData = (await existing.json()) as { sha?: string };
      if (existingData.sha) {
        res = await attemptDelete(existingData.sha);
        if (res.status === 404) return false;
      }
    }
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`GitHub ${res.status}: ${errBody.slice(0, 220)}`);
  }
  return true;
}

/**
 * Verifies repository access, auto-resolves default branch if needed, and reads current manifest.
 */
export async function testGitHubVaultConnection(
  config: GitHubVaultConfig,
): Promise<{
  resolvedBranch: string;
  isPrivate: boolean;
  manifest: GitHubVaultManifest | null;
  manifestSha: string | null;
}> {
  const repoRes = await ghFetch(
    config,
    `/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`,
  );
  if (!repoRes.ok) {
    const errBody = await repoRes.text().catch(() => '');
    throw new Error(`GitHub ${repoRes.status}: ${errBody.slice(0, 200)}`);
  }
  const repoData = (await repoRes.json()) as {
    default_branch?: string;
    private?: boolean;
    permissions?: { push?: boolean };
  };
  if (repoData.permissions && repoData.permissions.push === false) {
    throw new Error('GitHub 403: Token has read-only access. Enable Contents: Read and write.');
  }

  const resolvedBranch = config.branch.trim() || repoData.default_branch || 'main';
  const effectiveCfg = { ...config, branch: resolvedBranch };
  const manifestRes = await getRepoJsonFile<GitHubVaultManifest>(
    effectiveCfg,
    GITHUB_MANIFEST_PATH,
  );
  return {
    resolvedBranch,
    isPrivate: Boolean(repoData.private),
    manifest: manifestRes?.data ?? null,
    manifestSha: manifestRes?.sha ?? null,
  };
}

/**
 * Lightweight 1-request check of `chronicle/manifest.json` to detect updates from other devices.
 */
export async function fetchGitHubVaultManifest(
  config: GitHubVaultConfig,
): Promise<{ manifest: GitHubVaultManifest; sha: string } | null> {
  const res = await getRepoJsonFile<GitHubVaultManifest>(config, GITHUB_MANIFEST_PATH);
  if (!res) return null;
  return { manifest: res.data, sha: res.sha };
}

/**
 * Pulls workspace, stories, and any missing portraits/maps from the private GitHub vault.
 */
export async function pullGitHubVaultSnapshot(
  config: GitHubVaultConfig,
  onProgress?: (progress: GitHubVaultProgress) => void,
): Promise<GitHubVaultPullResult> {
  onProgress?.({ phase: 'checking', completed: 0, total: 1 });
  const tracker = createEmptyGitHubTracker();
  const manifestWrap = await fetchGitHubVaultManifest(config);
  if (!manifestWrap) {
    return {
      hasVaultData: false,
      manifest: null,
      workspace: null,
      storyFiles: [],
      downloadedImages: 0,
      tracker,
    };
  }

  const { manifest, sha: manifestSha } = manifestWrap;
  tracker.revision = manifest.revision || 1;
  tracker.workspaceHash = manifest.workspaceHash || null;
  tracker.fileShas.set(GITHUB_MANIFEST_PATH, manifestSha);
  tracker.mediaKeys = { ...(manifest.mediaKeys ?? {}) };
  cachedManifestMediaKeys = { ...tracker.mediaKeys };

  const wsWrap = await getRepoJsonFile<GitHubVaultWorkspaceFile>(config, GITHUB_WORKSPACE_PATH);
  if (wsWrap) {
    tracker.fileShas.set(GITHUB_WORKSPACE_PATH, wsWrap.sha);
  }

  // Pull BOTH active and 30-day binned stories so deletions & restorations stay synced across devices
  const manifestEntries = manifest.stories ?? [];
  const storyFiles: GitHubVaultStoryFile[] = [];
  onProgress?.({
    phase: 'downloading_stories',
    completed: 0,
    total: Math.max(1, manifestEntries.length),
  });

  for (let i = 0; i < manifestEntries.length; i++) {
    const entry = manifestEntries[i];
    tracker.knownStoryIds.add(entry.storyId);
    const path = buildGitHubStoryPath(entry.storyId);
    const storyWrap = await getRepoJsonFile<GitHubVaultStoryFile>(config, path);
    if (storyWrap) {
      tracker.fileShas.set(path, storyWrap.sha);
      tracker.storyHashes.set(entry.storyId, entry.contentHash);
      storyFiles.push(storyWrap.data);
    }
    onProgress?.({
      phase: 'downloading_stories',
      completed: i + 1,
      total: Math.max(1, manifestEntries.length),
    });
  }

  // Download any missing portraits/maps referenced by pulled stories
  let downloadedImages = 0;
  if (config.syncImages) {
    const localBlobs = await listAllStoredBlobs();
    const localKeys = new Set(localBlobs.map((b) => b.key));
    const requiredKeys = new Set<string>();
    for (const sf of storyFiles) {
      for (const m of sf.media ?? []) {
        if (m.deletedAt === null && m.blobKey) requiredKeys.add(m.blobKey);
      }
      for (const sm of sf.storyMaps ?? []) {
        if (sm.deletedAt === null && sm.imageBlobKey) requiredKeys.add(sm.imageBlobKey);
      }
    }
    const plan = planGitHubMediaSync(requiredKeys, localKeys, tracker.mediaKeys);
    if (plan.toDownload.length > 0) {
      onProgress?.({
        phase: 'downloading_media',
        completed: 0,
        total: plan.toDownload.length,
      });
      for (let i = 0; i < plan.toDownload.length; i++) {
        const item = plan.toDownload[i];
        const file = await getRepoFile(config, item.meta.path);
        if (file) {
          const mimeType = item.meta.mimeType || 'image/jpeg';
          const blob = new Blob([file.bytes.buffer as ArrayBuffer], { type: mimeType });
          await saveMediaBlob(
            item.blobKey,
            blob,
            { mimeType, width: 0, height: 0 },
            { skipRemoteMirror: true },
          );
          downloadedImages += 1;
        }
        onProgress?.({
          phase: 'downloading_media',
          completed: i + 1,
          total: plan.toDownload.length,
        });
      }
    }
  }

  return {
    hasVaultData: true,
    manifest,
    workspace: wsWrap?.data ?? null,
    storyFiles,
    downloadedImages,
    tracker,
  };
}

/**
 * Incrementally pushes only changed stories, workspace settings, and new portrait/map images
 * to the user's private GitHub repository.
 */
export async function pushGitHubVaultSnapshot(
  config: GitHubVaultConfig,
  deviceId: string,
  database: ChronicleDatabase,
  tracker: GitHubVaultTracker,
  options?: { forceAll?: boolean; onProgress?: (progress: GitHubVaultProgress) => void },
): Promise<GitHubVaultPushResult> {
  const forceAll = Boolean(options?.forceAll);
  const onProgress = options?.onProgress;

  onProgress?.({ phase: 'checking', completed: 0, total: 1 });

  // Refresh remote manifest first if tracker hasn't loaded yet so we never clobber mediaKeys or miss stale files
  if (!tracker.fileShas.has(GITHUB_MANIFEST_PATH)) {
    const existingManifest = await fetchGitHubVaultManifest(config);
    if (existingManifest) {
      tracker.fileShas.set(GITHUB_MANIFEST_PATH, existingManifest.sha);
      tracker.revision = Math.max(tracker.revision, existingManifest.manifest.revision || 0);
      for (const s of existingManifest.manifest.stories ?? []) {
        tracker.knownStoryIds.add(s.storyId);
      }
      tracker.mediaKeys = {
        ...existingManifest.manifest.mediaKeys,
        ...tracker.mediaKeys,
      };
    }
  }

  let wroteAny = false;
  let wroteStories = 0;
  let deletedStories = 0;

  // 1. Workspace file (includes synced tombstones & dismissedSeedOrigins)
  const wsPayload = buildGitHubVaultWorkspacePayload(database);
  if (forceAll || tracker.workspaceHash !== wsPayload.workspaceHash) {
    const newSha = await putRepoFileBase64(
      config,
      GITHUB_WORKSPACE_PATH,
      encodeUtf8Base64(JSON.stringify(wsPayload)),
      'Chronicle: sync workspace settings',
      tracker.fileShas.get(GITHUB_WORKSPACE_PATH),
    );
    tracker.fileShas.set(GITHUB_WORKSPACE_PATH, newSha);
    tracker.workspaceHash = wsPayload.workspaceHash;
    wroteAny = true;
  }

  // 2. Changed stories (both active and 30-day binned)
  const storyPayloads = database.stories.map((s) => buildGitHubVaultStoryPayload(database, s));
  const localStoryIdSet = new Set(storyPayloads.map((p) => p.storyId));
  const dirtyStories = storyPayloads.filter(
    (p) => forceAll || tracker.storyHashes.get(p.storyId) !== p.contentHash,
  );

  if (dirtyStories.length > 0) {
    onProgress?.({
      phase: 'uploading_stories',
      completed: 0,
      total: dirtyStories.length,
    });
    for (let i = 0; i < dirtyStories.length; i++) {
      const part = dirtyStories[i];
      const storyPath = buildGitHubStoryPath(part.storyId);
      const newSha = await putRepoFileBase64(
        config,
        storyPath,
        encodeUtf8Base64(JSON.stringify(part)),
        part.deleted
          ? `Chronicle: move story "${part.title}" to 30-day bin`
          : `Chronicle: sync story "${part.title}"`,
        tracker.fileShas.get(storyPath),
      );
      tracker.fileShas.set(storyPath, newSha);
      tracker.storyHashes.set(part.storyId, part.contentHash);
      tracker.knownStoryIds.add(part.storyId);
      wroteStories += 1;
      wroteAny = true;
      onProgress?.({
        phase: 'uploading_stories',
        completed: i + 1,
        total: dirtyStories.length,
      });
    }
  }

  // 2b. Permanently remove story JSON files from GitHub when stories were purged or deduplicated
  const staleRemoteStoryIds = Array.from(tracker.knownStoryIds).filter(
    (id) => !localStoryIdSet.has(id),
  );
  if (staleRemoteStoryIds.length > 0) {
    onProgress?.({
      phase: 'deleting_stories',
      completed: 0,
      total: staleRemoteStoryIds.length,
    });
    for (let i = 0; i < staleRemoteStoryIds.length; i++) {
      const staleId = staleRemoteStoryIds[i];
      const stalePath = buildGitHubStoryPath(staleId);
      const removed = await deleteRepoFile(
        config,
        stalePath,
        `Chronicle: permanently remove story ${staleId}`,
        tracker.fileShas.get(stalePath),
      );
      tracker.knownStoryIds.delete(staleId);
      tracker.storyHashes.delete(staleId);
      tracker.fileShas.delete(stalePath);
      if (removed) deletedStories += 1;
      wroteAny = true;
      onProgress?.({
        phase: 'deleting_stories',
        completed: i + 1,
        total: staleRemoteStoryIds.length,
      });
    }
  }

  // 3. New portrait & map images (and clean up orphaned repo images after permanent story purge)
  let uploadedImages = 0;
  let downloadedImages = 0;
  if (config.syncImages) {
    const requiredKeys = collectDatabaseMediaKeys(database);
    // Keep media keys referenced by binned stories too so restoring from 30-day bin keeps portraits/maps
    for (const m of database.media) {
      if (m.deletedAt === null && m.blobKey && localStoryIdSet.has(m.storyId)) {
        requiredKeys.add(m.blobKey);
      }
    }
    for (const sm of database.storyMaps ?? []) {
      if (sm.deletedAt === null && sm.imageBlobKey && localStoryIdSet.has(sm.storyId)) {
        requiredKeys.add(sm.imageBlobKey);
      }
    }
    const localBlobs = await listAllStoredBlobs();
    const localKeys = new Set(localBlobs.map((b) => b.key));
    const plan = planGitHubMediaSync(requiredKeys, localKeys, tracker.mediaKeys);

    if (plan.toUpload.length > 0) {
      onProgress?.({
        phase: 'uploading_media',
        completed: 0,
        total: plan.toUpload.length,
      });
      for (let i = 0; i < plan.toUpload.length; i++) {
        const blobKey = plan.toUpload[i];
        const record = await loadMediaBlob(blobKey);
        if (record?.blob) {
          const mimeType = record.mimeType || record.blob.type || 'image/jpeg';
          const mediaPath = buildGitHubMediaPath(blobKey, mimeType);
          const buf = new Uint8Array(await record.blob.arrayBuffer());
          const sha = await putRepoFileBase64(
            config,
            mediaPath,
            encodeBytesBase64(buf),
            `Chronicle: upload image ${blobKey}`,
            tracker.fileShas.get(mediaPath),
          );
          tracker.fileShas.set(mediaPath, sha);
          tracker.mediaKeys[blobKey] = {
            path: mediaPath,
            mimeType,
            size: record.blob.size,
            sha,
          };
          uploadedImages += 1;
          wroteAny = true;
        }
        onProgress?.({
          phase: 'uploading_media',
          completed: i + 1,
          total: plan.toUpload.length,
        });
      }
    }

    if (plan.toDownload.length > 0) {
      onProgress?.({
        phase: 'downloading_media',
        completed: 0,
        total: plan.toDownload.length,
      });
      for (let i = 0; i < plan.toDownload.length; i++) {
        const item = plan.toDownload[i];
        const file = await getRepoFile(config, item.meta.path);
        if (file) {
          const mimeType = item.meta.mimeType || 'image/jpeg';
          const blob = new Blob([file.bytes.buffer as ArrayBuffer], { type: mimeType });
          await saveMediaBlob(
            item.blobKey,
            blob,
            { mimeType, width: 0, height: 0 },
            { skipRemoteMirror: true },
          );
          downloadedImages += 1;
        }
        onProgress?.({
          phase: 'downloading_media',
          completed: i + 1,
          total: plan.toDownload.length,
        });
      }
    }
    // When stories were permanently deleted, prune orphaned media blobs from GitHub repo too
    if (deletedStories > 0) {
      const orphanMediaEntries = Object.entries(tracker.mediaKeys).filter(
        ([blobKey]) => !requiredKeys.has(blobKey),
      );
      for (const [blobKey, meta] of orphanMediaEntries) {
        try {
          await deleteRepoFile(
            config,
            meta.path,
            `Chronicle: clean up unused media ${blobKey}`,
            meta.sha ?? tracker.fileShas.get(meta.path),
          );
          delete tracker.mediaKeys[blobKey];
          tracker.fileShas.delete(meta.path);
          wroteAny = true;
        } catch {
          // Non-fatal: keep syncing manifest even if one orphan media delete fails
        }
      }
    }
  }

  // 4. Write lightweight manifest cursor if anything changed (or vault is brand new)
  const nextRevision = Math.max(1, tracker.revision + (wroteAny ? 1 : 0));
  if (wroteAny || !tracker.fileShas.has(GITHUB_MANIFEST_PATH)) {
    const manifest: GitHubVaultManifest = {
      version: 1,
      revision: nextRevision,
      updatedAt: Date.now(),
      deviceId,
      activeStoryId: wsPayload.activeStoryId,
      workspaceHash: wsPayload.workspaceHash,
      stories: storyPayloads.map((p) => ({
        storyId: p.storyId,
        title: p.title,
        contentHash: p.contentHash,
        deleted: p.deleted,
        updatedAt: Date.now(),
      })),
      mediaKeys: tracker.mediaKeys,
    };
    const manifestSha = await putRepoFileBase64(
      config,
      GITHUB_MANIFEST_PATH,
      encodeUtf8Base64(JSON.stringify(manifest, null, 2)),
      `Chronicle: sync revision #${nextRevision}`,
      tracker.fileShas.get(GITHUB_MANIFEST_PATH),
    );
    tracker.fileShas.set(GITHUB_MANIFEST_PATH, manifestSha);
    tracker.revision = nextRevision;
  }

  cachedManifestMediaKeys = { ...tracker.mediaKeys };
  const mediaList = Object.values(tracker.mediaKeys);
  const totalMediaBytes = mediaList.reduce((sum, m) => sum + (m.size || 0), 0);

  return {
    wroteStories,
    deletedStories,
    uploadedImages,
    downloadedImages,
    revision: tracker.revision,
    totalMediaCount: mediaList.length,
    totalMediaBytes,
  };
}

/**
 * Lazy on-demand image download from private GitHub repo for `mediaStore.resolveMediaObjectUrl`.
 */
export async function fetchSingleBlobFromGitHubVault(
  blobKey: string,
): Promise<{ blob: Blob; mimeType: string } | null> {
  const cfg = activeVaultConfig;
  if (!cfg || !cfg.syncImages) return null;

  const existing = githubDownloadInFlight.get(blobKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      let meta = cachedManifestMediaKeys[blobKey];
      if (!meta) {
        const mWrap = await fetchGitHubVaultManifest(cfg);
        if (mWrap?.manifest.mediaKeys) {
          cachedManifestMediaKeys = { ...mWrap.manifest.mediaKeys };
          meta = cachedManifestMediaKeys[blobKey];
        }
      }
      if (!meta) return null;
      const file = await getRepoFile(cfg, meta.path);
      if (!file) return null;
      const mimeType = meta.mimeType || 'image/jpeg';
      return {
        blob: new Blob([file.bytes.buffer as ArrayBuffer], { type: mimeType }),
        mimeType,
      };
    } catch {
      return null;
    }
  })();

  githubDownloadInFlight.set(blobKey, task);
  try {
    return await task;
  } finally {
    if (githubDownloadInFlight.get(blobKey) === task) {
      githubDownloadInFlight.delete(blobKey);
    }
  }
}

/**
 * Background mirror when user uploads a new portrait or map while GitHub Vault is connected.
 */
export async function uploadSingleBlobToGitHubVault(
  blobKey: string,
  blob: Blob,
  mimeType?: string,
  tracker?: GitHubVaultTracker,
): Promise<GitHubVaultMediaMeta | null> {
  const cfg = activeVaultConfig;
  if (!cfg || !cfg.syncImages || !cfg.autoSync) return null;
  if (cachedManifestMediaKeys[blobKey]) return cachedManifestMediaKeys[blobKey];

  const existing = githubUploadInFlight.get(blobKey);
  if (existing) return existing;

  const task = (async () => {
    const effectiveMime = mimeType || blob.type || 'image/jpeg';
    const mediaPath = buildGitHubMediaPath(blobKey, effectiveMime);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const sha = await putRepoFileBase64(
      cfg,
      mediaPath,
      encodeBytesBase64(buf),
      `Chronicle: upload image ${blobKey}`,
      tracker?.fileShas.get(mediaPath),
    );
    const meta: GitHubVaultMediaMeta = {
      path: mediaPath,
      mimeType: effectiveMime,
      size: blob.size,
      sha,
    };
    cachedManifestMediaKeys[blobKey] = meta;
    if (tracker) {
      tracker.fileShas.set(mediaPath, sha);
      tracker.mediaKeys[blobKey] = meta;
    }
    return meta;
  })();

  githubUploadInFlight.set(blobKey, task);
  try {
    return await task;
  } finally {
    if (githubUploadInFlight.get(blobKey) === task) {
      githubUploadInFlight.delete(blobKey);
    }
  }
}

export { decodeUtf8Base64 };
