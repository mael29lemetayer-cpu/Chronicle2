import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  GitMerge,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ModalSheet } from './UiPrimitives';
import { formatBytes } from '../data/mediaStore';
import type { DriveSyncProgress } from '../data/driveMediaSync';
import type { DriveMediaFileMeta } from '../utils/driveMediaHelpers';
import type { GitHubVaultProgress } from '../data/githubVaultService';
import { parseGitHubRepoInput } from '../utils/githubVaultCodec';

export type CloudSyncState =
  | 'signed_out'
  | 'checking'
  | 'synced'
  | 'syncing'
  | 'needs_choice'
  | 'error';

export interface CloudSyncConflictInfo {
  cloudStoryCount: number;
  cloudUpdatedAtMs: number;
  localStoryCount: number;
}

export interface DriveMediaSyncUiState {
  connected: boolean;
  syncing: boolean;
  autoSync: boolean;
  onToggleAutoSync: (next: boolean) => void;
  progress: DriveSyncProgress | null;
  remoteCount: number;
  remoteBytes: number;
  lastSyncedAt: number | null;
  orphans: DriveMediaFileMeta[];
  errorMessage: string | null;
  onConnect: () => void;
  onDisconnect?: () => void;
  onSyncNow: () => void;
  onConfirmDeleteOrphans: () => void;
}

export interface GitHubVaultConnectInput {
  repoInput: string;
  branch: string;
  token: string;
  autoSync: boolean;
  syncImages: boolean;
}

export interface GitHubVaultUiState {
  connected: boolean;
  repoLabel: string | null;
  branch: string;
  syncState: CloudSyncState;
  autoSync: boolean;
  syncImages: boolean;
  lastSyncedAt: number | null;
  storyCount: number;
  mediaCount: number;
  mediaBytes: number;
  progress: GitHubVaultProgress | null;
  errorMessage: string | null;
  conflictInfo: CloudSyncConflictInfo | null;
  onConnect: (input: GitHubVaultConnectInput) => Promise<boolean>;
  onDisconnect: () => void;
  onToggleAutoSync: (next: boolean) => void;
  onToggleSyncImages: (next: boolean) => void;
  onPushNow: () => void;
  onPullNow: () => void;
  onMergeBoth: () => void;
}

export interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  driveSync?: DriveMediaSyncUiState;
  githubVault?: GitHubVaultUiState;
  duplicateStoryCount?: number;
  binnedStoryCount?: number;
  binRetentionDays?: number;
  onDeduplicateAndSync?: () => void;
  onSyncAllConnected?: () => void;
  onPullAllConnected?: () => void;
  onOpenStoryBin?: () => void;
}

function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function GoogleLogoSvg() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

function formatDriveProgressLabel(progress: DriveSyncProgress | null): string {
  if (!progress) return 'Syncing images…';
  if (progress.phase === 'listing') return 'Checking Google Drive…';
  if (progress.phase === 'uploading') {
    return `Uploading images (${progress.completed}/${progress.total})…`;
  }
  if (progress.phase === 'downloading') {
    return `Downloading images (${progress.completed}/${progress.total})…`;
  }
  return `Removing unused images (${progress.completed}/${progress.total})…`;
}

function formatGitHubProgressLabel(progress: GitHubVaultProgress | null): string {
  if (!progress) return 'Syncing stories…';
  if (progress.phase === 'checking') return 'Checking GitHub Vault…';
  if (progress.phase === 'uploading_stories') {
    return `Uploading stories (${progress.completed}/${progress.total})…`;
  }
  if (progress.phase === 'deleting_stories') {
    return `Removing deleted stories (${progress.completed}/${progress.total})…`;
  }
  if (progress.phase === 'downloading_stories') {
    return `Downloading stories (${progress.completed}/${progress.total})…`;
  }
  if (progress.phase === 'uploading_media') {
    return `Uploading images (${progress.completed}/${progress.total})…`;
  }
  return `Downloading images (${progress.completed}/${progress.total})…`;
}

