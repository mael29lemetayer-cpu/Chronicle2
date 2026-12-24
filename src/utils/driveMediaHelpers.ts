import type { ChronicleDatabase } from '../types/chronicle';

export interface DriveMediaFileMeta {
  id: string;
  name: string;
  blobKey: string;
  mimeType: string;
  size: number;
  modifiedTime?: string;
}

export interface DriveMediaSyncPlan {
  /** Local IndexedDB keys referenced by active stories that are not yet on Drive */
  toUpload: string[];
  /** Drive-backed keys referenced by active stories that are missing from local IndexedDB */
  toDownload: DriveMediaFileMeta[];
  /** Keys already present both locally and in Drive */
  alreadySynced: string[];
  /** Drive files in appDataFolder no longer referenced by any active story (never deleted silently) */
  orphansOnDrive: DriveMediaFileMeta[];
}

const DRIVE_FILE_PREFIX = 'chronicle_blob__';

function extensionForMime(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('avif')) return 'avif';
  return 'jpg';
}

/**
 * Collects every live portrait & map blobKey referenced by non-deleted stories.
 */
export function collectDatabaseMediaKeys(db: ChronicleDatabase): Set<string> {
  const activeStoryIds = new Set(
    db.stories.filter((s) => s.deletedAt === null).map((s) => s.id),
  );
  const keys = new Set<string>();
  for (const m of db.media) {
    if (m.deletedAt === null && activeStoryIds.has(m.storyId) && m.blobKey) {
      keys.add(m.blobKey);
    }
  }
  for (const sm of db.storyMaps ?? []) {
    if (sm.deletedAt === null && activeStoryIds.has(sm.storyId) && sm.imageBlobKey) {
      keys.add(sm.imageBlobKey);
    }
  }
  return keys;
}

/**
 * Deterministic filename inside Google Drive's private `appDataFolder`.
 */
export function encodeDriveMediaFilename(blobKey: string, mimeType?: string): string {
  const safeKey = blobKey.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = extensionForMime(mimeType);
  return `${DRIVE_FILE_PREFIX}${safeKey}.${ext}`;
}

/**
 * Extracts the Chronicle `blobKey` from Drive file metadata (`appProperties` first, filename fallback).
 */
export function extractBlobKeyFromDriveFile(file: {
  name?: string;
  appProperties?: Record<string, string>;
}): string | null {
  const propKey = file.appProperties?.chronicleBlobKey?.trim();
  if (propKey) return propKey;
  const name = file.name || '';
  if (!name.startsWith(DRIVE_FILE_PREFIX)) return null;
  const rest = name.slice(DRIVE_FILE_PREFIX.length);
  const dotIdx = rest.lastIndexOf('.');
  const raw = dotIdx > 0 ? rest.slice(0, dotIdx) : rest;
  return raw.trim() || null;
}

/**
 * Pure diff planner between active database media keys, local IndexedDB blobs, and Google Drive files.
 */
export function planDriveMediaSync(
  requiredKeys: Set<string>,
  localKeys: Set<string>,
  remoteByKey: Map<string, DriveMediaFileMeta>,
): DriveMediaSyncPlan {
  const toUpload: string[] = [];
  const toDownload: DriveMediaFileMeta[] = [];
  const alreadySynced: string[] = [];
  const orphansOnDrive: DriveMediaFileMeta[] = [];

  for (const key of requiredKeys) {
    const hasLocal = localKeys.has(key);
    const remote = remoteByKey.get(key);
    if (hasLocal && remote) {
      alreadySynced.push(key);
    } else if (hasLocal && !remote) {
      toUpload.push(key);
    } else if (!hasLocal && remote) {
      toDownload.push(remote);
    }
  }

  for (const [key, meta] of remoteByKey.entries()) {
    if (!requiredKeys.has(key)) {
      orphansOnDrive.push(meta);
    }
  }

  toUpload.sort();
  toDownload.sort((a, b) => a.blobKey.localeCompare(b.blobKey));
  alreadySynced.sort();
  orphansOnDrive.sort((a, b) => a.blobKey.localeCompare(b.blobKey));

  return { toUpload, toDownload, alreadySynced, orphansOnDrive };
}

/**
 * Builds a `multipart/related` Blob body for Google Drive v3 file creation in `appDataFolder`.
 */
export function buildMultipartDriveUploadBody(
  metadata: {
    name: string;
    mimeType: string;
    parents: string[];
    appProperties: Record<string, string>;
  },
  fileBlob: Blob,
  boundary = 'chronicle_drive_boundary_7f9a',
): { body: Blob; contentType: string } {
  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${metadata.mimeType || 'application/octet-stream'}\r\n\r\n`;
  const closing = `\r\n--${boundary}--`;
  const body = new Blob([preamble, fileBlob, closing], {
    type: `multipart/related; boundary=${boundary}`,
  });
  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

export function formatDriveErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/popup-closed-by-user|cancelled-popup-request/i.test(msg)) {
    return 'Google Drive connection was cancelled.';
  }
  if (/popup-blocked/i.test(msg)) {
    return 'Sign-in pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (/401|expired|unauthenticated|auth/i.test(msg)) {
    return 'Google Drive session expired — tap Connect Google Drive to refresh access.';
  }
  if (/403|insufficient|permission|scope/i.test(msg)) {
    return 'Google Drive permission was not granted. Please reconnect and allow Drive app storage.';
  }
  if (/quota|storageLimitExceeded/i.test(msg)) {
    return 'Google Drive storage quota reached.';
  }
  return msg || 'Google Drive image sync failed.';
}
