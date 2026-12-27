/**
 * Client-side Google Drive API v3 (`appDataFolder`) media sync engine.
 * - Uses only the least-privilege `drive.appdata` scope (private hidden app folder)
 * - Keeps all OAuth tokens strictly in memory (passed in from `firebase.ts`)
 * - Caches every downloaded image permanently in local IndexedDB (`mediaStore.ts`)
 * - Deduplicates concurrent downloads and caps parallel transfers for speed & stability
 * - Never deletes Drive files unless explicitly invoked after user confirmation
 */
import type { ChronicleDatabase } from '../types/chronicle';
import {
  clearDriveAccessToken,
  getDriveAccessToken,
} from '../firebaseAuth';
import {
  listAllStoredBlobs,
  loadMediaBlob,
  saveMediaBlob,
} from './mediaStore';
import {
  buildMultipartDriveUploadBody,
  collectDatabaseMediaKeys,
  encodeDriveMediaFilename,
  extractBlobKeyFromDriveFile,
  planDriveMediaSync,
  type DriveMediaFileMeta,
} from '../utils/driveMediaHelpers';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveAuthExpiredError extends Error {
  status: number;
  constructor(status: number, message = 'Google Drive access token expired') {
    super(message);
    this.name = 'DriveAuthExpiredError';
    this.status = status;
  }
}

export interface DriveSyncProgress {
  phase: 'listing' | 'uploading' | 'downloading' | 'deleting';
  completed: number;
  total: number;
}

export interface DriveSyncSummary {
  uploaded: number;
  downloaded: number;
  alreadySynced: number;
  remoteCount: number;
  remoteBytes: number;
  orphans: DriveMediaFileMeta[];
}

// In-memory index & in-flight deduplication (cleared automatically on sign-out / 401)
let cachedRemoteIndex: Map<string, DriveMediaFileMeta> | null = null;
let indexFetchInFlight: Promise<Map<string, DriveMediaFileMeta>> | null = null;
const downloadInFlight = new Map<string, Promise<{ blob: Blob; mimeType: string } | null>>();
const uploadInFlight = new Map<string, Promise<DriveMediaFileMeta | null>>();

export function resetDriveMediaCache(): void {
  cachedRemoteIndex = null;
  indexFetchInFlight = null;
  downloadInFlight.clear();
  uploadInFlight.clear();
}

export function getCachedDriveIndexSnapshot(): DriveMediaFileMeta[] {
  if (!cachedRemoteIndex) return [];
  return Array.from(cachedRemoteIndex.values());
}

async function driveFetch(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearDriveAccessToken();
    resetDriveMediaCache();
    throw new DriveAuthExpiredError(401, 'Google Drive session expired (401)');
  }
  if (res.status === 403) {
    const text = await res.text().catch(() => '');
    if (/insufficient|scope|auth|permission/i.test(text)) {
      clearDriveAccessToken();
      resetDriveMediaCache();
      throw new DriveAuthExpiredError(403, 'Google Drive permission required (403)');
    }
    throw new Error(text || 'Google Drive request forbidden (403)');
  }
  return res;
}

interface RawDriveFile {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: string;
  modifiedTime?: string;
  appProperties?: Record<string, string>;
}

/**
 * Lists all Chronicle media blobs stored in the user's private Google Drive `appDataFolder`.
 */
