import { useCallback, useEffect, useState } from 'react';
import type { ChronicleDatabase } from '../types/chronicle';
import {
  createSafetySnapshot,
  deleteSafetySnapshot,
  listSafetySnapshots,
  loadSafetySnapshot,
  type SafetySnapshotMeta,
} from '../data/storage';

export function useSafetySnapshots() {
  const [snapshots, setSnapshots] = useState<SafetySnapshotMeta[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listSafetySnapshots();
      setSnapshots(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const captureSnapshot = useCallback(async (db: ChronicleDatabase, reason: string) => {
    const meta = await createSafetySnapshot(db, reason);
    if (meta) {
      const list = await listSafetySnapshots();
      setSnapshots(list);
    }
    return meta;
  }, []);

  const restoreSnapshot = useCallback(async (snapshotId: string) => {
    return loadSafetySnapshot(snapshotId);
  }, []);

  const removeSnapshot = useCallback(async (snapshotId: string) => {
    await deleteSafetySnapshot(snapshotId);
    setSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
  }, []);

  return {
    snapshots,
    loading,
    refresh,
    captureSnapshot,
    restoreSnapshot,
    removeSnapshot,
  };
}
