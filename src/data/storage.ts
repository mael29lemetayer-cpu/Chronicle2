/**
 * Local-first persistence using IndexedDB (handles large 40,000-op stories and pictures offline)
 * with automatic localStorage fallback.
 */
import type { ChronicleDatabase } from '../types/chronicle';

const DB_NAME = 'chronicle_local_v4';
const STORE_NAME = 'state';
const RECORD_KEY = 'database';
const LS_FALLBACK_KEY = 'chronicle_local_v4_fallback';

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export async function loadDatabase(): Promise<ChronicleDatabase | null> {
  try {
    const idb = await openIdb();
    const data = await new Promise<ChronicleDatabase | null>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve((req.result as ChronicleDatabase | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (data && data.version === 4 && Array.isArray(data.stories) && data.stories.length > 0) {
      return data;
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChronicleDatabase;
        if (parsed && parsed.version === 4 && Array.isArray(parsed.stories) && parsed.stories.length > 0) {
          return parsed;
        }
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export async function saveDatabase(db: ChronicleDatabase): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(db, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return;
  } catch {
    // Fallback to localStorage for smaller DBs
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(db));
    }
  } catch {
    // Quota exceeded in fallback
  }
}
