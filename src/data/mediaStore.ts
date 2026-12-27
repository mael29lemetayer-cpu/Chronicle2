/**
 * Dedicated lightweight image storage engine for Chronicle.
 * - Compresses uploaded portraits & maps client-side into WebP (or JPEG fallback)
 * - Stores binary Blobs in a separate IndexedDB database (`chronicle_media_v1`),
 *   keeping the main story JSON, undo/redo history, and text backups fast & tiny
 * - Optionally syncs images directly to a user-chosen local folder via the
 *   File System Access API on supported desktop browsers, with seamless IndexedDB
 *   fallback on mobile & Safari/Firefox.
 */

const MEDIA_DB_NAME = 'chronicle_media_v1';
const BLOB_STORE = 'blobs';
const HANDLE_STORE = 'handles';
const FOLDER_HANDLE_KEY = 'local_media_folder';

export interface StoredMediaBlob {
  key: string;
  blob: Blob;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  updatedAt: number;
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  originalBytes: number;
  /** Preview ObjectURL (caller or store manages lifecycle) */
  objectUrl: string;
}

export interface MediaStorageStats {
  count: number;
  totalBytes: number;
  folderConnected: boolean;
  folderName: string | null;
  folderSupported: boolean;
}

// Type augmentation for File System Access API (graceful progressive enhancement)
interface FsWritable {
  write(data: Blob | ArrayBuffer | string): Promise<void>;
  close(): Promise<void>;
}
interface FsFileHandle {
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritable>;
}
interface FsDirectoryHandle {
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string): Promise<void>;
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

let cachedMediaDb: Promise<IDBDatabase> | null = null;
const objectUrlCache = new Map<string, string>();
const listenersByKey = new Map<string, Set<() => void>>();

type RemoteMediaResolver = (key: string) => Promise<{ blob: Blob; mimeType: string } | null>;
type MediaSavedListener = (
  key: string,
  blob: Blob,
  meta: { mimeType: string; width: number; height: number },
) => void;

let remoteMediaResolver: RemoteMediaResolver | null = null;
let mediaSavedListener: MediaSavedListener | null = null;
const remoteResolveInFlight = new Map<string, Promise<string | null>>();

export function registerRemoteMediaResolver(fn: RemoteMediaResolver | null): void {
  remoteMediaResolver = fn;
}

export function registerMediaSavedListener(fn: MediaSavedListener | null): void {
  mediaSavedListener = fn;
}

export function notifyAllMediaKeys(): void {
  for (const key of listenersByKey.keys()) {
    notifyKey(key);
  }
}

function notifyKey(key: string) {
  const subs = listenersByKey.get(key);
  if (!subs) return;
  for (const fn of subs) fn();
}

export function subscribeMediaKey(key: string, fn: () => void): () => void {
  let set = listenersByKey.get(key);
  if (!set) {
    set = new Set();
    listenersByKey.set(key, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
    if (set && set.size === 0) listenersByKey.delete(key);
  };
}

export function getCachedObjectUrl(key: string): string | null {
  return objectUrlCache.get(key) ?? null;
}

function setCachedObjectUrl(key: string, blob: Blob): string {
  const existing = objectUrlCache.get(key);
  if (existing) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // ignore
    }
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  notifyKey(key);
  return url;
}

function openMediaDb(): Promise<IDBDatabase> {
  if (cachedMediaDb) return cachedMediaDb;
  cachedMediaDb = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedMediaDb = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(MEDIA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(HANDLE_STORE)) {
        db.createObjectStore(HANDLE_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedMediaDb = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedMediaDb = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedMediaDb = null;
      reject(req.error);
    };
  });
  return cachedMediaDb;
}

export function isLocalFolderSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

function safeFilenameForKey(key: string, mimeType?: string): string {
  const clean = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  return clean.endsWith(`.${ext}`) ? clean : `${clean}.${ext}`;
}

