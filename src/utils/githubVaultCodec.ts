import type {
  AppSettings,
  ChronicleDatabase,
  Entry,
  Kind,
  KindPreset,
  LayoutPosition,
  LogOp,
  MediaItem,
  NoteItem,
  RelationPreset,
  RelationType,
  Story,
  StoryMap,
  StoryTemplate,
} from '../types/chronicle';
import {
  computeContentHash,
  isSafeImageDataUrl,
  isSafeImageSource,
  sanitizeForFirestore,
  sanitizeFirestoreId,
} from './cloudSyncCodec';

export interface GitHubVaultConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  autoSync: boolean;
  syncImages: boolean;
}

export interface GitHubVaultManifestStoryEntry {
  storyId: string;
  title: string;
  contentHash: string;
  deleted: boolean;
  updatedAt: number;
}

export interface GitHubVaultMediaMeta {
  path: string;
  mimeType: string;
  size: number;
  sha?: string;
}

export interface GitHubVaultManifest {
  version: 1;
  revision: number;
  updatedAt: number;
  deviceId: string;
  activeStoryId: string;
  workspaceHash: string;
  stories: GitHubVaultManifestStoryEntry[];
  mediaKeys: Record<string, GitHubVaultMediaMeta>;
}

export interface GitHubVaultWorkspaceFile {
  activeStoryId: string;
  settings: AppSettings;
  userTemplates: StoryTemplate[];
  userKindPresets: KindPreset[];
  userRelationPresets: RelationPreset[];
  workspaceHash: string;
}

export interface GitHubVaultStoryFile {
  storyId: string;
  title: string;
  contentHash: string;
  deleted: boolean;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  logs: LogOp[];
  notes: NoteItem[];
  media: MediaItem[];
  storyMaps: StoryMap[];
  layouts: LayoutPosition[];
}

export interface GitHubMediaSyncPlan {
  toUpload: string[];
  toDownload: Array<{ blobKey: string; meta: GitHubVaultMediaMeta }>;
  alreadySynced: string[];
}

/**
 * Parses `owner/repo` or `https://github.com/owner/repo(.git)` cleanly.
 */
export function parseGitHubRepoInput(
  raw: string,
): { owner: string; repo: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  let pathPart = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (!/^(www\.)?github\.com$/i.test(url.hostname)) return null;
      pathPart = url.pathname.replace(/^\/+/, '');
    } catch {
      return null;
    }
  } else if (/^github\.com\//i.test(trimmed)) {
    pathPart = trimmed.replace(/^github\.com\//i, '');
  }

  pathPart = pathPart.replace(/\.git$/i, '').replace(/\/+$/, '');
  const segments = pathPart.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1];
  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(owner) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(repo)) {
    return null;
  }
  return { owner, repo };
}

/**
 * Encodes arbitrary Uint8Array binary bytes into Base64 safely without call-stack overflow.
 */
export function encodeBytesBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK);
    let binary = '';
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
    parts.push(binary);
  }
  return btoa(parts.join(''));
}

/**
 * Decodes Base64 (ignoring whitespace/newlines from GitHub API) into Uint8Array.
 */
export function decodeBytesBase64(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Full UTF-8 safe Base64 encode/decode (handles emojis, CJK, accents cleanly).
 */
export function encodeUtf8Base64(text: string): string {
  return encodeBytesBase64(new TextEncoder().encode(text));
}

export function decodeUtf8Base64(b64: string): string {
  return new TextDecoder().decode(decodeBytesBase64(b64));
}

function extensionForMime(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('avif')) return 'avif';
  return 'jpg';
}

export function buildGitHubMediaPath(blobKey: string, mimeType?: string): string {
  const safeKey = blobKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = extensionForMime(mimeType);
  return `chronicle/media/${safeKey}.${ext}`;
}

export function buildGitHubStoryPath(storyId: string): string {
  return `chronicle/stories/${sanitizeFirestoreId(storyId, 'story')}.json`;
}

