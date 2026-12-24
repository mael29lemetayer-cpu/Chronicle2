import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ChronicleDatabase } from '../types/chronicle';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildCloudWorkspacePayload,
  partitionStoryForCloud,
  sanitizeFirestoreId,
  type CloudPulledChunkDoc,
  type CloudPulledStoryDoc,
  type CloudPulledWorkspaceDoc,
} from '../utils/cloudSyncCodec';

export interface CloudSyncMetaDoc {
  ownerId: string;
  activeStoryId: string;
  deviceId: string;
  syncRevision: number;
  storyCount: number;
  updatedAtMs: number;
}

export interface CloudSyncTracker {
  hasSyncMeta: boolean;
  hasWorkspace: boolean;
  syncRevision: number;
  workspaceHash: string | null;
  storyHashes: Map<string, string>;
  knownStoryIds: Set<string>;
  knownChunkIdsByStory: Map<string, Set<string>>;
}

export interface PullCloudResult {
  hasCloudData: boolean;
  syncMeta: CloudSyncMetaDoc | null;
  workspace: CloudPulledWorkspaceDoc | null;
  stories: CloudPulledStoryDoc[];
  chunksByStoryId: Map<string, CloudPulledChunkDoc[]>;
  tracker: CloudSyncTracker;
}

export function createEmptySyncTracker(): CloudSyncTracker {
  return {
    hasSyncMeta: false,
    hasWorkspace: false,
    syncRevision: 0,
    workspaceHash: null,
    storyHashes: new Map(),
    knownStoryIds: new Set(),
    knownChunkIdsByStory: new Map(),
  };
}

const DEVICE_ID_KEY = 'chronicle_cloud_device_id_v1';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const rand = Math.random().toString(36).slice(2, 10);
    const id = sanitizeFirestoreId(`dev_${Date.now().toString(36)}_${rand}`, 'dev_web');
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return 'dev_web';
  }
}

