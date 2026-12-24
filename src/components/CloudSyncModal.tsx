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
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { ModalSheet } from './UiPrimitives';
import { FIREBASE_CONSOLE_UPGRADE_URL } from '../firebase';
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
  syncState: CloudSyncState;
  autoSync: boolean;
  onToggleAutoSync: (next: boolean) => void;
  lastSyncedAt: number | null;
  cloudStoryCount: number;
  errorMessage: string | null;
  quotaExceeded: boolean;
  conflictInfo: CloudSyncConflictInfo | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onPushNow: () => void;
  onPullNow: () => void;
  onMergeBoth: () => void;
  driveSync?: DriveMediaSyncUiState;
  githubVault?: GitHubVaultUiState;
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
  if (progress.phase === 'listing') return 'Checking Google Drive folder…';
  if (progress.phase === 'uploading') {
    return `Uploading images (${progress.completed}/${progress.total})…`;
  }
  if (progress.phase === 'downloading') {
    return `Downloading images (${progress.completed}/${progress.total})…`;
  }
  return `Removing unused files (${progress.completed}/${progress.total})…`;
}

function formatGitHubProgressLabel(progress: GitHubVaultProgress | null): string {
  if (!progress) return 'Syncing vault…';
  if (progress.phase === 'checking') return 'Checking GitHub vault…';
  if (progress.phase === 'uploading_stories') {
    return `Uploading stories (${progress.completed}/${progress.total})…`;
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
  syncState,
  autoSync,
  onToggleAutoSync,
  lastSyncedAt,
  cloudStoryCount,
  errorMessage,
  quotaExceeded,
  conflictInfo,
  onSignIn,
  onSignOut,
  onPushNow,
  onPullNow,
  onMergeBoth,
  driveSync,
  githubVault,
}: CloudSyncModalProps) {
  const isBusy = syncState === 'syncing' || syncState === 'checking';
  const ghBusy =
    githubVault?.syncState === 'syncing' || githubVault?.syncState === 'checking';
  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'github' | 'google'>(() => {
    if (githubVault?.connected) return 'github';
    if (user) return 'google';
    return 'github';
  });

  // Local setup form state for connecting a Private GitHub Vault
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('main');
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [syncImagesOnConnect, setSyncImagesOnConnect] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [localFormError, setLocalFormError] = useState<string | null>(null);

  const orphanTotalBytes = (driveSync?.orphans ?? []).reduce((sum, f) => sum + (f.size || 0), 0);

  const handleGitHubConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubVault || ghBusy) return;
    setLocalFormError(null);
    const parsed = parseGitHubRepoInput(repoInput);
    if (!parsed) {
      setLocalFormError('Enter your repository as owner/repo (e.g. alex/chronicle-vault) or a full GitHub URL.');
      return;
    }
    const trimmedToken = tokenInput.trim();
    if (trimmedToken.length < 10) {
      setLocalFormError('Paste a valid GitHub Personal Access Token with Contents: Read and write.');
      return;
    }
    const ok = await githubVault.onConnect({
      repoInput: `${parsed.owner}/${parsed.repo}`,
      branch: branchInput.trim() || 'main',
      token: trimmedToken,
      autoSync: true,
      syncImages: syncImagesOnConnect,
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
      title="Cloud Sync"
      icon={<Cloud className="h-4 w-4 text-[var(--accent)]" />}
      maxWidthClass="max-w-md"
    >
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
        {/* Sync Provider Switcher */}
        {githubVault && (
          <div
            role="tablist"
            aria-label="Sync method"
            className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'github'}
              onClick={() => setActiveTab('github')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'github'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs border border-[var(--border)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">GitHub Vault</span>
              {githubVault.connected && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'google'}
              onClick={() => setActiveTab('google')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'google'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs border border-[var(--border)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">Google &amp; Drive</span>
              {user && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
              )}
            </button>
          </div>
        )}

        {/* TAB 1: Private GitHub Vault (Android APK + PC Browser) */}
        {githubVault && activeTab === 'github' ? (
          !githubVault.connected ? (
            <form onSubmit={(e) => void handleGitHubConnectSubmit(e)} className="space-y-3.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/70 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                  <Smartphone className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  Free APK ↔ PC sync via your private GitHub repo
                </div>
                <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
                  Sync stories, layouts, portraits, and maps directly between the Chronicle Android
                  APK and your PC browser—100% free, no credit card, no OAuth popups, and never
                  pauses for inactivity.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] pt-0.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)] shrink-0" />
                  Token stays on this device only · Private repo you own
                </div>
              </div>

              {/* Collapsible 3-step setup guide */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setGuideOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--ink)] hover:bg-[var(--canvas)]/60 transition-colors cursor-pointer"
                >
                  <span>First time? 2-minute free setup guide</span>
                  {guideOpen ? (
                    <ChevronUp className="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
                  )}
                </button>
                {guideOpen && (
                  <ol className="px-3.5 pb-3.5 pt-1 space-y-2 text-[11px] text-[var(--ink-muted)] leading-relaxed border-t border-[var(--border)]/70 list-decimal list-inside">
                    <li>
                      Create a <strong className="text-[var(--ink)]">Private</strong> repo on GitHub
                      (check <em>Add a README file</em>).{' '}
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
                      scoped only to that repo with{' '}
                      <strong className="text-[var(--ink)]">Contents: Read and write</strong>.{' '}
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
                    <li>
                      Enter the same repo &amp; token below on both your Android APK and PC browser.
                    </li>
                  </ol>
                )}
              </div>

              {/* Repo & Branch inputs */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="gh-vault-repo"
                      className="block text-[11px] font-semibold text-[var(--ink)]"
                    >
                      Private Repository
                    </label>
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      Stores data in <code className="font-mono-code">chronicle/</code> (skips APK builds)
                    </span>
                  </div>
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
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="gh-vault-token"
                      className="block text-[11px] font-semibold text-[var(--ink)]"
                    >
                      Fine-Grained Access Token
                    </label>
                    <a
                      href="https://github.com/settings/personal-access-tokens/new"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      Get token on GitHub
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
                      {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label
                      htmlFor="gh-vault-branch"
                      className="block text-[11px] font-semibold text-[var(--ink)] mb-1"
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
                  <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3 py-2 cursor-pointer">
                    <span className="text-[11px] font-medium text-[var(--ink)] truncate">
                      Sync images
                    </span>
                    <input
                      type="checkbox"
                      checked={syncImagesOnConnect}
                      onChange={(e) => setSyncImagesOnConnect(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>

              {(localFormError || githubVault.errorMessage) && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-[var(--danger)] flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{localFormError || githubVault.errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={ghBusy}
                className="chronicle-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {ghBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting Vault…
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Connect &amp; Sync Vault
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5">
              {/* Connected Repo Card */}
              <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/70 p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">
                      {githubVault.repoLabel}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] truncate">
                      <GitBranch className="h-3 w-3 shrink-0" />
                      <span className="truncate">{githubVault.branch}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={githubVault.onDisconnect}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  Disconnect
                </button>
              </div>

              {/* First-time conflict banner */}
              {githubVault.syncState === 'needs_choice' && githubVault.conflictInfo && (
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
                        Load Vault Only
                      </button>
                      <button
                        type="button"
                        disabled={ghBusy}
                        onClick={githubVault.onPushNow}
                        className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        Upload This Device
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Status Summary */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                    Vault Status
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    {ghBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                        Syncing…
                      </>
                    ) : githubVault.syncState === 'synced' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                        Up to date
                      </>
                    ) : githubVault.syncState === 'error' ? (
                      <>
                        <CloudOff className="h-3.5 w-3.5 text-[var(--danger)]" />
                        Sync issue
                      </>
                    ) : (
                      <>
                        <Cloud className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Ready
                      </>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">
                    {formatRelativeTime(githubVault.lastSyncedAt)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                    Synced Vault
                  </div>
                  <div className="mt-1 font-mono-code tabular-nums text-xs font-semibold text-[var(--ink)]">
                    {githubVault.storyCount}{' '}
                    {githubVault.storyCount === 1 ? 'story' : 'stories'} ·{' '}
                    {githubVault.mediaCount}{' '}
                    {githubVault.mediaCount === 1 ? 'img' : 'imgs'}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">
                    {githubVault.mediaBytes > 0
                      ? `${formatBytes(githubVault.mediaBytes)} media`
                      : 'APK + PC ready'}
                  </div>
                </div>
              </div>

              {/* Live Progress Bar */}
              {ghBusy && githubVault.progress && (
                <div className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-[var(--accent)]">
                    {formatGitHubProgressLabel(githubVault.progress)}
                  </div>
                  {githubVault.progress.total > 0 && (
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-200"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (githubVault.progress.completed / githubVault.progress.total) * 100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Toggles */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3.5 py-2.5 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      Automatic sync (APK ↔ PC)
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Pushes edits ~3s after changes &amp; checks updates on app focus.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={githubVault.autoSync}
                    onChange={(e) => githubVault.onToggleAutoSync(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3.5 py-2.5 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      Sync portraits &amp; maps
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Mirrors uploaded images to your private repo and caches locally.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={githubVault.syncImages}
                    onChange={(e) => githubVault.onToggleSyncImages(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Manual Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={ghBusy}
                  onClick={githubVault.onPushNow}
                  className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${ghBusy ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
                <button
                  type="button"
                  disabled={ghBusy}
                  onClick={githubVault.onPullNow}
                  className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  Pull from Vault
                </button>
              </div>

              {githubVault.errorMessage && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-[var(--danger)] flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{githubVault.errorMessage}</span>
                </div>
              )}

              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Works offline-first inside the Android APK and on any PC browser. Only changed
                stories and new images are uploaded; your token is never exported in backups.
              </p>
            </div>
          )
        ) : !authReady ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--ink-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            Checking cloud session…
          </div>
        ) : !user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/70 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Smartphone className="h-4 w-4 text-[var(--accent)] shrink-0" />
                Sync stories &amp; images across PC &amp; phone for free
              </div>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                Sign in with Google to privately back up and auto-sync your stories, Kinds, Relations,
                Mindmap layouts, Atlas pins, and Folio boards—plus sync uploaded portraits and maps
                through your private Google Drive app folder. Chronicle always works offline first.
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] pt-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)] shrink-0" />
                Private to your account only · Never accesses your personal Drive files
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-[var(--danger)] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              className="chronicle-tactile w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#747775]/40 bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] shadow-xs hover:bg-[#F8FAFD] transition-colors cursor-pointer"
            >
              <GoogleLogoSvg />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Signed-in Account Card */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/70 p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full border border-[var(--border)] object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-bold text-[var(--accent)] shrink-0">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)] truncate">
                    {user.displayName || 'Signed in'}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                    {user.email}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="h-3 w-3" />
                Sign out
              </button>
            </div>

            {/* First-time cloud vs local choice banner */}
            {syncState === 'needs_choice' && conflictInfo && (
              <div className="rounded-xl border border-[var(--accent)]/45 bg-[var(--accent-soft)] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Cloud backup found ({conflictInfo.cloudStoryCount}{' '}
                  {conflictInfo.cloudStoryCount === 1 ? 'story' : 'stories'})
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                  Your account already has stories saved in the cloud (updated{' '}
                  {formatRelativeTime(conflictInfo.cloudUpdatedAtMs)}). Choose which copy to keep
                  first:
                </p>
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onMergeBoth}
                    className="chronicle-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <GitMerge className="h-3.5 w-3.5" />
                    Merge Both (Keep Cloud + Local Stories)
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={onPullNow}
                      className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <CloudDownload className="h-3.5 w-3.5" />
                      Load Cloud Only
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={onPushNow}
                      className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      Upload This Device
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Status Summary */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[10.5px] font-medium text-[var(--ink-muted)]">Story Data</div>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  {syncState === 'syncing' || syncState === 'checking' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                      Syncing…
                    </>
                  ) : syncState === 'synced' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                      Up to date
                    </>
                  ) : syncState === 'error' ? (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-[var(--danger)]" />
                      Sync paused
                    </>
                  ) : (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Ready
                    </>
                  )}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">
                  {formatRelativeTime(lastSyncedAt)}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[10.5px] font-medium text-[var(--ink-muted)]">Cloud Library</div>
                <div className="mt-1 font-mono-code tabular-nums text-sm font-semibold text-[var(--ink)]">
                  {cloudStoryCount} {cloudStoryCount === 1 ? 'story' : 'stories'}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">
                  Incremental sync
                </div>
              </div>
            </div>

            {/* Auto-Sync Toggle */}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3.5 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Automatic cross-device sync
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Saves changed stories ~3s after edits and pulls updates live.
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)] cursor-pointer shrink-0"
              />
            </label>

            {/* Manual Story Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onPushNow}
                className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onPullNow}
                className="chronicle-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Pull from Cloud
              </button>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-[var(--danger)] space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                {quotaExceeded && (
                  <p className="text-[11px] text-[var(--ink-muted)] pl-6">
                    Free-tier daily quota resets at midnight Pacific.{' '}
                    <a
                      href={FIREBASE_CONSOLE_UPGRADE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-medium text-[var(--accent)]"
                    >
                      Open Firestore quota details
                    </a>
                  </p>
                )}
              </div>
            )}

            {/* Google Drive Image Sync Card */}
            {driveSync && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <HardDrive className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)] truncate">
                        Google Drive Image Sync
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)]">
                        Private app folder · Portraits &amp; maps
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                      driveSync.syncing
                        ? 'text-[var(--accent)]'
                        : driveSync.connected
                        ? 'text-[var(--success)]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {driveSync.syncing ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Syncing
                      </>
                    ) : driveSync.connected ? (
                      <>
                        <Check className="h-3 w-3" />
                        Connected
                      </>
                    ) : (
                      'Not connected'
                    )}
                  </span>
                </div>

                {!driveSync.connected ? (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                      Connect Google Drive to sync uploaded portraits and maps across your phone and
                      PC using your private app folder (free with your 15 GB Google Drive storage).
                      Images are cached locally on each device after their first load.
                    </p>
                    <button
                      type="button"
                      disabled={driveSync.syncing}
                      onClick={driveSync.onConnect}
                      className="chronicle-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#747775]/40 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] shadow-xs hover:bg-[#F8FAFD] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <GoogleLogoSvg />
                      <span>Connect Google Drive</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[var(--ink)] font-medium">
                        <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                        <span className="font-mono-code tabular-nums">
                          {driveSync.remoteCount}
                        </span>{' '}
                        {driveSync.remoteCount === 1 ? 'image' : 'images'} in Drive
                        {driveSync.remoteBytes > 0 ? ` (${formatBytes(driveSync.remoteBytes)})` : ''}
                      </span>
                      <span className="text-[var(--ink-muted)] shrink-0">
                        {formatRelativeTime(driveSync.lastSyncedAt)}
                      </span>
                    </div>

                    {driveSync.syncing && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[var(--accent)]">
                          {formatDriveProgressLabel(driveSync.progress)}
                        </div>
                        {driveSync.progress && driveSync.progress.total > 0 && (
                          <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent)] transition-all duration-200"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (driveSync.progress.completed / driveSync.progress.total) * 100,
                                  ),
                                )}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <label className="flex items-center justify-between gap-3 cursor-pointer pt-0.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Auto-upload new portraits &amp; maps to Drive
                      </span>
                      <input
                        type="checkbox"
                        checked={driveSync.autoSync}
                        onChange={(e) => driveSync.onToggleAutoSync(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer shrink-0"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={driveSync.syncing}
                      onClick={driveSync.onSyncNow}
                      className="chronicle-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${driveSync.syncing ? 'animate-spin' : ''}`} />
                      Sync Images Now
                    </button>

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
                          {driveSync.orphans.length === 1 ? 'file' : 'files'} from Google Drive?
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                          This permanently removes {driveSync.orphans.length} unreferenced image{' '}
                          {driveSync.orphans.length === 1 ? 'file' : 'files'} (
                          {formatBytes(orphanTotalBytes)}) from your private Chronicle Google Drive
                          folder. Active portraits and maps are not affected. This cannot be undone.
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
                  <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-[11px] text-[var(--danger)] flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{driveSync.errorMessage}</span>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
              Story text syncs incrementally via Firebase; uploaded portraits and maps sync
              privately through your own Google Drive app folder and cache locally on each device.
            </p>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