export const GITHUB_MANIFEST_PATH = 'chronicle/manifest.json';
export const GITHUB_WORKSPACE_PATH = 'chronicle/workspace.json';

export function buildGitHubVaultWorkspacePayload(
  db: ChronicleDatabase,
): GitHubVaultWorkspaceFile {
  const activeStoryId = sanitizeFirestoreId(
    db.activeStoryId || db.stories[0]?.id || 'story_default',
    'story_default',
  );
  const settings = sanitizeForFirestore(db.settings, true);
  const userTemplates = sanitizeForFirestore(db.userTemplates ?? [], true);
  const userKindPresets = sanitizeForFirestore(db.userKindPresets ?? [], true);
  const userRelationPresets = sanitizeForFirestore(db.userRelationPresets ?? [], true);
  const workspaceHash = computeContentHash({
    activeStoryId,
    settings,
    userTemplates,
    userKindPresets,
    userRelationPresets,
  });

  return {
    activeStoryId,
    settings,
    userTemplates,
    userKindPresets,
    userRelationPresets,
    workspaceHash,
  };
}

export function buildGitHubVaultStoryPayload(
  db: ChronicleDatabase,
  story: Story,
): GitHubVaultStoryFile {
  const storyId = sanitizeFirestoreId(story.id, 'story');
  const title = (story.name || 'Untitled Story').trim().slice(0, 200) || 'Untitled Story';
  const sanitizedStory = sanitizeForFirestore(story, true);
  const kinds = sanitizeForFirestore(
    db.kinds.filter((k) => k.storyId === story.id),
    true,
  );
  const relationTypes = sanitizeForFirestore(
    db.relationTypes.filter((r) => r.storyId === story.id),
    true,
  );
  const entries = sanitizeForFirestore(
    db.entries.filter((e) => e.storyId === story.id),
    true,
  );
  const logs = sanitizeForFirestore(
    db.logs.filter((l) => l.storyId === story.id),
    true,
  );
  const notes = sanitizeForFirestore(
    db.notes.filter((n) => n.storyId === story.id),
    true,
  );
  const media = sanitizeForFirestore(
    db.media.filter((m) => m.storyId === story.id),
    true,
  );
  const storyMaps = sanitizeForFirestore(
    (db.storyMaps ?? []).filter((sm) => sm.storyId === story.id),
    true,
  );
  const layouts = sanitizeForFirestore(
    db.layouts.filter((l) => l.storyId === story.id),
    true,
  );
  const deleted = story.deletedAt !== null;

  const contentHash = computeContentHash({
    story: sanitizedStory,
    kinds,
    relationTypes,
    entries,
    logs,
    notes,
    media,
    storyMaps,
    layouts,
    deleted,
  });

  return {
    storyId,
    title,
    contentHash,
    deleted,
    story: sanitizedStory,
    kinds,
    relationTypes,
    entries,
    logs,
    notes,
    media,
    storyMaps,
    layouts,
  };
}

export function planGitHubMediaSync(
  requiredKeys: Set<string>,
  localKeys: Set<string>,
  manifestMediaKeys: Record<string, GitHubVaultMediaMeta>,
): GitHubMediaSyncPlan {
  const toUpload: string[] = [];
  const toDownload: Array<{ blobKey: string; meta: GitHubVaultMediaMeta }> = [];
  const alreadySynced: string[] = [];

  for (const key of requiredKeys) {
    const hasLocal = localKeys.has(key);
    const remoteMeta = manifestMediaKeys[key];
    if (hasLocal && remoteMeta) {
      alreadySynced.push(key);
    } else if (hasLocal && !remoteMeta) {
      toUpload.push(key);
    } else if (!hasLocal && remoteMeta) {
      toDownload.push({ blobKey: key, meta: remoteMeta });
    }
  }

  toUpload.sort();
  toDownload.sort((a, b) => a.blobKey.localeCompare(b.blobKey));
  alreadySynced.sort();
  return { toUpload, toDownload, alreadySynced };
}