async function getSavedFolderHandle(): Promise<FsDirectoryHandle | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<FsDirectoryHandle | null>((resolve) => {
      const tx = db.transaction(HANDLE_STORE, 'readonly');
      const req = tx.objectStore(HANDLE_STORE).get(FOLDER_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as FsDirectoryHandle | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function ensureFolderPermission(
  handle: FsDirectoryHandle,
  mode: 'read' | 'readwrite',
  requestIfPrompt: boolean,
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const state = await handle.queryPermission({ mode });
      if (state === 'granted') return true;
      if (state === 'prompt' && requestIfPrompt && handle.requestPermission) {
        const next = await handle.requestPermission({ mode });
        return next === 'granted';
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function connectLocalMediaFolder(): Promise<{ name: string; synced: number } | null> {
  if (!isLocalFolderSupported()) return null;
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandle>;
  }).showDirectoryPicker;
  const handle = await picker({ mode: 'readwrite' });
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    tx.objectStore(HANDLE_STORE).put(handle, FOLDER_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Sync any existing IndexedDB blobs into the newly linked local folder
  let synced = 0;
  const all = await listAllStoredBlobs();
  for (const item of all) {
    try {
      const fname = safeFilenameForKey(item.key, item.mimeType);
      const fh = await handle.getFileHandle(fname, { create: true });
      const writable = await fh.createWritable();
      await writable.write(item.blob);
      await writable.close();
      synced += 1;
    } catch {
      // continue syncing remaining files
    }
  }
  return { name: handle.name, synced };
}

export async function disconnectLocalMediaFolder(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(HANDLE_STORE, 'readwrite');
      tx.objectStore(HANDLE_STORE).delete(FOLDER_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

/**
 * Compresses an uploaded image file client-side to WebP (or JPEG fallback)
 * while respecting user-configured max dimension and quality.
 */
export async function compressImageFile(
  file: File | Blob,
  options: { maxPx: number; quality: number },
): Promise<CompressedImageResult> {
  const maxPx = Math.max(128, Math.min(4096, Math.round(options.maxPx || 512)));
  const quality = Math.max(0.45, Math.min(0.95, options.quality || 0.82));
  const originalBytes = file.size;

  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file'));
      el.src = srcUrl;
    });

    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxPx / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        blob: file,
        mimeType: file.type || 'image/jpeg',
        byteSize: file.size,
        width: natW,
        height: natH,
        originalBytes,
        objectUrl: URL.createObjectURL(file),
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // JPEG is universally fast (~50ms vs multi-second software WebP stalls) and compact for photos/scans
    let encoded: Blob | null = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
    );
    let mimeType = 'image/jpeg';
    if (!encoded) {
      encoded = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      mimeType = 'image/png';
    }

    const finalBlob = encoded ?? file;
    return {
      blob: finalBlob,
      mimeType: encoded ? mimeType : file.type || 'image/jpeg',
      byteSize: finalBlob.size,
      width: targetW,
      height: targetH,
      originalBytes,
      objectUrl: URL.createObjectURL(finalBlob),
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

type MediaStorageErrorListener = (errorMessage: string) => void;
let mediaStorageErrorListener: MediaStorageErrorListener | null = null;

export function setMediaStorageErrorListener(
  listener: MediaStorageErrorListener | null,
): void {
  mediaStorageErrorListener = listener;
}

export async function saveMediaBlob(
  key: string,
  blob: Blob,
  meta: { mimeType: string; width: number; height: number },
  options?: { skipRemoteMirror?: boolean },
): Promise<string> {
  const record: StoredMediaBlob = {
    key,
    blob,
    mimeType: meta.mimeType,
    byteSize: blob.size,
    width: meta.width,
    height: meta.height,
    updatedAt: Date.now(),
  };

  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Media IndexedDB write aborted'));
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : String(err || 'Browser image storage full');
    try {
      mediaStorageErrorListener?.(
        `Could not save image to browser storage (${msg}). It may disappear after reload — free space or export a backup.`,
      );
    } catch {
      // ignore listener errors
    }
  }

  // Also mirror to linked local folder if user connected one and granted permission
  try {
    const folder = await getSavedFolderHandle();
    if (folder && (await ensureFolderPermission(folder, 'readwrite', false))) {
      const fname = safeFilenameForKey(key, meta.mimeType);
      const fh = await folder.getFileHandle(fname, { create: true });
      const writable = await fh.createWritable();
      await writable.write(blob);
      await writable.close();
    }
  } catch {
    // local folder mirror is best-effort
  }

  const url = setCachedObjectUrl(key, blob);

  // Best-effort remote mirror (e.g., Google Drive appDataFolder) for newly uploaded local blobs
  if (!options?.skipRemoteMirror && mediaSavedListener) {
    try {
      mediaSavedListener(key, blob, meta);
    } catch {
      // remote mirror is non-blocking
    }
  }

  return url;
}

export async function loadMediaBlob(key: string): Promise<StoredMediaBlob | null> {
  try {
    const db = await openMediaDb();
    const record = await new Promise<StoredMediaBlob | null>((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as StoredMediaBlob | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
    if (record) return record;
  } catch {
    // fall through to local folder check
  }

  // Fallback: read from linked local folder if present
  try {
    const folder = await getSavedFolderHandle();
    if (folder && (await ensureFolderPermission(folder, 'read', false))) {
      for (const ext of ['webp', 'jpg', 'png'] as const) {
        try {
          const clean = key.replace(/[^a-zA-Z0-9._-]/g, '_');
          const fname = clean.endsWith(`.${ext}`) ? clean : `${clean}.${ext}`;
          const fh = await folder.getFileHandle(fname);
          const file = await fh.getFile();
          return {
            key,
            blob: file,
            mimeType: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
            byteSize: file.size,
            width: 0,
            height: 0,
            updatedAt: file.lastModified,
          };
        } catch {
          // try next extension
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export async function resolveMediaObjectUrl(key: string): Promise<string | null> {
  const cached = objectUrlCache.get(key);
  if (cached) return cached;
  const record = await loadMediaBlob(key);
  if (record) {
    return setCachedObjectUrl(key, record.blob);
  }
  if (!remoteMediaResolver) return null;

  const existingTask = remoteResolveInFlight.get(key);
  if (existingTask) return existingTask;

  const resolver = remoteMediaResolver;
  const task = (async () => {
    try {
      const remote = await resolver(key);
      if (!remote?.blob) return null;
      return await saveMediaBlob(
        key,
        remote.blob,
        { mimeType: remote.mimeType || remote.blob.type || 'image/jpeg', width: 0, height: 0 },
        { skipRemoteMirror: true },
      );
    } catch {
      return null;
    } finally {
      remoteResolveInFlight.delete(key);
    }
  })();

  remoteResolveInFlight.set(key, task);
  return task;
}

export async function deleteMediaBlob(key: string): Promise<void> {
  const existing = objectUrlCache.get(key);
  if (existing) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // ignore
    }
    objectUrlCache.delete(key);
    notifyKey(key);
  }
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
  try {
    const folder = await getSavedFolderHandle();
    if (folder && (await ensureFolderPermission(folder, 'readwrite', false))) {
      for (const ext of ['webp', 'jpg', 'png'] as const) {
        try {
          const clean = key.replace(/[^a-zA-Z0-9._-]/g, '_');
          await folder.removeEntry(clean.endsWith(`.${ext}`) ? clean : `${clean}.${ext}`);
        } catch {
          // ignore missing extension
        }
      }
    }
  } catch {
    // ignore
  }
}

export async function listAllStoredBlobs(): Promise<StoredMediaBlob[]> {
  try {
    const db = await openMediaDb();
    return await new Promise<StoredMediaBlob[]>((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaBlob[]) ?? []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function getMediaStorageStats(): Promise<MediaStorageStats> {
  const items = await listAllStoredBlobs();
  const totalBytes = items.reduce((sum, item) => sum + (item.byteSize || item.blob?.size || 0), 0);
  const folder = await getSavedFolderHandle();
  return {
    count: items.length,
    totalBytes,
    folderConnected: Boolean(folder),
    folderName: folder?.name ?? null,
    folderSupported: isLocalFolderSupported(),
  };
}

export async function pruneUnusedMediaBlobs(activeKeys: Set<string>): Promise<{ removed: number; freedBytes: number }> {
  const items = await listAllStoredBlobs();
  let removed = 0;
  let freedBytes = 0;
  for (const item of items) {
    if (!activeKeys.has(item.key)) {
      freedBytes += item.byteSize || item.blob?.size || 0;
      await deleteMediaBlob(item.key);
      removed += 1;
    }
  }
  return { removed, freedBytes };
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode blob'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