export async function listDriveMediaIndex(
  accessToken: string,
  options?: { forceRefresh?: boolean },
): Promise<Map<string, DriveMediaFileMeta>> {
  if (!options?.forceRefresh && cachedRemoteIndex) {
    return cachedRemoteIndex;
  }
  if (!options?.forceRefresh && indexFetchInFlight) {
    return indexFetchInFlight;
  }

  const run = (async () => {
    const byKey = new Map<string, DriveMediaFileMeta>();
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        pageSize: '1000',
        fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,appProperties)',
        q: 'trashed = false',
      });
      if (pageToken) params.set('pageToken', pageToken);

      const res = await driveFetch(
        `${DRIVE_FILES_ENDPOINT}?${params.toString()}`,
        accessToken,
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(errText || `Drive list failed (${res.status})`);
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: RawDriveFile[];
      };

      for (const f of data.files ?? []) {
        if (!f.id) continue;
        const blobKey = extractBlobKeyFromDriveFile(f);
        if (!blobKey) continue;
        const sizeNum = Number(f.size ?? 0);
        const existing = byKey.get(blobKey);
        // Keep newest copy if a duplicate exists
        if (
          !existing ||
          (f.modifiedTime && (!existing.modifiedTime || f.modifiedTime > existing.modifiedTime))
        ) {
          byKey.set(blobKey, {
            id: f.id,
            name: f.name || encodeDriveMediaFilename(blobKey, f.mimeType),
            blobKey,
            mimeType: f.mimeType || 'image/jpeg',
            size: Number.isFinite(sizeNum) ? sizeNum : 0,
            modifiedTime: f.modifiedTime,
          });
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken);

    cachedRemoteIndex = byKey;
    return byKey;
  })();

  indexFetchInFlight = run;
  try {
    return await run;
  } finally {
    if (indexFetchInFlight === run) {
      indexFetchInFlight = null;
    }
  }
}

/**
 * Uploads a single Chronicle media Blob to Google Drive's private `appDataFolder`.
 * Deduplicated per `blobKey` so rapid saves never upload duplicate files.
 */
export async function uploadBlobToDrive(
  accessToken: string,
  blobKey: string,
  blob: Blob,
  mimeType?: string,
): Promise<DriveMediaFileMeta | null> {
  const existingTask = uploadInFlight.get(blobKey);
  if (existingTask) return existingTask;

  const task = (async () => {
    // Skip if already present in cached Drive index
    if (cachedRemoteIndex?.has(blobKey)) {
      return cachedRemoteIndex.get(blobKey) ?? null;
    }

    const effectiveMime = mimeType || blob.type || 'image/jpeg';
    const filename = encodeDriveMediaFilename(blobKey, effectiveMime);
    const { body, contentType } = buildMultipartDriveUploadBody(
      {
        name: filename,
        mimeType: effectiveMime,
        parents: ['appDataFolder'],
        appProperties: { chronicleBlobKey: blobKey },
      },
      blob,
    );

    const res = await driveFetch(
      `${DRIVE_UPLOAD_ENDPOINT}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,appProperties`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body,
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `Drive upload failed (${res.status})`);
    }
    const created = (await res.json()) as RawDriveFile;
    if (!created.id) return null;

    const meta: DriveMediaFileMeta = {
      id: created.id,
      name: created.name || filename,
      blobKey,
      mimeType: created.mimeType || effectiveMime,
      size: Number(created.size ?? blob.size) || blob.size,
      modifiedTime: created.modifiedTime || new Date().toISOString(),
    };
    if (!cachedRemoteIndex) {
      cachedRemoteIndex = new Map();
    }
    cachedRemoteIndex.set(blobKey, meta);
    return meta;
  })();

  uploadInFlight.set(blobKey, task);
  try {
    return await task;
  } finally {
    if (uploadInFlight.get(blobKey) === task) {
      uploadInFlight.delete(blobKey);
    }
  }
}

/**
 * Downloads the raw binary image blob for a given Google Drive file ID.
 */