export function reassembleDatabaseFromGitHubVault(
  localDb: ChronicleDatabase,
  workspace: GitHubVaultWorkspaceFile | null,
  storyFiles: GitHubVaultStoryFile[],
): ChronicleDatabase {
  const activeFiles = storyFiles.filter((f) => !f.deleted && f.story);
  if (activeFiles.length === 0) return localDb;

  const localMediaDataById = new Map<string, string>();
  for (const m of localDb.media) {
    if (m.dataUrl && m.dataUrl.startsWith('data:')) {
      localMediaDataById.set(m.id, m.dataUrl);
    }
  }
  const localMapDataById = new Map<string, string>();
  for (const sm of localDb.storyMaps ?? []) {
    if (sm.imageDataUrl && sm.imageDataUrl.startsWith('data:')) {
      localMapDataById.set(sm.id, sm.imageDataUrl);
    }
  }

  const stories: Story[] = [];
  const kinds: Kind[] = [];
  const relationTypes: RelationType[] = [];
  const entries: Entry[] = [];
  const logs: LogOp[] = [];
  const notes: NoteItem[] = [];
  const media: MediaItem[] = [];
  const storyMaps: StoryMap[] = [];
  const layouts: LayoutPosition[] = [];

  for (const sf of activeFiles) {
    stories.push(sf.story);
    if (Array.isArray(sf.kinds)) kinds.push(...sf.kinds);
    if (Array.isArray(sf.relationTypes)) relationTypes.push(...sf.relationTypes);
    if (Array.isArray(sf.entries)) entries.push(...sf.entries);
    if (Array.isArray(sf.logs)) logs.push(...sf.logs);
    if (Array.isArray(sf.notes)) notes.push(...sf.notes);
    if (Array.isArray(sf.layouts)) layouts.push(...sf.layouts);

    if (Array.isArray(sf.media)) {
      for (const m of sf.media) {
        const cleanRemote = isSafeImageSource(m.dataUrl) ? m.dataUrl : '';
        const localData = !cleanRemote ? localMediaDataById.get(m.id) : undefined;
        media.push({
          ...m,
          dataUrl: localData && isSafeImageDataUrl(localData) ? localData : cleanRemote,
        });
      }
    }

    if (Array.isArray(sf.storyMaps)) {
      for (const sm of sf.storyMaps) {
        const cleanRemote = isSafeImageSource(sm.imageDataUrl) ? sm.imageDataUrl : undefined;
        const localImg = !cleanRemote ? localMapDataById.get(sm.id) : undefined;
        storyMaps.push({
          ...sm,
          imageDataUrl: localImg && isSafeImageDataUrl(localImg) ? localImg : cleanRemote,
        });
      }
    }
  }

  const mergedSettings: AppSettings = workspace?.settings
    ? {
        ...localDb.settings,
        ...workspace.settings,
        mediaFolderName: localDb.settings.mediaFolderName,
      }
    : localDb.settings;

  const preferredActive = workspace?.activeStoryId || localDb.activeStoryId;
  const activeStoryId = stories.some((s) => s.id === preferredActive && s.deletedAt === null)
    ? preferredActive
    : stories.find((s) => s.deletedAt === null)?.id ?? stories[0].id;

  return {
    ...localDb,
    version: 4,
    activeStoryId,
    stories,
    kinds,
    relationTypes,
    entries,
    logs,
    notes,
    media,
    storyMaps,
    layouts,
    userTemplates: workspace?.userTemplates ?? localDb.userTemplates,
    userKindPresets: workspace?.userKindPresets ?? localDb.userKindPresets,
    userRelationPresets: workspace?.userRelationPresets ?? localDb.userRelationPresets,
    settings: mergedSettings,
  };
}

