import React, { useState } from 'react';
import { History, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { SafetySnapshotMeta } from '../data/storage';
import { ConfirmDialog, EmptyState } from './UiPrimitives';

interface SafetySnapshotsPanelProps {
  snapshots: SafetySnapshotMeta[];
  onCreateManual: () => Promise<void>;
  onRestore: (snapshotId: string) => Promise<void>;
  onDelete: (snapshotId: string) => Promise<void>;
}

function formatSnapshotTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

/**
 * Story Studio -> Data panel for inspecting, creating, and restoring automatic
 * local Safety Restore Points (captured before CSV imports, JSON imports, and Cloud Pulls).
 */
export function SafetySnapshotsPanel({
  snapshots,
  onCreateManual,
  onRestore,
  onDelete,
}: SafetySnapshotsPanelProps) {
  const [creating, setCreating] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<SafetySnapshotMeta | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SafetySnapshotMeta | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await onCreateManual();
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!confirmRestore) return;
    setBusy(true);
    try {
      await onRestore(confirmRestore.id);
      setConfirmRestore(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await onDelete(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold text-[var(--ink)]">Safety Restore Points</h3>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Chronicle automatically saves the last 5 local snapshots before CSV imports, JSON
            imports, and Cloud Sync pulls so you can roll back cleanly at any time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={creating}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {creating ? 'Saving…' : 'Create Restore Point'}
        </button>
      </div>

      {snapshots.length === 0 ? (
        <EmptyState
          compact
          icon={<History className="w-4 h-4" />}
          title="No safety snapshots yet"
          description="A snapshot is saved automatically before your next Cloud Pull or bulk import, or create one manually above."
        />
      ) : (
        <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--canvas)] overflow-hidden">
          {snapshots.map((snap) => (
            <div
              key={snap.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="font-medium text-[var(--ink)] truncate">{snap.reason}</div>
                <div className="text-[11px] text-[var(--ink-muted)] font-mono-code tabular-nums">
                  {formatSnapshotTime(snap.createdAt)} · {snap.storyCount}{' '}
                  {snap.storyCount === 1 ? 'story' : 'stories'} · {snap.entryCount} entries ·{' '}
                  {snap.logCount} logs
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmRestore(snap)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(snap)}
                  aria-label={`Delete restore point "${snap.reason}"`}
                  title="Delete restore point"
                  className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmRestore)}
        onClose={() => setConfirmRestore(null)}
        onConfirm={() => void handleConfirmRestore()}
        title="Restore Safety Snapshot?"
        description={
          confirmRestore ? (
            <>
              Replace your current local workspace with{' '}
              <strong className="text-[var(--ink)]">{confirmRestore.reason}</strong> (
              {formatSnapshotTime(confirmRestore.createdAt)})? Your current state will be saved as
              a new safety restore point first so nothing is lost.
            </>
          ) : null
        }
        confirmLabel="Restore Snapshot"
        tone="accent"
        busy={busy}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Restore Point?"
        description="This permanently removes this local safety snapshot. Your active stories will not be affected."
        confirmLabel="Delete Snapshot"
        tone="danger"
        busy={busy}
      />
    </div>
  );
}