export async function downloadBlobFromDrive(
  accessToken: string,
  fileId: string,
): Promise<{ blob: Blob; mimeType: string }> {
  const res = await driveFetch(
    `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(fileId)}?alt=media`,
    accessToken,
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Drive download failed (${res.status})`);
  }
  const blob = await res.blob();
  const mimeType = blob.type || res.headers.get('Content-Type') || 'image/jpeg';
  return { blob, mimeType };
}

/**
 * Lazy on-demand fetch for `mediaStore.resolveMediaObjectUrl` when a local device
 * doesn't have a portrait or map cached in IndexedDB yet.
 */
export async function fetchSingleBlobFromDrive(
  blobKey: string,
): Promise<{ blob: Blob; mimeType: string } | null> {
  const token = getDriveAccessToken();
  if (!token) return null;

  const existing = downloadInFlight.get(blobKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      const index = await listDriveMediaIndex(token);
      const meta = index.get(blobKey);
      if (!meta) return null;
      return await downloadBlobFromDrive(token, meta.id);
    } catch {
      return null;
    }
  })();

  downloadInFlight.set(blobKey, task);
  try {
    return await task;
  } finally {
    if (downloadInFlight.get(blobKey) === task) {
      downloadInFlight.delete(blobKey);
    }
  }
}

/**
 * Deletes specific files from the user's private Google Drive `appDataFolder`.
 * MUST only be called after explicit user confirmation in UI.
 */
export async function deleteDriveMediaFiles(
  accessToken: string,
  files: DriveMediaFileMeta[],
  onProgress?: (progress: DriveSyncProgress) => void,
): Promise<{ deletedCount: number; freedBytes: number }> {
  let deletedCount = 0;
  let freedBytes = 0;
  const total = files.length;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.({ phase: 'deleting', completed: i, total });
    const res = await driveFetch(
      `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`,
      accessToken,
      { method: 'DELETE' },
    );
    if (res.ok || res.status === 404) {
      deletedCount += 1;
      freedBytes += file.size || 0;
      cachedRemoteIndex?.delete(file.blobKey);
    }
  }

  onProgress?.({ phase: 'deleting', completed: total, total });
  return { deletedCount, freedBytes };
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

/**
 * Runs a full two-way sync between local IndexedDB media blobs and Google Drive `appDataFolder`:
 * 1. Uploads local portraits & maps not yet backed up to Drive
 * 2. Downloads remote Drive portraits & maps missing locally into IndexedDB
 * 3. Reports any unused orphan Drive files without deleting them (user confirms separately)
 */
export async function syncAllMediaWithDrive(
  database: ChronicleDatabase,
  accessToken: string,
  onProgress?: (progress: DriveSyncProgress) => void,
): Promise<DriveSyncSummary> {
  onProgress?.({ phase: 'listing', completed: 0, total: 1 });
  const remoteByKey = await listDriveMediaIndex(accessToken, { forceRefresh: true });
  const localBlobs = await listAllStoredBlobs();
  const localKeys = new Set(localBlobs.map((b) => b.key));
  const requiredKeys = collectDatabaseMediaKeys(database);

  const plan = planDriveMediaSync(requiredKeys, localKeys, remoteByKey);

  let uploaded = 0;
  if (plan.toUpload.length > 0) {
    let done = 0;
    onProgress?.({ phase: 'uploading', completed: 0, total: plan.toUpload.length });
    await runWithConcurrency(plan.toUpload, 3, async (blobKey) => {
      const record = await loadMediaBlob(blobKey);
      if (record?.blob) {
        const meta = await uploadBlobToDrive(
          accessToken,
          blobKey,
          record.blob,
          record.mimeType,
        );
        if (meta) uploaded += 1;
      }
      done += 1;
      onProgress?.({ phase: 'uploading', completed: done, total: plan.toUpload.length });
    });
  }

  let downloaded = 0;
  if (plan.toDownload.length > 0) {
    let done = 0;
    onProgress?.({ phase: 'downloading', completed: 0, total: plan.toDownload.length });
    await runWithConcurrency(plan.toDownload, 3, async (fileMeta) => {
      const { blob, mimeType } = await downloadBlobFromDrive(accessToken, fileMeta.id);
      await saveMediaBlob(
        fileMeta.blobKey,
        blob,
        { mimeType, width: 0, height: 0 },
        { skipRemoteMirror: true },
      );
      downloaded += 1;
      done += 1;
      onProgress?.({ phase: 'downloading', completed: done, total: plan.toDownload.length });
    });
  }

  const finalFiles = cachedRemoteIndex ? Array.from(cachedRemoteIndex.values()) : [];
  const remoteBytes = finalFiles.reduce((sum, f) => sum + (f.size || 0), 0);

  return {
    uploaded,
    downloaded,
    alreadySynced: plan.alreadySynced.length,
    remoteCount: finalFiles.length,
    remoteBytes,
    orphans: plan.orphansOnDrive,
  };
}