function mergeUniqueById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const seen = new Set(primary.map((i) => i.id));
  const out = [...primary];
  for (const item of secondary) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function mergeLocalAndGitHubVault(
  localDb: ChronicleDatabase,
  workspace: GitHubVaultWorkspaceFile | null,
  storyFiles: GitHubVaultStoryFile[],
  seededStoryIds: Set<string> = new Set(),
): ChronicleDatabase {
  const vaultDb = reassembleDatabaseFromGitHubVault(localDb, workspace, storyFiles);
  const vaultStoryIds = new Set(vaultDb.stories.map((s) => s.id));
  const uniqueLocalStories = localDb.stories.filter(
    (s) => s.deletedAt === null && !vaultStoryIds.has(s.id) && !seededStoryIds.has(s.id),
  );

  if (uniqueLocalStories.length === 0) {
    return {
      ...vaultDb,
      userTemplates: mergeUniqueById(vaultDb.userTemplates ?? [], localDb.userTemplates ?? []),
      userKindPresets: mergeUniqueById(
        vaultDb.userKindPresets ?? [],
        localDb.userKindPresets ?? [],
      ),
      userRelationPresets: mergeUniqueById(
        vaultDb.userRelationPresets ?? [],
        localDb.userRelationPresets ?? [],
      ),
    };
  }

  const uniqueIds = new Set(uniqueLocalStories.map((s) => s.id));
  return {
    ...vaultDb,
    stories: [...vaultDb.stories, ...uniqueLocalStories],
    kinds: [...vaultDb.kinds, ...localDb.kinds.filter((k) => uniqueIds.has(k.storyId))],
    relationTypes: [
      ...vaultDb.relationTypes,
      ...localDb.relationTypes.filter((r) => uniqueIds.has(r.storyId)),
    ],
    entries: [...vaultDb.entries, ...localDb.entries.filter((e) => uniqueIds.has(e.storyId))],
    logs: [...vaultDb.logs, ...localDb.logs.filter((l) => uniqueIds.has(l.storyId))],
    notes: [...vaultDb.notes, ...localDb.notes.filter((n) => uniqueIds.has(n.storyId))],
    media: [...vaultDb.media, ...localDb.media.filter((m) => uniqueIds.has(m.storyId))],
    storyMaps: [
      ...(vaultDb.storyMaps ?? []),
      ...(localDb.storyMaps ?? []).filter((sm) => uniqueIds.has(sm.storyId)),
    ],
    layouts: [...vaultDb.layouts, ...localDb.layouts.filter((l) => uniqueIds.has(l.storyId))],
    userTemplates: mergeUniqueById(vaultDb.userTemplates ?? [], localDb.userTemplates ?? []),
    userKindPresets: mergeUniqueById(vaultDb.userKindPresets ?? [], localDb.userKindPresets ?? []),
    userRelationPresets: mergeUniqueById(
      vaultDb.userRelationPresets ?? [],
      localDb.userRelationPresets ?? [],
    ),
  };
}

export function formatGitHubVaultError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/401|bad credentials/i.test(msg)) {
    return 'GitHub token was rejected (401). Double-check that your token is valid and not expired.';
  }
  if (/403|resource not accessible|forbidden|rate limit/i.test(msg)) {
    if (/rate limit/i.test(msg)) {
      return 'GitHub API rate limit reached. Try again in a few minutes.';
    }
    return 'Token lacks permission (403). Make sure the token has Contents: Read and write for this repo.';
  }
  if (/404|not found/i.test(msg)) {
    return 'Repository or branch not found (404). Check owner/repo spelling and make sure the repo has at least one commit (e.g. README).';
  }
  if (/409|conflict/i.test(msg)) {
    return 'Another device updated the vault at the same moment. Tap Sync Now to retry.';
  }
  if (/failed to fetch|networkerror/i.test(msg)) {
    return 'Could not reach GitHub — check your internet connection.';
  }
  return msg || 'GitHub Vault sync failed.';
}
