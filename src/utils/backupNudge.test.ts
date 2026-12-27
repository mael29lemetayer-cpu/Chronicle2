import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DISMISS_DAYS,
  EDITS_NUDGE_THRESHOLD,
  STALE_BACKUP_DAYS,
  STALE_BACKUP_MIN_EDITS,
  dismissBackupNudgeForDays,
  evaluateBackupNudge,
  loadBackupNudgeState,
  recordBackupNudgeEdit,
  resetBackupNudgeAfterSave,
} from './backupNudge';

const DAY_MS = 24 * 60 * 60 * 1000;

function createMockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('evaluateBackupNudge stays completely silent for 0 edits or small edit counts', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    evaluateBackupNudge({
      editsSinceBackup: 0,
      lastBackupAt: null,
      lastSyncAt: null,
      dismissedUntil: null,
      now,
    }).shouldShow,
    false,
  );
  assert.equal(
    evaluateBackupNudge({
      editsSinceBackup: EDITS_NUDGE_THRESHOLD - 1,
      lastBackupAt: now - 2 * DAY_MS,
      lastSyncAt: null,
      dismissedUntil: null,
      now,
    }).shouldShow,
    false,
  );
});

test('evaluateBackupNudge triggers once editsSinceBackup reaches threshold', () => {
  const now = 1_700_000_000_000;
  const res = evaluateBackupNudge({
    editsSinceBackup: EDITS_NUDGE_THRESHOLD,
    lastBackupAt: null,
    lastSyncAt: null,
    dismissedUntil: null,
    now,
  });
  assert.equal(res.shouldShow, true);
  assert.equal(res.reason, 'many_edits');
  assert.match(res.headline, /25 unsaved edits/);
});

test('evaluateBackupNudge triggers on stale backup when >=14d old and >=5 edits, but recent cloud sync suppresses it', () => {
  const now = 1_700_000_000_000;
  const stale = evaluateBackupNudge({
    editsSinceBackup: STALE_BACKUP_MIN_EDITS,
    lastBackupAt: now - STALE_BACKUP_DAYS * DAY_MS,
    lastSyncAt: null,
    dismissedUntil: null,
    now,
  });
  assert.equal(stale.shouldShow, true);
  assert.equal(stale.reason, 'stale_backup');

  const syncedRecently = evaluateBackupNudge({
    editsSinceBackup: STALE_BACKUP_MIN_EDITS,
    lastBackupAt: now - STALE_BACKUP_DAYS * DAY_MS,
    lastSyncAt: now - 1 * DAY_MS,
    dismissedUntil: null,
    now,
  });
  assert.equal(syncedRecently.shouldShow, false);
});

test('evaluateBackupNudge respects active dismiss snooze window and reappears after expiry', () => {
  const now = 1_700_000_000_000;
  const store = createMockStorage();
  for (let i = 0; i < 30; i += 1) {
    recordBackupNudgeEdit(store);
  }
  const dismissed = dismissBackupNudgeForDays(DEFAULT_DISMISS_DAYS, now, store);
  assert.equal(
    evaluateBackupNudge({
      editsSinceBackup: dismissed.editsSinceBackup,
      lastBackupAt: null,
      lastSyncAt: null,
      dismissedUntil: dismissed.dismissedUntil,
      now: now + 3 * DAY_MS,
    }).shouldShow,
    false,
  );
  assert.equal(
    evaluateBackupNudge({
      editsSinceBackup: dismissed.editsSinceBackup,
      lastBackupAt: null,
      lastSyncAt: null,
      dismissedUntil: dismissed.dismissedUntil,
      now: now + DEFAULT_DISMISS_DAYS * DAY_MS + 1000,
    }).shouldShow,
    true,
  );
});

test('resetBackupNudgeAfterSave clears persisted edit count and dismissal', () => {
  const store = createMockStorage();
  recordBackupNudgeEdit(store);
  recordBackupNudgeEdit(store);
  assert.equal(loadBackupNudgeState(store).editsSinceBackup, 2);

  const reset = resetBackupNudgeAfterSave(store);
  assert.equal(reset.editsSinceBackup, 0);
  assert.equal(reset.dismissedUntil, null);
  assert.deepEqual(loadBackupNudgeState(store), { editsSinceBackup: 0, dismissedUntil: null });
});
