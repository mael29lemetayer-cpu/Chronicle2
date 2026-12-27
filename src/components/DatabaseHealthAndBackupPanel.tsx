import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FolderArchive,
  HardDrive,
  ShieldCheck,
  Stethoscope,
  Wrench,
} from 'lucide-react';
import type { ChronicleDatabase, Story } from '../types/chronicle';
import {
  analyzeDatabaseHealth,
  type DatabaseHealthReport,
} from '../utils/dbMigrationAndHealth';
import { formatBytes, listAllStoredBlobs } from '../data/mediaStore';
import {
  requestPersistentBrowserStorage,
  type BrowserStoragePersistenceInfo,
} from '../data/storage';

function formatRelativeBackupTime(ts?: number | null): string {
  if (!ts) return 'Never backed up manually';
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function formatBackupKindLabel(
  fmt?: ChronicleDatabase['settings']['lastBackupFormat'],
): string {
  if (fmt === 'zip') return 'Full ZIP';
  if (fmt === 'json') return 'Full JSON';
  if (fmt === 'story_zip') return 'Story ZIP';
  if (fmt === 'story_json') return 'Story JSON';
  return '';
}

export interface DatabaseHealthAndBackupPanelProps {
  db: ChronicleDatabase;
  activeStory: Story;
  onRepairDatabase: () => void;
  onExportFullZip: () => void;
  onExportSingleStoryZip: () => void;
  onExportSingleStoryJson: () => void;
  onExportObsidianVaultZip: () => void;
}

export function DatabaseHealthAndBackupPanel({
  db,
  activeStory,
  onRepairDatabase,
  onExportFullZip,
  onExportSingleStoryZip,
  onExportSingleStoryJson,
  onExportObsidianVaultZip,
}: DatabaseHealthAndBackupPanelProps) {
  const [storageInfo, setStorageInfo] = useState<BrowserStoragePersistenceInfo | null>(null);
  const [healthReport, setHealthReport] = useState<DatabaseHealthReport | null>(null);
  const [checking, setChecking] = useState(false);

  const refreshPersistence = useCallback(async () => {
    const info = await requestPersistentBrowserStorage();
    setStorageInfo(info);
  }, []);

  useEffect(() => {
    void refreshPersistence();
  }, [refreshPersistence]);

  const handleRunHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const blobs = await listAllStoredBlobs();
      const storedKeys = new Set(blobs.map((b) => b.key));
      const report = analyzeDatabaseHealth(db, storedKeys);
      setHealthReport(report);
      await refreshPersistence();
    } finally {
      setChecking(false);
    }
  }, [db, refreshPersistence]);

  const lastBackupAt = db.settings.lastBackupAt ?? null;
  const lastBackupFmt = formatBackupKindLabel(db.settings.lastBackupFormat);
  const backupAgeDays = lastBackupAt
    ? Math.floor((Date.now() - lastBackupAt) / (24 * 60 * 60 * 1000))
    : null;
  const backupIsStale = !lastBackupAt || (backupAgeDays !== null && backupAgeDays >= 14);

  return (
    <div className="flex flex-col gap-3">
      {/* Backup Peace-of-Mind + Browser Storage Status */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {backupIsStale ? (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text)]">
                Last Backup: {formatRelativeBackupTime(lastBackupAt)}
                {lastBackupFmt ? ` (${lastBackupFmt})` : ''}
              </div>
              <div className="text-[11px] text-[var(--muted)]">
                {storageInfo?.supported ? (
                  <>
                    Browser storage:{' '}
                    <span
                      className={
                        storageInfo.persisted
                          ? 'font-medium text-emerald-600 dark:text-emerald-400'
                          : 'font-medium text-[var(--text)]'
                      }
                    >
                      {storageInfo.persisted ? 'Persistent (eviction-protected)' : 'Standard'}
                    </span>
                    {storageInfo.usageBytes !== null && storageInfo.quotaBytes !== null
                      ? ` · ${formatBytes(storageInfo.usageBytes)} / ${formatBytes(storageInfo.quotaBytes)}`
                      : ''}
                  </>
                ) : (
                  'Local IndexedDB storage active'
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRunHealthCheck()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
          >
            <Stethoscope className="h-3.5 w-3.5 text-[var(--accent)]" />
            {checking ? 'Checking…' : 'Run Health Check'}
          </button>
        </div>

        {/* Live Health Check Diagnostic Result */}
        {healthReport && (
          <div
            className={`rounded-lg border p-2.5 flex flex-col gap-2 ${
              healthReport.status === 'healthy'
                ? 'border-emerald-500/30 bg-emerald-500/5'
                : healthReport.status === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : 'border-red-500/40 bg-red-500/5'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                {healthReport.status === 'healthy' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      healthReport.status === 'needs_repair' ? 'text-red-500' : 'text-amber-500'
                    }`}
                  />
                )}
                <span>
                  {healthReport.status === 'healthy'
                    ? 'Database healthy — all records & images verified'
                    : healthReport.status === 'warning'
                      ? 'Database healthy with minor warnings'
                      : 'Integrity issues found — automatic repair available'}
                </span>
              </div>
              {healthReport.status === 'needs_repair' && (
                <button
                  type="button"
                  onClick={() => {
                    onRepairDatabase();
                    setTimeout(() => void handleRunHealthCheck(), 50);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  <Wrench className="h-3 w-3" />
                  Auto-Repair Now
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] text-[var(--muted)] tabular-nums">
              <span>{healthReport.summary.activeStories.toLocaleString()} active stories</span>
              <span>{healthReport.summary.activeEntries.toLocaleString()} entries</span>
              <span>{healthReport.summary.activeLogs.toLocaleString()} log ops</span>
              <span>
                {(healthReport.summary.activeMedia + healthReport.summary.activeMaps).toLocaleString()} images/maps
              </span>
            </div>

            {healthReport.issues.length > 0 && (
              <ul className="space-y-1 text-[11px] text-[var(--text)]">
                {healthReport.issues.map((issue) => (
                  <li key={issue.code} className="flex items-start gap-1.5">
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full shrink-0 ${
                        issue.severity === 'error' ? 'bg-red-500' : 'bg-amber-500'
                      }`}
                    />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Primary Recommended Portable ZIP Backups */}
      <button
        type="button"
        onClick={onExportFullZip}
        className="flex items-center justify-between rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Archive className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <span className="truncate">Export Complete Backup (.zip with all images)</span>
        </span>
        <span className="text-[var(--accent)] shrink-0 ml-2">Recommended</span>
      </button>

      {/* Single-Story Archive & Share */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onExportSingleStoryZip}
          className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <FolderArchive className="h-4 w-4 text-[var(--accent)] shrink-0" />
            <span className="truncate">Export “{activeStory.name}” (.zip)</span>
          </span>
          <span className="text-[var(--muted)] shrink-0 ml-1.5">Story + Images</span>
        </button>

        <button
          type="button"
          onClick={onExportSingleStoryJson}
          className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <HardDrive className="h-4 w-4 text-[var(--accent)] shrink-0" />
            <span className="truncate">Export “{activeStory.name}” (.json)</span>
          </span>
          <span className="text-[var(--muted)] shrink-0 ml-1.5">Story only</span>
        </button>
      </div>

      {/* Complete Obsidian Vault (.zip) */}
      <button
        type="button"
        onClick={onExportObsidianVaultZip}
        className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <FolderArchive className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <span className="truncate">Export Obsidian Vault (.zip — 1 file per entry + chapters)</span>
        </span>
        <span className="text-[var(--muted)] shrink-0 ml-2">Multi-file [[links]]</span>
      </button>
    </div>
  );
}