export function CloudSyncModal({
  open,
  onClose,
  user,
  authReady,
  driveSync,
  githubVault,
  duplicateStoryCount = 0,
  binnedStoryCount = 0,
  binRetentionDays = 30,
  onDeduplicateAndSync,
  onSyncAllConnected,
  onPullAllConnected,
  onOpenStoryBin,
}: CloudSyncModalProps) {
  const ghConnected = Boolean(githubVault?.connected);
  const driveConnected = Boolean(driveSync?.connected);
  const anyConnected = ghConnected || driveConnected;

  const ghBusy =
    githubVault?.syncState === 'syncing' || githubVault?.syncState === 'checking';
  const driveBusy = Boolean(driveSync?.syncing);
  const anyBusy = ghBusy || driveBusy;

  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);

  // Local setup form state for connecting Private GitHub Vault (Stories)
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('main');
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [localFormError, setLocalFormError] = useState<string | null>(null);

  const orphanTotalBytes = (driveSync?.orphans ?? []).reduce((sum, f) => sum + (f.size || 0), 0);

  const latestSyncTs = Math.max(
    githubVault?.lastSyncedAt ?? 0,
    driveSync?.lastSyncedAt ?? 0,
  ) || null;

  const activeProgress = ghBusy && githubVault?.progress
    ? {
        label: formatGitHubProgressLabel(githubVault.progress),
        completed: githubVault.progress.completed,
        total: githubVault.progress.total,
      }
    : driveBusy && driveSync?.progress
      ? {
          label: formatDriveProgressLabel(driveSync.progress),
          completed: driveSync.progress.completed,
          total: driveSync.progress.total,
        }
      : null;

  const handleGitHubConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubVault || ghBusy) return;
    setLocalFormError(null);
    const parsed = parseGitHubRepoInput(repoInput);
    if (!parsed) {
      setLocalFormError(
        'Enter your repository as owner/repo (e.g. alex/chronicle-vault) or a full GitHub URL.',
      );
      return;
    }
    const trimmedToken = tokenInput.trim();
    if (trimmedToken.length < 10) {
      setLocalFormError(
        'Paste a valid GitHub Fine-Grained Token with Contents: Read and write.',
      );
      return;
    }
    const ok = await githubVault.onConnect({
      repoInput: `${parsed.owner}/${parsed.repo}`,
      branch: branchInput.trim() || 'main',
      token: trimmedToken,
      autoSync: true,
      // Default to stories-only on GitHub so full-quality images live in Google Drive
      syncImages: false,
    });
    if (ok) {
      setTokenInput('');
      setShowToken(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        setConfirmCleanupOpen(false);
        onClose();
      }}
      title="Sync"
      icon={<Cloud className="h-4 w-4 text-[var(--accent)]" />}
      maxWidthClass="max-w-md"
    >
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Duplicate Story Cleanup Alert */}
        {duplicateStoryCount > 0 && onDeduplicateAndSync && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  {duplicateStoryCount} duplicate{' '}
                  {duplicateStoryCount === 1 ? 'story' : 'stories'} found
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                  Keep the richest copy of each story and remove the extra files from GitHub.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={anyBusy}
              onClick={onDeduplicateAndSync}
              className="chronicle-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              <GitMerge className="h-3.5 w-3.5" />
              Clean Up Duplicates
            </button>
          </div>
        )}

        {/* Primary One-Button Sync Bar (shown as soon as either GitHub or Drive is connected) */}
        {anyConnected && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={anyBusy}
                onClick={() => {
                  if (onSyncAllConnected) {
                    onSyncAllConnected();
                  } else if (ghConnected) {
                    githubVault?.onPushNow();
                  } else if (driveConnected) {
                    driveSync?.onSyncNow();
                  }
                }}
                className="chronicle-tactile flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${anyBusy ? 'animate-spin' : ''}`} />
                {anyBusy ? 'Syncing…' : 'Sync Now'}
              </button>

              {onPullAllConnected && (
                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={onPullAllConnected}
                  title="Pull latest stories from GitHub and images from Google Drive"
                  className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  Pull
                </button>
              )}
            </div>

            {/* Clean unboxed summary metadata */}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-[var(--ink-muted)] tabular-nums">
              <div className="flex items-center gap-1.5">
                {anyBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)] shrink-0" />
                ) : githubVault?.syncState === 'error' || driveSync?.errorMessage ? (
                  <CloudOff className="h-3 w-3 text-[var(--danger)] shrink-0" />
                ) : (
                  <Check className="h-3 w-3 text-[var(--success)] shrink-0" />
                )}
                <span>
                  {ghConnected
                    ? `${githubVault?.storyCount ?? 0} ${
                        (githubVault?.storyCount ?? 0) === 1 ? 'story' : 'stories'
                      } on GitHub`
                    : 'Stories local only'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {driveConnected
                    ? `${driveSync?.remoteCount ?? 0} ${
                        (driveSync?.remoteCount ?? 0) === 1 ? 'image' : 'images'
                      } on Drive`
                    : githubVault?.syncImages && ghConnected
                      ? `${githubVault.mediaCount} imgs on GitHub`
                      : 'Images local only'}
                </span>
              </div>
              <span>{formatRelativeTime(latestSyncTs)}</span>
            </div>

            {activeProgress && (
              <div className="space-y-1 pt-0.5">
                <div className="text-[11px] font-medium text-[var(--accent)]">
                  {activeProgress.label}
                </div>
                {activeProgress.total > 0 && (
                  <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-200"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((activeProgress.completed / activeProgress.total) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* First-time GitHub Vault Conflict Prompt */}
        {githubVault?.connected &&
          githubVault.syncState === 'needs_choice' &&
          githubVault.conflictInfo && (
            <div className="rounded-xl border border-[var(--accent)]/45 bg-[var(--accent-soft)] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--ink)]">
                Vault backup found ({githubVault.conflictInfo.cloudStoryCount}{' '}
                {githubVault.conflictInfo.cloudStoryCount === 1 ? 'story' : 'stories'})
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Your GitHub vault already has stories (updated{' '}
                {formatRelativeTime(githubVault.conflictInfo.cloudUpdatedAtMs)}). Choose how to
                sync first:
              </p>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={ghBusy}
                  onClick={githubVault.onMergeBoth}
                  className="chronicle-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <GitMerge className="h-3.5 w-3.5" />
                  Merge Both (Keep Vault + Local Stories)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={ghBusy}
                    onClick={githubVault.onPullNow}
                    className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                  >
                    <CloudDownload className="h-3.5 w-3.5" />
                    Load Vault
                  </button>
                  <button
                    type="button"
                    disabled={ghBusy}
                    onClick={githubVault.onPushNow}
                    className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    Upload Local
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* SECTION 1: Stories — GitHub Vault */}
        {githubVault && (
          <section
            className={`${anyConnected ? 'border-t border-[var(--border)] pt-4' : ''} space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GitBranch className="h-4 w-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-[var(--ink)]">
                    Stories — GitHub Vault
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)] truncate">
                    {ghConnected
                      ? `${githubVault.repoLabel} · ${githubVault.branch}`
                      : 'Free APK ↔ PC sync via your private repository'}
                  </p>
                </div>
              </div>

              {ghConnected && (
                <button
                  type="button"
                  onClick={githubVault.onDisconnect}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  Disconnect
                </button>
              )}
            </div>

            {!ghConnected ? (
              <form onSubmit={(e) => void handleGitHubConnectSubmit(e)} className="space-y-3">
                {/* Collapsible 2-minute setup guide */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setGuideOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-[11.5px] font-medium text-[var(--ink)] hover:bg-[var(--canvas)] transition-colors cursor-pointer"
                  >
                    <span>First time? 2-minute free GitHub setup</span>
                    {guideOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                    )}
                  </button>
                  {guideOpen && (
                    <ol className="px-3 pb-3 pt-1.5 space-y-1.5 text-[11px] text-[var(--ink-muted)] leading-relaxed border-t border-[var(--border)]/70 list-decimal list-inside">
                      <li>
                        Create a <strong className="text-[var(--ink)]">Private</strong> repo on
                        GitHub (check <em>Add a README</em>).{' '}
                        <a
                          href="https://github.com/new"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-[var(--accent)] underline"
                        >
                          New repo
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </li>
                      <li>
                        Create a <strong className="text-[var(--ink)]">Fine-grained token</strong>{' '}
                        with <strong className="text-[var(--ink)]">Contents: Read and write</strong>
                        .{' '}
                        <a
                          href="https://github.com/settings/personal-access-tokens/new"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-[var(--accent)] underline"
                        >
                          New token
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </li>
                      <li>Enter the same repo and token on your Android APK and PC browser.</li>
                    </ol>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label
                        htmlFor="gh-vault-repo"
                        className="block text-[11px] font-medium text-[var(--ink)] mb-1"
                      >
                        Private Repository
                      </label>
                      <input
                        id="gh-vault-repo"
                        type="text"
                        value={repoInput}
                        onChange={(e) => {
                          setRepoInput(e.target.value);
                          if (localFormError) setLocalFormError(null);
                        }}
                        placeholder="username/chronicle-vault"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gh-vault-branch"
                        className="block text-[11px] font-medium text-[var(--ink)] mb-1"
                      >
                        Branch
                      </label>
                      <input
                        id="gh-vault-branch"
                        type="text"
                        value={branchInput}
                        onChange={(e) => setBranchInput(e.target.value)}
                        placeholder="main"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="gh-vault-token"
                        className="block text-[11px] font-medium text-[var(--ink)]"
                      >
                        Fine-Grained Token
                      </label>
                      <a
                        href="https://github.com/settings/personal-access-tokens/new"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        Get token
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                      <input
                        id="gh-vault-token"
                        type={showToken ? 'text' : 'password'}
                        value={tokenInput}
                        onChange={(e) => {
                          setTokenInput(e.target.value);
                          if (localFormError) setLocalFormError(null);
                        }}
                        placeholder="github_pat_..."
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-8 pr-9 py-2 text-xs font-mono-code text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken((v) => !v)}
                        aria-label={showToken ? 'Hide token' : 'Show token'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer p-0.5"
                      >
                        {showToken ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {(localFormError || githubVault.errorMessage) && (
                  <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-[var(--danger)] flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{localFormError || githubVault.errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={ghBusy}
                  className="chronicle-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {ghBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Connecting…
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Connect GitHub Vault
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--ink)]">
                      Auto-sync stories (APK ↔ PC)
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Saves edits automatically &amp; pulls updates when returning to the app.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={githubVault.autoSync}
                    onChange={(e) => githubVault.onToggleAutoSync(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--ink)]">
                      Also mirror images to GitHub
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Leave off when using Google Drive for images to keep your repo light.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={githubVault.syncImages}
                    onChange={(e) => githubVault.onToggleSyncImages(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>

                {githubVault.errorMessage && (
                  <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-[var(--danger)] flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{githubVault.errorMessage}</span>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* SECTION 2: Portraits & Maps — Google Drive */}
        {driveSync && (
          <section className="border-t border-[var(--border)] pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="h-4 w-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-[var(--ink)]">
                    Portraits &amp; Maps — Google Drive
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)] truncate tabular-nums">
                    {driveConnected
                      ? `${user?.email || 'Connected'} · ${driveSync.remoteCount} ${
                          driveSync.remoteCount === 1 ? 'image' : 'images'
                        }${driveSync.remoteBytes > 0 ? ` (${formatBytes(driveSync.remoteBytes)})` : ''}`
                      : 'Full-quality images in your private 15 GB Drive app folder'}
                  </p>
                </div>
              </div>

              {driveConnected && driveSync.onDisconnect && (
                <button
                  type="button"
                  onClick={driveSync.onDisconnect}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  Disconnect
                </button>
              )}
            </div>

            {!authReady ? (
              <div className="flex items-center gap-2 py-2 text-xs text-[var(--ink-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                Checking Google Drive session…
              </div>
            ) : !driveConnected ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={driveSync.syncing}
                  onClick={driveSync.onConnect}
                  className="chronicle-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#747775]/40 bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] shadow-xs hover:bg-[#F8FAFD] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <GoogleLogoSvg />
                  <span>{user ? 'Reconnect Google Drive' : 'Connect Google Drive'}</span>
                </button>
                <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                  Private to Chronicle only — never reads your personal Drive files. Cached locally
                  on each device for offline speed.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--ink)]">
                      Auto-upload new portraits &amp; maps
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Uploads high-quality images to Drive right after you add them.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={driveSync.autoSync}
                    onChange={(e) => driveSync.onToggleAutoSync(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>

                {/* Explicit User-Confirmed Cleanup for Unused Drive Files */}
                {driveSync.orphans.length > 0 && !confirmCleanupOpen && (
                  <button
                    type="button"
                    disabled={driveSync.syncing}
                    onClick={() => setConfirmCleanupOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--danger)]/50 hover:text-[var(--danger)] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clean up {driveSync.orphans.length} unused Drive{' '}
                    {driveSync.orphans.length === 1 ? 'file' : 'files'} (
                    {formatBytes(orphanTotalBytes)})
                  </button>
                )}

                {driveSync.orphans.length > 0 && confirmCleanupOpen && (
                  <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 space-y-2">
                    <div className="text-xs font-semibold text-[var(--danger)] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Delete {driveSync.orphans.length} unused{' '}
                      {driveSync.orphans.length === 1 ? 'file' : 'files'} from Drive?
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                      Permanently removes {driveSync.orphans.length} unreferenced image{' '}
                      {driveSync.orphans.length === 1 ? 'file' : 'files'} (
                      {formatBytes(orphanTotalBytes)}). Active portraits and maps are untouched.
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setConfirmCleanupOpen(false)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={driveSync.syncing}
                        onClick={() => {
                          setConfirmCleanupOpen(false);
                          driveSync.onConfirmDeleteOrphans();
                        }}
                        className="rounded-lg bg-[var(--danger)] px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {driveSync.errorMessage && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-[var(--danger)] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{driveSync.errorMessage}</span>
              </div>
            )}
          </section>
        )}

        {/* Synced 30-Day Story Bin Footer */}
        {onOpenStoryBin && (
          <div className="border-t border-[var(--border)] pt-4 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Trash2 className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[var(--ink)] tabular-nums">
                  Synced {binRetentionDays}-day Story Bin
                  {binnedStoryCount > 0 ? ` · ${binnedStoryCount}` : ''}
                </div>
                <div className="text-[10.5px] text-[var(--ink-muted)] leading-snug">
                  Deleted stories auto-remove from GitHub after {binRetentionDays} days.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStoryBin();
              }}
              className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
            >
              Open Bin
            </button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
