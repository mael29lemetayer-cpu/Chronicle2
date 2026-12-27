import { STORAGE_KEYS } from './storageKeys';

export interface BackupNudgeState {
  editsSinceBackup: number;
  dismissedUntil: number | null;
}

export interface BackupNudgeEvaluationInput {
  editsSinceBackup: number;
  lastBackupAt: number | null;
  lastSyncAt: number | null;
  dismissedUntil: number | null;
  now?: number;
}

export interface BackupNudgeEvaluation {
  shouldShow: boolean;
  reason: 'many_edits' | 'stale_backup' | null;
  headline: string;
  detail: string;
  editsSinceBackup: number;
  daysSinceLastProtection: number | null;
}

export const EDITS_NUDGE_THRESHOLD = 25;
export const STALE_BACKUP_DAYS = 14;
export const STALE_BACKUP_MIN_EDITS = 5;
export const DEFAULT_DISMISS_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Evaluates whether to show a gentle, dismissible backup/sync reminder.
 * Never nags brand-new readers (0 edits) or users who recently backed up,
 * synced to GitHub/Cloud, or dismissed the reminder.
 */
export function evaluateBackupNudge(input: BackupNudgeEvaluationInput): BackupNudgeEvaluation {
  const now = input.now ?? Date.now();
  const edits = Math.max(0, Math.floor(input.editsSinceBackup || 0));

  const lastProtectedMs = Math.max(input.lastBackupAt ?? 0, input.lastSyncAt ?? 0) || null;
  const daysSince =
    lastProtectedMs !== null ? Math.max(0, Math.floor((now - lastProtectedMs) / DAY_MS)) : null;

  if (edits === 0) {
    return {
      shouldShow: false,
      reason: null,
      headline: '',
      detail: '',
      editsSinceBackup: 0,
      daysSinceLastProtection: daysSince,
    };
  }

  if (input.dismissedUntil !== null && now < input.dismissedUntil) {
    return {
      shouldShow: false,
      reason: null,
      headline: '',
      detail: '',
      editsSinceBackup: edits,
      daysSinceLastProtection: daysSince,
    };
  }

  if (edits >= EDITS_NUDGE_THRESHOLD) {
    return {
      shouldShow: true,
      reason: 'many_edits',
      headline: `${edits} unsaved edits since your last backup`,
      detail:
        lastProtectedMs === null
          ? 'Download a portable .zip backup or connect Cloud Sync so your story is always safe.'
          : `Last backed up ${daysSince === 0 ? 'today' : `${daysSince}d ago`}. Save a fresh .zip or sync your vault.`,
      editsSinceBackup: edits,
      daysSinceLastProtection: daysSince,
    };
  }

  if (daysSince !== null && daysSince >= STALE_BACKUP_DAYS && edits >= STALE_BACKUP_MIN_EDITS) {
    return {
      shouldShow: true,
      reason: 'stale_backup',
      headline: `Last backup was ${daysSince} days ago`,
      detail: `You've logged ${edits} new edits since then. Save a .zip backup or sync to keep a recent copy.`,
      editsSinceBackup: edits,
      daysSinceLastProtection: daysSince,
    };
  }

  return {
    shouldShow: false,
    reason: null,
    headline: '',
    detail: '',
    editsSinceBackup: edits,
    daysSinceLastProtection: daysSince,
  };
}

function getStorage(override?: Pick<Storage, 'getItem' | 'setItem'>): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (override) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function loadBackupNudgeState(
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): BackupNudgeState {
  const store = getStorage(storageOverride);
  if (!store) return { editsSinceBackup: 0, dismissedUntil: null };
  try {
    const raw = store.getItem(STORAGE_KEYS.backupNudge);
    if (!raw) return { editsSinceBackup: 0, dismissedUntil: null };
    const parsed = JSON.parse(raw);
    return {
      editsSinceBackup:
        typeof parsed?.editsSinceBackup === 'number' && parsed.editsSinceBackup >= 0
          ? Math.floor(parsed.editsSinceBackup)
          : 0,
      dismissedUntil:
        typeof parsed?.dismissedUntil === 'number' ? parsed.dismissedUntil : null,
    };
  } catch {
    return { editsSinceBackup: 0, dismissedUntil: null };
  }
}

export function saveBackupNudgeState(
  next: BackupNudgeState,
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): BackupNudgeState {
  const store = getStorage(storageOverride);
  if (store) {
    try {
      store.setItem(STORAGE_KEYS.backupNudge, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function recordBackupNudgeEdit(
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): BackupNudgeState {
  const prev = loadBackupNudgeState(storageOverride);
  return saveBackupNudgeState(
    {
      ...prev,
      editsSinceBackup: prev.editsSinceBackup + 1,
    },
    storageOverride,
  );
}

export function resetBackupNudgeAfterSave(
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): BackupNudgeState {
  return saveBackupNudgeState(
    {
      editsSinceBackup: 0,
      dismissedUntil: null,
    },
    storageOverride,
  );
}

export function dismissBackupNudgeForDays(
  days = DEFAULT_DISMISS_DAYS,
  now = Date.now(),
  storageOverride?: Pick<Storage, 'getItem' | 'setItem'>,
): BackupNudgeState {
  const prev = loadBackupNudgeState(storageOverride);
  return saveBackupNudgeState(
    {
      ...prev,
      dismissedUntil: now + days * DAY_MS,
    },
    storageOverride,
  );
}