function readTimestampMs(raw: unknown): number {
  if (raw && typeof raw === 'object' && 'toMillis' in raw && typeof (raw as { toMillis: () => number }).toMillis === 'function') {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

/**
 * Pulls the authenticated user's complete cloud workspace, stories, and bounded chunks.
 * Uses strict owner-scoped queries with explicit `limit(...)` for quota efficiency.
 */
export async function pullCloudSnapshot(uid: string): Promise<PullCloudResult> {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  const tracker = createEmptySyncTracker();

  const metaPath = `users/${safeUid}/private/syncMeta`;
  let syncMeta: CloudSyncMetaDoc | null = null;
  try {
    const metaSnap = await getDoc(doc(db, 'users', safeUid, 'private', 'syncMeta'));
    if (metaSnap.exists()) {
      const d = metaSnap.data();
      tracker.hasSyncMeta = true;
      tracker.syncRevision = typeof d.syncRevision === 'number' ? d.syncRevision : 1;
      syncMeta = {
        ownerId: String(d.ownerId ?? safeUid),
        activeStoryId: String(d.activeStoryId ?? ''),
        deviceId: String(d.deviceId ?? ''),
        syncRevision: tracker.syncRevision,
        storyCount: typeof d.storyCount === 'number' ? d.storyCount : 0,
        updatedAtMs: readTimestampMs(d.updatedAt),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, metaPath);
  }

  const wsPath = `users/${safeUid}/private/workspace`;
  let workspace: CloudPulledWorkspaceDoc | null = null;
  try {
    const wsSnap = await getDoc(doc(db, 'users', safeUid, 'private', 'workspace'));
    if (wsSnap.exists()) {
      const d = wsSnap.data();
      tracker.hasWorkspace = true;
      workspace = {
        activeStoryId: String(d.activeStoryId ?? ''),
        settings: d.settings as CloudPulledWorkspaceDoc['settings'],
        userTemplates: Array.isArray(d.userTemplates) ? d.userTemplates : [],
        userKindPresets: Array.isArray(d.userKindPresets) ? d.userKindPresets : [],
        userRelationPresets: Array.isArray(d.userRelationPresets) ? d.userRelationPresets : [],
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, wsPath);
  }

  const storiesPath = `users/${safeUid}/stories`;
  const stories: CloudPulledStoryDoc[] = [];
  try {
    const storiesQuery = query(
      collection(db, 'users', safeUid, 'stories'),
      where('ownerId', '==', safeUid),
      limit(50),
    );
    const storiesSnap = await getDocs(storiesQuery);
    storiesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const sId = String(d.storyId ?? docSnap.id);
      tracker.knownStoryIds.add(sId);
      if (typeof d.contentHash === 'string') {
        tracker.storyHashes.set(sId, d.contentHash);
      }
      stories.push({
        storyId: sId,
        title: String(d.title ?? 'Untitled Story'),
        story: d.story as CloudPulledStoryDoc['story'],
        kinds: Array.isArray(d.kinds) ? d.kinds : [],
        relationTypes: Array.isArray(d.relationTypes) ? d.relationTypes : [],
        storyMaps: Array.isArray(d.storyMaps) ? d.storyMaps : [],
        layouts: Array.isArray(d.layouts) ? d.layouts : [],
        media: Array.isArray(d.media) ? d.media : [],
        contentHash: String(d.contentHash ?? ''),
        entryChunkCount: typeof d.entryChunkCount === 'number' ? d.entryChunkCount : 0,
        logChunkCount: typeof d.logChunkCount === 'number' ? d.logChunkCount : 0,
        noteChunkCount: typeof d.noteChunkCount === 'number' ? d.noteChunkCount : 0,
        deleted: Boolean(d.deleted),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, storiesPath);
  }

  const chunksByStoryId = new Map<string, CloudPulledChunkDoc[]>();
  for (const st of stories) {
    if (st.deleted) continue;
    const chunksPath = `users/${safeUid}/stories/${st.storyId}/chunks`;
    try {
      const chunksQuery = query(
        collection(db, 'users', safeUid, 'stories', st.storyId, 'chunks'),
        where('ownerId', '==', safeUid),
        where('storyId', '==', st.storyId),
        limit(400),
      );
      const chunksSnap = await getDocs(chunksQuery);
      const list: CloudPulledChunkDoc[] = [];
      const knownChunks = new Set<string>();
      chunksSnap.forEach((cSnap) => {
        const cd = cSnap.data();
        const cid = String(cd.chunkId ?? cSnap.id);
        knownChunks.add(cid);
        list.push({
          chunkId: cid,
          storyId: st.storyId,
          bucket: cd.bucket as CloudPulledChunkDoc['bucket'],
          chunkIndex: typeof cd.chunkIndex === 'number' ? cd.chunkIndex : 0,
          items: Array.isArray(cd.items) ? cd.items : [],
        });
      });
      tracker.knownChunkIdsByStory.set(st.storyId, knownChunks);
      chunksByStoryId.set(st.storyId, list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, chunksPath);
    }
  }

  const activeStoriesCount = stories.filter((s) => !s.deleted).length;
  return {
    hasCloudData: tracker.hasSyncMeta || activeStoriesCount > 0,
    syncMeta,
    workspace,
    stories,
    chunksByStoryId,
    tracker,
  };
}

/**
 * Incrementally pushes only modified stories & workspace settings to Firestore.
 * Writes parent story docs BEFORE chunk subcollections so the Master Gate rule always passes.
 * Uses strict `create` vs `update` payloads matching `firestore.rules`.
 */
export async function pushCloudSnapshot(
  uid: string,
  deviceId: string,
  database: ChronicleDatabase,
  tracker: CloudSyncTracker,
  options?: { forceAll?: boolean },
): Promise<{ wroteAny: boolean; writtenStories: number; nextRevision: number }> {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  const safeDeviceId = sanitizeFirestoreId(deviceId, 'dev_web');
  const forceAll = Boolean(options?.forceAll);

  let wroteAny = false;
  let writtenStories = 0;

  // 1. Workspace settings & presets
  const wsPayload = buildCloudWorkspacePayload(database);
  if (forceAll || !tracker.hasWorkspace || tracker.workspaceHash !== wsPayload.workspaceHash) {
    const wsRef = doc(db, 'users', safeUid, 'private', 'workspace');
    const wsPath = `users/${safeUid}/private/workspace`;
    try {
      if (tracker.hasWorkspace) {
        await updateDoc(wsRef, {
          activeStoryId: wsPayload.activeStoryId,
          settings: wsPayload.settings,
          userTemplates: wsPayload.userTemplates,
          userKindPresets: wsPayload.userKindPresets,
          userRelationPresets: wsPayload.userRelationPresets,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(wsRef, {
          ownerId: safeUid,
          activeStoryId: wsPayload.activeStoryId,
          settings: wsPayload.settings,
          userTemplates: wsPayload.userTemplates,
          userKindPresets: wsPayload.userKindPresets,
          userRelationPresets: wsPayload.userRelationPresets,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tracker.hasWorkspace = true;
      }
      tracker.workspaceHash = wsPayload.workspaceHash;
      wroteAny = true;
    } catch (err) {
      handleFirestoreError(
        err,
        tracker.hasWorkspace ? OperationType.UPDATE : OperationType.CREATE,
        wsPath,
      );
    }
  }

  // 2. Stories & bounded subcollection chunks (only write changed stories!)
  const activeLocalStoryIds = new Set<string>();
  for (const story of database.stories) {
    const part = partitionStoryForCloud(database, story);
    activeLocalStoryIds.add(part.storyId);

    const prevHash = tracker.storyHashes.get(part.storyId);
    const storyExists = tracker.knownStoryIds.has(part.storyId);

    if (!forceAll && storyExists && prevHash === part.contentHash) {
      continue;
    }

    const storyRef = doc(db, 'users', safeUid, 'stories', part.storyId);
    const storyPath = `users/${safeUid}/stories/${part.storyId}`;
    try {
      if (storyExists) {
        await updateDoc(storyRef, {
          title: part.title,
          story: part.story,
          kinds: part.kinds,
          relationTypes: part.relationTypes,
          storyMaps: part.storyMaps,
          layouts: part.layouts,
          media: part.media,
          contentHash: part.contentHash,
          entryChunkCount: part.entryChunkCount,
          logChunkCount: part.logChunkCount,
          noteChunkCount: part.noteChunkCount,
          deleted: part.deleted,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(storyRef, {
          ownerId: safeUid,
          storyId: part.storyId,
          title: part.title,
          story: part.story,
          kinds: part.kinds,
          relationTypes: part.relationTypes,
          storyMaps: part.storyMaps,
          layouts: part.layouts,
          media: part.media,
          contentHash: part.contentHash,
          entryChunkCount: part.entryChunkCount,
          logChunkCount: part.logChunkCount,
          noteChunkCount: part.noteChunkCount,
          deleted: part.deleted,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tracker.knownStoryIds.add(part.storyId);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        storyExists ? OperationType.UPDATE : OperationType.CREATE,
        storyPath,
      );
    }

    // Write chunks AFTER parent story exists so Master Gate ownsParentStory() succeeds
    const knownChunks = tracker.knownChunkIdsByStory.get(part.storyId) ?? new Set<string>();
    const nextChunkIds = new Set<string>();

    for (const chunk of part.chunks) {
      nextChunkIds.add(chunk.chunkId);
      const chunkRef = doc(db, 'users', safeUid, 'stories', part.storyId, 'chunks', chunk.chunkId);
      const chunkPath = `users/${safeUid}/stories/${part.storyId}/chunks/${chunk.chunkId}`;
      const chunkExists = knownChunks.has(chunk.chunkId);
      try {
        if (chunkExists) {
          await updateDoc(chunkRef, {
            items: chunk.items,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(chunkRef, {
            ownerId: safeUid,
            storyId: part.storyId,
            chunkId: chunk.chunkId,
            bucket: chunk.bucket,
            chunkIndex: chunk.chunkIndex,
            items: chunk.items,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownChunks.add(chunk.chunkId);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          chunkExists ? OperationType.UPDATE : OperationType.CREATE,
          chunkPath,
        );
      }
    }

    // Delete any obsolete trailing chunks if story shrank
    for (const oldChunkId of Array.from(knownChunks)) {
      if (!nextChunkIds.has(oldChunkId)) {
        const oldChunkRef = doc(db, 'users', safeUid, 'stories', part.storyId, 'chunks', oldChunkId);
        const oldPath = `users/${safeUid}/stories/${part.storyId}/chunks/${oldChunkId}`;
        try {
          await deleteDoc(oldChunkRef);
          knownChunks.delete(oldChunkId);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, oldPath);
        }
      }
    }

    tracker.knownChunkIdsByStory.set(part.storyId, knownChunks);
    tracker.storyHashes.set(part.storyId, part.contentHash);
    wroteAny = true;
    writtenStories++;
  }

  // 3. Remove stories that were permanently purged locally from cloud
  for (const knownStoryId of Array.from(tracker.knownStoryIds)) {
    if (!activeLocalStoryIds.has(knownStoryId)) {
      const staleChunks = tracker.knownChunkIdsByStory.get(knownStoryId);
      if (staleChunks) {
        for (const cid of Array.from(staleChunks)) {
          const cPath = `users/${safeUid}/stories/${knownStoryId}/chunks/${cid}`;
          try {
            await deleteDoc(doc(db, 'users', safeUid, 'stories', knownStoryId, 'chunks', cid));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, cPath);
          }
        }
      }
      const sPath = `users/${safeUid}/stories/${knownStoryId}`;
      try {
        await deleteDoc(doc(db, 'users', safeUid, 'stories', knownStoryId));
        tracker.knownStoryIds.delete(knownStoryId);
        tracker.storyHashes.delete(knownStoryId);
        tracker.knownChunkIdsByStory.delete(knownStoryId);
        wroteAny = true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, sPath);
      }
    }
  }

  // 4. Bump lightweight syncMeta cursor ONLY if anything actually changed (or meta doesn't exist yet)
  const nextRevision = Math.max(1, tracker.syncRevision + (wroteAny ? 1 : 0));
  if (wroteAny || !tracker.hasSyncMeta) {
    const metaRef = doc(db, 'users', safeUid, 'private', 'syncMeta');
    const metaPath = `users/${safeUid}/private/syncMeta`;
    const activeCount = database.stories.filter((s) => s.deletedAt === null).length;
    try {
      if (tracker.hasSyncMeta) {
        await updateDoc(metaRef, {
          activeStoryId: wsPayload.activeStoryId,
          deviceId: safeDeviceId,
          syncRevision: nextRevision,
          storyCount: activeCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(metaRef, {
          ownerId: safeUid,
          activeStoryId: wsPayload.activeStoryId,
          deviceId: safeDeviceId,
          syncRevision: nextRevision,
          storyCount: activeCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tracker.hasSyncMeta = true;
      }
      tracker.syncRevision = nextRevision;
    } catch (err) {
      handleFirestoreError(
        err,
        tracker.hasSyncMeta ? OperationType.UPDATE : OperationType.CREATE,
        metaPath,
      );
    }
  }

  return { wroteAny, writtenStories, nextRevision: tracker.syncRevision };
}

/**
 * Watches only the single tiny `private/syncMeta` doc so another open device
 * detects updates immediately without burning Firestore real-time update quota.
 */
export function subscribeToCloudSyncMeta(
  uid: string,
  onMeta: (meta: CloudSyncMetaDoc | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  const metaPath = `users/${safeUid}/private/syncMeta`;
  return onSnapshot(
    doc(db, 'users', safeUid, 'private', 'syncMeta'),
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        return;
      }
      const d = snap.data();
      onMeta({
        ownerId: String(d.ownerId ?? safeUid),
        activeStoryId: String(d.activeStoryId ?? ''),
        deviceId: String(d.deviceId ?? ''),
        syncRevision: typeof d.syncRevision === 'number' ? d.syncRevision : 1,
        storyCount: typeof d.storyCount === 'number' ? d.storyCount : 0,
        updatedAtMs: readTimestampMs(d.updatedAt),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, metaPath);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}
