/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cloud,
  GitBranch,
  Home,
  Images,
  Inbox as InboxIcon,
  Keyboard,
  Library,
  Lock,
  Map as MapIcon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  Terminal,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  AppSettings,
  CapturePreset,
  ChronicleDatabase,
  ExecutionPlan,
  FogOfWarMode,
  FolioBoard,
  FolioFolder,
  FolioWidget,
  InboxProposal,
  Kind,
  LayoutPosition,
  LogOp,
  MathConsoleSettings,
  MediaItem,
  NoteItem,
  OpSource,
  OrganicIntent,
  OrganicSettings,
  RelationPreset,
  RelationType,
  RoleName,
  SavedConsoleQuery,
  SavedLibraryView,
  Story,
  StoryMap,
  StoryTemplate,
  StoryWorkspaceSettings,
  ThemeMode,
  UnitNumber,
} from './types/chronicle';
import {
  extractRelationPreset,
  getEffectiveOrganicSettings,
  type OrganicActions,
} from './utils/organicResolver';
import {
  createBootstrapDatabase,
  createStoryFromTemplate,
  duplicateStory,
  exportStoryMarkdown,
  extractTemplateFromStory,
  generateScaleFixture,
  GOLDEN_KAMUY_SEED_ORIGIN,
  LOTM_BOOK1_SEED_ORIGIN,
  MAGUS_SEED_ORIGIN,
} from './data/storyFactory';
import {
  loadAllSafetySnapshotDbs,
  loadDatabase,
  requestPersistentBrowserStorage,
  resetStorageWriteCache,
  saveDatabase,
  setStorageErrorListener,
} from './data/storage';
import { applySeedStoryAppearances } from './utils/storyAppearanceSeeder';
import { collectActiveMediaBlobKeys, compactDatabase } from './utils/storageCompaction';
import { migrateAndNormalizeDatabase } from './utils/dbMigrationAndHealth';
import {
  buildFullDatabaseZip,
  buildObsidianVaultZip,
  buildSingleStoryZip,
  collectStoryMediaBlobKeys,
  extractSingleStoryBundle,
  isSingleStoryBundle,
  mergeSingleStoryBundleIntoDb,
  parseBackupZip,
  type ArchiveMediaBlob,
} from './utils/backupArchive';
import {
  deduplicateDatabaseStories,
  findDuplicateStoryGroups,
  isSeedStorySuppressed,
  permanentlyPurgeStoryFromDb,
  resolveCanonicalSeedOrigin,
  restoreStoryFromBinInDb,
  softDeleteStoryInDb,
} from './utils/storySyncEngine';
import { upsertUserKindPreset } from './utils/customizeHelpers';
import {
  addFieldToKind,
  addOptionToKindField,
  collectLoggedFieldValues,
  countKindUsage,
  countRelationUsage,
  deleteRelationPermanently,
  duplicateKindDefinition,
  mergeRelationInto,
  restoreArchivedRelation,
} from './utils/schemaFieldHelpers';
import {
  applyExecutionPlan,
  changeEntryKindWithMapping,
  compileFormulas,
  fetchEntryFromAnotherStory,
  reassignRelationAndArchive,
  restoreSoftDeletedStatement,
  softDeleteStatement,
  undoBatch,
} from './engine/formulaEngine';
import {
  KIND_PRESETS,
  SUGGESTED_SIGILS,
} from './templates/builtinTemplates';
import { buildStoryIndex, getEntryNameAt, getEntrySnapshot } from './engine/storyIndex';
import {
  createId,
  extractNoteMentions,
  formatReference,
  formatUnitLabel,
  normalizeName,
  quoteString,
} from './engine/normalize';
import {
  ANDROID_DB_SYNC_EVENT,
  ANDROID_OVERLAY_STATE_EVENT,
  getAndroidBridge,
  getAndroidOverlayStatus,
  notifyAndroidDbUpdated,
  parseLaunchParams,
  syncOverlayConfigToAndroid,
} from './engine/androidBridge';
import { ChapterSliderBar } from './components/ChapterSliderBar';
import { StoryOverviewView } from './components/StoryOverviewView';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { HoverPreviewProvider } from './components/HoverPreviewProvider';
import {
  isEditableKeyboardTarget,
  resolveGlobalShortcut,
} from './utils/keyboardShortcuts';
import {
  dismissBackupNudgeForDays,
  evaluateBackupNudge,
  loadBackupNudgeState,
  recordBackupNudgeEdit,
  resetBackupNudgeAfterSave,
  type BackupNudgeState,
} from './utils/backupNudge';
import type { RenameEntryPayload } from './components/EntrySheetView';
import type { CommandPaletteActions } from './components/SearchPeekModal';
import type { User } from 'firebase/auth';
import type {
  CloudSyncTracker,
  PullCloudResult,
} from './data/cloudSyncService';
import {
  buildCloudWorkspacePayload,
  isSafeImageDataUrl,
  mergeLocalAndCloudDatabases,
  reassembleDatabaseFromCloud,
  sanitizeFirestoreId,
} from './utils/cloudSyncCodec';
import type {
  CloudSyncConflictInfo,
  CloudSyncState,
  GitHubVaultConnectInput,
} from './components/CloudSyncModal';
import type {
  GitHubVaultProgress,
  GitHubVaultPullResult,
  GitHubVaultTracker,
} from './data/githubVaultService';
import {
  formatGitHubVaultError,
  mergeLocalAndGitHubVault,
  parseGitHubRepoInput,
  reassembleDatabaseFromGitHubVault,
  type GitHubVaultConfig,
} from './utils/githubVaultCodec';
import { ModalSheet, UnderlineTabs } from './components/UiPrimitives';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { useSafetySnapshots } from './hooks/useSafetySnapshots';
import {
  adaptColorForTheme,
  buildPaletteAssignmentsForStory,
  collectStoryUsedColors,
  type ApplyPaletteOptions,
} from './utils/appearancePalettes';
import type { SettingsTab } from './components/SettingsDesignersView';
import type { ConsoleTab } from './components/MathConsoleView';
import type { TimelineViewMode } from './components/EventChartView';
import type { SavePortraitPayload } from './components/PortraitModal';
import {
  blobToDataUrl,
  compressImageFile,
  dataUrlToBlob,
  listAllStoredBlobs,
  loadMediaBlob,
  notifyAllMediaKeys,
  pruneUnusedMediaBlobs,
  registerMediaSavedListener,
  registerRemoteMediaResolver,
  saveMediaBlob,
  setMediaStorageErrorListener,
  type CompressedImageResult,
} from './data/mediaStore';
import type { BatchEntryDraft } from './engine/workspaceHelpers';
import { buildRefutationNoteFormula, type TheoryRecord } from './utils/theoryTracker';
import type { DriveSyncProgress } from './data/driveMediaSync';
import {
  formatDriveErrorMessage,
  type DriveMediaFileMeta,
} from './utils/driveMediaHelpers';
import {
  clampChapterForSpoilerLock,
  getEffectiveMaxChapter,
  getEffectiveWorkspaceSettings,
  stepSpoilerLockChapter,
} from './utils/temporalAnalytics';
import { MobileGroupedBottomBar } from './components/MobileGroupedBottomBar';
import { usePersistentState } from './hooks/usePersistentState';
import {
  createEmptyHistory,
  pushHistory,
  stepBackHistory,
  stepForwardHistory,
  type HistoryStack,
} from './utils/dbHistory';
import {
  createEmptyMathMemory,
  forgetLearnedRelationToken,
  recordAppConsoleQuery,
  recordAppProposalOutcome,
  recordAppRouteVisit,
  recordConsoleInteraction,
  recordProposalFeedback,
  restoreDismissedRuleKey,
  teachPhraseToRelation,
} from './utils/mathLearning';
import {
  ensureMathSettings,
  importLearnedPhrasesByRelationName,
} from './utils/mathSettings';
import {
  createCustomBlankStoryPreset,
  createStoryPresetFromStory,
  createUserKindPresetFromKind,
} from './utils/storyPresets';
import { STORAGE_KEYS } from './utils/storageKeys';
import {
  detectSystemReducedMotion,
  resolveEffectiveMotion,
  toMotionCssVariables,
} from './utils/motionEngine';
import {
  canGoBackNav,
  canGoForwardNav,
  createNavHistory,
  formatNavLocationLabel,
  getCurrentNavLocation,
  getNextNavLocation,
  getPreviousNavLocation,
  goBackNav,
  goForwardNav,
  jumpToNavKey,
  pushNavLocation,
  replaceCurrentNavLocation,
  type NavHistoryState,
  type NavLocation,
} from './utils/navigationHistory';
import {
  loadRouteScrollY,
  loadStoryPageMemory,
  saveRouteScrollY,
  saveStoryPageMemoryPatch,
} from './utils/pageMemory';

const LibraryView = lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView })),
);
const EntrySheetView = lazy(() =>
  import('./components/EntrySheetView').then((m) => ({ default: m.EntrySheetView })),
);
const ChapterPageView = lazy(() =>
  import('./components/ChapterPageView').then((m) => ({ default: m.ChapterPageView })),
);
const CaptureSurface = lazy(() =>
  import('./components/CaptureSurface').then((m) => ({ default: m.CaptureSurface })),
);
const LogStreamList = lazy(() =>
  import('./components/LogStreamList').then((m) => ({ default: m.LogStreamList })),
);
const InboxView = lazy(() =>
  import('./components/InboxView').then((m) => ({ default: m.InboxView })),
);
const MindmapView = lazy(() =>
  import('./components/MindmapView').then((m) => ({ default: m.MindmapView })),
);
const EventChartView = lazy(() =>
  import('./components/EventChartView').then((m) => ({ default: m.EventChartView })),
);
const SettingsDesignersView = lazy(() =>
  import('./components/SettingsDesignersView').then((m) => ({
    default: m.SettingsDesignersView,
  })),
);
const MathConsoleView = lazy(() =>
  import('./components/MathConsoleView').then((m) => ({ default: m.MathConsoleView })),
);
const AtlasMapView = lazy(() =>
  import('./components/AtlasMapView').then((m) => ({ default: m.AtlasMapView })),
);
const GalleryView = lazy(() =>
  import('./components/GalleryView').then((m) => ({ default: m.GalleryView })),
);
const FolioView = lazy(() =>
  import('./components/FolioView').then((m) => ({ default: m.FolioView })),
);
const StorySwitcherModal = lazy(() =>
  import('./components/StorySwitcherModal').then((m) => ({
    default: m.StorySwitcherModal,
  })),
);
const AppearanceDrawer = lazy(() =>
  import('./components/AppearanceDrawer').then((m) => ({
    default: m.AppearanceDrawer,
  })),
);
const CloudSyncModal = lazy(() =>
  import('./components/CloudSyncModal').then((m) => ({ default: m.CloudSyncModal })),
);
const PortraitModal = lazy(() =>
  import('./components/PortraitModal').then((m) => ({ default: m.PortraitModal })),
);
const ImageCropModal = lazy(() =>
  import('./components/ImageCropModal').then((m) => ({ default: m.ImageCropModal })),
);
const FloatingArrowOverlay = lazy(() =>
  import('./components/FloatingArrowOverlay').then((m) => ({
    default: m.FloatingArrowOverlay,
  })),
);
const SearchModal = lazy(() =>
  import('./components/SearchPeekModal').then((m) => ({ default: m.SearchModal })),
);
const PeekCardModal = lazy(() =>
  import('./components/SearchPeekModal').then((m) => ({ default: m.PeekCardModal })),
);

interface UndoBannerState {
  label: string;
}

function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBinaryFile(filename: string, bytes: Uint8Array, mime = 'application/zip') {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isCloudQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /quota exceeded|resource-exhausted/i.test(msg);
}

function createEmptyLocalSyncTracker(): CloudSyncTracker {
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

function getOrCreateLocalDeviceId(): string {
  const DEVICE_ID_KEY = 'chronicle_cloud_device_id_v1';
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

let githubRuntimePromise: Promise<typeof import('./data/githubVaultService')> | null = null;
function loadGitHubRuntime() {
  if (!githubRuntimePromise) {
    githubRuntimePromise = import('./data/githubVaultService');
  }
  return githubRuntimePromise;
}

let cloudRuntimePromise: Promise<{
  authMod: typeof import('firebase/auth');
  firebaseMod: typeof import('./firebase');
  syncMod: typeof import('./data/cloudSyncService');
  driveMod: typeof import('./data/driveMediaSync');
  ghMod: typeof import('./data/githubVaultService');
}> | null = null;

function loadCloudRuntime() {
  if (!cloudRuntimePromise) {
    cloudRuntimePromise = Promise.all([
      import('firebase/auth'),
      import('./firebase'),
      import('./data/cloudSyncService'),
      import('./data/driveMediaSync'),
      loadGitHubRuntime(),
    ]).then(([authMod, firebaseMod, syncMod, driveMod, ghMod]) => ({
      authMod,
      firebaseMod,
      syncMod,
      driveMod,
      ghMod,
    }));
  }
  return cloudRuntimePromise;
}

function formatCloudErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/auth\/popup-closed-by-user/i.test(raw)) {
    return 'Google sign-in popup was closed before completing.';
  }
  if (/auth\/popup-blocked/i.test(raw)) {
    return 'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (isCloudQuotaExceededError(err)) {
    return 'Daily free-tier cloud sync quota was reached. Auto-sync is paused until reset.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // Plain error message
  }
  return raw || 'Cloud sync failed. Please check your connection and try again.';
}

export default function App() {
  const launchParams = useMemo(
    () =>
      parseLaunchParams(typeof window !== 'undefined' ? window.location.search : ''),
    [],
  );
  const [dbHistoryState, setDbHistoryState] = useState<{
    present: ChronicleDatabase;
    history: HistoryStack<ChronicleDatabase>;
    commitSeq?: number;
  }>(() => ({
    present: createBootstrapDatabase(),
    history: createEmptyHistory(),
    commitSeq: 0,
  }));
  const db = dbHistoryState.present;
  const dbHistory = dbHistoryState.history;

  const setDb = useCallback(
    (
      updater:
        | ChronicleDatabase
        | ((prev: ChronicleDatabase) => ChronicleDatabase),
    ) => {
      setDbHistoryState((state) => {
        const next =
          typeof updater === 'function' ? updater(state.present) : updater;
        if (next === state.present) return state;
        return { ...state, present: next };
      });
    },
    [],
  );

  const commitDb = useCallback(
    (
      updater: (prev: ChronicleDatabase) => ChronicleDatabase,
      label: string,
    ) => {
      setDbHistoryState((state) => {
        const next = updater(state.present);
        if (next === state.present) return state;
        return {
          present: next,
          history: pushHistory(state.history, state.present, label),
          commitSeq: (state.commitSeq ?? 0) + 1,
        };
      });
    },
    [],
  );

  const [hydrated, setHydrated] = useState(false);
  const suppressNextSaveRef = useRef(false);
  const pendingSaveDbRef = useRef<ChronicleDatabase | null>(null);
  const [androidOverlayActive, setAndroidOverlayActive] = useState<boolean>(
    () => getAndroidOverlayStatus().isRunning,
  );

  // Navigation state + unified in-app & browser history stack
  const VALID_APP_ROUTES: AppRoute[] = [
    'overview',
    'library',
    'entry',
    'chapter',
    'capture',
    'logs',
    'inbox',
    'console',
    'map',
    'atlas',
    'gallery',
    'chart',
    'dump',
    'settings',
  ];

  const [route, setRoute] = useState<AppRoute>(() => {
    if (
      launchParams.initialRoute &&
      VALID_APP_ROUTES.includes(launchParams.initialRoute as AppRoute)
    ) {
      if (launchParams.initialRoute === 'dump') return 'console';
      return launchParams.initialRoute as AppRoute;
    }
    return 'overview';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistentState(
    'chronicle.ui.sidebarCollapsed',
    false,
  );
  const [collapsedSidebarGroups, setCollapsedSidebarGroups] = usePersistentState<
    Record<'explore' | 'record' | 'workshop', boolean>
  >('chronicle.ui.sidebarCollapsedGroups', {
    explore: false,
    record: false,
    workshop: false,
  });
  const [navTransitionDir, setNavTransitionDir] = useState<'switch' | 'forward' | 'back'>('switch');
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    detectSystemReducedMotion(),
  );
  const [consoleInitialTab, setConsoleInitialTab] = useState<ConsoleTab | undefined>(() =>
    launchParams.initialRoute === 'dump' ? 'extract' : undefined,
  );
  const [chartViewMode, setChartViewMode] = useState<TimelineViewMode | undefined>(undefined);
  const [chartDiffEntryId, setChartDiffEntryId] = useState<string | null>(null);
  const [selectedKindId, setSelectedKindId] = useState<string | null>(null);
  const [openEntryId, setOpenEntryId] = useState<string | null>(
    () => launchParams.initialEntryId,
  );
  const [openChapterNum, setOpenChapterNum] = useState<UnitNumber>(1);
  const [mapFocusEntryId, setMapFocusEntryId] = useState<string | null>(null);
  const [mapKindFilterId, setMapKindFilterId] = useState<string | null>(null);
  const [atlasFocusEntryId, setAtlasFocusEntryId] = useState<string | null>(null);
  const [atlasFocusMapId, setAtlasFocusMapId] = useState<string | null>(null);
  const [galleryScopedEntryId, setGalleryScopedEntryId] = useState<string | null>(null);
  const [pendingCoverCrop, setPendingCoverCrop] = useState<{
    target: 'story' | 'entry';
    entryId?: string;
    title: string;
    url: string;
    originalBytes?: number;
  } | null>(null);
  const [chartFocusEntryId, setChartFocusEntryId] = useState<string | null>(null);
  const [chartKindFilterId, setChartKindFilterId] = useState<string | null>(null);
  const [dumpInitialChapter, setDumpInitialChapter] = useState<UnitNumber | undefined>(undefined);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(
    () => (launchParams.initialRoute === 'settings' ? 'appearance' : 'story'),
  );

  // Real navigation history stack (synced with browser history pushState/popstate + scroll restoration)
  const [navHistory, setNavHistory] = useState<NavHistoryState>(() =>
    createNavHistory({
      storyId: db.activeStoryId,
      route,
      openEntryId,
      openChapterNum,
      scrollY: 0,
    }),
  );
  const navHistoryRef = useRef<NavHistoryState>(navHistory);
  navHistoryRef.current = navHistory;
  const pendingPopFallbackRef = useRef<number | null>(null);
  const restoredMemoryOnceRef = useRef(false);
  const browserHistoryInitializedRef = useRef(false);

  const scheduleScrollRestore = useCallback((targetY: number) => {
    const safeY = Math.max(0, Math.round(targetY));
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: safeY, behavior: 'auto' });
      });
    });
  }, []);

  const syncBrowserHistoryState = useCallback((loc: NavLocation, mode: 'push' | 'replace') => {
    try {
      const payload = {
        chronicleNavKey: loc.key,
        storyId: loc.storyId,
        route: loc.route,
        openEntryId: loc.openEntryId ?? null,
        openChapterNum: loc.openChapterNum ?? 1,
      };
      if (mode === 'push') {
        window.history.pushState(payload, '');
      } else {
        window.history.replaceState(payload, '');
      }
    } catch {
      // Ignore restricted history API contexts
    }
  }, []);

  // Modals & Overlays
  const [searchOpen, setSearchOpen] = useState(false);
  const [peekEntryId, setPeekEntryId] = useState<string | null>(null);
  const [capturePortraitModal, setCapturePortraitModal] = useState<{
    entryId: string;
    chapter: UnitNumber;
  } | null>(null);
  const [storySwitcherOpen, setStorySwitcherOpen] = useState(false);
  const [storySwitcherInitialView, setStorySwitcherInitialView] = useState<'list' | 'bin'>('list');
  const [appearanceDrawerOpen, setAppearanceDrawerOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [backupNudgeState, setBackupNudgeState] = useState<BackupNudgeState>(() =>
    loadBackupNudgeState(),
  );
  const lastTrackedCommitSeqRef = useRef<number>(0);
  const lastTrackedSyncTsRef = useRef<number>(0);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('signed_out');
  const [cloudAutoSync, setCloudAutoSync] = usePersistentState<boolean>(
    'chronicle_cloud_autosync_v1',
    true,
  );
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<number | null>(null);
  const [cloudStoryCount, setCloudStoryCount] = useState<number>(0);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudQuotaExceeded, setCloudQuotaExceeded] = useState<boolean>(false);
  const [cloudConflictInfo, setCloudConflictInfo] = useState<CloudSyncConflictInfo | null>(null);
  const [driveConnected, setDriveConnected] = useState<boolean>(false);
  const [driveSyncing, setDriveSyncing] = useState<boolean>(false);
  const [driveAutoSync, setDriveAutoSync] = usePersistentState<boolean>(
    'chronicle_drive_media_autosync_v1',
    true,
  );
  const [driveProgress, setDriveProgress] = useState<DriveSyncProgress | null>(null);
  const [driveRemoteCount, setDriveRemoteCount] = useState<number>(0);
  const [driveRemoteBytes, setDriveRemoteBytes] = useState<number>(0);
  const [driveLastSyncedAt, setDriveLastSyncedAt] = useState<number | null>(null);
  const [driveOrphans, setDriveOrphans] = useState<DriveMediaFileMeta[]>([]);
  const [driveError, setDriveError] = useState<string | null>(null);
  const driveAutoSyncRef = useRef<boolean>(driveAutoSync);
  driveAutoSyncRef.current = driveAutoSync;
  const driveSyncInFlightRef = useRef<boolean>(false);
  const [ghConfig, setGhConfig] = useState<GitHubVaultConfig | null>(null);
  const [ghSyncState, setGhSyncState] = useState<CloudSyncState>('signed_out');
  const [ghLastSyncedAt, setGhLastSyncedAt] = useState<number | null>(null);
  const [ghStoryCount, setGhStoryCount] = useState<number>(0);
  const [ghMediaCount, setGhMediaCount] = useState<number>(0);
  const [ghMediaBytes, setGhMediaBytes] = useState<number>(0);
  const [ghProgress, setGhProgress] = useState<GitHubVaultProgress | null>(null);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghConflictInfo, setGhConflictInfo] = useState<CloudSyncConflictInfo | null>(null);
  const ghConfigRef = useRef<GitHubVaultConfig | null>(null);
  ghConfigRef.current = ghConfig;
  const ghTrackerRef = useRef<GitHubVaultTracker | null>(null);
  const ghOpInFlightRef = useRef<boolean>(false);
  const ghLastFocusCheckRef = useRef<number>(0);
  const cloudTrackerRef = useRef<CloudSyncTracker>(createEmptyLocalSyncTracker());
  const cloudDeviceIdRef = useRef<string>(getOrCreateLocalDeviceId());
  const lastPulledDbRef = useRef<ChronicleDatabase | null>(null);
  const cloudOpInFlightRef = useRef<boolean>(false);
  const localModifiedThisSessionRef = useRef<boolean>(false);
  const initialSeedStoryIdsRef = useRef<Set<string>>(
    new Set(dbHistoryState.present.stories.map((s) => s.id)),
  );
  const dbRef = useRef<ChronicleDatabase>(db);
  dbRef.current = db;
  const [captureModal, setCaptureModal] = useState<{
    open: boolean;
    entryId?: string | null;
    formula?: string;
    chapter?: UnitNumber;
    mode?: 'tap' | 'batch' | 'text';
    newKindId?: string | null;
    relationId?: string | null;
    batchEntryIds?: string[] | null;
    batchDrafts?: BatchEntryDraft[] | null;
    presetId?: string | null;
    editingStatement?: { statementId: string; formulaText: string; chapter: UnitNumber } | null;
  }>({ open: false });

  const {
    snapshots: safetySnapshots,
    captureSnapshot: captureSafetySnapshot,
    restoreSnapshot: loadSafetySnapshotById,
    removeSnapshot: removeSafetySnapshotById,
  } = useSafetySnapshots();

  // Snackbar / Toast & Storage Write Error Banner
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [storageErrorMsg, setStorageErrorMsg] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const showUndo = useCallback((label: string) => {
    setUndoBanner({ label });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoBanner(null), 10000);
  }, []);

  const canUndo = dbHistory.past.length > 0;
  const canRedo = dbHistory.future.length > 0;
  const lastUndoLabel = dbHistory.past[dbHistory.past.length - 1]?.label ?? null;
  const nextRedoLabel = dbHistory.future[0]?.label ?? null;

  const handleUndo = useCallback(() => {
    if (!lastUndoLabel) return;
    setDbHistoryState((state) => {
      const stepped = stepBackHistory(state.history, state.present);
      if (!stepped) return state;
      return {
        present: stepped.nextState,
        history: stepped.nextHistory,
      };
    });
    setUndoBanner(null);
    showToast(`Undid: ${lastUndoLabel}`);
  }, [lastUndoLabel, showToast]);

  const handleRedo = useCallback(() => {
    if (!nextRedoLabel) return;
    setDbHistoryState((state) => {
      const stepped = stepForwardHistory(state.history, state.present);
      if (!stepped) return state;
      return {
        present: stepped.nextState,
        history: stepped.nextHistory,
      };
    });
    setUndoBanner(null);
    showToast(`Redid: ${nextRedoLabel}`);
  }, [nextRedoLabel, showToast]);

  // Request persistent browser storage & surface any IndexedDB / quota write failures immediately
  useEffect(() => {
    setStorageErrorListener((msg) => setStorageErrorMsg(msg));
    setMediaStorageErrorListener((msg) => setStorageErrorMsg(msg));
    void requestPersistentBrowserStorage();
    return () => {
      setStorageErrorListener(null);
      setMediaStorageErrorListener(null);
    };
  }, []);

  // Hydrate from IndexedDB on mount (only dynamically loads showcase seed scripts when needed)
  useEffect(() => {
    let active = true;
    let idleTimer: number | null = null;
    let idleCallbackId: number | null = null;

    const scheduleOrphanMediaPrune = (targetDb: ChronicleDatabase) => {
      const runPrune = () => {
        if (!active) return;
        void (async () => {
          try {
            const snapshotDbs = await loadAllSafetySnapshotDbs();
            if (!active) return;
            const activeKeys = collectActiveMediaBlobKeys(targetDb, snapshotDbs);
            await pruneUnusedMediaBlobs(activeKeys);
          } catch {
            // Best-effort idle cleanup
          }
        })();
      };
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleCallbackId = win.requestIdleCallback(runPrune, { timeout: 6000 });
      } else {
        idleTimer = window.setTimeout(runPrune, 2500);
      }
    };

    void (async () => {
      const stored = await loadDatabase();
      if (!active) return;

      if (stored) {
        let nextDb = stored;
        const needsMagus = !isSeedStorySuppressed(stored, MAGUS_SEED_ORIGIN);
        const needsLotmBook1 = !isSeedStorySuppressed(stored, LOTM_BOOK1_SEED_ORIGIN);
        const needsGoldenKamuy = !isSeedStorySuppressed(stored, GOLDEN_KAMUY_SEED_ORIGIN);

        if (needsMagus || needsLotmBook1 || needsGoldenKamuy) {
          const seedMod = await import('./data/seedAndFixtures');
          if (!active) return;
          if (needsMagus) nextDb = seedMod.seedMagusOfTheLibraryIntoDb(nextDb);
          if (needsLotmBook1) nextDb = seedMod.seedLotmBook1CompleteIntoDb(nextDb);
          if (needsGoldenKamuy) nextDb = seedMod.seedGoldenKamuyIntoDb(nextDb);
        }

        nextDb = applySeedStoryAppearances(nextDb);
        const compacted = compactDatabase(nextDb);
        nextDb = compacted.db;

        suppressNextSaveRef.current = nextDb === stored;
        setDbHistoryState({
          present: nextDb,
          history: createEmptyHistory(),
        });
        setHydrated(true);
        scheduleOrphanMediaPrune(nextDb);
      } else {
        const { createInitialDatabase } = await import('./data/seedAndFixtures');
        if (!active) return;
        const initialDb = createInitialDatabase();
        initialSeedStoryIdsRef.current = new Set(initialDb.stories.map((s) => s.id));
        suppressNextSaveRef.current = false;
        setDbHistoryState({
          present: initialDb,
          history: createEmptyHistory(),
        });
        setHydrated(true);
      }
    })();

    return () => {
      active = false;
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleCallbackId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleCallbackId);
      }
    };
  }, []);

  // Re-hydrate from IndexedDB when Android's other WebView (MainActivity <-> Overlay) saves updates
  useEffect(() => {
    const reloadFromStorage = () => {
      loadDatabase().then((stored) => {
        if (stored) {
          suppressNextSaveRef.current = true;
          setDb(stored);
        }
      });
    };
    const onOverlayStateChange = () => {
      setAndroidOverlayActive(getAndroidOverlayStatus().isRunning);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && getAndroidBridge()) {
        reloadFromStorage();
        onOverlayStateChange();
      }
    };
    window.addEventListener(ANDROID_DB_SYNC_EVENT, reloadFromStorage);
    window.addEventListener(ANDROID_OVERLAY_STATE_EVENT, onOverlayStateChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener(ANDROID_DB_SYNC_EVENT, reloadFromStorage);
      window.removeEventListener(ANDROID_OVERLAY_STATE_EVENT, onOverlayStateChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Persist to IndexedDB on change (350ms for edits, 1400ms for chapter-only scrubs; flushed immediately on pagehide/beforeunload)
  const chapterScrubSaveRef = useRef(false);
  useEffect(() => {
    if (!hydrated) return;
    if (suppressNextSaveRef.current) {
      suppressNextSaveRef.current = false;
      chapterScrubSaveRef.current = false;
      return;
    }
    if (db !== lastPulledDbRef.current) {
      localModifiedThisSessionRef.current = true;
    }
    const saveDelayMs = chapterScrubSaveRef.current ? 1400 : 350;
    chapterScrubSaveRef.current = false;
    pendingSaveDbRef.current = db;
    const handle = window.setTimeout(() => {
      const toSave = pendingSaveDbRef.current;
      pendingSaveDbRef.current = null;
      if (!toSave) return;
      saveDatabase(toSave).then(() => {
        notifyAndroidDbUpdated();
      });
    }, saveDelayMs);
    return () => window.clearTimeout(handle);
  }, [db, hydrated]);

  useEffect(() => {
    const flushPendingSave = () => {
      const toSave = pendingSaveDbRef.current;
      if (!toSave) return;
      pendingSaveDbRef.current = null;
      void saveDatabase(toSave).then(() => {
        notifyAndroidDbUpdated();
      });
    };
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
    };
  }, []);

  // --- Free Cross-Device Cloud Sync (Firebase Auth + Firestore, loaded asynchronously after boot) ---
  const applyPulledCloudResult = useCallback(
    (pulled: PullCloudResult, silent: boolean) => {
      void captureSafetySnapshot(dbRef.current, 'Before Cloud Sync pull');
      const merged = reassembleDatabaseFromCloud(
        dbRef.current,
        pulled.workspace,
        pulled.stories,
        pulled.chunksByStoryId,
      );
      pulled.tracker.workspaceHash = buildCloudWorkspacePayload(merged).workspaceHash;
      cloudTrackerRef.current = pulled.tracker;
      lastPulledDbRef.current = merged;
      setDbHistoryState({
        present: merged,
        history: createEmptyHistory(),
      });
      setCloudStoryCount(merged.stories.filter((s) => s.deletedAt === null).length);
      setCloudLastSyncedAt(Date.now());
      setCloudConflictInfo(null);
      setCloudError(null);
      setCloudQuotaExceeded(false);
      setCloudSyncState('synced');
      if (!silent) {
        showToast('Loaded latest stories from cloud');
      }
    },
    [captureSafetySnapshot, showToast],
  );

  const handleCloudPush = useCallback(
    async (options?: { forceAll?: boolean; silent?: boolean }) => {
      const { firebaseMod, syncMod } = await loadCloudRuntime();
      const user = cloudUser ?? firebaseMod.auth.currentUser;
      if (!user || cloudOpInFlightRef.current) return;
      cloudOpInFlightRef.current = true;
      setCloudSyncState('syncing');
      setCloudError(null);
      try {
        const res = await syncMod.pushCloudSnapshot(
          user.uid,
          cloudDeviceIdRef.current,
          dbRef.current,
          cloudTrackerRef.current,
          { forceAll: options?.forceAll },
        );
        const activeCount = dbRef.current.stories.filter((s) => s.deletedAt === null).length;
        setCloudStoryCount(activeCount);
        setCloudLastSyncedAt(Date.now());
        setCloudConflictInfo(null);
        setCloudQuotaExceeded(false);
        setCloudSyncState('synced');
        if (!options?.silent) {
          showToast(
            res.wroteAny
              ? `Synced ${res.writtenStories || activeCount} ${
                  (res.writtenStories || activeCount) === 1 ? 'story' : 'stories'
                } to cloud`
              : 'Cloud is already up to date',
          );
        }
      } catch (err) {
        const quota = isCloudQuotaExceededError(err);
        setCloudQuotaExceeded(quota);
        setCloudError(formatCloudErrorMessage(err));
        setCloudSyncState('error');
        if (quota) {
          setCloudAutoSync(false);
        }
      } finally {
        cloudOpInFlightRef.current = false;
      }
    },
    [cloudUser, setCloudAutoSync, showToast],
  );

  const handleCloudPull = useCallback(
    async (silent = false) => {
      const { firebaseMod, syncMod } = await loadCloudRuntime();
      const user = cloudUser ?? firebaseMod.auth.currentUser;
      if (!user || cloudOpInFlightRef.current) return;
      cloudOpInFlightRef.current = true;
      setCloudSyncState('syncing');
      setCloudError(null);
      try {
        const res = await syncMod.pullCloudSnapshot(user.uid);
        if (!res.hasCloudData) {
          cloudTrackerRef.current = res.tracker;
          setCloudStoryCount(0);
          setCloudSyncState('synced');
          if (!silent) showToast('No cloud backup found yet — tap Sync Now to upload.');
          return;
        }
        applyPulledCloudResult(res, silent);
      } catch (err) {
        const quota = isCloudQuotaExceededError(err);
        setCloudQuotaExceeded(quota);
        setCloudError(formatCloudErrorMessage(err));
        setCloudSyncState('error');
      } finally {
        cloudOpInFlightRef.current = false;
      }
    },
    [applyPulledCloudResult, cloudUser, showToast],
  );

  const handleCloudMerge = useCallback(async () => {
    const { firebaseMod, syncMod } = await loadCloudRuntime();
    const user = cloudUser ?? firebaseMod.auth.currentUser;
    if (!user || cloudOpInFlightRef.current) return;
    cloudOpInFlightRef.current = true;
    setCloudSyncState('syncing');
    setCloudError(null);
    try {
      const pulled = await syncMod.pullCloudSnapshot(user.uid);
      const combined = mergeLocalAndCloudDatabases(
        dbRef.current,
        pulled.workspace,
        pulled.stories,
        pulled.chunksByStoryId,
        initialSeedStoryIdsRef.current,
      );
      cloudTrackerRef.current = pulled.tracker;
      lastPulledDbRef.current = combined;
      setDbHistoryState({
        present: combined,
        history: createEmptyHistory(),
      });
      await syncMod.pushCloudSnapshot(
        user.uid,
        cloudDeviceIdRef.current,
        combined,
        cloudTrackerRef.current,
      );
      const activeCount = combined.stories.filter((s) => s.deletedAt === null).length;
      setCloudStoryCount(activeCount);
      setCloudLastSyncedAt(Date.now());
      setCloudConflictInfo(null);
      setCloudQuotaExceeded(false);
      setCloudSyncState('synced');
      showToast(`Merged cloud & local libraries (${activeCount} stories synced)`);
    } catch (err) {
      const quota = isCloudQuotaExceededError(err);
      setCloudQuotaExceeded(quota);
      setCloudError(formatCloudErrorMessage(err));
      setCloudSyncState('error');
      if (quota) setCloudAutoSync(false);
    } finally {
      cloudOpInFlightRef.current = false;
    }
  }, [cloudUser, setCloudAutoSync, showToast]);

  const runDriveMediaSync = useCallback(
    async (options?: { silent?: boolean }) => {
      if (driveSyncInFlightRef.current) return;
      const { firebaseMod, driveMod } = await loadCloudRuntime();
      const token = firebaseMod.getDriveAccessToken();
      if (!token) {
        setDriveConnected(false);
        return;
      }
      driveSyncInFlightRef.current = true;
      setDriveSyncing(true);
      setDriveError(null);
      setDriveProgress({ phase: 'listing', completed: 0, total: 1 });
      try {
        const summary = await driveMod.syncAllMediaWithDrive(dbRef.current, token, (p) => {
          setDriveProgress(p);
        });
        setDriveRemoteCount(summary.remoteCount);
        setDriveRemoteBytes(summary.remoteBytes);
        setDriveOrphans(summary.orphans);
        setDriveLastSyncedAt(Date.now());
        notifyAllMediaKeys();
        if (!options?.silent) {
          if (summary.uploaded > 0 || summary.downloaded > 0) {
            const parts: string[] = [];
            if (summary.uploaded > 0) parts.push(`${summary.uploaded} uploaded`);
            if (summary.downloaded > 0) parts.push(`${summary.downloaded} downloaded`);
            showToast(`Google Drive images synced (${parts.join(', ')})`);
          } else {
            showToast('Google Drive images are up to date');
          }
        }
      } catch (err) {
        setDriveError(formatDriveErrorMessage(err));
        if (!firebaseMod.getDriveAccessToken()) {
          setDriveConnected(false);
        }
      } finally {
        driveSyncInFlightRef.current = false;
        setDriveSyncing(false);
        setDriveProgress(null);
      }
    },
    [showToast],
  );

  const handleConnectGoogleDrive = useCallback(async () => {
    setDriveError(null);
    try {
      const { firebaseMod } = await loadCloudRuntime();
      await firebaseMod.connectGoogleDrive();
      setDriveConnected(true);
      notifyAllMediaKeys();
      await runDriveMediaSync({ silent: false });
    } catch (err) {
      setDriveError(formatDriveErrorMessage(err));
    }
  }, [runDriveMediaSync]);

  const handleConfirmDeleteDriveOrphans = useCallback(async () => {
    if (driveSyncInFlightRef.current || driveOrphans.length === 0) return;
    const { firebaseMod, driveMod } = await loadCloudRuntime();
    const token = firebaseMod.getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      setDriveError('Google Drive session expired — reconnect to clean up unused files.');
      return;
    }
    driveSyncInFlightRef.current = true;
    setDriveSyncing(true);
    setDriveError(null);
    try {
      const res = await driveMod.deleteDriveMediaFiles(token, driveOrphans, (p) => {
        setDriveProgress(p);
      });
      const remaining = driveMod.getCachedDriveIndexSnapshot();
      setDriveRemoteCount(remaining.length);
      setDriveRemoteBytes(remaining.reduce((sum, f) => sum + (f.size || 0), 0));
      setDriveOrphans([]);
      showToast(
        `Removed ${res.deletedCount} unused ${res.deletedCount === 1 ? 'file' : 'files'} from Google Drive`,
      );
    } catch (err) {
      setDriveError(formatDriveErrorMessage(err));
      if (!firebaseMod.getDriveAccessToken()) {
        setDriveConnected(false);
      }
    } finally {
      driveSyncInFlightRef.current = false;
      setDriveSyncing(false);
      setDriveProgress(null);
    }
  }, [driveOrphans, showToast]);

  const handleCloudSignIn = useCallback(async () => {
    setCloudError(null);
    setCloudQuotaExceeded(false);
    setDriveError(null);
    try {
      const { firebaseMod } = await loadCloudRuntime();
      const { accessToken } = await firebaseMod.signInWithGoogle();
      if (accessToken) {
        setDriveConnected(true);
        notifyAllMediaKeys();
      }
    } catch (err) {
      setCloudError(formatCloudErrorMessage(err));
    }
  }, []);

  const handleCloudSignOut = useCallback(async () => {
    try {
      const { firebaseMod, driveMod } = await loadCloudRuntime();
      driveMod.resetDriveMediaCache();
      await firebaseMod.signOutFromCloud();
      cloudTrackerRef.current = createEmptyLocalSyncTracker();
      setCloudSyncState('signed_out');
      setCloudConflictInfo(null);
      setCloudError(null);
      setCloudQuotaExceeded(false);
      setCloudStoryCount(0);
      setCloudLastSyncedAt(null);
      setDriveConnected(false);
      setDriveSyncing(false);
      setDriveProgress(null);
      setDriveRemoteCount(0);
      setDriveRemoteBytes(0);
      setDriveLastSyncedAt(null);
      setDriveOrphans([]);
      setDriveError(null);
      showToast('Signed out of Cloud Sync (local stories kept)');
    } catch (err) {
      setCloudError(formatCloudErrorMessage(err));
    }
  }, [showToast]);

  // --- Private GitHub Vault Sync (Free APK <-> PC Story + Image Sync) ---
  const applyPulledGitHubResult = useCallback(
    (res: GitHubVaultPullResult, silent = false) => {
      void captureSafetySnapshot(dbRef.current, 'Before GitHub Vault pull');
      const merged = reassembleDatabaseFromGitHubVault(
        dbRef.current,
        res.workspace,
        res.storyFiles,
      );
      ghTrackerRef.current = res.tracker;
      lastPulledDbRef.current = merged;
      setDbHistoryState({
        present: merged,
        history: createEmptyHistory(),
      });
      const activeCount = merged.stories.filter((s) => s.deletedAt === null).length;
      const mediaEntries = Object.values(res.tracker.mediaKeys);
      setGhStoryCount(activeCount);
      setGhMediaCount(mediaEntries.length);
      setGhMediaBytes(mediaEntries.reduce((sum, m) => sum + (m.size || 0), 0));
      setGhLastSyncedAt(Date.now());
      setGhConflictInfo(null);
      setGhError(null);
      setGhSyncState('synced');
      notifyAllMediaKeys();
      if (!silent) {
        showToast(
          res.downloadedImages > 0
            ? `Pulled latest vault (${activeCount} ${activeCount === 1 ? 'story' : 'stories'}, ${res.downloadedImages} ${res.downloadedImages === 1 ? 'image' : 'images'})`
            : `Pulled latest vault (${activeCount} ${activeCount === 1 ? 'story' : 'stories'})`,
        );
      }
    },
    [captureSafetySnapshot, showToast],
  );

  const handleGitHubPush = useCallback(
    async (options?: { forceAll?: boolean; silent?: boolean }) => {
      const cfg = ghConfigRef.current;
      if (!cfg || ghOpInFlightRef.current) return;
      const ghMod = await loadGitHubRuntime();
      ghOpInFlightRef.current = true;
      setGhSyncState('syncing');
      setGhError(null);
      try {
        if (!ghTrackerRef.current) {
          ghTrackerRef.current = ghMod.createEmptyGitHubTracker();
        }
        const res = await ghMod.pushGitHubVaultSnapshot(
          cfg,
          cloudDeviceIdRef.current,
          dbRef.current,
          ghTrackerRef.current,
          {
            forceAll: options?.forceAll,
            onProgress: (p) => setGhProgress(p),
          },
        );
        const activeCount = dbRef.current.stories.filter((s) => s.deletedAt === null).length;
        setGhStoryCount(activeCount);
        setGhMediaCount(res.totalMediaCount);
        setGhMediaBytes(res.totalMediaBytes);
        setGhLastSyncedAt(Date.now());
        setGhConflictInfo(null);
        setGhSyncState('synced');
        if (res.downloadedImages > 0) {
          notifyAllMediaKeys();
        }
        if (!options?.silent) {
          const parts: string[] = [];
          if (res.wroteStories > 0) {
            parts.push(`${res.wroteStories} ${res.wroteStories === 1 ? 'story' : 'stories'}`);
          }
          if (res.deletedStories > 0) {
            parts.push(`${res.deletedStories} removed`);
          }
          if (res.uploadedImages > 0) {
            parts.push(`${res.uploadedImages} ${res.uploadedImages === 1 ? 'image' : 'images'} up`);
          }
          if (res.downloadedImages > 0) {
            parts.push(`${res.downloadedImages} ${res.downloadedImages === 1 ? 'image' : 'images'} down`);
          }
          showToast(
            parts.length > 0
              ? `GitHub Vault synced (${parts.join(', ')})`
              : 'GitHub Vault is already up to date',
          );
        }
      } catch (err) {
        setGhError(formatGitHubVaultError(err));
        setGhSyncState('error');
      } finally {
        ghOpInFlightRef.current = false;
        setGhProgress(null);
      }
    },
    [showToast],
  );

  const handleGitHubPull = useCallback(
    async (silent = false) => {
      const cfg = ghConfigRef.current;
      if (!cfg || ghOpInFlightRef.current) return;
      const ghMod = await loadGitHubRuntime();
      ghOpInFlightRef.current = true;
      setGhSyncState('syncing');
      setGhError(null);
      try {
        const res = await ghMod.pullGitHubVaultSnapshot(cfg, (p) => setGhProgress(p));
        if (!res.hasVaultData) {
          ghTrackerRef.current = res.tracker;
          setGhStoryCount(0);
          setGhMediaCount(0);
          setGhMediaBytes(0);
          setGhSyncState('synced');
          if (!silent) showToast('Vault repo is empty — tap Sync Now to upload your library.');
          return;
        }
        applyPulledGitHubResult(res, silent);
      } catch (err) {
        setGhError(formatGitHubVaultError(err));
        setGhSyncState('error');
      } finally {
        ghOpInFlightRef.current = false;
        setGhProgress(null);
      }
    },
    [applyPulledGitHubResult, showToast],
  );

  const handleGitHubMerge = useCallback(async () => {
    const cfg = ghConfigRef.current;
    if (!cfg || ghOpInFlightRef.current) return;
    void captureSafetySnapshot(dbRef.current, 'Before GitHub Vault merge');
    const ghMod = await loadGitHubRuntime();
    ghOpInFlightRef.current = true;
    setGhSyncState('syncing');
    setGhError(null);
    try {
      const pulled = await ghMod.pullGitHubVaultSnapshot(cfg, (p) => setGhProgress(p));
      const combined = mergeLocalAndGitHubVault(
        dbRef.current,
        pulled.workspace,
        pulled.storyFiles,
        initialSeedStoryIdsRef.current,
      );
      ghTrackerRef.current = pulled.tracker;
      lastPulledDbRef.current = combined;
      setDbHistoryState({
        present: combined,
        history: createEmptyHistory(),
      });
      const pushRes = await ghMod.pushGitHubVaultSnapshot(
        cfg,
        cloudDeviceIdRef.current,
        combined,
        ghTrackerRef.current,
        { onProgress: (p) => setGhProgress(p) },
      );
      const activeCount = combined.stories.filter((s) => s.deletedAt === null).length;
      setGhStoryCount(activeCount);
      setGhMediaCount(pushRes.totalMediaCount);
      setGhMediaBytes(pushRes.totalMediaBytes);
      setGhLastSyncedAt(Date.now());
      setGhConflictInfo(null);
      setGhSyncState('synced');
      notifyAllMediaKeys();
      showToast(`Merged vault & local libraries (${activeCount} stories synced)`);
    } catch (err) {
      setGhError(formatGitHubVaultError(err));
      setGhSyncState('error');
    } finally {
      ghOpInFlightRef.current = false;
      setGhProgress(null);
    }
  }, [showToast]);

  const handleGitHubConnect = useCallback(
    async (input: GitHubVaultConnectInput): Promise<boolean> => {
      if (ghOpInFlightRef.current) return false;
      const parsed = parseGitHubRepoInput(input.repoInput);
      if (!parsed) {
        setGhError('Enter your repository as owner/repo (e.g. alex/chronicle-vault).');
        return false;
      }
      const ghMod = await loadGitHubRuntime();
      ghOpInFlightRef.current = true;
      setGhSyncState('checking');
      setGhError(null);
      try {
        const draftConfig: GitHubVaultConfig = {
          owner: parsed.owner,
          repo: parsed.repo,
          branch: input.branch.trim() || 'main',
          token: input.token.trim(),
          autoSync: input.autoSync,
          syncImages: input.syncImages,
        };
        const testRes = await ghMod.testGitHubVaultConnection(draftConfig);
        const finalConfig: GitHubVaultConfig = {
          ...draftConfig,
          branch: testRes.resolvedBranch,
        };
        ghMod.saveGitHubVaultConfig(finalConfig);
        ghMod.setActiveGitHubVaultRuntime(finalConfig, testRes.manifest?.mediaKeys);
        ghConfigRef.current = finalConfig;
        setGhConfig(finalConfig);

        if (!testRes.manifest) {
          ghTrackerRef.current = ghMod.createEmptyGitHubTracker();
          const pushRes = await ghMod.pushGitHubVaultSnapshot(
            finalConfig,
            cloudDeviceIdRef.current,
            dbRef.current,
            ghTrackerRef.current,
            {
              forceAll: true,
              onProgress: (p) => setGhProgress(p),
            },
          );
          const activeCount = dbRef.current.stories.filter((s) => s.deletedAt === null).length;
          setGhStoryCount(activeCount);
          setGhMediaCount(pushRes.totalMediaCount);
          setGhMediaBytes(pushRes.totalMediaBytes);
          setGhLastSyncedAt(Date.now());
          setGhConflictInfo(null);
          setGhSyncState('synced');
          showToast('Connected & backed up your library to GitHub Vault');
          return true;
        }

        const pulled = await ghMod.pullGitHubVaultSnapshot(finalConfig, (p) => setGhProgress(p));
        const activeRemoteStories = pulled.storyFiles.filter((s) => !s.deleted);
        const remoteIds = new Set(pulled.storyFiles.map((s) => s.storyId));
        const remoteSeedOrigins = new Set<string>([
          ...(pulled.workspace?.settings?.dismissedSeedOrigins ?? []),
          ...(pulled.workspace?.settings?.purgedStoryTombstones ?? [])
            .map((t) => t.templateOrigin)
            .filter((v): v is string => Boolean(v)),
        ]);
        for (const sf of pulled.storyFiles) {
          const origin = resolveCanonicalSeedOrigin(sf.story);
          if (origin) remoteSeedOrigins.add(origin);
        }
        const localActiveStories = dbRef.current.stories.filter((s) => s.deletedAt === null);
        const hasCustomUnsyncedStory = localActiveStories.some((s) => {
          if (remoteIds.has(s.id) || initialSeedStoryIdsRef.current.has(s.id)) return false;
          const seedOrigin = resolveCanonicalSeedOrigin(s);
          if (seedOrigin && remoteSeedOrigins.has(seedOrigin)) return false;
          return true;
        });
        const shouldAskUser = localModifiedThisSessionRef.current || hasCustomUnsyncedStory;

        const mediaEntries = Object.values(pulled.tracker.mediaKeys);
        setGhStoryCount(activeRemoteStories.length);
        setGhMediaCount(mediaEntries.length);
        setGhMediaBytes(mediaEntries.reduce((sum, m) => sum + (m.size || 0), 0));

        if (shouldAskUser) {
          ghTrackerRef.current = pulled.tracker;
          setGhConflictInfo({
            cloudStoryCount: activeRemoteStories.length,
            cloudUpdatedAtMs: pulled.manifest?.updatedAt ?? Date.now(),
            localStoryCount: localActiveStories.length,
          });
          setGhSyncState('needs_choice');
        } else {
          applyPulledGitHubResult(pulled, false);
        }
        return true;
      } catch (err) {
        setGhError(formatGitHubVaultError(err));
        setGhSyncState(ghConfigRef.current ? 'error' : 'signed_out');
        return false;
      } finally {
        ghOpInFlightRef.current = false;
        setGhProgress(null);
      }
    },
    [applyPulledGitHubResult, showToast],
  );

  const handleGitHubDisconnect = useCallback(() => {
    void loadGitHubRuntime().then((ghMod) => {
      ghMod.clearGitHubVaultConfig();
      ghMod.setActiveGitHubVaultRuntime(null);
    });
    ghConfigRef.current = null;
    ghTrackerRef.current = null;
    setGhConfig(null);
    setGhSyncState('signed_out');
    setGhConflictInfo(null);
    setGhError(null);
    setGhProgress(null);
    setGhLastSyncedAt(null);
    setGhStoryCount(0);
    setGhMediaCount(0);
    setGhMediaBytes(0);
    showToast('Disconnected GitHub Vault (local stories kept)');
  }, [showToast]);

  const handleGitHubToggleAutoSync = useCallback((next: boolean) => {
    setGhConfig((prev) => {
      if (!prev) return prev;
      const updated: GitHubVaultConfig = { ...prev, autoSync: next };
      ghConfigRef.current = updated;
      void loadGitHubRuntime().then((ghMod) => {
        ghMod.saveGitHubVaultConfig(updated);
        ghMod.setActiveGitHubVaultRuntime(updated);
      });
      return updated;
    });
  }, []);

  const handleGitHubToggleSyncImages = useCallback((next: boolean) => {
    setGhConfig((prev) => {
      if (!prev) return prev;
      const updated: GitHubVaultConfig = { ...prev, syncImages: next };
      ghConfigRef.current = updated;
      void loadGitHubRuntime().then((ghMod) => {
        ghMod.saveGitHubVaultConfig(updated);
        ghMod.setActiveGitHubVaultRuntime(updated);
      });
      return updated;
    });
  }, []);

  // Unified Story Bin, Deduplication & Multi-Provider Sync Helpers
  // Keyed on stable story metadata so scrubbing viewChapter never re-scans all stories/entries
  const storyMetadataSignature = db.stories
    .map((s) => `${s.id}|${s.name}|${s.deletedAt ?? ''}|${s.templateOrigin ?? ''}`)
    .join('\n');
  const duplicateStoryCount = useMemo(
    () => findDuplicateStoryGroups(dbRef.current).reduce((sum, g) => sum + g.duplicates.length, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storyMetadataSignature, db.entries, db.kinds],
  );
  const binnedStoryCount = useMemo(
    () => dbRef.current.stories.filter((s) => s.deletedAt !== null).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storyMetadataSignature],
  );

  const handleDeleteStory = useCallback(
    (storyId: string) => {
      const target = dbRef.current.stories.find((s) => s.id === storyId);
      const retentionDays = dbRef.current.settings.binRetentionDays || 30;
      setDb((prev) => softDeleteStoryInDb(prev, storyId));
      showToast(`Moved "${target?.name ?? 'story'}" to ${retentionDays}-day Story Bin`);
    },
    [setDb, showToast],
  );

  const handleRestoreStory = useCallback(
    (storyId: string) => {
      const target = dbRef.current.stories.find((s) => s.id === storyId);
      setDb((prev) => restoreStoryFromBinInDb(prev, storyId));
      showToast(`Restored "${target?.name ?? 'story'}" from Story Bin`);
    },
    [setDb, showToast],
  );

  const handlePurgeStory = useCallback(
    (storyId: string) => {
      const target = dbRef.current.stories.find((s) => s.id === storyId);
      setDb((prev) => permanentlyPurgeStoryFromDb(prev, storyId).db);
      showToast(`Permanently deleted "${target?.name ?? 'story'}" (syncing removal to cloud & GitHub)`);
    },
    [setDb, showToast],
  );

  const handlePurgeAllDeletedStories = useCallback(() => {
    const deletedIds = dbRef.current.stories
      .filter((s) => s.deletedAt !== null)
      .map((s) => s.id);
    if (deletedIds.length === 0) return;
    setDb((prev) => {
      let next = prev;
      for (const id of deletedIds) {
        next = permanentlyPurgeStoryFromDb(next, id).db;
      }
      return next;
    });
    showToast(
      `Permanently deleted ${deletedIds.length} ${
        deletedIds.length === 1 ? 'story' : 'stories'
      } from bin (syncing removal to cloud & GitHub)`,
    );
  }, [setDb, showToast]);

  const handleDeduplicateStories = useCallback(
    async (alsoSync = false) => {
      const deduped = deduplicateDatabaseStories(dbRef.current, {
        recordTombstones: true,
      });
      if (deduped.removedCount === 0) {
        showToast('No duplicate stories found');
        return;
      }
      dbRef.current = deduped.db;
      setDbHistoryState({
        present: deduped.db,
        history: createEmptyHistory(),
      });
      showToast(
        `Cleaned up ${deduped.removedCount} duplicate ${
          deduped.removedCount === 1 ? 'story' : 'stories'
        }${alsoSync ? ' — syncing cleanup…' : ''}`,
      );
      if (alsoSync) {
        if (ghConfigRef.current) {
          await handleGitHubPush({ forceAll: true, silent: true });
          showToast(
            `Removed ${deduped.removedCount} duplicate ${
              deduped.removedCount === 1 ? 'story' : 'stories'
            } locally and in GitHub`,
          );
        }
      }
    },
    [handleGitHubPush, showToast],
  );

  const handleSyncAllConnected = useCallback(async () => {
    const deduped = deduplicateDatabaseStories(dbRef.current, {
      recordTombstones: true,
    });
    if (deduped.removedCount > 0) {
      dbRef.current = deduped.db;
      setDbHistoryState({
        present: deduped.db,
        history: createEmptyHistory(),
      });
    }
    const syncedParts: string[] = [];
    const tasks: Promise<void>[] = [];
    if (ghConfigRef.current) {
      syncedParts.push('stories on GitHub');
      tasks.push(handleGitHubPush({ forceAll: ghSyncState === 'needs_choice', silent: true }));
    }
    if (driveConnected) {
      syncedParts.push('images on Drive');
      tasks.push(runDriveMediaSync({ silent: true }));
    }
    if (tasks.length === 0) return;
    await Promise.all(tasks);
    showToast(
      deduped.removedCount > 0
        ? `Cleaned ${deduped.removedCount} duplicate${deduped.removedCount === 1 ? '' : 's'} & synced ${syncedParts.join(' + ')}`
        : `Synced ${syncedParts.join(' + ')}`,
    );
  }, [driveConnected, ghSyncState, handleGitHubPush, runDriveMediaSync, showToast]);

  const handlePullAllConnected = useCallback(async () => {
    const pulledParts: string[] = [];
    const tasks: Promise<void>[] = [];
    if (ghConfigRef.current) {
      pulledParts.push('stories from GitHub');
      tasks.push(handleGitHubPull(true));
    }
    if (driveConnected) {
      pulledParts.push('images from Drive');
      tasks.push(runDriveMediaSync({ silent: true }));
    }
    if (tasks.length === 0) return;
    await Promise.all(tasks);
    showToast(`Pulled latest ${pulledParts.join(' + ')}`);
  }, [driveConnected, handleGitHubPull, runDriveMediaSync, showToast]);

  // Listen to Firebase Auth state & restore GitHub Vault on startup (loaded lazily after hydration)
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    let unsub: (() => void) | null = null;

    let unsubDriveToken: (() => void) | null = null;
    void loadCloudRuntime().then(({ authMod, firebaseMod, syncMod, driveMod, ghMod }) => {
      if (!active) return;

      // Hook Google Drive + GitHub Vault lazy image fetch & background upload mirror into mediaStore
      registerRemoteMediaResolver(async (key) => {
        const fromDrive = await driveMod.fetchSingleBlobFromDrive(key);
        if (fromDrive) return fromDrive;
        return ghMod.fetchSingleBlobFromGitHubVault(key);
      });
      registerMediaSavedListener((key, blob, meta) => {
        if (driveAutoSyncRef.current) {
          const token = firebaseMod.getDriveAccessToken();
          if (token) {
            void driveMod
              .uploadBlobToDrive(token, key, blob, meta.mimeType)
              .then((uploaded) => {
                if (!active || !uploaded) return;
                const snapshot = driveMod.getCachedDriveIndexSnapshot();
                setDriveRemoteCount(snapshot.length);
                setDriveRemoteBytes(snapshot.reduce((sum, f) => sum + (f.size || 0), 0));
                setDriveLastSyncedAt(Date.now());
              })
              .catch((err) => {
                if (!active) return;
                setDriveError(formatDriveErrorMessage(err));
                if (!firebaseMod.getDriveAccessToken()) {
                  setDriveConnected(false);
                }
              });
          }
        }
        const activeGh = ghConfigRef.current;
        if (activeGh && activeGh.autoSync && activeGh.syncImages) {
          void ghMod
            .uploadSingleBlobToGitHubVault(
              key,
              blob,
              meta.mimeType,
              ghTrackerRef.current ?? undefined,
            )
            .then((uploadedMeta) => {
              if (!active || !uploadedMeta || !ghTrackerRef.current) return;
              const entries = Object.values(ghTrackerRef.current.mediaKeys);
              setGhMediaCount(entries.length);
              setGhMediaBytes(entries.reduce((sum, m) => sum + (m.size || 0), 0));
            })
            .catch(() => {
              // Full debounced vault push will retry image upload cleanly
            });
        }
      });

      // Restore saved Private GitHub Vault config on this device (APK + PC)
      const savedGh = ghMod.loadGitHubVaultConfig();
      if (savedGh) {
        ghConfigRef.current = savedGh;
        setGhConfig(savedGh);
        ghMod.setActiveGitHubVaultRuntime(savedGh);
        ghOpInFlightRef.current = true;
        setGhSyncState('checking');
        setGhError(null);
        void ghMod
          .pullGitHubVaultSnapshot(savedGh, (p) => {
            if (active) setGhProgress(p);
          })
          .then(async (res) => {
            if (!active) return;
            if (!res.hasVaultData) {
              ghTrackerRef.current = res.tracker;
              const pushRes = await ghMod.pushGitHubVaultSnapshot(
                savedGh,
                cloudDeviceIdRef.current,
                dbRef.current,
                ghTrackerRef.current,
                { forceAll: true },
              );
              if (!active) return;
              setGhStoryCount(dbRef.current.stories.filter((s) => s.deletedAt === null).length);
              setGhMediaCount(pushRes.totalMediaCount);
              setGhMediaBytes(pushRes.totalMediaBytes);
              setGhLastSyncedAt(Date.now());
              setGhSyncState('synced');
              return;
            }
            const activeRemoteStories = res.storyFiles.filter((s) => !s.deleted);
            const remoteIds = new Set(res.storyFiles.map((s) => s.storyId));
            const remoteSeedOrigins = new Set<string>([
              ...(res.workspace?.settings?.dismissedSeedOrigins ?? []),
              ...(res.workspace?.settings?.purgedStoryTombstones ?? [])
                .map((t) => t.templateOrigin)
                .filter((v): v is string => Boolean(v)),
            ]);
            for (const sf of res.storyFiles) {
              const origin = resolveCanonicalSeedOrigin(sf.story);
              if (origin) remoteSeedOrigins.add(origin);
            }
            const localActiveStories = dbRef.current.stories.filter((s) => s.deletedAt === null);
            const hasCustomUnsyncedStory = localActiveStories.some((s) => {
              if (remoteIds.has(s.id) || initialSeedStoryIdsRef.current.has(s.id)) return false;
              const seedOrigin = resolveCanonicalSeedOrigin(s);
              if (seedOrigin && remoteSeedOrigins.has(seedOrigin)) return false;
              return true;
            });
            const shouldAskUser = localModifiedThisSessionRef.current || hasCustomUnsyncedStory;
            const mediaEntries = Object.values(res.tracker.mediaKeys);
            setGhStoryCount(activeRemoteStories.length);
            setGhMediaCount(mediaEntries.length);
            setGhMediaBytes(mediaEntries.reduce((sum, m) => sum + (m.size || 0), 0));
            if (shouldAskUser) {
              ghTrackerRef.current = res.tracker;
              setGhConflictInfo({
                cloudStoryCount: activeRemoteStories.length,
                cloudUpdatedAtMs: res.manifest?.updatedAt ?? Date.now(),
                localStoryCount: localActiveStories.length,
              });
              setGhSyncState('needs_choice');
            } else {
              applyPulledGitHubResult(res, true);
            }
          })
          .catch((err) => {
            if (!active) return;
            setGhError(formatGitHubVaultError(err));
            setGhSyncState('error');
          })
          .finally(() => {
            ghOpInFlightRef.current = false;
            if (active) setGhProgress(null);
          });
      }

      setDriveConnected(Boolean(firebaseMod.getDriveAccessToken()));
      unsubDriveToken = firebaseMod.subscribeDriveAccessToken((token) => {
        if (!active) return;
        setDriveConnected(Boolean(token));
        if (!token) {
          driveMod.resetDriveMediaCache();
        }
      });

      unsub = authMod.onAuthStateChanged(firebaseMod.auth, (user) => {
        if (!active) return;
        setCloudUser(user);
        setCloudAuthReady(true);

        // Google Auth strictly powers private Google Drive image sync;
        // stories sync exclusively via GitHub Vault so two clouds never collide.
        if (!user) {
          driveMod.resetDriveMediaCache();
          setDriveConnected(false);
          setDriveOrphans([]);
          setDriveRemoteCount(0);
          setDriveRemoteBytes(0);
          setCloudSyncState('signed_out');
          return;
        }

        if (firebaseMod.getDriveAccessToken() && driveAutoSyncRef.current) {
          void runDriveMediaSync({ silent: true });
        }
      });
    });

    return () => {
      active = false;
      unsub?.();
      unsubDriveToken?.();
      registerRemoteMediaResolver(null);
      registerMediaSavedListener(null);
    };
  }, [applyPulledGitHubResult, hydrated, runDriveMediaSync]);

  // Debounced auto-push (3s) to Private GitHub Vault whenever local DB changes
  useEffect(() => {
    if (!hydrated || !ghConfig || !ghConfig.autoSync) return;
    if (
      ghSyncState === 'needs_choice' ||
      ghSyncState === 'checking' ||
      ghSyncState === 'signed_out'
    ) {
      return;
    }
    if (db === lastPulledDbRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      void handleGitHubPush({ silent: true });
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [db, hydrated, ghConfig, ghSyncState, handleGitHubPush]);

  // Fast APK <-> PC auto-pull: check lightweight manifest.json when returning to app/tab
  useEffect(() => {
    if (!hydrated || !ghConfig || !ghConfig.autoSync) return;
    if (ghSyncState === 'needs_choice' || ghSyncState === 'checking') return;

    const checkForRemoteUpdates = () => {
      if (document.visibilityState === 'hidden') return;
      if (ghOpInFlightRef.current) return;
      const now = Date.now();
      if (now - ghLastFocusCheckRef.current < 15000) return;
      ghLastFocusCheckRef.current = now;

      void loadGitHubRuntime().then(async (ghMod) => {
        const cfg = ghConfigRef.current;
        if (!cfg || ghOpInFlightRef.current) return;
        try {
          const wrap = await ghMod.fetchGitHubVaultManifest(cfg);
          if (!wrap) return;
          const localRev = ghTrackerRef.current?.revision ?? 0;
          if (
            wrap.manifest.revision > localRev &&
            wrap.manifest.deviceId !== cloudDeviceIdRef.current
          ) {
            await handleGitHubPull(true);
            showToast('Synced latest updates from GitHub Vault');
          }
        } catch {
          // Ignore transient offline focus checks
        }
      });
    };

    window.addEventListener('focus', checkForRemoteUpdates);
    document.addEventListener('visibilitychange', checkForRemoteUpdates);
    return () => {
      window.removeEventListener('focus', checkForRemoteUpdates);
      document.removeEventListener('visibilitychange', checkForRemoteUpdates);
    };
  }, [hydrated, ghConfig, ghSyncState, handleGitHubPull, showToast]);

  // Sync floating arrow appearance settings to native Android Overlay Service when inside APK
  useEffect(() => {
    if (!hydrated) return;
    syncOverlayConfigToAndroid({
      enabled: db.settings.floatingArrowEnabled,
      side: db.settings.floatingArrowSide,
      yPercent: db.settings.floatingArrowYPercent,
      opacity: db.settings.floatingArrowOpacity,
      compact: db.settings.floatingArrowCompact,
      shape: db.settings.floatingArrowShape,
      size: db.settings.floatingArrowSize,
      color: db.settings.floatingArrowColor,
    });
  }, [
    hydrated,
    db.settings.floatingArrowEnabled,
    db.settings.floatingArrowSide,
    db.settings.floatingArrowYPercent,
    db.settings.floatingArrowOpacity,
    db.settings.floatingArrowCompact,
    db.settings.floatingArrowShape,
    db.settings.floatingArrowSize,
    db.settings.floatingArrowColor,
  ]);

  // Apply theme class, custom/per-story accent color (with Dark/AMOLED contrast lift), and typography/density/corner tokens to <html>
  const currentStoryForAccent =
    db.stories.find((s) => s.id === db.activeStoryId && s.deletedAt === null) ??
    db.stories.find((s) => s.deletedAt === null);
  const effectiveStoryAccent =
    currentStoryForAccent?.appearance?.useStoryAccent &&
    currentStoryForAccent?.appearance?.accentColor
      ? currentStoryForAccent.appearance.accentColor
      : undefined;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'amoled', 'theme-sepia');
    if (db.settings.theme === 'sepia') {
      root.classList.add('theme-sepia');
    } else if (db.settings.theme === 'dark') {
      root.classList.add('dark');
    } else if (db.settings.theme === 'amoled') {
      root.classList.add('dark', 'amoled');
    }

    const rawAccent = (effectiveStoryAccent ?? db.settings.accentColor)?.trim();
    if (rawAccent && /^#[0-9a-fA-F]{6}$/.test(rawAccent)) {
      const isDark = db.settings.theme === 'dark' || db.settings.theme === 'amoled';
      const customAccent = adaptColorForTheme(
        rawAccent,
        db.settings.theme,
        'balanced',
        db.settings.autoDarkContrast !== false,
      );
      const r = parseInt(customAccent.slice(1, 3), 16);
      const g = parseInt(customAccent.slice(3, 5), 16);
      const b = parseInt(customAccent.slice(5, 7), 16);
      const hoverR = isDark ? Math.min(255, r + 24) : Math.max(0, r - 20);
      const hoverG = isDark ? Math.min(255, g + 24) : Math.max(0, g - 20);
      const hoverB = isDark ? Math.min(255, b + 24) : Math.max(0, b - 20);
      root.style.setProperty('--accent', customAccent);
      root.style.setProperty('--accent-hover', `rgb(${hoverR}, ${hoverG}, ${hoverB})`);
      root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.18 : 0.11})`);
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-hover');
      root.style.removeProperty('--accent-soft');
    }

    const corners = db.settings.cornerStyle ?? 'balanced';
    if (corners === 'balanced') {
      root.removeAttribute('data-corners');
    } else {
      root.setAttribute('data-corners', corners);
    }

    const density = db.settings.density ?? 'comfortable';
    if (density === 'comfortable') {
      root.removeAttribute('data-density');
    } else {
      root.setAttribute('data-density', density);
    }

    const fontStyle = db.settings.fontStyle ?? 'editorial';
    if (fontStyle === 'editorial') {
      root.removeAttribute('data-font');
    } else {
      root.setAttribute('data-font', fontStyle);
    }
  }, [
    db.settings.theme,
    db.settings.accentColor,
    db.settings.autoDarkContrast,
    db.settings.cornerStyle,
    db.settings.density,
    db.settings.fontStyle,
    effectiveStoryAccent,
  ]);

  // Listen to OS prefers-reduced-motion changes live
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystemReducedMotion(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Resolve and sync customizable Motion & Feel tokens & flags to <html>
  const effectiveMotion = useMemo(
    () => resolveEffectiveMotion(db.settings.motion, systemReducedMotion),
    [db.settings.motion, systemReducedMotion],
  );

  useEffect(() => {
    const root = document.documentElement;
    const vars = toMotionCssVariables(effectiveMotion);
    for (const [key, val] of Object.entries(vars)) {
      root.style.setProperty(key, val);
    }
    root.setAttribute('data-motion', effectiveMotion.effectiveLevel);
    root.setAttribute('data-motion-nav', effectiveMotion.allowNavigation ? 'on' : 'off');
    root.setAttribute('data-motion-micro', effectiveMotion.allowMicroInteractions ? 'on' : 'off');
    root.setAttribute('data-motion-ambient', effectiveMotion.allowAmbient ? 'on' : 'off');
    if (db.settings.motion?.respectSystemReducedMotion === false) {
      root.setAttribute('data-motion-ignore-system', 'true');
    } else {
      root.removeAttribute('data-motion-ignore-system');
    }
  }, [effectiveMotion, db.settings.motion?.respectSystemReducedMotion]);

  // Track real edits for the gentle, dismissible backup/sync reminder
  useEffect(() => {
    const seq = dbHistoryState.commitSeq ?? 0;
    if (seq > lastTrackedCommitSeqRef.current) {
      lastTrackedCommitSeqRef.current = seq;
      setBackupNudgeState(recordBackupNudgeEdit());
    } else if (seq === 0) {
      lastTrackedCommitSeqRef.current = 0;
    }
  }, [dbHistoryState.commitSeq]);

  // Reset backup reminder whenever Cloud Sync or GitHub Vault completes a sync
  useEffect(() => {
    const latestSync = Math.max(cloudLastSyncedAt ?? 0, ghLastSyncedAt ?? 0);
    if (latestSync > lastTrackedSyncTsRef.current) {
      lastTrackedSyncTsRef.current = latestSync;
      setBackupNudgeState(resetBackupNudgeAfterSave());
    }
  }, [cloudLastSyncedAt, ghLastSyncedAt]);

  const backupNudge = useMemo(() => {
    const latestSyncAt = Math.max(cloudLastSyncedAt ?? 0, ghLastSyncedAt ?? 0) || null;
    return evaluateBackupNudge({
      editsSinceBackup: backupNudgeState.editsSinceBackup,
      lastBackupAt: db.settings.lastBackupAt ?? null,
      lastSyncAt: latestSyncAt,
      dismissedUntil: backupNudgeState.dismissedUntil,
    });
  }, [
    backupNudgeState.editsSinceBackup,
    backupNudgeState.dismissedUntil,
    db.settings.lastBackupAt,
    cloudLastSyncedAt,
    ghLastSyncedAt,
  ]);

  // Active Story slices
  const activeStory = useMemo<Story>(() => {
    const found = db.stories.find((s) => s.id === db.activeStoryId && s.deletedAt === null);
    return found ?? db.stories.find((s) => s.deletedAt === null) ?? db.stories[0];
  }, [db.stories, db.activeStoryId]);

  const storyKinds = useMemo(
    () =>
      db.kinds
        .filter((k) => k.storyId === activeStory.id && !k.deletedAt)
        .sort((a, b) => a.sort - b.sort),
    [db.kinds, activeStory.id],
  );

  const storyRelations = useMemo(
    () => db.relationTypes.filter((r) => r.storyId === activeStory.id),
    [db.relationTypes, activeStory.id],
  );

  const storyEntries = useMemo(
    () => db.entries.filter((e) => e.storyId === activeStory.id),
    [db.entries, activeStory.id],
  );

  const storyNotes = useMemo(
    () => db.notes.filter((n) => n.storyId === activeStory.id),
    [db.notes, activeStory.id],
  );

  const storyMedia = useMemo(
    () => db.media.filter((m) => m.storyId === activeStory.id && m.deletedAt === null),
    [db.media, activeStory.id],
  );

  const storyMaps = useMemo(
    () =>
      (db.storyMaps ?? []).filter(
        (m) => m.storyId === activeStory.id && m.deletedAt === null,
      ),
    [db.storyMaps, activeStory.id],
  );

  const storyLayouts = useMemo(
    () => db.layouts.filter((l) => l.storyId === activeStory.id),
    [db.layouts, activeStory.id],
  );

  const otherStoryEntries = useMemo(() => {
    const storyNameById = new Map(
      dbRef.current.stories
        .filter((s) => s.deletedAt === null && s.id !== activeStory.id)
        .map((s) => [s.id, s.name]),
    );
    const kindsById = new Map(db.kinds.map((k) => [k.id, k]));
    const out: Array<{ entry: (typeof db.entries)[number]; kind: Kind; storyName: string }> = [];
    for (const e of db.entries) {
      if (e.deletedAt !== null || e.storyId === activeStory.id) continue;
      const storyName = storyNameById.get(e.storyId);
      const kind = kindsById.get(e.kindId);
      if (storyName && kind) out.push({ entry: e, kind, storyName });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyMetadataSignature, db.kinds, db.entries, activeStory.id]);

  // Compiled StoryIndex (fast memoized projection)
  const index = useMemo(
    () => buildStoryIndex(activeStory.id, db.logs, storyRelations),
    [activeStory.id, db.logs, storyRelations],
  );

  const storyProposals = useMemo(
    () => activeStory.proposals ?? [],
    [activeStory.proposals],
  );

  const pendingProposalsCount = useMemo(
    () => storyProposals.filter((p) => p.status === 'pending').length,
    [storyProposals],
  );

  const inboxCount = useMemo(
    () =>
      storyNotes.filter((n) => n.deletedAt === null && n.status === 'inbox').length +
      pendingProposalsCount,
    [storyNotes, pendingProposalsCount],
  );

  // Track local workspace route usage in a lightweight buffer and flush lazily
  // so tab clicks don't trigger a full IndexedDB write on every click.
  const lastTrackedRouteRef = useRef<string | null>(null);
  const pendingRouteVisitsRef = useRef<string[]>([]);
  const flushRouteVisits = useCallback(() => {
    const queued = pendingRouteVisitsRef.current;
    if (queued.length === 0) return;
    pendingRouteVisitsRef.current = [];
    setDb((prev) => {
      let nextMem = prev.appMemory;
      for (const r of queued) {
        nextMem = recordAppRouteVisit(nextMem, r);
      }
      return { ...prev, appMemory: nextMem };
    });
  }, [setDb]);

  useEffect(() => {
    if (!hydrated) return;
    if (lastTrackedRouteRef.current === route) return;
    lastTrackedRouteRef.current = route;
    const trackedRoutes = new Set([
      'library',
      'capture',
      'map',
      'atlas',
      'chart',
      'logs',
      'inbox',
      'console',
      'dump',
      'settings',
    ]);
    if (!trackedRoutes.has(route)) return;
    pendingRouteVisitsRef.current.push(route);
    const timer = window.setTimeout(flushRouteVisits, 8000);
    return () => window.clearTimeout(timer);
  }, [hydrated, route, flushRouteVisits]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushRouteVisits();
    };
    window.addEventListener('pagehide', flushRouteVisits);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flushRouteVisits);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flushRouteVisits]);

  // Story updater helper
  const updateActiveStory = useCallback(
    (patch: Partial<Story>) => {
      setDb((prev) => ({
        ...prev,
        stories: prev.stories.map((s) => (s.id === activeStory.id ? { ...s, ...patch } : s)),
      }));
    },
    [activeStory.id],
  );

  // Queue a mathematical proposal to Inbox (story formula or workspace upgrade)
  const handleQueueProposal = useCallback(
    (proposal: InboxProposal) => {
      setDb((prev) => ({
        ...prev,
        stories: prev.stories.map((s) => {
          if (s.id !== activeStory.id) return s;
          const prevList = s.proposals ?? [];
          if (
            proposal.ruleKey &&
            prevList.some((p) => p.status === 'pending' && p.ruleKey === proposal.ruleKey)
          ) {
            return s;
          }
          return {
            ...s,
            proposals: [proposal, ...prevList].slice(0, 120),
          };
        }),
      }));
      showToast('Sent proposal to Inbox');
    },
    [activeStory.id, setDb, showToast],
  );

  const applySingleProposalToDb = useCallback(
    (
      prev: ChronicleDatabase,
      proposal: InboxProposal,
      edited?: { formulas: string[]; chapter: UnitNumber },
    ): { db: ChronicleDatabase; outcome: 'accept' | 'modify'; applied: boolean } => {
      const targetStory = prev.stories.find((s) => s.id === activeStory.id);
      if (!targetStory) return { db: prev, outcome: 'accept', applied: false };

      let nextDb = prev;
      const isModified = Boolean(edited);
      let correctedRelId: string | undefined;
      let correctedFieldId: string | undefined;

      if (proposal.kind === 'formula') {
        const formulas = edited?.formulas ?? proposal.formulas ?? [];
        const chapter = edited?.chapter ?? proposal.chapter;
        if (formulas.length === 0) return { db: prev, outcome: 'accept', applied: false };

        const curKinds = prev.kinds.filter((k) => k.storyId === activeStory.id);
        const curRels = prev.relationTypes.filter((r) => r.storyId === activeStory.id);
        const curEntries = prev.entries.filter((e) => e.storyId === activeStory.id);
        const curIndex = buildStoryIndex(activeStory.id, prev.logs, curRels);

        const plan = compileFormulas(formulas.join('\n'), {
          story: targetStory,
          kinds: curKinds,
          relationTypes: curRels,
          entries: curEntries,
          index: curIndex,
          defaultChapter: chapter,
          allowSigilLess: false,
        });

        const validStmts = plan.statements.filter((s) => s.valid);
        if (validStmts.length === 0) {
          return { db: prev, outcome: isModified ? 'modify' : 'accept', applied: false };
        }

        // Inspect compiled ops so modified proposals teach the engine the corrected relation/field
        for (const stmt of validStmts) {
          for (const op of stmt.ops) {
            if (op.op === 'LINK' && op.payload.relationTypeId && !correctedRelId) {
              correctedRelId = op.payload.relationTypeId;
            }
            if (op.op === 'SET' && (op.payload.fieldId || op.payload.key) && !correctedFieldId) {
              correctedFieldId = op.payload.fieldId ?? op.payload.key;
            }
          }
        }

        const appliedRes = applyExecutionPlan(prev, activeStory.id, plan, 'text', {
          autoAcknowledgeRelations: true,
        });
        nextDb = appliedRes.db;
      } else if (proposal.kind === 'app_action' && proposal.appAction) {
        const act = proposal.appAction;
        if (act.type === 'add_relation_phrase') {
          nextDb = {
            ...nextDb,
            relationTypes: nextDb.relationTypes.map((r) => {
              if (r.id !== act.relationTypeId) return r;
              const exists = r.phrases.some(
                (p) => normalizeName(p) === normalizeName(act.phrase),
              );
              return exists ? r : { ...r, phrases: [...r.phrases, act.phrase] };
            }),
          };
        } else if (act.type === 'add_custom_shortcut') {
          nextDb = {
            ...nextDb,
            stories: nextDb.stories.map((s) =>
              s.id === activeStory.id
                ? {
                    ...s,
                    customShortcuts: [...(s.customShortcuts ?? []), act.shortcut],
                  }
                : s,
            ),
          };
        } else if (act.type === 'set_role_map') {
          nextDb = {
            ...nextDb,
            stories: nextDb.stories.map((s) =>
              s.id === activeStory.id
                ? {
                    ...s,
                    roleMap: { ...s.roleMap, [act.role]: act.relationTypeId },
                  }
                : s,
            ),
          };
        } else if (act.type === 'enable_relation_library_group') {
          nextDb = {
            ...nextDb,
            relationTypes: nextDb.relationTypes.map((r) =>
              r.id === act.relationTypeId ? { ...r, groupInLibrary: true } : r,
            ),
          };
        } else if (act.type === 'update_mobile_tabs') {
          nextDb = {
            ...nextDb,
            stories: nextDb.stories.map((s) =>
              s.id === activeStory.id
                ? {
                    ...s,
                    navConfig: {
                      ...(s.navConfig ?? {}),
                      mobileTabs: act.mobileTabs.slice(0, 4),
                    },
                  }
                : s,
            ),
          };
        }
      }

      const outcome: 'accept' | 'modify' = isModified ? 'modify' : 'accept';
      const now = Date.now();
      nextDb = {
        ...nextDb,
        appMemory: recordAppProposalOutcome(nextDb.appMemory, outcome, now),
        stories: nextDb.stories.map((s) => {
          if (s.id !== activeStory.id) return s;
          return {
            ...s,
            proposals: (s.proposals ?? []).map((p) =>
              p.id === proposal.id ? { ...p, status: 'accepted' as const, resolvedAt: now } : p,
            ),
            mathMemory: recordProposalFeedback(
              s.mathMemory,
              proposal.learningSignal,
              outcome,
              isModified
                ? { relationTypeId: correctedRelId, fieldId: correctedFieldId }
                : undefined,
              now,
            ),
          };
        }),
      };

      return { db: nextDb, outcome, applied: true };
    },
    [activeStory.id],
  );

  const handleAcceptProposal = useCallback(
    (proposal: InboxProposal, edited?: { formulas: string[]; chapter: UnitNumber }) => {
      let didApply = false;
      const actionLabel =
        proposal.kind === 'app_action'
          ? `Applied workspace upgrade: ${proposal.title}`
          : edited
            ? `Edited & applied: ${proposal.title}`
            : `Applied: ${proposal.title}`;

      commitDb((prev) => {
        const res = applySingleProposalToDb(prev, proposal, edited);
        didApply = res.applied;
        return res.applied ? res.db : prev;
      }, actionLabel);

      if (didApply) {
        showUndo(actionLabel);
      } else {
        showToast('Could not compile formula — try Modify or Open in Capture');
      }
    },
    [applySingleProposalToDb, commitDb, showToast, showUndo],
  );

  const handleRejectProposal = useCallback(
    (proposal: InboxProposal) => {
      const now = Date.now();
      commitDb(
        (prev) => ({
          ...prev,
          appMemory: recordAppProposalOutcome(prev.appMemory, 'reject', now),
          stories: prev.stories.map((s) => {
            if (s.id !== activeStory.id) return s;
            return {
              ...s,
              proposals: (s.proposals ?? []).map((p) =>
                p.id === proposal.id
                  ? { ...p, status: 'rejected' as const, resolvedAt: now }
                  : p,
              ),
              mathMemory: recordProposalFeedback(
                s.mathMemory,
                proposal.learningSignal,
                'reject',
                undefined,
                now,
              ),
            };
          }),
        }),
        `Dismissed proposal: ${proposal.title}`,
      );
      showUndo('Dismissed proposal & updated local learning');
    },
    [activeStory.id, commitDb, showUndo],
  );

  const handleAcceptHighConfidenceProposals = useCallback(() => {
    const threshold = ensureMathSettings(activeStory.mathSettings).autoAcceptThreshold;
    const targets = storyProposals.filter(
      (p) => p.status === 'pending' && p.confidence >= threshold,
    );
    if (targets.length === 0) return;
    let appliedCount = 0;
    commitDb((prev) => {
      let cur = prev;
      for (const prop of targets) {
        const res = applySingleProposalToDb(cur, prop);
        if (res.applied) {
          cur = res.db;
          appliedCount++;
        }
      }
      return cur;
    }, `Accepted ${targets.length} high-confidence proposals`);
    if (appliedCount > 0) {
      showUndo(`Applied ${appliedCount} high-confidence proposals`);
    }
  }, [activeStory.mathSettings, storyProposals, commitDb, applySingleProposalToDb, showUndo]);

  const handleClearPendingProposals = useCallback(() => {
    commitDb(
      (prev) => ({
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                proposals: (s.proposals ?? []).filter((p) => p.status !== 'pending'),
              }
            : s,
        ),
      }),
      'Cleared pending proposals',
    );
    showUndo('Cleared pending proposals');
  }, [activeStory.id, commitDb, showUndo]);

  const handleDismissAuditSuggestion = useCallback(
    (proposal: InboxProposal) => {
      const now = Date.now();
      setDb((prev) => ({
        ...prev,
        appMemory: recordAppProposalOutcome(prev.appMemory, 'reject', now),
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                mathMemory: recordProposalFeedback(
                  s.mathMemory,
                  proposal.learningSignal,
                  'reject',
                  undefined,
                  now,
                ),
              }
            : s,
        ),
      }));
      showToast('Dismissed suggestion (remembered locally)');
    },
    [activeStory.id, setDb, showToast],
  );

  const handleTeachPhrase = useCallback(
    (phrase: string, relationTypeId: string) => {
      setDb((prev) => ({
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                mathMemory: teachPhraseToRelation(s.mathMemory, phrase, relationTypeId),
              }
            : s,
        ),
      }));
    },
    [activeStory.id, setDb],
  );

  const handleForgetLearnedPhrase = useCallback(
    (token: string, relationTypeId: string) => {
      setDb((prev) => ({
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                mathMemory: forgetLearnedRelationToken(s.mathMemory, token, relationTypeId),
              }
            : s,
        ),
      }));
      showToast(`Forgot learned mapping for "${token}"`);
    },
    [activeStory.id, setDb, showToast],
  );

  const handleRestoreDismissedRule = useCallback(
    (ruleKey: string) => {
      setDb((prev) => ({
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                mathMemory: restoreDismissedRuleKey(s.mathMemory, ruleKey),
              }
            : s,
        ),
      }));
      showToast('Restored audit rule');
    },
    [activeStory.id, setDb, showToast],
  );

  const handleResetStoryLearning = useCallback(() => {
    commitDb(
      (prev) => ({
        ...prev,
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? { ...s, mathMemory: createEmptyMathMemory() }
            : s,
        ),
      }),
      'Reset story learning memory',
    );
    showUndo('Reset story learning memory');
  }, [activeStory.id, commitDb, showUndo]);

  const handleRecordConsoleInteraction = useCallback(
    (commandText: string, touchedEntryIds: string[]) => {
      setDb((prev) => ({
        ...prev,
        appMemory: recordAppConsoleQuery(prev.appMemory),
        stories: prev.stories.map((s) =>
          s.id === activeStory.id
            ? {
                ...s,
                mathMemory: recordConsoleInteraction(s.mathMemory, commandText, touchedEntryIds),
              }
            : s,
        ),
      }));
    },
    [activeStory.id, setDb],
  );

  // Time-travel View Chapter change (enforces Spoiler Lock ceiling when active)
  const handleChangeViewChapter = useCallback(
    (chapter: UnitNumber, liveFollow: boolean) => {
      const clamped = clampChapterForSpoilerLock(activeStory, chapter);
      const ws = getEffectiveWorkspaceSettings(activeStory);
      chapterScrubSaveRef.current = true;
      updateActiveStory({
        viewChapter: clamped,
        liveFollow: ws.spoilerLocked ? false : liveFollow,
      });
    },
    [activeStory, updateActiveStory],
  );

  // Per-story Workspace Settings (Spoiler Lock, Fog of War, Overview widgets, Cover Banners)
  const handleUpdateWorkspaceSettings = useCallback(
    (patch: Partial<StoryWorkspaceSettings>) => {
      const current = getEffectiveWorkspaceSettings(activeStory);
      const next: StoryWorkspaceSettings = {
        ...current,
        ...patch,
        overviewWidgets: {
          ...current.overviewWidgets,
          ...(patch.overviewWidgets ?? {}),
        },
      };
      const nextViewChapter = next.spoilerLocked
        ? Math.min(activeStory.viewChapter, next.spoilerMaxChapter ?? activeStory.viewChapter)
        : activeStory.viewChapter;
      updateActiveStory({
        workspaceSettings: next,
        viewChapter: nextViewChapter,
        liveFollow: next.spoilerLocked ? false : activeStory.liveFollow,
      });
    },
    [activeStory, updateActiveStory],
  );

  const handleToggleSpoilerLock = useCallback(
    (locked?: boolean, capChapter?: UnitNumber) => {
      const current = getEffectiveWorkspaceSettings(activeStory);
      const nextLocked = locked ?? !current.spoilerLocked;
      const cap = capChapter ?? activeStory.viewChapter;
      handleUpdateWorkspaceSettings({
        spoilerLocked: nextLocked,
        spoilerMaxChapter: nextLocked ? cap : null,
      });
      showToast(
        nextLocked
          ? `Spoiler Lock active at ${formatUnitLabel(activeStory.vocabulary.unitShort, cap)}`
          : 'Spoiler Lock unlocked',
      );
    },
    [activeStory, handleUpdateWorkspaceSettings, showToast],
  );

  const handleStepSpoilerLock = useCallback(
    (delta: number) => {
      const current = getEffectiveWorkspaceSettings(activeStory);
      if (!current.spoilerLocked) return;
      const { nextCap, nextViewChapter } = stepSpoilerLockChapter(activeStory, delta);
      updateActiveStory({
        workspaceSettings: {
          ...current,
          spoilerLocked: true,
          spoilerMaxChapter: nextCap,
        },
        viewChapter: nextViewChapter,
        liveFollow: false,
      });
    },
    [activeStory, updateActiveStory],
  );

  const handleCycleFogOfWar = useCallback(() => {
    const current = getEffectiveWorkspaceSettings(activeStory).fogOfWarMode;
    const order: FogOfWarMode[] = ['off', 'dim', 'hide'];
    const next = order[(order.indexOf(current) + 1) % order.length];
    handleUpdateWorkspaceSettings({ fogOfWarMode: next });
    showToast(`Fog of War: ${next}`);
  }, [activeStory, handleUpdateWorkspaceSettings, showToast]);

  const handleAdvanceReadingBookmark = useCallback(
    (delta: number) => {
      const ws = getEffectiveWorkspaceSettings(activeStory);
      const nextReading = Math.max(0, Number((activeStory.readingChapter + delta).toFixed(2)));
      const nextPatch: Partial<Story> = {
        readingChapter: nextReading,
        viewChapter: nextReading,
        liveFollow: !ws.spoilerLocked,
      };
      if (ws.spoilerLocked) {
        nextPatch.workspaceSettings = {
          ...ws,
          spoilerMaxChapter: nextReading,
        };
      }
      updateActiveStory(nextPatch);
      showToast(`Reading progress: ${formatUnitLabel(activeStory.vocabulary.unitShort, nextReading)}`);
    },
    [activeStory, updateActiveStory, showToast],
  );

  const saveCroppedStoryCover = useCallback(
    async (compressed: CompressedImageResult) => {
      try {
        const mediaId = createId('med');
        const blobKey = `blob_${mediaId}`;
        await saveMediaBlob(blobKey, compressed.blob, {
          mimeType: compressed.mimeType,
          width: compressed.width,
          height: compressed.height,
        });
        const now = Date.now();
        const mediaItem = {
          id: mediaId,
          storyId: activeStory.id,
          entryId: '',
          dataUrl: '',
          blobKey,
          mimeType: compressed.mimeType,
          width: compressed.width,
          height: compressed.height,
          byteSize: compressed.byteSize,
          caption: `${activeStory.name} cover banner`,
          chapter: 0,
          createdAt: now,
          deletedAt: null,
        };
        const currentWs = getEffectiveWorkspaceSettings(activeStory);
        commitDb(
          (prev) => ({
            ...prev,
            media: [...prev.media, mediaItem],
            stories: prev.stories.map((s) =>
              s.id === activeStory.id
                ? {
                    ...s,
                    workspaceSettings: { ...currentWs, storyCoverMediaId: mediaId },
                  }
                : s,
            ),
          }),
          'Updated story cover banner',
        );
        showToast('Updated story cover banner');
      } catch {
        showToast('Could not process cover image');
      }
    },
    [activeStory, commitDb, showToast],
  );

  const handleUploadStoryCover = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please select an image file');
        return;
      }
      const url = URL.createObjectURL(file);
      setPendingCoverCrop((prev) => {
        if (prev?.url) {
          try {
            URL.revokeObjectURL(prev.url);
          } catch {
            // ignore
          }
        }
        return {
          target: 'story',
          title: `Crop Story Cover · ${activeStory.name}`,
          url,
          originalBytes: file.size,
        };
      });
    },
    [activeStory.name, showToast],
  );

  const handleRemoveStoryCover = useCallback(() => {
    const currentWs = getEffectiveWorkspaceSettings(activeStory);
    if (!currentWs.storyCoverMediaId) return;
    handleUpdateWorkspaceSettings({ storyCoverMediaId: null });
    showToast('Removed story cover banner');
  }, [activeStory, handleUpdateWorkspaceSettings, showToast]);

  const saveCroppedEntryCover = useCallback(
    async (entryId: string, compressed: CompressedImageResult) => {
      try {
        const mediaId = createId('med');
        const blobKey = `blob_${mediaId}`;
        await saveMediaBlob(blobKey, compressed.blob, {
          mimeType: compressed.mimeType,
          width: compressed.width,
          height: compressed.height,
        });
        const now = Date.now();
        const mediaItem = {
          id: mediaId,
          storyId: activeStory.id,
          entryId,
          dataUrl: '',
          blobKey,
          mimeType: compressed.mimeType,
          width: compressed.width,
          height: compressed.height,
          byteSize: compressed.byteSize,
          caption: 'Cover banner',
          chapter: activeStory.viewChapter,
          createdAt: now,
          deletedAt: null,
        };
        commitDb(
          (prev) => ({
            ...prev,
            media: [...prev.media, mediaItem],
            entries: prev.entries.map((e) =>
              e.id === entryId ? { ...e, coverMediaId: mediaId } : e,
            ),
          }),
          'Updated entry cover banner',
        );
        showToast('Updated cover banner');
      } catch {
        showToast('Could not process cover image');
      }
    },
    [activeStory.id, activeStory.viewChapter, commitDb, showToast],
  );

  const handleUploadEntryCover = useCallback(
    (entryId: string, file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please select an image file');
        return;
      }
      const targetEntry = storyEntries.find((e) => e.id === entryId);
      const url = URL.createObjectURL(file);
      setPendingCoverCrop((prev) => {
        if (prev?.url) {
          try {
            URL.revokeObjectURL(prev.url);
          } catch {
            // ignore
          }
        }
        return {
          target: 'entry',
          entryId,
          title: `Crop Cover Banner · ${targetEntry?.name ?? 'Entry'}`,
          url,
          originalBytes: file.size,
        };
      });
    },
    [storyEntries, showToast],
  );

  const handleReplaceMediaImage = useCallback(
    async (mediaId: string, compressed: CompressedImageResult) => {
      const target = db.media.find((m) => m.id === mediaId);
      if (!target) return;
      const blobKey = target.blobKey || `blob_${mediaId}`;
      await saveMediaBlob(blobKey, compressed.blob, {
        mimeType: compressed.mimeType,
        width: compressed.width,
        height: compressed.height,
      });
      commitDb(
        (prev) => ({
          ...prev,
          media: prev.media.map((m) =>
            m.id === mediaId
              ? {
                  ...m,
                  blobKey,
                  dataUrl: '',
                  mimeType: compressed.mimeType,
                  width: compressed.width,
                  height: compressed.height,
                  byteSize: compressed.byteSize,
                }
              : m,
          ),
        }),
        'Cropped image',
      );
      showToast('Saved cropped image');
    },
    [db.media, commitDb, showToast],
  );

  const handleReplaceMapImage = useCallback(
    async (mapId: string, compressed: CompressedImageResult) => {
      const target = (db.storyMaps ?? []).find((m) => m.id === mapId);
      if (!target) return;
      const blobKey = target.imageBlobKey || `map_${mapId}`;
      await saveMediaBlob(blobKey, compressed.blob, {
        mimeType: compressed.mimeType,
        width: compressed.width,
        height: compressed.height,
      });
      commitDb(
        (prev) => ({
          ...prev,
          storyMaps: (prev.storyMaps ?? []).map((m) =>
            m.id === mapId
              ? {
                  ...m,
                  imageBlobKey: blobKey,
                  imageDataUrl: '',
                  imageWidth: compressed.width,
                  imageHeight: compressed.height,
                  imageByteSize: compressed.byteSize,
                  updatedAt: Date.now(),
                }
              : m,
          ),
        }),
        'Cropped map image',
      );
      showToast('Saved cropped map image');
    },
    [db.storyMaps, commitDb, showToast],
  );

  const handleRemoveEntryCover = useCallback(
    (entryId: string) => {
      commitDb(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === entryId ? { ...e, coverMediaId: null } : e,
          ),
        }),
        'Removed entry cover banner',
      );
      showToast('Removed cover banner');
    },
    [commitDb, showToast],
  );

  // Persist selected Library kind per story
  const handleSelectKindId = useCallback(
    (kindId: string | null) => {
      setSelectedKindId(kindId);
      saveStoryPageMemoryPatch(activeStory.id, { library: { selectedKindId: kindId } });
    },
    [activeStory.id],
  );

  // Restore saved route + scroll + library kind once IndexedDB finishes hydrating
  useEffect(() => {
    if (!hydrated || restoredMemoryOnceRef.current) return;
    restoredMemoryOnceRef.current = true;

    const mem = loadStoryPageMemory(activeStory.id);
    if (mem.library?.selectedKindId) {
      const validKind = storyKinds.some((k) => k.id === mem.library?.selectedKindId);
      if (validKind) setSelectedKindId(mem.library.selectedKindId);
    }

    if (!launchParams.initialRoute && !launchParams.initialEntryId && mem.lastRoute) {
      const saved = mem.lastRoute;
      let nextRoute: AppRoute = VALID_APP_ROUTES.includes(saved.route)
        ? saved.route === 'dump'
          ? 'console'
          : saved.route
        : 'overview';
      let nextEntryId: string | null = saved.openEntryId ?? null;
      const nextChapterNum: UnitNumber = saved.openChapterNum ?? 1;

      if (nextRoute === 'entry') {
        const exists =
          nextEntryId &&
          storyEntries.some((e) => e.id === nextEntryId && e.deletedAt === null);
        if (!exists) {
          nextRoute = 'library';
          nextEntryId = null;
        }
      }

      setRoute(nextRoute);
      setOpenEntryId(nextEntryId);
      setOpenChapterNum(nextChapterNum);

      const replaced = replaceCurrentNavLocation(navHistoryRef.current, {
        storyId: activeStory.id,
        route: nextRoute,
        openEntryId: nextEntryId,
        openChapterNum: nextChapterNum,
        scrollY: loadRouteScrollY(activeStory.id, nextRoute, nextEntryId, nextChapterNum),
      });
      navHistoryRef.current = replaced.state;
      setNavHistory(replaced.state);
      syncBrowserHistoryState(replaced.location, 'replace');
      browserHistoryInitializedRef.current = true;
      const savedScroll = loadRouteScrollY(activeStory.id, nextRoute, nextEntryId, nextChapterNum);
      if (savedScroll > 0) scheduleScrollRestore(savedScroll);
      return;
    }

    if (!browserHistoryInitializedRef.current) {
      const cur = getCurrentNavLocation(navHistoryRef.current);
      const synced = replaceCurrentNavLocation(navHistoryRef.current, {
        storyId: activeStory.id,
        route: cur.route,
        openEntryId: cur.openEntryId ?? openEntryId,
        openChapterNum: cur.openChapterNum ?? openChapterNum,
        scrollY: cur.scrollY ?? 0,
      });
      navHistoryRef.current = synced.state;
      setNavHistory(synced.state);
      syncBrowserHistoryState(synced.location, 'replace');
      browserHistoryInitializedRef.current = true;
    }
  }, [
    hydrated,
    activeStory.id,
    storyKinds,
    storyEntries,
    openEntryId,
    openChapterNum,
    syncBrowserHistoryState,
    scheduleScrollRestore,
  ]);

  const applyNavLocationState = useCallback(
    (loc: NavLocation, opts?: { restoreScroll?: boolean }) => {
      if (loc.storyId && loc.storyId !== activeStory.id) {
        const storyStillExists = db.stories.some(
          (s) => s.id === loc.storyId && s.deletedAt === null,
        );
        if (storyStillExists) {
          setDb((prev) => ({ ...prev, activeStoryId: loc.storyId }));
          const targetMem = loadStoryPageMemory(loc.storyId);
          setSelectedKindId(targetMem.library?.selectedKindId ?? null);
        }
      }
      setPeekEntryId(null);
      setSearchOpen(false);
      setRoute(loc.route);
      if (loc.route === 'entry') {
        setOpenEntryId(loc.openEntryId ?? null);
      } else if (loc.route === 'chapter') {
        setOpenChapterNum(loc.openChapterNum ?? 1);
      }
      saveStoryPageMemoryPatch(loc.storyId || activeStory.id, {
        lastRoute: {
          route: loc.route,
          openEntryId: loc.route === 'entry' ? (loc.openEntryId ?? null) : null,
          openChapterNum: loc.route === 'chapter' ? (loc.openChapterNum ?? 1) : openChapterNum,
        },
      });
      if (opts?.restoreScroll) {
        const targetScroll =
          loc.scrollY !== undefined
            ? loc.scrollY
            : loadRouteScrollY(
                loc.storyId || activeStory.id,
                loc.route,
                loc.openEntryId,
                loc.openChapterNum,
              );
        scheduleScrollRestore(targetScroll);
      }
    },
    [activeStory.id, db.stories, openChapterNum, scheduleScrollRestore, setDb],
  );

  // Unified route navigation: saves outgoing scroll, pushes history, syncs browser history, persists lastRoute
  const navigateTo = useCallback(
    (
      rawRoute: AppRoute,
      opts?: {
        entryId?: string | null;
        chapterNum?: UnitNumber;
        storyId?: string;
        replace?: boolean;
        scrollTop?: boolean;
      },
    ) => {
      const targetRoute: AppRoute = rawRoute === 'dump' ? 'console' : rawRoute;
      const targetStoryId = opts?.storyId ?? activeStory.id;
      const currentY = typeof window !== 'undefined' ? window.scrollY : 0;

      // Save outgoing route's scroll position into per-story memory
      const outgoing = getCurrentNavLocation(navHistoryRef.current);
      if (outgoing) {
        saveRouteScrollY(
          outgoing.storyId || activeStory.id,
          outgoing.route,
          currentY,
          outgoing.openEntryId,
          outgoing.openChapterNum,
        );
      }

      const nextEntryId =
        targetRoute === 'entry'
          ? (opts?.entryId !== undefined ? opts.entryId : openEntryId)
          : null;
      const nextChapterNum =
        targetRoute === 'chapter'
          ? (opts?.chapterNum !== undefined ? opts.chapterNum : openChapterNum)
          : undefined;

      const restoredTargetScroll =
        opts?.scrollTop === true || targetRoute === 'entry' || targetRoute === 'chapter'
          ? 0
          : loadRouteScrollY(targetStoryId, targetRoute, nextEntryId, nextChapterNum);

      if (opts?.replace) {
        const replaced = replaceCurrentNavLocation(navHistoryRef.current, {
          storyId: targetStoryId,
          route: targetRoute,
          openEntryId: nextEntryId,
          openChapterNum: nextChapterNum,
          scrollY: restoredTargetScroll,
        });
        navHistoryRef.current = replaced.state;
        setNavHistory(replaced.state);
        syncBrowserHistoryState(replaced.location, 'replace');
        applyNavLocationState(replaced.location, { restoreScroll: true });
        return;
      }

      const pushed = pushNavLocation(
        navHistoryRef.current,
        {
          storyId: targetStoryId,
          route: targetRoute,
          openEntryId: nextEntryId,
          openChapterNum: nextChapterNum,
          scrollY: restoredTargetScroll,
        },
        currentY,
      );
      navHistoryRef.current = pushed.state;
      setNavHistory(pushed.state);
      if (pushed.pushed) {
        syncBrowserHistoryState(pushed.location, 'push');
      }
      setNavTransitionDir(
        targetRoute === 'entry' || targetRoute === 'chapter' ? 'forward' : 'switch',
      );
      applyNavLocationState(pushed.location, { restoreScroll: true });
    },
    [activeStory.id, openEntryId, openChapterNum, syncBrowserHistoryState, applyNavLocationState],
  );

  // Sync with native browser Back / Forward buttons and mobile swipe-back gestures
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (pendingPopFallbackRef.current !== null) {
        window.clearTimeout(pendingPopFallbackRef.current);
        pendingPopFallbackRef.current = null;
      }
      const key = e.state && typeof e.state === 'object' ? e.state.chronicleNavKey : null;
      const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
      const outgoing = getCurrentNavLocation(navHistoryRef.current);
      if (outgoing) {
        saveRouteScrollY(
          outgoing.storyId || activeStory.id,
          outgoing.route,
          currentY,
          outgoing.openEntryId,
          outgoing.openChapterNum,
        );
      }

      if (typeof key === 'string') {
        const jumped = jumpToNavKey(navHistoryRef.current, key, currentY);
        if (jumped.location) {
          const prevIdx = navHistoryRef.current.index;
          navHistoryRef.current = jumped.state;
          setNavHistory(jumped.state);
          setNavTransitionDir(jumped.state.index < prevIdx ? 'back' : 'forward');
          applyNavLocationState(jumped.location, { restoreScroll: true });
          return;
        }
      }

      // If browser popped to a Chronicle state outside our in-memory array (e.g. across reload), restore it cleanly
      if (e.state && typeof e.state === 'object' && typeof e.state.route === 'string') {
        const targetRoute = VALID_APP_ROUTES.includes(e.state.route as AppRoute)
          ? (e.state.route as AppRoute)
          : 'overview';
        const replaced = replaceCurrentNavLocation(navHistoryRef.current, {
          key: typeof key === 'string' ? key : undefined,
          storyId: typeof e.state.storyId === 'string' ? e.state.storyId : activeStory.id,
          route: targetRoute,
          openEntryId: typeof e.state.openEntryId === 'string' ? e.state.openEntryId : null,
          openChapterNum: typeof e.state.openChapterNum === 'number' ? e.state.openChapterNum : 1,
        });
        navHistoryRef.current = replaced.state;
        setNavHistory(replaced.state);
        applyNavLocationState(replaced.location, { restoreScroll: true });
        return;
      }

      // Fallback: step back in our internal stack if possible
      const stepped = goBackNav(navHistoryRef.current, currentY);
      if (stepped.location) {
        navHistoryRef.current = stepped.state;
        setNavHistory(stepped.state);
        applyNavLocationState(stepped.location, { restoreScroll: true });
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (pendingPopFallbackRef.current !== null) {
        window.clearTimeout(pendingPopFallbackRef.current);
      }
    };
  }, [activeStory.id, applyNavLocationState]);

  const handleNavBack = useCallback(() => {
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    if (!canGoBackNav(navHistoryRef.current)) {
      navigateTo('library');
      return;
    }

    const currentLoc = getCurrentNavLocation(navHistoryRef.current);
    const matchesBrowserHistory =
      typeof window !== 'undefined' &&
      window.history.state &&
      window.history.state.chronicleNavKey === currentLoc?.key;

    if (matchesBrowserHistory) {
      // Keep native browser Back/Forward stack 100% synchronized, with a safe fallback timer
      if (pendingPopFallbackRef.current !== null) {
        window.clearTimeout(pendingPopFallbackRef.current);
      }
      pendingPopFallbackRef.current = window.setTimeout(() => {
        pendingPopFallbackRef.current = null;
        const stepped = goBackNav(navHistoryRef.current, currentY);
        if (stepped.location) {
          navHistoryRef.current = stepped.state;
          setNavHistory(stepped.state);
          syncBrowserHistoryState(stepped.location, 'replace');
          setNavTransitionDir('back');
          applyNavLocationState(stepped.location, { restoreScroll: true });
        }
      }, 120);
      setNavTransitionDir('back');
      window.history.back();
      return;
    }

    const stepped = goBackNav(navHistoryRef.current, currentY);
    if (stepped.location) {
      navHistoryRef.current = stepped.state;
      setNavHistory(stepped.state);
      syncBrowserHistoryState(stepped.location, 'replace');
      setNavTransitionDir('back');
      applyNavLocationState(stepped.location, { restoreScroll: true });
    }
  }, [navigateTo, syncBrowserHistoryState, applyNavLocationState]);

  const handleNavForward = useCallback(() => {
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    if (!canGoForwardNav(navHistoryRef.current)) return;

    const currentLoc = getCurrentNavLocation(navHistoryRef.current);
    const matchesBrowserHistory =
      typeof window !== 'undefined' &&
      window.history.state &&
      window.history.state.chronicleNavKey === currentLoc?.key;

    if (matchesBrowserHistory) {
      if (pendingPopFallbackRef.current !== null) {
        window.clearTimeout(pendingPopFallbackRef.current);
      }
      pendingPopFallbackRef.current = window.setTimeout(() => {
        pendingPopFallbackRef.current = null;
        const stepped = goForwardNav(navHistoryRef.current, currentY);
        if (stepped.location) {
          navHistoryRef.current = stepped.state;
          setNavHistory(stepped.state);
          syncBrowserHistoryState(stepped.location, 'replace');
          setNavTransitionDir('forward');
          applyNavLocationState(stepped.location, { restoreScroll: true });
        }
      }, 120);
      setNavTransitionDir('forward');
      window.history.forward();
      return;
    }

    const stepped = goForwardNav(navHistoryRef.current, currentY);
    if (stepped.location) {
      navHistoryRef.current = stepped.state;
      setNavHistory(stepped.state);
      syncBrowserHistoryState(stepped.location, 'replace');
      setNavTransitionDir('forward');
      applyNavLocationState(stepped.location, { restoreScroll: true });
    }
  }, [syncBrowserHistoryState, applyNavLocationState]);

  const canNavBack = canGoBackNav(navHistory);
  const canNavForward = canGoForwardNav(navHistory);
  const prevNavLocation = getPreviousNavLocation(navHistory);
  const nextNavLocation = getNextNavLocation(navHistory);

  const navEntryNameLookup = useCallback(
    (entryId: string) => db.entries.find((e) => e.id === entryId)?.name,
    [db.entries],
  );
  const backNavLabel = formatNavLocationLabel(prevNavLocation, {
    getEntryName: navEntryNameLookup,
    unitShort: activeStory.vocabulary.unitShort,
  });
  const forwardNavLabel = nextNavLocation
    ? formatNavLocationLabel(nextNavLocation, {
        getEntryName: navEntryNameLookup,
        unitShort: activeStory.vocabulary.unitShort,
      })
    : '';

  const [wikiTrailIds, setWikiTrailIds] = useState<string[]>([]);
  const [folioBoardIdHint, setFolioBoardIdHint] = useState<string | null>(null);

  useEffect(() => {
    setWikiTrailIds([]);
    setFolioBoardIdHint(null);
  }, [activeStory.id]);

  const wikiTrailItems = useMemo(() => {
    const entriesByIdMap = new Map(storyEntries.map((e) => [e.id, e]));
    const kindsByIdMap = new Map(storyKinds.map((k) => [k.id, k]));
    return wikiTrailIds
      .map((id) => {
        const ent = entriesByIdMap.get(id);
        if (!ent || ent.deletedAt !== null) return null;
        const k = kindsByIdMap.get(ent.kindId);
        return {
          id: ent.id,
          name: ent.name,
          color: k?.color ?? '#64748B',
          sigil: k?.sigil ?? '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [wikiTrailIds, storyEntries, storyKinds]);

  const handleOpenEntry = useCallback(
    (id: string) => {
      setWikiTrailIds((prev) => {
        const filtered = prev.filter((x) => x !== id);
        return [...filtered, id].slice(-6);
      });
      navigateTo('entry', { entryId: id, scrollTop: true });
    },
    [navigateTo],
  );

  const handleUpdateFolio = useCallback(
    (folioFolders: FolioFolder[], folioBoards: FolioBoard[]) => {
      updateActiveStory({ folioFolders, folioBoards });
    },
    [updateActiveStory],
  );

  const handleAddFolioWidget = useCallback(
    (widget: FolioWidget, boardTitle?: string, openAfter = true) => {
      const existingFolders = activeStory.folioFolders ?? [];
      const existingBoards = activeStory.folioBoards ?? [];
      const targetName = (boardTitle || 'Custom Insights').trim();
      const existing = existingBoards.find(
        (b) => b.name.toLowerCase() === targetName.toLowerCase(),
      );
      const now = Date.now();
      let nextBoards: FolioBoard[];
      let targetBoardId: string;
      if (existing) {
        targetBoardId = existing.id;
        nextBoards = existingBoards.map((b) =>
          b.id === existing.id
            ? { ...b, widgets: [widget, ...b.widgets], updatedAt: now }
            : b,
        );
      } else {
        targetBoardId = createId('fb');
        const created: FolioBoard = {
          id: targetBoardId,
          storyId: activeStory.id,
          folderId: null,
          name: targetName,
          description: 'Created from Chronicle Console',
          pinned: false,
          crossFilterEnabled: true,
          widgets: [widget],
          createdAt: now,
          updatedAt: now,
        };
        nextBoards = [created, ...existingBoards];
      }
      updateActiveStory({ folioFolders: existingFolders, folioBoards: nextBoards });
      setFolioBoardIdHint(targetBoardId);
      if (openAfter) {
        navigateTo('folio');
      }
      showToast(`Added "${widget.title}" to ${targetName}`);
    },
    [activeStory.folioFolders, activeStory.folioBoards, activeStory.id, updateActiveStory, navigateTo, showToast],
  );

  const handleOpenFolioWithWidget = useCallback(
    (widget: FolioWidget, boardTitle?: string) => {
      handleAddFolioWidget(widget, boardTitle, true);
    },
    [handleAddFolioWidget],
  );

  const handleCreateFolioBoard = useCallback(
    (boardTitle: string, description?: string, openAfter = false) => {
      const existingFolders = activeStory.folioFolders ?? [];
      const existingBoards = activeStory.folioBoards ?? [];
      const targetName = boardTitle.trim() || 'Console Board';
      const existing = existingBoards.find(
        (b) => b.name.toLowerCase() === targetName.toLowerCase(),
      );
      if (existing) {
        setFolioBoardIdHint(existing.id);
        if (openAfter) navigateTo('folio');
        showToast(`Board "${existing.name}" already exists`);
        return;
      }
      const now = Date.now();
      const targetBoardId = createId('fb');
      const created: FolioBoard = {
        id: targetBoardId,
        storyId: activeStory.id,
        folderId: null,
        name: targetName,
        description: description?.trim() || 'Created from Chronicle Math Console',
        pinned: false,
        crossFilterEnabled: true,
        widgets: [],
        createdAt: now,
        updatedAt: now,
      };
      updateActiveStory({
        folioFolders: existingFolders,
        folioBoards: [created, ...existingBoards],
      });
      setFolioBoardIdHint(targetBoardId);
      if (openAfter) navigateTo('folio');
      showToast(`Created Folio board "${targetName}"`);
    },
    [activeStory.folioFolders, activeStory.folioBoards, activeStory.id, updateActiveStory, navigateTo, showToast],
  );

  const handleUpdateSavedConsoleQueries = useCallback(
    (savedConsoleQueries: SavedConsoleQuery[]) => {
      updateActiveStory({ savedConsoleQueries });
    },
    [updateActiveStory],
  );

  const handleOpenLibraryWithKind = useCallback(
    (kindId: string | null) => {
      if (kindId) handleSelectKindId(kindId);
      navigateTo('library');
    },
    [handleSelectKindId, navigateTo],
  );

  const handleOpenMindmapFocus = useCallback(
    (entryId: string) => {
      setMapFocusEntryId(entryId);
      setMapKindFilterId(null);
      navigateTo('map');
    },
    [navigateTo],
  );

  const handleOpenChapterPage = useCallback(
    (ch: UnitNumber) => {
      navigateTo('chapter', { chapterNum: ch, scrollTop: true });
    },
    [navigateTo],
  );

  const handleOpenCompareDiff = useCallback(
    (entryId?: string) => {
      setPeekEntryId(null);
      setChartDiffEntryId(entryId ?? null);
      setChartViewMode('diff');
      navigateTo('chart');
    },
    [navigateTo],
  );

  const handleOpenConsoleTab = useCallback(
    (tab?: ConsoleTab, initialChapter?: UnitNumber) => {
      if (initialChapter !== undefined) setDumpInitialChapter(initialChapter);
      setConsoleInitialTab(tab);
      navigateTo('console');
    },
    [navigateTo],
  );

  const handleNavigateRoute = useCallback(
    (rawRoute: string) => {
      if (rawRoute === 'dump') {
        handleOpenConsoleTab('extract');
        return;
      }
      if (rawRoute === 'map') {
        setMapFocusEntryId(null);
        setMapKindFilterId(null);
      }
      if (rawRoute === 'chart') {
        setChartFocusEntryId(null);
        setChartKindFilterId(null);
        setChartViewMode(undefined);
      }
      if (rawRoute === 'console') {
        setConsoleInitialTab(undefined);
      }
      navigateTo(rawRoute as AppRoute);
    },
    [handleOpenConsoleTab, navigateTo],
  );

  const handleToggleEntryPin = useCallback(
    (entryId: string) => {
      commitDb(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === entryId ? { ...e, pinned: !e.pinned } : e,
          ),
        }),
        'Toggled favorite pin',
      );
    },
    [commitDb],
  );

  // Apply ExecutionPlan atomically with unified Back/Undo history
  const handleApplyPlan = useCallback(
    (
      plan: ExecutionPlan,
      source: OpSource,
      options?: { replaceStatementId?: string; autoAcknowledgeRelations?: boolean },
    ) => {
      const validStatements = plan.statements.filter((s) => s.valid);
      if (validStatements.length === 0) return;

      const sampleFormula = validStatements[0]?.canonicalText ?? '';
      const actionLabel = options?.replaceStatementId
        ? 'Updated log entry'
        : `Applied ${validStatements.length} ${validStatements.length === 1 ? 'change' : 'changes'}`;

      commitDb((prev) => {
        const res = applyExecutionPlan(prev, activeStory.id, plan, source, options);
        if (res.appliedCount === 0) return prev;

        const prevRecent = prev.recentFormulas[activeStory.id] ?? [];
        const nextRecent = sampleFormula
          ? [sampleFormula, ...prevRecent.filter((f) => f !== sampleFormula)].slice(0, 12)
          : prevRecent;

        const maxStmtChapter = validStatements.reduce((m, s) => Math.max(m, s.chapter), -Infinity);

        const nextStories =
          maxStmtChapter > -Infinity
            ? res.db.stories.map((s) => {
                if (s.id !== activeStory.id) return s;
                const nextLatest = Math.max(s.readingChapter, maxStmtChapter);
                return {
                  ...s,
                  readingChapter: nextLatest,
                  viewChapter: s.liveFollow ? nextLatest : s.viewChapter,
                };
              })
            : res.db.stories;

        return {
          ...res.db,
          stories: nextStories,
          recentFormulas: { ...res.db.recentFormulas, [activeStory.id]: nextRecent },
        };
      }, actionLabel);

      showUndo(actionLabel);
    },
    [activeStory.id, commitDb, showUndo],
  );

  // Quick Note creation with automatic sigil mention extraction
  const handleSaveQuickNote = useCallback(
    (text: string, chapter: UnitNumber) => {
      const parsedMentions = extractNoteMentions(text, storyKinds);
      const mentionEntryIds: string[] = [];
      for (const m of parsedMentions) {
        const norm = normalizeName(m.rawName);
        const match = storyEntries.find(
          (e) =>
            e.deletedAt === null &&
            e.kindId === m.kindId &&
            normalizeName(e.name) === norm,
        );
        if (match && !mentionEntryIds.includes(match.id)) {
          mentionEntryIds.push(match.id);
        }
      }
      const item: NoteItem = {
        id: createId('note'),
        storyId: activeStory.id,
        chapter,
        text,
        source: 'quick',
        sourceApp: null,
        status: 'inbox',
        mentionEntryIds,
        createdAt: Date.now(),
        processedAt: null,
        deletedAt: null,
      };
      commitDb((prev) => ({ ...prev, notes: [item, ...prev.notes] }), 'Saved quick note');
      showUndo(`Saved note (${formatUnitLabel(activeStory.vocabulary.unitShort, chapter)})`);
    },
    [activeStory.id, activeStory.vocabulary.unitShort, storyKinds, storyEntries, commitDb, showUndo],
  );

  // Shared portrait save & delete handlers (used by EntrySheetView and Capture Portrait Studio)
  const handleSavePortrait = useCallback(
    async (entryId: string, payload: SavePortraitPayload) => {
      const now = Date.now();
      const targetEntry = storyEntries.find((e) => e.id === entryId);
      const targetKind = targetEntry
        ? storyKinds.find((k) => k.id === targetEntry.kindId)
        : null;
      const entryRef =
        targetEntry && targetKind
          ? formatReference(targetKind.sigil, targetEntry.name)
          : entryId;
      const buildPictureFormula = (cap: string) =>
        cap ? `PICTURE(${entryRef}, ${quoteString(cap)})` : `PICTURE(${entryRef})`;

      if (payload.existingMediaId && payload.compressed) {
        const targetMediaId = payload.existingMediaId;
        const existingItem = dbRef.current.media.find((m) => m.id === targetMediaId);
        const blobKey = existingItem?.blobKey || `portrait_${targetMediaId}`;
        await saveMediaBlob(blobKey, payload.compressed.blob, {
          mimeType: payload.compressed.mimeType,
          width: payload.compressed.width,
          height: payload.compressed.height,
        });
        commitDb(
          (prev) => ({
            ...prev,
            media: prev.media.map((m) =>
              m.id === targetMediaId
                ? {
                    ...m,
                    blobKey,
                    dataUrl: '',
                    mimeType: payload.compressed!.mimeType,
                    byteSize: payload.compressed!.byteSize,
                    width: payload.compressed!.width,
                    height: payload.compressed!.height,
                    chapter: payload.chapter,
                    caption: payload.caption,
                    focalX: payload.focalX,
                    focalY: payload.focalY,
                  }
                : m,
            ),
            logs: prev.logs.map((l) =>
              l.op === 'PICTURE' && l.payload.mediaId === targetMediaId
                ? {
                    ...l,
                    chapter: payload.chapter,
                    payload: { ...l.payload, text: payload.caption },
                    formulaText: buildPictureFormula(payload.caption),
                    editedAt: now,
                  }
                : l,
            ),
          }),
          'Updated cropped portrait',
        );
        showUndo('Saved cropped portrait');
      } else if (payload.compressed) {
        const mediaId = createId('med');
        const blobKey = `portrait_${mediaId}`;
        await saveMediaBlob(blobKey, payload.compressed.blob, {
          mimeType: payload.compressed.mimeType,
          width: payload.compressed.width,
          height: payload.compressed.height,
        });
        commitDb((prev) => {
          const nextSeq =
            prev.logs.reduce(
              (m, l) => (l.storyId === activeStory.id ? Math.max(m, l.seq) : m),
              0,
            ) + 1;
          const bumpReading = payload.chapter > activeStory.readingChapter;
          return {
            ...prev,
            stories: bumpReading
              ? prev.stories.map((s) =>
                  s.id === activeStory.id
                    ? {
                        ...s,
                        readingChapter: Math.max(s.readingChapter, payload.chapter),
                        viewChapter: s.liveFollow
                          ? Math.max(s.viewChapter, payload.chapter)
                          : s.viewChapter,
                      }
                    : s,
                )
              : prev.stories,
            media: [
              ...prev.media,
              {
                id: mediaId,
                storyId: activeStory.id,
                entryId,
                chapter: payload.chapter,
                dataUrl: '',
                blobKey,
                mimeType: payload.compressed!.mimeType,
                byteSize: payload.compressed!.byteSize,
                width: payload.compressed!.width,
                height: payload.compressed!.height,
                focalX: payload.focalX,
                focalY: payload.focalY,
                caption: payload.caption,
                createdAt: now,
                deletedAt: null,
              },
            ],
            logs: [
              ...prev.logs,
              {
                id: createId('op'),
                storyId: activeStory.id,
                chapter: payload.chapter,
                seq: nextSeq,
                sub: 0,
                batchId: createId('batch'),
                statementId: createId('stmt'),
                op: 'PICTURE',
                entryId,
                targetId: null,
                payload: { mediaId, text: payload.caption },
                source: 'tap',
                formulaText: buildPictureFormula(payload.caption),
                createdAt: now,
                editedAt: null,
                deletedAt: null,
              },
            ],
          };
        }, `Logged portrait at ${formatUnitLabel(activeStory.vocabulary.unitShort, payload.chapter)}`);
        showUndo(
          `Logged portrait at ${payload.chapter === 0 ? 'Ch 0' : formatUnitLabel(activeStory.vocabulary.unitShort, payload.chapter)}`,
        );
      } else if (payload.existingMediaId) {
        const targetMediaId = payload.existingMediaId;
        commitDb(
          (prev) => ({
            ...prev,
            media: prev.media.map((m) =>
              m.id === targetMediaId
                ? {
                    ...m,
                    chapter: payload.chapter,
                    caption: payload.caption,
                    focalX: payload.focalX,
                    focalY: payload.focalY,
                  }
                : m,
            ),
            logs: prev.logs.map((l) =>
              l.op === 'PICTURE' && l.payload.mediaId === targetMediaId
                ? {
                    ...l,
                    chapter: payload.chapter,
                    payload: { ...l.payload, text: payload.caption },
                    formulaText: buildPictureFormula(payload.caption),
                    editedAt: now,
                  }
                : l,
            ),
          }),
          'Updated portrait',
        );
        showUndo('Updated portrait');
      }
    },
    [
      activeStory.id,
      activeStory.readingChapter,
      activeStory.vocabulary.unitShort,
      storyEntries,
      storyKinds,
      commitDb,
      showUndo,
    ],
  );

  const handleAttachBatchPortraits = useCallback(
    async (
      items: Array<{
        kindId: string;
        name: string;
        file: File;
        caption: string;
        chapter: UnitNumber;
        cropped?: CompressedImageResult;
      }>,
    ) => {
      if (items.length === 0) return;
      const maxPx = dbRef.current.settings.mediaMaxPortraitPx || 512;
      const quality = dbRef.current.settings.mediaQuality || 0.82;
      for (const item of items) {
        const norm = normalizeName(item.name);
        const target = dbRef.current.entries.find(
          (e) =>
            e.storyId === activeStory.id &&
            e.deletedAt === null &&
            e.kindId === item.kindId &&
            normalizeName(e.name) === norm,
        );
        if (!target) continue;
        try {
          const compressed =
            item.cropped ?? (await compressImageFile(item.file, { maxPx, quality }));
          await handleSavePortrait(target.id, {
            compressed,
            chapter: item.chapter,
            caption: item.caption,
            focalX: 50,
            focalY: 35,
          });
        } catch {
          // Ignore individual image compression failure
        }
      }
    },
    [activeStory.id, handleSavePortrait],
  );

  const handleDeletePortrait = useCallback(
    (mediaId: string) => {
      const now = Date.now();
      commitDb(
        (prev) => ({
          ...prev,
          media: prev.media.map((m) =>
            m.id === mediaId ? { ...m, deletedAt: now } : m,
          ),
          logs: prev.logs.map((l) =>
            l.op === 'PICTURE' && l.payload.mediaId === mediaId
              ? { ...l, deletedAt: now }
              : l,
          ),
        }),
        'Removed portrait',
      );
      showUndo('Removed portrait');
    },
    [commitDb, showUndo],
  );

  // Execute a single formula string helper
  const runQuickFormula = useCallback(
    (script: string, chapter: UnitNumber, source: OpSource = 'tap') => {
      const plan = compileFormulas(script, {
        story: activeStory,
        kinds: storyKinds,
        relationTypes: storyRelations,
        entries: storyEntries,
        index,
        defaultChapter: chapter,
        allowSigilLess: false,
      });
      handleApplyPlan(plan, source, { autoAcknowledgeRelations: true });
    },
    [activeStory, storyKinds, storyRelations, storyEntries, index, handleApplyPlan],
  );

  // Create a custom relation inline directly from Capture
  const handleCreateRelationInline = useCallback(
    (params: { name: string; directed: boolean; color: string; roleLabel?: string }): RelationType => {
      const cleanName = params.name.trim();
      const relCode =
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '') || `rel_${Date.now()}`;
      const newRel: RelationType = {
        id: createId('rel'),
        storyId: activeStory.id,
        code: relCode,
        name: cleanName,
        reverseName: params.directed ? `linked from (${cleanName})` : cleanName,
        phrases: [cleanName],
        directed: params.directed,
        allowedSourceKindIds: [],
        allowedTargetKindIds: [],
        cardinality: 'many',
        exclusiveSet: null,
        hierarchy: false,
        identity: false,
        color: params.color || '#4F46E5',
        lineStyle: 'solid',
        showOnMap: true,
        sheetSection: true,
        sheetHeading: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
        sheetReverseHeading: params.directed ? `Incoming: ${cleanName}` : cleanName,
        showOnCapture: true,
        captureLabel: `${cleanName}...`,
        roleLabel: params.roleLabel || 'Role',
        rolePresets: [],
        aiHint: '',
        archived: false,
      };
      commitDb(
        (prev) => ({
          ...prev,
          relationTypes: [...prev.relationTypes, newRel],
        }),
        `Created relation "${cleanName}"`,
      );
      showUndo(`Created relation "${cleanName}"`);
      return newRel;
    },
    [activeStory.id, commitDb, showUndo],
  );

  // Unified Organic Relation & Preset Actions (atomic across all views)
  const organicActions: OrganicActions = useMemo(
    () => ({
      userRelationPresets: db.userRelationPresets ?? [],
      userKindPresets: db.userKindPresets ?? [],
      saveRelationAndMaybeLink: ({
        relation,
        isNew,
        bindRole,
        addToAtlasLocations,
        saveAsPreset,
        presetIntent,
        rememberIntent,
        linksToCreate = [],
        linksToEnd = [],
      }) => {
        const now = Date.now();
        const batchId = createId('batch');
        const linkCount = linksToCreate.length;
        const endCount = linksToEnd.length;

        const label =
          linkCount > 0
            ? isNew
              ? `Created "${relation.name}" & linked ${linkCount} ${linkCount === 1 ? 'pair' : 'pairs'}`
              : `Linked ${linkCount} ${linkCount === 1 ? 'pair' : 'pairs'} via "${relation.name}"`
            : isNew
              ? `Created relation "${relation.name}"`
              : `Updated relation "${relation.name}"`;

        commitDb((prev) => {
          const existsInDb = prev.relationTypes.some((r) => r.id === relation.id);
          const nextRelationTypes =
            isNew && !existsInDb
              ? [...prev.relationTypes, relation]
              : prev.relationTypes.map((r) => (r.id === relation.id ? relation : r));

          const nextStories = prev.stories.map((s) => {
            if (s.id !== activeStory.id) return s;
            let nextStory = s;

            if (bindRole) {
              nextStory = {
                ...nextStory,
                roleMap: { ...nextStory.roleMap, [bindRole]: relation.id },
              };
            }

            if (addToAtlasLocations) {
              const currentIds = nextStory.atlasSettings?.locationRelationIds ?? [];
              const merged = new Set<string>(currentIds);
              if (merged.size === 0 && nextStory.roleMap?.location) {
                merged.add(nextStory.roleMap.location);
              }
              merged.add(relation.id);
              nextStory = {
                ...nextStory,
                atlasSettings: {
                  ...nextStory.atlasSettings,
                  locationRelationIds: Array.from(merged),
                },
              };
            }

            if (rememberIntent) {
              const eff = getEffectiveOrganicSettings(nextStory);
              nextStory = {
                ...nextStory,
                organicSettings: {
                  ...eff,
                  preferredRelationsByIntent: {
                    ...eff.preferredRelationsByIntent,
                    [rememberIntent]: relation.id,
                  },
                },
              };
            }

            return nextStory;
          });

          const nextUserRelationPresets = saveAsPreset
            ? [
                extractRelationPreset(relation, { intent: presetIntent }),
                ...(prev.userRelationPresets ?? []).filter(
                  (p) => p.relation.name.toLowerCase() !== relation.name.toLowerCase(),
                ),
              ]
            : prev.userRelationPresets;

          let nextLogs = prev.logs;
          if (linkCount > 0 || endCount > 0) {
            const entriesById = new Map(prev.entries.map((e) => [e.id, e]));
            const kindsById = new Map(prev.kinds.map((k) => [k.id, k]));
            const fmtEntry = (eid: string) => {
              const ent = entriesById.get(eid);
              if (!ent) return eid;
              const k = kindsById.get(ent.kindId);
              return k ? formatReference(k.sigil, ent.name) : ent.name;
            };

            let baseSeq = prev.logs.reduce(
              (max, l) => (l.storyId === activeStory.id ? Math.max(max, l.seq) : max),
              0,
            );
            const appended: LogOp[] = [];

            for (const endItem of linksToEnd) {
              const stmtId = createId('stmt');
              const seq = ++baseSeq;
              appended.push({
                id: createId('op'),
                storyId: activeStory.id,
                chapter: endItem.chapter,
                seq,
                sub: 0,
                batchId,
                statementId: stmtId,
                op: 'UNLINK',
                entryId: endItem.sourceId,
                targetId: endItem.targetId,
                payload: {
                  relationTypeId: relation.id,
                  targetId: endItem.targetId,
                },
                source: 'tap',
                formulaText: `UNLINK(${fmtEntry(endItem.sourceId)}, ${quoteString(relation.name)}, ${fmtEntry(endItem.targetId)})`,
                createdAt: now,
                editedAt: null,
                deletedAt: null,
              });
            }

            for (const item of linksToCreate) {
              const stmtId = createId('stmt');
              const seq = ++baseSeq;
              appended.push({
                id: createId('op'),
                storyId: activeStory.id,
                chapter: item.chapter,
                seq,
                sub: 0,
                batchId,
                statementId: stmtId,
                op: 'LINK',
                entryId: item.sourceId,
                targetId: item.targetId,
                payload: {
                  relationTypeId: relation.id,
                  targetId: item.targetId,
                  role: item.role?.trim() || undefined,
                  certainty: 'confirmed',
                },
                source: 'tap',
                formulaText: `${fmtEntry(item.sourceId)} ${relation.name} ${fmtEntry(item.targetId)}${item.role?.trim() ? ` as ${quoteString(item.role.trim())}` : ''}`,
                createdAt: now,
                editedAt: null,
                deletedAt: null,
              });
            }

            nextLogs = [...prev.logs, ...appended];
          }

          return {
            ...prev,
            stories: nextStories,
            relationTypes: nextRelationTypes,
            userRelationPresets: nextUserRelationPresets,
            logs: nextLogs,
          };
        }, label);

        showUndo(label);
        return relation;
      },
      saveKindInline: (kind: Kind) => {
        const isUpdate = storyKinds.some((k) => k.id === kind.id);
        const label = isUpdate ? `Updated kind "${kind.name}"` : `Created kind "${kind.name}"`;
        commitDb(
          (prev) => {
            const exists = prev.kinds.some((k) => k.id === kind.id);
            return {
              ...prev,
              kinds: exists
                ? prev.kinds.map((k) => (k.id === kind.id ? kind : k))
                : [...prev.kinds, kind],
            };
          },
          label,
        );
        showUndo(label);
        return kind;
      },
      duplicateKindInline: (kindId: string) => {
        const source = storyKinds.find((k) => k.id === kindId);
        if (!source) return null;
        const copy = duplicateKindDefinition(source, storyKinds, SUGGESTED_SIGILS);
        const label = `Duplicated kind "${source.name}" → "${copy.name}"`;
        commitDb(
          (prev) => ({
            ...prev,
            kinds: [...prev.kinds, copy],
          }),
          label,
        );
        showUndo(label);
        return copy;
      },
      deleteKindInline: (kindId: string, reassignToKindId: string | null) => {
        const now = Date.now();
        const targetKind = storyKinds.find((k) => k.id === kindId);
        const label = reassignToKindId
          ? `Deleted kind "${targetKind?.name ?? ''}" & reassigned entries`
          : `Moved kind "${targetKind?.name ?? ''}" to Bin`;
        commitDb(
          (prev) => ({
            ...prev,
            kinds: reassignToKindId
              ? prev.kinds.filter((k) => k.id !== kindId)
              : prev.kinds.map((k) => (k.id === kindId ? { ...k, deletedAt: now } : k)),
            entries: prev.entries.map((e) => {
              if (e.kindId !== kindId) return e;
              return reassignToKindId
                ? { ...e, kindId: reassignToKindId }
                : { ...e, deletedAt: now };
            }),
          }),
          label,
        );
        showUndo(label);
      },
      archiveRelationInline: (relId: string, reassignToRelId: string | null = null) => {
        const label = reassignToRelId
          ? 'Reassigned links & archived relation'
          : 'Archived relation';
        commitDb(
          (prev) =>
            reassignRelationAndArchive(prev, activeStory.id, relId, reassignToRelId ?? null),
          label,
        );
        showUndo(label);
      },
      deleteRelationInline: (relId: string, reassignToRelId: string | null = null) => {
        const label = reassignToRelId
          ? 'Reassigned links & deleted relation'
          : 'Deleted relation permanently';
        commitDb(
          (prev) =>
            deleteRelationPermanently(prev, activeStory.id, relId, reassignToRelId ?? null),
          label,
        );
        showUndo(label);
      },
      mergeRelationInline: (sourceRelId: string, targetRelId: string) => {
        const src = storyRelations.find((r) => r.id === sourceRelId);
        const dst = storyRelations.find((r) => r.id === targetRelId);
        if (!src || !dst || sourceRelId === targetRelId) return;
        const label = `Merged "${src.name}" into "${dst.name}"`;
        commitDb(
          (prev) => mergeRelationInto(prev, activeStory.id, sourceRelId, targetRelId),
          label,
        );
        showUndo(label);
      },
      addOptionToFieldInline: (kindId, fieldId, option) => {
        const targetKind = storyKinds.find((k) => k.id === kindId);
        if (!targetKind) return { added: false, normalizedValue: option.value.trim() };
        const result = addOptionToKindField(targetKind, fieldId, option);
        if (!result.added) {
          return { added: false, normalizedValue: result.normalizedValue };
        }
        const fieldLabel = targetKind.fields.find((f) => f.id === fieldId)?.label ?? 'field';
        const label = `Added "${result.normalizedValue}" to ${fieldLabel}`;
        commitDb(
          (prev) => ({
            ...prev,
            kinds: prev.kinds.map((k) => (k.id === kindId ? result.kind : k)),
          }),
          label,
        );
        showUndo(label);
        return { added: true, normalizedValue: result.normalizedValue };
      },
      addFieldToKindInline: (kindId, input) => {
        const targetKind = storyKinds.find((k) => k.id === kindId);
        if (!targetKind || !input.label.trim()) return null;
        const { kind: updatedKind, field } = addFieldToKind(targetKind, input);
        const label = `Added field "${field.label}" to ${targetKind.name}`;
        commitDb(
          (prev) => ({
            ...prev,
            kinds: prev.kinds.map((k) => (k.id === kindId ? updatedKind : k)),
          }),
          label,
        );
        showUndo(label);
        return field;
      },
      getKindUsageCount: (kindId: string) =>
        countKindUsage(db, activeStory.id, kindId).entryCount,
      getRelationUsageCount: (relId: string) =>
        countRelationUsage(db, activeStory.id, relId).opCount,
      getLoggedFieldValues: (kindId: string, fieldId: string) =>
        collectLoggedFieldValues(db, activeStory.id, kindId, fieldId),
      rememberIntentRelation: (intent: OrganicIntent, relationTypeId: string) => {
        const eff = getEffectiveOrganicSettings(activeStory);
        updateActiveStory({
          organicSettings: {
            ...eff,
            preferredRelationsByIntent: {
              ...eff.preferredRelationsByIntent,
              [intent]: relationTypeId,
            },
          },
        });
      },
      dismissSuggestionKey: (key: string) => {
        const eff = getEffectiveOrganicSettings(activeStory);
        updateActiveStory({
          organicSettings: {
            ...eff,
            dismissedKeys: { ...eff.dismissedKeys, [key]: Date.now() },
          },
        });
        showToast('Suggestion hidden (re-enable in Studio → Story)');
      },
      updateOrganicSettings: (patch: Partial<OrganicSettings>) => {
        const eff = getEffectiveOrganicSettings(activeStory);
        updateActiveStory({
          organicSettings: {
            ...eff,
            ...patch,
            preferredRelationsByIntent:
              patch.preferredRelationsByIntent ?? eff.preferredRelationsByIntent,
            dismissedKeys: patch.dismissedKeys ?? eff.dismissedKeys,
          },
        });
      },
      saveUserRelationPreset: (preset: RelationPreset) => {
        setDb((prev) => ({
          ...prev,
          userRelationPresets: [
            preset,
            ...(prev.userRelationPresets ?? []).filter((p) => p.id !== preset.id),
          ],
        }));
        showToast(`Saved relation preset "${preset.label}"`);
      },
      deleteUserRelationPreset: (presetId: string) => {
        setDb((prev) => ({
          ...prev,
          userRelationPresets: (prev.userRelationPresets ?? []).filter((p) => p.id !== presetId),
        }));
        showToast('Deleted relation preset');
      },
    }),
    [
      activeStory,
      commitDb,
      db,
      showToast,
      showUndo,
      storyKinds,
      storyRelations,
      updateActiveStory,
    ],
  );

  // Create or link a separate identity / persona via an identity relation
  const handleLinkIdentity = useCallback(
    (params: {
      sourceEntryId: string;
      targetEntryId: string | null;
      newName?: string;
      newKindId?: string;
      chapter: UnitNumber;
    }) => {
      const sourceEntry = storyEntries.find(
        (e) => e.id === params.sourceEntryId && e.deletedAt === null,
      );
      if (!sourceEntry) return;
      const sourceKind = storyKinds.find((k) => k.id === sourceEntry.kindId);
      if (!sourceKind) return;

      const existingIdentityRel = storyRelations.find((r) => r.identity && !r.archived);
      let nextStoryRelations = storyRelations;
      let activeIdentityRel: RelationType;

      if (existingIdentityRel) {
        activeIdentityRel = existingIdentityRel;
      } else {
        const createdRel: RelationType = {
          id: createId('rel'),
          storyId: activeStory.id,
          code: 'is_also',
          name: 'is also',
          reverseName: 'is also',
          phrases: ['is also', 'persona of'],
          directed: false,
          allowedSourceKindIds: [],
          allowedTargetKindIds: [],
          cardinality: 'many',
          exclusiveSet: null,
          hierarchy: false,
          identity: true,
          color: '#7C3AED',
          lineStyle: 'dashed',
          showOnMap: true,
          sheetSection: true,
          sheetHeading: 'Identities & Personas',
          sheetReverseHeading: 'Identities & Personas',
          showOnCapture: true,
          captureLabel: 'Identity / Persona...',
          roleLabel: 'Context',
          rolePresets: [],
          aiHint: 'Marks two separate entries as personas or identities of the same being.',
          archived: false,
        };
        activeIdentityRel = createdRel;
        nextStoryRelations = [...storyRelations, createdRel];
        setDb((prev) => ({
          ...prev,
          relationTypes: [...prev.relationTypes, createdRel],
        }));
      }

      const phrase = activeIdentityRel.phrases[0] || activeIdentityRel.name;
      const sourceRef = formatReference(sourceKind.sigil, sourceEntry.name);
      const lines: string[] = [];

      if (params.targetEntryId) {
        const targetEntry = storyEntries.find(
          (e) => e.id === params.targetEntryId && e.deletedAt === null,
        );
        if (!targetEntry) return;
        const targetKind = storyKinds.find((k) => k.id === targetEntry.kindId);
        if (!targetKind) return;
        const targetRef = formatReference(targetKind.sigil, targetEntry.name);
        lines.push(`${sourceRef} ${phrase} ${targetRef}`);
      } else {
        const cleanNewName = params.newName?.trim();
        if (!cleanNewName) return;
        const targetKind =
          storyKinds.find((k) => k.id === params.newKindId) ?? sourceKind;
        const targetRef = formatReference(targetKind.sigil, cleanNewName);
        lines.push(`NEW(${targetRef})`);
        lines.push(`${sourceRef} ${phrase} ${targetRef}`);
      }

      const plan = compileFormulas(lines.join('\n'), {
        story: activeStory,
        kinds: storyKinds,
        relationTypes: nextStoryRelations,
        entries: storyEntries,
        index,
        defaultChapter: params.chapter,
        allowSigilLess: false,
      });
      handleApplyPlan(plan, 'tap', { autoAcknowledgeRelations: true });
    },
    [activeStory, storyKinds, storyRelations, storyEntries, index, handleApplyPlan],
  );

  // Select another story (restoring its remembered page & kind filter if available, else default landing route)
  const handleSelectStory = useCallback(
    (storyId: string) => {
      const target = db.stories.find((s) => s.id === storyId);
      const validLanding: AppRoute[] = [
        'overview',
        'library',
        'capture',
        'map',
        'atlas',
        'chart',
        'logs',
        'inbox',
        'console',
        'dump',
        'settings',
      ];
      const mem = loadStoryPageMemory(storyId);
      const preferred = target?.navConfig?.defaultRoute as AppRoute | undefined;
      let landingRoute: AppRoute =
        preferred && validLanding.includes(preferred) ? preferred : 'overview';
      let landingEntryId: string | null = null;
      let landingChapterNum: UnitNumber = 1;

      if (mem.lastRoute && VALID_APP_ROUTES.includes(mem.lastRoute.route)) {
        const rememberedRoute =
          mem.lastRoute.route === 'dump' ? 'console' : mem.lastRoute.route;
        if (rememberedRoute === 'entry') {
          const exists =
            mem.lastRoute.openEntryId &&
            db.entries.some(
              (e) =>
                e.id === mem.lastRoute?.openEntryId &&
                e.storyId === storyId &&
                e.deletedAt === null,
            );
          if (exists) {
            landingRoute = 'entry';
            landingEntryId = mem.lastRoute.openEntryId;
          }
        } else {
          landingRoute = rememberedRoute;
          landingChapterNum = mem.lastRoute.openChapterNum ?? 1;
        }
      }

      const savedKindId = mem.library?.selectedKindId ?? null;
      const validKindId =
        savedKindId && db.kinds.some((k) => k.id === savedKindId && k.storyId === storyId)
          ? savedKindId
          : null;

      setDb((prev) => ({ ...prev, activeStoryId: storyId }));
      setSelectedKindId(validKindId);
      setChartFocusEntryId(null);
      setChartKindFilterId(null);
      setChartViewMode(undefined);
      setMapFocusEntryId(null);
      setMapKindFilterId(null);
      setAtlasFocusEntryId(null);
      navigateTo(landingRoute, {
        storyId,
        entryId: landingEntryId,
        chapterNum: landingChapterNum,
      });
    },
    [db.stories, db.entries, db.kinds, setDb, navigateTo],
  );

  // Navigation items (dynamically adapt to story feature switches & desktop sidebar customization)
  const [chromeHidden, setChromeHidden] = usePersistentState(STORAGE_KEYS.chromeHidden, false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setChromeHidden((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setChromeHidden]);

  // Global desktop keyboard shortcuts (Search, Undo/Redo, Chapter Scrub, Quick Capture, Back/Forward, Help ?)
  useEffect(() => {
    const hasBlockingModal =
      captureModal.open ||
      searchOpen ||
      shortcutsOpen ||
      cloudModalOpen ||
      appearanceDrawerOpen ||
      storySwitcherOpen ||
      Boolean(capturePortraitModal) ||
      Boolean(pendingCoverCrop) ||
      Boolean(peekEntryId);

    const stepChapterBy = (delta: number) => {
      const maxCh = getEffectiveMaxChapter(activeStory, index);
      const baseCh = route === 'chapter' ? openChapterNum : activeStory.viewChapter;
      const nextCh = clampChapterForSpoilerLock(
        activeStory,
        Math.max(0, Math.min(maxCh, baseCh + delta)),
      );
      if (nextCh === baseCh) return;
      handleChangeViewChapter(nextCh, false);
      if (route === 'chapter') {
        setOpenChapterNum(nextCh);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveGlobalShortcut(e, {
        isEditableTarget: isEditableKeyboardTarget(e.target),
        hasBlockingModal,
      });
      if (!action) return;

      switch (action) {
        case 'toggle_search':
          e.preventDefault();
          setSearchOpen((v) => !v);
          break;
        case 'undo':
          if (canUndo) {
            e.preventDefault();
            handleUndo();
          }
          break;
        case 'redo':
          if (canRedo) {
            e.preventDefault();
            handleRedo();
          }
          break;
        case 'open_shortcuts':
          e.preventDefault();
          setShortcutsOpen(true);
          break;
        case 'open_capture':
          e.preventDefault();
          setCaptureModal({
            open: true,
            chapter: route === 'chapter' ? openChapterNum : activeStory.viewChapter,
          });
          break;
        case 'chapter_prev':
          e.preventDefault();
          stepChapterBy(-1);
          break;
        case 'chapter_next':
          e.preventDefault();
          stepChapterBy(1);
          break;
        case 'chapter_prev_10':
          e.preventDefault();
          stepChapterBy(-10);
          break;
        case 'chapter_next_10':
          e.preventDefault();
          stepChapterBy(10);
          break;
        case 'nav_back':
          if (canNavBack) {
            e.preventDefault();
            handleNavBack();
          }
          break;
        case 'nav_forward':
          if (canNavForward) {
            e.preventDefault();
            handleNavForward();
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    captureModal.open,
    searchOpen,
    shortcutsOpen,
    cloudModalOpen,
    appearanceDrawerOpen,
    storySwitcherOpen,
    capturePortraitModal,
    pendingCoverCrop,
    peekEntryId,
    activeStory,
    index,
    route,
    openChapterNum,
    handleChangeViewChapter,
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    canNavBack,
    canNavForward,
    handleNavBack,
    handleNavForward,
  ]);

  const navItems = useMemo(() => {
    const items: Array<{
      id: AppRoute;
      label: string;
      group: 'explore' | 'record' | 'workshop';
      icon: React.ReactNode;
      badge?: number;
    }> = [
      { id: 'overview', label: 'Overview', group: 'explore', icon: <Home className="h-4 w-4" /> },
      { id: 'library', label: 'Library', group: 'explore', icon: <Library className="h-4 w-4" /> },
    ];
    if (activeStory.features.atlas !== false) {
      items.push({ id: 'atlas', label: 'Maps', group: 'explore', icon: <MapIcon className="h-4 w-4" /> });
    }
    if (activeStory.features.pictures !== false) {
      items.push({ id: 'gallery', label: 'Gallery', group: 'explore', icon: <Images className="h-4 w-4" /> });
    }
    if (activeStory.features.map) {
      items.push({ id: 'map', label: 'Mindmap', group: 'explore', icon: <GitBranch className="h-4 w-4" /> });
    }
    if (activeStory.features.chart) {
      items.push({ id: 'chart', label: 'Timeline', group: 'explore', icon: <CalendarRange className="h-4 w-4" /> });
    }
    items.push({ id: 'folio', label: 'Folio', group: 'explore', icon: <BarChart3 className="h-4 w-4" /> });
    items.push({ id: 'capture', label: 'Capture', group: 'record', icon: <Wand2 className="h-4 w-4" /> });
    if (activeStory.features.inbox) {
      items.push({
        id: 'inbox',
        label: 'Inbox',
        group: 'record',
        icon: <InboxIcon className="h-4 w-4" />,
        badge: inboxCount > 0 ? inboxCount : undefined,
      });
    }
    items.push({
      id: 'logs',
      label: 'Log',
      group: 'record',
      icon: <ScrollText className="h-4 w-4" />,
    });
    items.push({ id: 'console', label: 'Console', group: 'workshop', icon: <Terminal className="h-4 w-4" /> });
    items.push({ id: 'settings', label: 'Studio', group: 'workshop', icon: <Settings className="h-4 w-4" /> });
    return items;
  }, [activeStory.features, inboxCount]);

  const desktopNavItems = useMemo(() => {
    const configured = activeStory.navConfig?.desktopTabs;
    if (!configured || configured.length === 0) return navItems;
    const alias: Partial<Record<string, AppRoute>> = {
      dump: 'console',
    };
    const isLegacyConfig = configured.includes('dump');
    const byId = new Map(navItems.map((item) => [item.id, item]));
    const ordered: typeof navItems = [];
    const seen = new Set<AppRoute>();
    if (isLegacyConfig && byId.has('overview') && !configured.includes('overview')) {
      ordered.push(byId.get('overview')!);
      seen.add('overview');
    }
    for (const rawId of configured) {
      const id = alias[rawId] ?? (rawId as AppRoute);
      const item = byId.get(id);
      if (item && !seen.has(id)) {
        ordered.push(item);
        seen.add(id);
      }
    }
    // Safety guard: always keep Library and Studio reachable
    if (!seen.has('library') && byId.has('library')) {
      ordered.unshift(byId.get('library')!);
    }
    if (!seen.has('settings') && byId.has('settings')) {
      ordered.push(byId.get('settings')!);
    }
    return ordered.length > 0 ? ordered : navItems;
  }, [activeStory.navConfig?.desktopTabs, navItems]);

  const memoizedSidebarNav = useMemo(() => {
    const sidebarSections: ReadonlyArray<{
      key: 'explore' | 'record' | 'workshop';
      label: string;
    }> = [
      { key: 'explore', label: 'Explore' },
      { key: 'record', label: 'Record' },
      { key: 'workshop', label: 'Workshop' },
    ];
    const isItemActive = (itemId: AppRoute) =>
      route === itemId ||
      (itemId === 'library' && (route === 'entry' || route === 'chapter')) ||
      (itemId === 'console' && route === 'dump');
    const toggleSidebarGroup = (key: 'explore' | 'record' | 'workshop') => {
      setCollapsedSidebarGroups((prev) => ({
        ...prev,
        [key]: !prev[key],
      }));
    };
    return (
      <nav className="flex flex-col w-full" aria-label="Primary navigation">
        {sidebarSections.map((section, sectionIdx) => {
          const sectionItems = desktopNavItems.filter((item) => item.group === section.key);
          if (sectionItems.length === 0) return null;
          const isGroupCollapsed = !sidebarCollapsed && Boolean(collapsedSidebarGroups[section.key]);
          const groupHasActive = sectionItems.some((item) => isItemActive(item.id));
          const groupBadgeSum = sectionItems.reduce((sum, item) => sum + (item.badge ?? 0), 0);

          return (
            <div
              key={section.key}
              className={`flex flex-col gap-0.5 ${
                sectionIdx > 0
                  ? sidebarCollapsed
                    ? 'mt-2.5 pt-2.5 border-t border-[var(--border)]/80 items-center'
                    : 'mt-3 pt-3 border-t border-[var(--border)]/75'
                  : ''
              }`}
            >
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => toggleSidebarGroup(section.key)}
                  aria-expanded={!isGroupCollapsed}
                  className="group mb-1 flex items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-[var(--surface-subtle)]/70 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {isGroupCollapsed ? (
                      <ChevronRight className="h-3 w-3 text-[var(--ink-muted)]/75 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-[var(--ink-muted)]/75 shrink-0" />
                    )}
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-muted)] group-hover:text-[var(--ink)] transition-colors">
                      {section.label}
                    </span>
                    {isGroupCollapsed && groupHasActive && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0"
                        aria-label="Active section"
                      />
                    )}
                  </span>
                  <span className="text-[10px] font-mono-code tabular-nums text-[var(--ink-muted)]/75">
                    {isGroupCollapsed && groupBadgeSum > 0
                      ? `${groupBadgeSum}`
                      : isGroupCollapsed
                        ? `${sectionItems.length}`
                        : ''}
                  </span>
                </button>
              )}

              {!isGroupCollapsed &&
                sectionItems.map((item) => {
                  const active = isItemActive(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={sidebarCollapsed ? `${section.label} · ${item.label}` : undefined}
                      onClick={() => handleNavigateRoute(item.id)}
                      className={`relative flex items-center rounded-lg border transition-all cursor-pointer ${
                        sidebarCollapsed
                          ? 'justify-center p-2 w-10'
                          : 'justify-between px-2.5 py-1.5 text-[13.5px]'
                      } ${
                        active
                          ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-[var(--shadow-card)]'
                          : 'border-transparent text-[var(--ink-muted)] font-medium hover:bg-[var(--surface-subtle)]/80 hover:text-[var(--ink)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <span className={active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}>
                          {item.icon}
                        </span>
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && item.badge !== undefined && (
                        <span className="text-xs font-mono-code font-semibold tabular-nums text-[var(--accent)]">
                          {item.badge}
                        </span>
                      )}
                      {sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                      )}
                    </button>
                  );
                })}
            </div>
          );
        })}
      </nav>
    );
  }, [desktopNavItems, route, sidebarCollapsed, collapsedSidebarGroups, setCollapsedSidebarGroups, handleNavigateRoute]);

  const otherStoriesWithMemory = useMemo(() => {
    return dbRef.current.stories
      .filter((s) => s.deletedAt === null && s.id !== activeStory.id)
      .map((s) => ({
        id: s.id,
        name: s.name,
        emoji: s.emoji,
        learnedCount: Object.keys(s.mathMemory?.tokenRelationWeights ?? {}).length,
      }))
      .filter((s) => s.learnedCount > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyMetadataSignature, activeStory.id]);

  const showSlider =
    route === 'overview' ||
    route === 'library' ||
    route === 'entry' ||
    route === 'map' ||
    route === 'atlas' ||
    route === 'gallery' ||
    route === 'folio' ||
    route === 'chart';

  const activeWorkspaceSettings = getEffectiveWorkspaceSettings(activeStory);

  const storyUsedColors = useMemo(
    () => collectStoryUsedColors(storyKinds, storyRelations, storyMaps),
    [storyKinds, storyRelations, storyMaps],
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    },
    [],
  );

  const handleSaveKind = useCallback(
    (kind: Kind, isNew: boolean) => {
      commitDb(
        (prev) => ({
          ...prev,
          kinds: isNew
            ? [...prev.kinds, kind]
            : prev.kinds.map((k) => (k.id === kind.id ? kind : k)),
        }),
        isNew ? `Created kind "${kind.name}"` : `Updated kind "${kind.name}"`,
      );
      showUndo(isNew ? `Created kind "${kind.name}"` : `Updated "${kind.name}"`);
    },
    [commitDb, showUndo],
  );

  const handleSaveRelation = useCallback(
    (rel: RelationType, isNew: boolean) => {
      commitDb(
        (prev) => ({
          ...prev,
          relationTypes: isNew
            ? [...prev.relationTypes, rel]
            : prev.relationTypes.map((r) => (r.id === rel.id ? rel : r)),
        }),
        isNew ? `Created relation "${rel.name}"` : `Updated relation "${rel.name}"`,
      );
      showUndo(isNew ? `Created relation "${rel.name}"` : `Updated "${rel.name}"`);
    },
    [commitDb, showUndo],
  );

  const handleApplyStoryPalette = useCallback(
    (paletteId: string, options: ApplyPaletteOptions & { alsoApplyAccent?: boolean }) => {
      const result = buildPaletteAssignmentsForStory(
        paletteId,
        storyKinds,
        storyRelations,
        options,
      );
      const updatedKindMap = new Map(result.kinds.map((k) => [k.id, k]));
      const updatedRelMap = new Map(result.relationTypes.map((r) => [r.id, r]));
      commitDb(
        (prev) => ({
          ...prev,
          kinds: prev.kinds.map((k) => updatedKindMap.get(k.id) ?? k),
          relationTypes: prev.relationTypes.map((r) => updatedRelMap.get(r.id) ?? r),
          stories: prev.stories.map((st) =>
            st.id === activeStory.id
              ? {
                  ...st,
                  appearance: {
                    ...st.appearance,
                    paletteId: result.palette.id,
                    ...(options.alsoApplyAccent
                      ? { useStoryAccent: true, accentColor: result.palette.accent }
                      : {}),
                  },
                }
              : st,
          ),
        }),
        `Applied "${result.palette.name}" palette`,
      );
      showUndo(`Applied "${result.palette.name}" palette`);
    },
    [activeStory.id, storyKinds, storyRelations, commitDb, showUndo],
  );

  const handleAutoStyleRelationsSemantic = useCallback(() => {
    const result = buildPaletteAssignmentsForStory(
      activeStory.appearance?.paletteId ?? 'archival',
      storyKinds,
      storyRelations,
      { applyKinds: false, applyRelations: true, applyRelationLineStyles: true },
    );
    const updatedRelMap = new Map(result.relationTypes.map((r) => [r.id, r]));
    commitDb(
      (prev) => ({
        ...prev,
        relationTypes: prev.relationTypes.map((r) => updatedRelMap.get(r.id) ?? r),
      }),
      'Auto-styled relations by meaning',
    );
    showUndo('Auto-styled relations by meaning');
  }, [activeStory.appearance?.paletteId, storyKinds, storyRelations, commitDb, showUndo]);

  const commandPaletteActions = useMemo<CommandPaletteActions>(
    () => ({
      onNavigate: (r) => handleNavigateRoute(r),
      onJumpChapter: (ch) => handleChangeViewChapter(ch, false),
      onToggleSpoilerLock: () => handleToggleSpoilerLock(),
      onCycleFogOfWar: () => handleCycleFogOfWar(),
      onCycleTheme: () => {
        const order: ThemeMode[] = ['light', 'sepia', 'dark', 'amoled'];
        const next = order[(order.indexOf(db.settings.theme) + 1) % order.length];
        setDb((prev) => ({ ...prev, settings: { ...prev.settings, theme: next } }));
      },
      onOpenStorySwitcher: () => setStorySwitcherOpen(true),
      onOpenCompareDiff: () => handleOpenCompareDiff(),
      theme: db.settings.theme,
    }),
    [
      db.settings.theme,
      handleChangeViewChapter,
      handleCycleFogOfWar,
      handleNavigateRoute,
      handleOpenCompareDiff,
      handleToggleSpoilerLock,
      setDb,
    ],
  );

  const collectBlobsForArchive = useCallback(
    async (keys: Set<string>): Promise<ArchiveMediaBlob[]> => {
      if (keys.size === 0) return [];
      const stored = await listAllStoredBlobs();
      const byKey = new Map(stored.map((b) => [b.key, b]));
      const out: ArchiveMediaBlob[] = [];
      for (const key of keys) {
        const rec = byKey.get(key) ?? (await loadMediaBlob(key));
        if (!rec?.blob) continue;
        const buf = new Uint8Array(await rec.blob.arrayBuffer());
        out.push({
          key,
          bytes: buf,
          mimeType: rec.mimeType || rec.blob.type || 'image/webp',
          width: rec.width,
          height: rec.height,
        });
      }
      return out;
    },
    [],
  );

  const handleExportFullZip = useCallback(async () => {
    try {
      const currentDb = dbRef.current;
      const requiredKeys = collectActiveMediaBlobKeys(currentDb);
      const blobs = await collectBlobsForArchive(requiredKeys);
      const zipBytes = buildFullDatabaseZip(currentDb, blobs);
      downloadBinaryFile(
        `chronicle-complete-backup-${new Date().toISOString().slice(0, 10)}.zip`,
        zipBytes,
        'application/zip',
      );
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastBackupAt: Date.now(),
          lastBackupFormat: 'zip',
        },
      }));
      setBackupNudgeState(resetBackupNudgeAfterSave());
      setStorageErrorMsg(null);
      showToast(
        `Exported complete .zip backup (${blobs.length} image${blobs.length === 1 ? '' : 's'} included)`,
      );
    } catch {
      showToast('Could not build complete .zip backup');
    }
  }, [collectBlobsForArchive, setDb, showToast]);

  const handleExportSingleStoryZip = useCallback(async () => {
    try {
      const currentDb = dbRef.current;
      const bundle = extractSingleStoryBundle(currentDb, activeStory.id);
      if (!bundle) {
        showToast('Could not find active story');
        return;
      }
      const keys = collectStoryMediaBlobKeys(currentDb, activeStory.id);
      const blobs = await collectBlobsForArchive(keys);
      const zipBytes = buildSingleStoryZip(bundle, blobs);
      const slug =
        activeStory.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'story';
      downloadBinaryFile(
        `${slug}-story-backup-${new Date().toISOString().slice(0, 10)}.zip`,
        zipBytes,
        'application/zip',
      );
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastBackupAt: Date.now(),
          lastBackupFormat: 'story_zip',
        },
      }));
      setBackupNudgeState(resetBackupNudgeAfterSave());
      showToast(
        `Exported "${activeStory.name}" (.zip with ${blobs.length} image${blobs.length === 1 ? '' : 's'})`,
      );
    } catch {
      showToast('Could not export story .zip');
    }
  }, [activeStory.id, activeStory.name, collectBlobsForArchive, setDb, showToast]);

  const handleExportSingleStoryJson = useCallback(async () => {
    try {
      const currentDb = dbRef.current;
      const bundle = extractSingleStoryBundle(currentDb, activeStory.id);
      if (!bundle) {
        showToast('Could not find active story');
        return;
      }
      const includeImages = currentDb.settings.mediaIncludeInExport === true;
      let payload = bundle;
      if (includeImages) {
        const hydratedMedia = await Promise.all(
          bundle.media.map(async (m) => {
            if (m.deletedAt !== null || !m.blobKey || m.dataUrl) return m;
            const stored = await loadMediaBlob(m.blobKey);
            if (!stored) return m;
            const dataUrl = await blobToDataUrl(stored.blob);
            return { ...m, dataUrl };
          }),
        );
        const hydratedMaps = await Promise.all(
          bundle.storyMaps.map(async (sm) => {
            if (sm.deletedAt !== null || !sm.imageBlobKey || sm.imageDataUrl) return sm;
            const stored = await loadMediaBlob(sm.imageBlobKey);
            if (!stored) return sm;
            const imageDataUrl = await blobToDataUrl(stored.blob);
            return { ...sm, imageDataUrl };
          }),
        );
        payload = { ...bundle, media: hydratedMedia, storyMaps: hydratedMaps };
      } else {
        payload = {
          ...bundle,
          media: bundle.media.map((m) => (m.blobKey ? { ...m, dataUrl: '' } : m)),
          storyMaps: bundle.storyMaps.map((sm) =>
            sm.imageBlobKey ? { ...sm, imageDataUrl: undefined } : sm,
          ),
        };
      }
      const slug =
        activeStory.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'story';
      downloadTextFile(
        `${slug}-story-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(payload, null, 2),
      );
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastBackupAt: Date.now(),
          lastBackupFormat: 'story_json',
        },
      }));
      setBackupNudgeState(resetBackupNudgeAfterSave());
      showToast(`Exported "${activeStory.name}" (.json)`);
    } catch {
      showToast('Could not export story JSON');
    }
  }, [activeStory.id, activeStory.name, setDb, showToast]);

  const hydrateInlineMediaIntoStore = useCallback(
    async (
      mediaList: MediaItem[],
      mapList: StoryMap[],
    ): Promise<{ media: MediaItem[]; storyMaps: StoryMap[] }> => {
      const cleanedMedia = await Promise.all(
        mediaList.map(async (m) => {
          if (isSafeImageDataUrl(m.dataUrl)) {
            const key = m.blobKey || `portrait_${m.id}`;
            try {
              const blob = await dataUrlToBlob(m.dataUrl);
              await saveMediaBlob(key, blob, {
                mimeType: m.mimeType || blob.type || 'image/webp',
                width: m.width ?? 0,
                height: m.height ?? 0,
              });
              return { ...m, blobKey: key, byteSize: blob.size, dataUrl: '' };
            } catch {
              return m;
            }
          }
          if (m.dataUrl && m.dataUrl.startsWith('data:')) {
            return { ...m, dataUrl: '' };
          }
          return m;
        }),
      );
      const cleanedMaps = await Promise.all(
        mapList.map(async (sm) => {
          if (sm.imageDataUrl && isSafeImageDataUrl(sm.imageDataUrl)) {
            const key = sm.imageBlobKey || `map_${sm.id}`;
            try {
              const blob = await dataUrlToBlob(sm.imageDataUrl);
              await saveMediaBlob(key, blob, {
                mimeType: blob.type || 'image/webp',
                width: sm.imageWidth ?? 0,
                height: sm.imageHeight ?? 0,
              });
              return {
                ...sm,
                imageBlobKey: key,
                imageByteSize: blob.size,
                imageDataUrl: undefined,
              };
            } catch {
              return sm;
            }
          }
          if (sm.imageDataUrl && sm.imageDataUrl.startsWith('data:')) {
            return { ...sm, imageDataUrl: undefined };
          }
          return sm;
        }),
      );
      return { media: cleanedMedia, storyMaps: cleanedMaps };
    },
    [],
  );

  const handleImportJsonText = useCallback(
    async (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as unknown;

        // 1. Single-story JSON bundle -> non-destructive merge into existing library
        if (isSingleStoryBundle(parsed)) {
          await captureSafetySnapshot(dbRef.current, `Before importing story "${parsed.story.name}"`);
          const { media, storyMaps } = await hydrateInlineMediaIntoStore(
            parsed.media,
            parsed.storyMaps ?? [],
          );
          const mergedRes = mergeSingleStoryBundleIntoDb(dbRef.current, {
            ...parsed,
            media,
            storyMaps,
          });
          setDb(mergedRes.db);
          setSelectedKindId(null);
          navigateTo('library');
          notifyAllMediaKeys();
          showToast(
            mergedRes.importedAsCopy
              ? `Imported "${parsed.story.name}" as a new copy (existing stories kept)`
              : `Imported "${parsed.story.name}" into your library`,
          );
          return;
        }

        // 2. Full database JSON -> migrate & normalize safely (v1..v4+)
        const migrated = migrateAndNormalizeDatabase(parsed, dbRef.current.settings);
        if (!migrated.db) {
          showToast(migrated.error || 'Invalid backup file format');
          return;
        }
        await captureSafetySnapshot(dbRef.current, 'Before JSON backup import');
        const { media, storyMaps } = await hydrateInlineMediaIntoStore(
          migrated.db.media,
          migrated.db.storyMaps ?? [],
        );
        const finalDb: ChronicleDatabase = {
          ...migrated.db,
          userTemplates:
            migrated.db.userTemplates.length > 0
              ? migrated.db.userTemplates
              : dbRef.current.userTemplates,
          userKindPresets:
            (migrated.db.userKindPresets?.length ?? 0) > 0
              ? migrated.db.userKindPresets
              : dbRef.current.userKindPresets,
          userRelationPresets:
            (migrated.db.userRelationPresets?.length ?? 0) > 0
              ? migrated.db.userRelationPresets
              : dbRef.current.userRelationPresets,
          media,
          storyMaps,
        };
        setDb(finalDb);
        setSelectedKindId(null);
        navigateTo('library');
        notifyAllMediaKeys();
        showToast(
          migrated.repairs.length > 0
            ? `Restored backup (${migrated.repairs.length} compatibility repair${migrated.repairs.length === 1 ? '' : 's'})`
            : 'Restored Chronicle backup',
        );
      } catch {
        showToast('Could not parse JSON backup');
      }
    },
    [captureSafetySnapshot, hydrateInlineMediaIntoStore, navigateTo, setDb, showToast],
  );

  const handleImportBackupFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) {
        const text = await file.text();
        await handleImportJsonText(text);
        return;
      }

      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // Detect PKZIP magic bytes (PK\x03\x04) even if filename lacks .zip
        const isZip =
          lower.endsWith('.zip') ||
          (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b);
        if (!isZip) {
          const text = new TextDecoder().decode(bytes);
          await handleImportJsonText(text);
          return;
        }

        const parsed = await parseBackupZip(bytes);
        if (parsed.scope === 'story' && parsed.storyBundle) {
          await captureSafetySnapshot(
            dbRef.current,
            `Before importing story "${parsed.storyBundle.story.name}"`,
          );
          const mergedRes = mergeSingleStoryBundleIntoDb(dbRef.current, parsed.storyBundle);
          for (const item of parsed.mediaBlobs) {
            const targetKey = mergedRes.blobKeyRemap.get(item.key) ?? item.key;
            const blob = new Blob([item.bytes.buffer as ArrayBuffer], { type: item.mimeType });
            await saveMediaBlob(targetKey, blob, {
              mimeType: item.mimeType,
              width: item.width ?? 0,
              height: item.height ?? 0,
            });
          }
          setDb(mergedRes.db);
          setSelectedKindId(null);
          navigateTo('library');
          notifyAllMediaKeys();
          showToast(
            mergedRes.importedAsCopy
              ? `Imported "${parsed.storyBundle.story.name}" as a copy (${parsed.mediaBlobs.length} images)`
              : `Imported "${parsed.storyBundle.story.name}" (${parsed.mediaBlobs.length} images)`,
          );
          return;
        }

        if (parsed.scope === 'full' && parsed.database) {
          await captureSafetySnapshot(dbRef.current, 'Before ZIP backup import');
          for (const item of parsed.mediaBlobs) {
            const blob = new Blob([item.bytes.buffer as ArrayBuffer], { type: item.mimeType });
            await saveMediaBlob(item.key, blob, {
              mimeType: item.mimeType,
              width: item.width ?? 0,
              height: item.height ?? 0,
            });
          }
          setDb(parsed.database);
          setSelectedKindId(null);
          navigateTo('library');
          notifyAllMediaKeys();
          showToast(
            `Restored complete .zip backup (${parsed.mediaBlobs.length} image${parsed.mediaBlobs.length === 1 ? '' : 's'})`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not read backup archive';
        showToast(msg);
      }
    },
    [captureSafetySnapshot, handleImportJsonText, navigateTo, setDb, showToast],
  );

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--canvas)] text-[var(--ink)]">
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <BookOpen className="h-5 w-5" />
          </div>
          <span className="font-display text-sm font-medium tracking-tight text-[var(--ink-muted)]">
            Opening Chronicle…
          </span>
        </div>
      </div>
    );
  }

  // Dedicated compact Quick-Capture window for Android's system-wide Floating Arrow Service (?overlay=1)
  if (launchParams.isOverlayWindow) {
    const openInMainApp = (targetRoute?: AppRoute, targetEntryId?: string) => {
      const bridge = getAndroidBridge();
      if (bridge?.openMainApp) {
        bridge.openMainApp(targetRoute ?? 'library', targetEntryId ?? '');
        bridge.collapseOverlay?.();
      } else {
        const params = new URLSearchParams();
        if (targetRoute) params.set('route', targetRoute);
        if (targetEntryId) params.set('entryId', targetEntryId);
        const query = params.toString();
        window.location.href = query ? `/?${query}` : '/';
      }
    };

    return (
      <div className="h-screen w-screen overflow-hidden bg-[var(--surface)] text-[var(--ink)]">
        <Suspense fallback={null}>
        <FloatingArrowOverlay
          standaloneWindow
          stories={db.stories}
          activeStory={activeStory}
          kinds={storyKinds}
          relationTypes={storyRelations}
          entries={storyEntries}
          media={storyMedia}
          index={index}
          side={db.settings.floatingArrowSide}
          yPercent={db.settings.floatingArrowYPercent}
          opacity={db.settings.floatingArrowOpacity}
          shape={db.settings.floatingArrowShape}
          size={db.settings.floatingArrowSize}
          color={db.settings.floatingArrowColor}
          compactMode={db.settings.floatingArrowCompact}
          onUpdatePosition={(side, yPercent) =>
            setDb((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                floatingArrowSide: side,
                floatingArrowYPercent: yPercent,
              },
            }))
          }
          onToggleCompact={() =>
            setDb((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                floatingArrowCompact: !prev.settings.floatingArrowCompact,
              },
            }))
          }
          onSelectStory={handleSelectStory}
          onApplyPlan={handleApplyPlan}
          onSaveQuickNote={handleSaveQuickNote}
          onCreateRelationInline={handleCreateRelationInline}
          onLinkIdentity={handleLinkIdentity}
          onOpenDumpInApp={() => openInMainApp('dump')}
          onOpenEntryInApp={(id) => openInMainApp('entry', id)}
          onOpenOverlaySettings={() => openInMainApp('settings')}
          onOpenPortraitModal={(entryId, ch) =>
            setCapturePortraitModal({ entryId, chapter: ch })
          }
          onAttachBatchPortraits={handleAttachBatchPortraits}
          capturePresets={activeStory.capturePresets ?? []}
          onSaveCapturePresets={(presets: CapturePreset[]) =>
            updateActiveStory({ capturePresets: presets })
          }
          organicActions={organicActions}
          onOpenFullApp={() => openInMainApp('library')}
          onCollapseStandalone={() => {
            const bridge = getAndroidBridge();
            if (bridge?.collapseOverlay) {
              bridge.collapseOverlay();
            } else if (window.parent !== window) {
              window.parent.postMessage({ type: 'chronicle-overlay-collapse' }, '*');
            } else {
              window.location.href = '/';
            }
          }}
        />
        </Suspense>

        {capturePortraitModal && (() => {
          const pEntry = storyEntries.find(
            (e) => e.id === capturePortraitModal.entryId && e.deletedAt === null,
          );
          const pKind = pEntry ? storyKinds.find((k) => k.id === pEntry.kindId) : null;
          if (!pEntry || !pKind) return null;
          const allForEntry = storyMedia.filter(
            (m) => m.entryId === pEntry.id && m.deletedAt === null,
          );
          const visibleForEntry = allForEntry.filter(
            (m) => m.chapter === 0 || m.chapter <= activeStory.viewChapter,
          );
          const hiddenFutureCount = allForEntry.length - visibleForEntry.length;
          const snapForEntry = getEntrySnapshot(
            index,
            new Map(storyEntries.map((e) => [e.id, e])),
            new Map(storyKinds.map((k) => [k.id, k])),
            pEntry.id,
            activeStory.viewChapter,
          );
          return (
            <Suspense fallback={null}>
              <PortraitModal
                open={true}
                onClose={() => setCapturePortraitModal(null)}
                story={activeStory}
                entry={pEntry}
                kind={pKind}
                entryMedia={visibleForEntry}
                activeMediaId={snapForEntry?.pictureId ?? null}
                initialChapter={capturePortraitModal.chapter}
                hiddenFutureCount={hiddenFutureCount}
                settings={db.settings}
                onSavePortrait={async (payload) => {
                  await handleSavePortrait(pEntry.id, payload);
                }}
                onDeletePortrait={handleDeletePortrait}
                onJumpToChapter={(ch) => {
                  setCapturePortraitModal(null);
                  handleChangeViewChapter(ch, false);
                }}
              />
            </Suspense>
          );
        })()}

        {undoBanner && (
          <div className="fixed bottom-3 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--ink)] px-3 py-2 text-xs font-medium text-[var(--canvas)] shadow-xl max-w-[92vw]">
            <span className="truncate">{undoBanner.label}</span>
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
          </div>
        )}

        {toastMsg && !undoBanner && (
          <div className="chronicle-toast-enter fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[var(--border)] bg-[var(--ink)] px-3 py-1.5 text-xs font-medium text-[var(--canvas)] shadow-lg">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <HoverPreviewProvider
      enabled={activeWorkspaceSettings.enableHoverPreviews}
      story={activeStory}
      kinds={storyKinds}
      relationTypes={storyRelations}
      entries={storyEntries}
      media={storyMedia}
      index={index}
    >
    <div className={`${route === 'map' ? 'h-dvh overflow-hidden' : 'min-h-screen'} flex flex-col bg-[var(--canvas)] text-[var(--ink)]`}>
      {chromeHidden && (
        <button
          type="button"
          onClick={() => setChromeHidden(false)}
          aria-label="Show top bar"
          title="Show top bar (Ctrl+Shift+F)"
          className="fixed right-3 top-0 z-40 rounded-b-lg border border-t-0 border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[var(--ink-muted)] shadow-sm cursor-pointer"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      )}
      {/* Top Application Header */}
      <header hidden={chromeHidden} className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-5">
          {/* Brand + Story Switcher (sidebar is desktop-only; mobile navigates via bottom bar) */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => {
                navigateTo('overview');
              }}
              className="hidden sm:flex items-center gap-2.5 pr-3 border-r border-[var(--border)] cursor-pointer group shrink-0"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform group-hover:scale-105">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="font-display text-[17px] font-semibold tracking-tight text-[var(--ink)]">
                Chronicle
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStorySwitcherOpen(true)}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] transition-colors min-w-0 max-w-full cursor-pointer"
              title="Switch or create story"
            >
              <span className="text-base leading-none shrink-0">{activeStory.emoji}</span>
              <span className="truncate max-w-[160px] sm:max-w-[220px]">{activeStory.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            </button>
          </div>

          {/* Right Controls: Page Back/Forward, Data Undo/Redo, Search, Primary + Capture */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Page Navigation Back & Forward (desktop/tablet; phones use bottom bar & in-page back) */}
            <div
              className="hidden sm:inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--canvas)]/75 overflow-hidden"
              role="group"
              aria-label="Page navigation history"
            >
              <button
                type="button"
                onClick={handleNavBack}
                disabled={!canNavBack}
                aria-label={canNavBack ? `Back to ${backNavLabel}` : 'Back'}
                title={canNavBack ? `Back to ${backNavLabel}` : 'No previous page'}
                className="p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />
              <button
                type="button"
                onClick={handleNavForward}
                disabled={!canNavForward}
                aria-label={canNavForward ? `Forward to ${forwardNavLabel}` : 'Forward'}
                title={canNavForward ? `Forward to ${forwardNavLabel}` : 'No forward page'}
                className="p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Data Undo & Redo (distinct curved icons; shown on mobile only when edits exist) */}
            <div
              className={`${
                canUndo || canRedo ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center rounded-lg border border-[var(--border)] bg-[var(--canvas)]/75 overflow-hidden`}
              role="group"
              aria-label="Edit undo and redo"
            >
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                aria-label="Undo edit"
                title={lastUndoLabel ? `Undo: ${lastUndoLabel} (Ctrl+Z)` : 'Nothing to undo (Ctrl+Z)'}
                className="p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                aria-label="Redo edit"
                title={nextRedoLabel ? `Redo: ${nextRedoLabel} (Ctrl+Shift+Z)` : 'Nothing to redo (Ctrl+Shift+Z)'}
                className="p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Quick Appearance & Palettes Drawer Toggle */}
            <button
              type="button"
              onClick={() => setAppearanceDrawerOpen(true)}
              aria-label="Appearance and palettes"
              title="Appearance & Palettes"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--canvas)]/75 p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>

            {/* Unified Sync Button (Stories on GitHub + Images on Google Drive) */}
            {(() => {
              const anySyncConnected = Boolean(ghConfig || driveConnected);
              const isBusySync =
                ghSyncState === 'syncing' || ghSyncState === 'checking' || driveSyncing;
              const hasError = ghSyncState === 'error' || Boolean(driveError);
              const providerLabel =
                ghConfig && driveConnected
                  ? 'GitHub + Drive'
                  : ghConfig
                    ? 'GitHub Vault'
                    : 'Google Drive';
              return (
                <button
                  type="button"
                  onClick={() => setCloudModalOpen(true)}
                  aria-label="Sync"
                  title={
                    anySyncConnected
                      ? `${providerLabel} (${isBusySync ? 'Syncing…' : ghSyncState === 'needs_choice' ? 'Choose vault or local copy' : hasError ? 'Sync issue' : 'Up to date'})`
                      : 'Sync (GitHub stories + Google Drive images)'
                  }
                  className="relative inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--canvas)]/75 p-1.5 sm:px-2 sm:py-1.5 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  {anySyncConnected && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--surface)] ${
                        isBusySync
                          ? 'bg-[var(--accent)] animate-pulse'
                          : ghSyncState === 'needs_choice'
                          ? 'bg-amber-500'
                          : hasError
                          ? 'bg-red-500'
                          : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </button>
              );
            })()}

            {/* In-App PWA Install Prompt (hidden automatically once installed) */}
            <PWAInstallButton compact />

            {/* Search Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)]/75 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              aria-label="Search entries"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden lg:inline rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                ⌘K
              </kbd>
            </button>

            {/* Primary Capture CTA */}
            <button
              type="button"
              onClick={() => setCaptureModal({ open: true })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)] active:scale-[0.99] transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Capture</span>
            </button>
            <button
              type="button"
              onClick={() => setChromeHidden(true)}
              aria-label="Hide top bar"
              title="Hide top bar (Ctrl+Shift+F)"
              className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* High-visibility Storage Write Error Alert (never fail silently when browser storage is full/blocked) */}
      {storageErrorMsg && (
        <div
          role="alert"
          className="border-b border-red-500/40 bg-red-600/12 px-4 py-2.5 text-xs text-red-950 dark:text-red-100"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{storageErrorMsg}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleExportFullZip();
                }}
                className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Download Emergency Backup (.zip)
              </button>
              <button
                type="button"
                onClick={() => setStorageErrorMsg(null)}
                aria-label="Dismiss storage warning"
                className="rounded-md px-2 py-1 text-[11px] font-medium hover:bg-red-500/15 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Workspace: Persistent 3-Group Left Sidebar (md+) + Content */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 min-h-0">
        {(() => {
          const renderArchivalFooter = () => {
            const latestCh = getEffectiveMaxChapter(activeStory, index);
            const activeCh = activeStory.liveFollow ? latestCh : activeStory.viewChapter;
            const progressPct = Math.max(0, Math.min(100, (activeCh / Math.max(1, latestCh)) * 100));
            return (
              <div className="surface-card rounded-xl p-3 text-xs text-[var(--ink-muted)] flex flex-col gap-1.5 w-full">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm leading-none shrink-0">{activeStory.emoji}</span>
                    <span className="font-display text-[13px] font-semibold text-[var(--ink)] truncate">
                      {activeStory.name}
                    </span>
                  </div>
                  {activeWorkspaceSettings.spoilerLocked && (
                    <Lock
                      className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-label="Spoiler Lock active"
                    />
                  )}
                </div>
                <div className="tabular-nums text-[11.5px]">
                  {storyEntries.filter((e) => e.deletedAt === null).length} entries ·{' '}
                  {index.opsByChapter.length} logged facts
                </div>
                <div className="h-1 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden mt-0.5">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono-code tabular-nums flex items-center justify-between gap-2">
                  <span className="truncate">
                    {activeWorkspaceSettings.spoilerLocked
                      ? `Locked · ${formatUnitLabel(activeStory.vocabulary.unitShort, latestCh)}`
                      : activeStory.liveFollow
                        ? `Latest · ${formatUnitLabel(activeStory.vocabulary.unitShort, latestCh)}`
                        : `At ${formatUnitLabel(activeStory.vocabulary.unitShort, activeStory.viewChapter)} of ${latestCh}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="mt-1 pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                  title="View desktop keyboard shortcuts (?)"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Shortcuts
                  </span>
                  <kbd className="rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 font-mono-code text-[10px] leading-none text-[var(--ink-muted)]">
                    ?
                  </kbd>
                </button>
              </div>
            );
          };

          return (
            <>
              {/* Persistent 3-Group Sidebar (visible on md+ / 768px+, collapsible to 60px icon rail) */}
              <aside
                aria-label="Workspace sidebar"
                className={`hidden md:flex shrink-0 flex-col justify-between gap-4 border-r border-[var(--border)] bg-[var(--surface)]/55 py-3.5 transition-[width,padding] duration-200 ${
                  sidebarCollapsed ? 'w-[60px] px-2 items-center' : 'w-52 lg:w-56 px-3'
                }`}
              >
                <div className="flex flex-col gap-2.5 w-full overflow-y-auto no-scrollbar">
                  <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
                    {!sidebarCollapsed && (
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-muted)]">
                        Workspace
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed((v) => !v)}
                      aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar to icon rail'}
                      title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar to icon rail'}
                      className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                    >
                      {sidebarCollapsed ? (
                        <PanelLeftOpen className="h-3.5 w-3.5" />
                      ) : (
                        <PanelLeftClose className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  {memoizedSidebarNav}
                </div>

                {!sidebarCollapsed && renderArchivalFooter()}
              </aside>
            </>
          );
        })()}

        {/* Main Content Column (reserves room cleanly on desktop when Split Peek Drawer is open) */}
        <div
          className={`flex flex-1 flex-col min-w-0 min-h-0 transition-[padding] duration-200 ${
            peekEntryId ? 'lg:pr-[410px]' : ''
          }`}
        >
          <main className={route === 'map' ? 'flex-1 min-h-0 flex flex-col px-3 py-2' : 'flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-28 md:pb-8'}>
            <div
              key={`${activeStory.id}:${route}:${route === 'entry' ? openEntryId ?? '' : route === 'chapter' ? openChapterNum : ''}`}
              className={`${
                navTransitionDir === 'forward'
                  ? 'chronicle-page-enter-forward'
                  : navTransitionDir === 'back'
                    ? 'chronicle-page-enter-back'
                    : 'chronicle-page-enter'
              } ${route === 'map' ? 'flex-1 min-h-0 flex flex-col' : ''}`}
            >
            <Suspense
              fallback={
                <div className="py-16 text-center text-xs text-[var(--muted)]">
                  Loading view…
                </div>
              }
            >
            {route === 'overview' && (
              <StoryOverviewView
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                storyMaps={storyMaps}
                index={index}
                pendingInboxCount={inboxCount}
                onPeekEntry={(id) => {
                  if (activeWorkspaceSettings.defaultOpenBehavior === 'full') {
                    handleOpenEntry(id);
                  } else {
                    setPeekEntryId(id);
                  }
                }}
                onOpenEntry={handleOpenEntry}
                onNavigate={(r) => handleNavigateRoute(r)}
                onOpenChapterPage={handleOpenChapterPage}
                onAdvanceReadingBookmark={handleAdvanceReadingBookmark}
                onToggleSpoilerLock={() => handleToggleSpoilerLock()}
                onUpdateWorkspaceSettings={handleUpdateWorkspaceSettings}
                onUploadStoryCover={handleUploadStoryCover}
                onRemoveStoryCover={handleRemoveStoryCover}
                onOpenCompareDiff={() => handleOpenCompareDiff()}
                backupNudge={backupNudge}
                onDownloadFullZipBackup={() => void handleExportFullZip()}
                onOpenCloudSync={() => setCloudModalOpen(true)}
                onDismissBackupNudge={() => setBackupNudgeState(dismissBackupNudgeForDays())}
              />
            )}

            {route === 'library' && (
              <LibraryView
                key={activeStory.id}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                notes={storyNotes}
                media={storyMedia}
                index={index}
                settings={db.settings}
                storyColors={storyUsedColors}
                onSaveKind={handleSaveKind}
                organicActions={organicActions}
                showFutureEntries={db.settings.showFutureEntries}
                selectedKindId={selectedKindId}
                onSelectKindId={handleSelectKindId}
                onOpenEntry={handleOpenEntry}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenCaptureForEntry={(id) => setCaptureModal({ open: true, entryId: id })}
                onOpenCaptureBlank={() => setCaptureModal({ open: true })}
                onOpenKindDesigner={() => {
                  setSettingsTab('kinds');
                  navigateTo('settings');
                }}
                onOpenMapForKind={(kid) => {
                  setMapKindFilterId(kid);
                  setMapFocusEntryId(null);
                  navigateTo('map');
                }}
                onOpenChartForKind={(kid) => {
                  setChartKindFilterId(kid);
                  setChartFocusEntryId(null);
                  navigateTo('chart');
                }}
                onOpenChapterPage={handleOpenChapterPage}
                onOpenInbox={() => handleNavigateRoute('inbox')}
                otherStoryEntries={otherStoryEntries}
                onFetchEntryFromStory={(sourceEntryId, targetKindId) => {
                  commitDb(
                    (prev) =>
                      fetchEntryFromAnotherStory(prev, sourceEntryId, activeStory.id, targetKindId)
                        .db,
                    'Imported entry from another story',
                  );
                  showUndo('Imported entry at Ch 0');
                }}
                userKindPresets={db.userKindPresets ?? []}
                onQuickAddKindPreset={(presetId) => {
                  const preset =
                    (db.userKindPresets ?? []).find((p) => p.id === presetId) ??
                    KIND_PRESETS.find((p) => p.id === presetId);
                  if (!preset) return;
                  const usedSigils = new Set(storyKinds.map((k) => k.sigil));
                  const sigil = !usedSigils.has(preset.kind.sigil)
                    ? preset.kind.sigil
                    : SUGGESTED_SIGILS.find((s) => !usedSigils.has(s)) ?? preset.kind.sigil;
                  const newKind: Kind = {
                    ...preset.kind,
                    id: createId('kind'),
                    storyId: activeStory.id,
                    sigil,
                    sort: storyKinds.length,
                    fields: preset.kind.fields.map((f) => ({
                      ...f,
                      choices: f.choices.map((c) => ({ ...c })),
                    })),
                    peekLayout: preset.kind.peekLayout.map((p) => ({ ...p })),
                    sheetLayout: preset.kind.sheetLayout.map((s) => ({ ...s })),
                    inactiveValues: [...preset.kind.inactiveValues],
                    roleOptions: [...preset.kind.roleOptions],
                    captureLayout: [...preset.kind.captureLayout],
                  };
                  commitDb(
                    (prev) => ({ ...prev, kinds: [...prev.kinds, newKind] }),
                    `Added kind "${newKind.name}"`,
                  );
                  showUndo(`Added kind "${newKind.name}" (${newKind.sigil})`);
                }}
                onOpenCaptureCreateKind={(kindId) =>
                  setCaptureModal({ open: true, mode: 'tap', newKindId: kindId })
                }
                onSaveViews={(views: SavedLibraryView[]) =>
                  updateActiveStory({ savedViews: views })
                }
                onRunBulkFormulas={(script, chapter) => {
                  if (script.split('\n').filter((l) => l.trim()).length >= 2) {
                    void captureSafetySnapshot(dbRef.current, `Before bulk / CSV import (${activeStory.name})`);
                  }
                  runQuickFormula(script, chapter, 'tap');
                }}
                onSendEntriesToBatch={(entryIds) =>
                  setCaptureModal({ open: true, mode: 'batch', batchEntryIds: entryIds })
                }
                onOpenDraftsInBatch={(drafts, chapter) =>
                  setCaptureModal({ open: true, mode: 'batch', chapter, batchDrafts: drafts })
                }
                onBulkTogglePin={(entryIds) => {
                  const setIds = new Set(entryIds);
                  const allPinned = storyEntries
                    .filter((e) => setIds.has(e.id))
                    .every((e) => e.pinned);
                  const nextPin = !allPinned;
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) =>
                        setIds.has(e.id) ? { ...e, pinned: nextPin } : e,
                      ),
                    }),
                    nextPin ? `Pinned ${entryIds.length} entries` : `Unpinned ${entryIds.length} entries`,
                  );
                  showUndo(nextPin ? `Pinned ${entryIds.length} entries` : `Unpinned ${entryIds.length} entries`);
                }}
                onBulkToggleMinor={(entryIds) => {
                  const setIds = new Set(entryIds);
                  const allMinor = storyEntries
                    .filter((e) => setIds.has(e.id))
                    .every((e) => e.minor);
                  const nextMinor = !allMinor;
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) =>
                        setIds.has(e.id) ? { ...e, minor: nextMinor } : e,
                      ),
                    }),
                    nextMinor ? `Marked ${entryIds.length} as minor` : `Unmarked ${entryIds.length} minor`,
                  );
                  showUndo(nextMinor ? `Marked ${entryIds.length} as minor` : `Unmarked ${entryIds.length} minor`);
                }}
                onBulkDelete={(entryIds) => {
                  const setIds = new Set(entryIds);
                  const now = Date.now();
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) =>
                        setIds.has(e.id) ? { ...e, deletedAt: now } : e,
                      ),
                    }),
                    `Moved ${entryIds.length} entries to Bin`,
                  );
                  showUndo(`Moved ${entryIds.length} entries to Bin`);
                }}
              />
            )}

            {route === 'entry' && openEntryId && (
              <EntrySheetView
                db={db}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                notes={storyNotes}
                media={storyMedia}
                index={index}
                entryId={openEntryId}
                organicActions={organicActions}
                onBack={handleNavBack}
                backLabel={backNavLabel}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={handleOpenEntry}
                wikiTrail={wikiTrailItems}
                onOpenFolioWithWidget={handleOpenFolioWithWidget}
                onOpenChapterPage={handleOpenChapterPage}
                onOpenCaptureForEntry={(id) => setCaptureModal({ open: true, entryId: id })}
                onUpdateLinkRole={(formula, chapter) =>
                  setCaptureModal({ open: true, formula, chapter })
                }
                onRunQuickFormula={(script, chapter) => runQuickFormula(script, chapter, 'tap')}
                onUpdateEntryRoleHierarchy={(targetEntryId, tiers) =>
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) =>
                        e.id === targetEntryId ? { ...e, roleHierarchy: tiers } : e,
                      ),
                    }),
                    tiers === null
                      ? 'Reset organization role ladder'
                      : 'Updated organization role ladder',
                  )
                }
                onEditStatement={(statementId, formulaText, chapter) =>
                  setCaptureModal({
                    open: true,
                    editingStatement: { statementId, formulaText, chapter },
                  })
                }
                onDeleteStatement={(statementId, cascade) => {
                  commitDb((prev) => {
                    const next = softDeleteStatement(prev, statementId, cascade);
                    const deletedMediaIds = new Set(
                      next.logs
                        .filter((l) => l.deletedAt !== null && l.op === 'PICTURE' && l.payload.mediaId)
                        .map((l) => l.payload.mediaId!),
                    );
                    if (deletedMediaIds.size === 0) return next;
                    const now = Date.now();
                    return {
                      ...next,
                      media: next.media.map((m) =>
                        deletedMediaIds.has(m.id) && m.deletedAt === null
                          ? { ...m, deletedAt: now }
                          : m,
                      ),
                    };
                  }, 'Deleted log statement');
                  showUndo('Moved log statement to Bin');
                }}
                onUndoBatch={(batchId) => {
                  commitDb((prev) => undoBatch(prev, batchId), 'Undid log batch');
                  showUndo('Undid log batch');
                }}
                onShowOnMap={(id) => {
                  setMapFocusEntryId(id);
                  setMapKindFilterId(null);
                  navigateTo('map');
                }}
                onShowOnAtlas={(id) => {
                  setAtlasFocusEntryId(id);
                  navigateTo('atlas');
                }}
                onShowOnChart={(id) => {
                  setChartFocusEntryId(id);
                  setChartKindFilterId(null);
                  navigateTo('chart');
                }}
                onOpenFullGallery={(id) => {
                  setGalleryScopedEntryId(id);
                  navigateTo('gallery');
                }}
                onTogglePin={(id) =>
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e)),
                    }),
                    'Toggled pin',
                  )
                }
                onToggleMinor={(id) =>
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) => (e.id === id ? { ...e, minor: !e.minor } : e)),
                    }),
                    'Toggled minor entry',
                  )
                }
                onRenameEntry={(entryId, payload: RenameEntryPayload) => {
                  const target = storyEntries.find((e) => e.id === entryId);
                  if (!target) return;
                  const entriesByIdMap = new Map(storyEntries.map((e) => [e.id, e]));
                  const currentDisplayName =
                    getEntryNameAt(index, entriesByIdMap, entryId, activeStory.viewChapter, {
                      hideTheories: false,
                    }) || target.name;
                  const nextName = payload.newName.trim();
                  if (!nextName) return;

                  if (payload.mode === 'chapter_change') {
                    const k = storyKinds.find((kd) => kd.id === target.kindId);
                    const ref = k ? formatReference(k.sigil, currentDisplayName) : entryId;
                    const now = Date.now();
                    const batchId = createId('batch');
                    const stmtId = createId('stmt');
                    const ch = Number.isFinite(payload.chapter)
                      ? payload.chapter
                      : activeStory.viewChapter || 1;
                    const isSuspected = payload.certainty === 'suspected';
                    const formulaText = `${isSuspected ? 'MAYBE ' : ''}RENAME(${ref}, ${quoteString(nextName)}${payload.note ? `, note: ${quoteString(payload.note)}` : ''})`;

                    commitDb((prev) => {
                      let nextSeq =
                        prev.logs.reduce(
                          (m, l) => (l.storyId === activeStory.id ? Math.max(m, l.seq) : m),
                          0,
                        ) + 1;
                      const newOps: LogOp[] = [
                        {
                          id: createId('op'),
                          storyId: activeStory.id,
                          chapter: ch,
                          seq: nextSeq++,
                          sub: 0,
                          batchId,
                          statementId: stmtId,
                          op: 'RENAME',
                          entryId,
                          targetId: null,
                          payload: {
                            name: nextName,
                            note: payload.note,
                            certainty: payload.certainty ?? 'confirmed',
                          },
                          source: 'tap',
                          formulaText,
                          createdAt: now,
                          editedAt: null,
                          deletedAt: null,
                        },
                      ];

                      if (
                        payload.keepOldAsAlias &&
                        normalizeName(currentDisplayName) !== normalizeName(nextName)
                      ) {
                        newOps.push({
                          id: createId('op'),
                          storyId: activeStory.id,
                          chapter: ch,
                          seq: nextSeq++,
                          sub: 1,
                          batchId,
                          statementId: createId('stmt'),
                          op: 'ALIAS',
                          entryId,
                          targetId: null,
                          payload: {
                            name: currentDisplayName,
                            certainty: 'confirmed',
                          },
                          source: 'tap',
                          formulaText: `ALIAS(${k ? formatReference(k.sigil, nextName) : ref}, ${quoteString(currentDisplayName)})`,
                          createdAt: now,
                          editedAt: null,
                          deletedAt: null,
                        });
                      }

                      const bumpReading = ch > activeStory.readingChapter;
                      return {
                        ...prev,
                        logs: [...prev.logs, ...newOps],
                        stories: bumpReading
                          ? prev.stories.map((s) =>
                              s.id === activeStory.id
                                ? {
                                    ...s,
                                    readingChapter: Math.max(s.readingChapter, ch),
                                    viewChapter: s.liveFollow ? Math.max(s.viewChapter, ch) : s.viewChapter,
                                  }
                                : s,
                            )
                          : prev.stories,
                      };
                    }, `Renamed "${currentDisplayName}" to "${nextName}" at ${formatUnitLabel(activeStory.vocabulary.unitShort, ch)}`);
                    showUndo(
                      `Logged name "${nextName}" at ${formatUnitLabel(activeStory.vocabulary.unitShort, ch)}`,
                    );
                    return;
                  }

                  // Mode: fix_typo (overwrite base entry name across all chapters)
                  const oldBaseName = target.name;
                  commitDb(
                    (prev) => {
                      const renamedDb = {
                        ...prev,
                        entries: prev.entries.map((e) =>
                          e.id === entryId ? { ...e, name: nextName } : e,
                        ),
                      };
                      if (payload.keepOldAsAlias && oldBaseName !== nextName) {
                        const k = storyKinds.find((kd) => kd.id === target.kindId);
                        if (k) {
                          const ref = formatReference(k.sigil, nextName);
                          const updatedEntries = renamedDb.entries.filter(
                            (e) => e.storyId === activeStory.id,
                          );
                          const plan = compileFormulas(`ALIAS(${ref}, ${quoteString(oldBaseName)})`, {
                            story: activeStory,
                            kinds: storyKinds,
                            relationTypes: storyRelations,
                            entries: updatedEntries,
                            index,
                            defaultChapter: activeStory.readingChapter,
                          });
                          return applyExecutionPlan(renamedDb, activeStory.id, plan, 'tap').db;
                        }
                      }
                      return renamedDb;
                    },
                    `Updated base name to "${nextName}"`,
                  );
                  showUndo(`Updated base name to ${nextName}`);
                }}
                onChangeEntryKind={(entryId, newKindId, fieldMap) => {
                  commitDb(
                    (prev) => changeEntryKindWithMapping(prev, entryId, newKindId, fieldMap ?? {}),
                    'Changed entry kind',
                  );
                  showUndo('Updated entry kind & mapped fields');
                }}
                onMergeEntry={(survivorId, absorbedId, chapter) => {
                  const surv = storyEntries.find((e) => e.id === survivorId);
                  const abs = storyEntries.find((e) => e.id === absorbedId);
                  if (!surv || !abs) return;
                  const sk = storyKinds.find((k) => k.id === surv.kindId);
                  const ak = storyKinds.find((k) => k.id === abs.kindId);
                  if (!sk || !ak) return;
                  runQuickFormula(
                    `MERGE(${formatReference(sk.sigil, surv.name)}, ${formatReference(ak.sigil, abs.name)})`,
                    chapter,
                  );
                }}
                onAddPicture={(entryId, dataUrl, caption, chapter) => {
                  const mediaId = createId('med');
                  const now = Date.now();
                  commitDb((prev) => {
                    const nextSeq = prev.logs.reduce(
                      (m, l) => (l.storyId === activeStory.id ? Math.max(m, l.seq) : m),
                      0,
                    ) + 1;
                    return {
                      ...prev,
                      media: [
                        ...prev.media,
                        {
                          id: mediaId,
                          storyId: activeStory.id,
                          entryId,
                          chapter,
                          dataUrl,
                          caption,
                          createdAt: now,
                          deletedAt: null,
                        },
                      ],
                      logs: [
                        ...prev.logs,
                        {
                          id: createId('op'),
                          storyId: activeStory.id,
                          chapter,
                          seq: nextSeq,
                          sub: 0,
                          batchId: createId('batch'),
                          statementId: createId('stmt'),
                          op: 'PICTURE',
                          entryId,
                          targetId: null,
                          payload: { mediaId, text: caption },
                          source: 'tap',
                          formulaText: `PICTURE(${mediaId})`,
                          createdAt: now,
                          editedAt: null,
                          deletedAt: null,
                        },
                      ],
                    };
                  }, 'Added picture');
                  showUndo('Added picture');
                }}
                onSavePortrait={handleSavePortrait}
                onDeletePortrait={handleDeletePortrait}
                onJumpToChapter={(ch) => handleChangeViewChapter(ch, false)}
                onAddDescription={(entryId, text, chapter, suspected) => {
                  const target = storyEntries.find((e) => e.id === entryId);
                  if (!target) return;
                  const k = storyKinds.find((kd) => kd.id === target.kindId);
                  if (!k) return;
                  const ref = formatReference(k.sigil, target.name);
                  const formula = `${suspected ? 'MAYBE ' : ''}DESC(${ref}, ${quoteString(text)})`;
                  runQuickFormula(formula, chapter, 'tap');
                }}
                onLinkIdentity={handleLinkIdentity}
                onDeleteEntry={(entryId) => {
                  const now = Date.now();
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.map((e) =>
                        e.id === entryId ? { ...e, deletedAt: now } : e,
                      ),
                    }),
                    'Deleted entry',
                  );
                  setOpenEntryId(null);
                  if (canGoBackNav(navHistoryRef.current)) {
                    handleNavBack();
                  } else {
                    navigateTo('library', { replace: true });
                  }
                  showUndo('Moved entry to Bin');
                }}
                onUploadEntryCover={handleUploadEntryCover}
                onRemoveEntryCover={handleRemoveEntryCover}
                onCompareEntry={(id) => handleOpenCompareDiff(id)}
              />
            )}

            {route === 'chapter' && (
              <ChapterPageView
                story={activeStory}
                chapter={openChapterNum}
                kinds={storyKinds}
                entries={storyEntries}
                media={storyMedia}
                notes={storyNotes}
                index={index}
                onBack={handleNavBack}
                backLabel={backNavLabel}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onNavigateChapter={(ch) => setOpenChapterNum(ch)}
                onOpenCaptureAtChapter={(ch) =>
                  setCaptureModal({
                    open: true,
                    chapter: ch,
                  })
                }
                onOpenCastInBatch={(entryIds, ch) =>
                  setCaptureModal({
                    open: true,
                    mode: 'batch',
                    chapter: ch,
                    batchEntryIds: entryIds,
                  })
                }
                onEditStatement={(statementId, formulaText, ch) =>
                  setCaptureModal({
                    open: true,
                    editingStatement: { statementId, formulaText, chapter: ch },
                  })
                }
                onDeleteStatement={(statementId) => {
                  commitDb((prev) => {
                    const next = softDeleteStatement(prev, statementId, false);
                    const deletedMediaIds = new Set(
                      next.logs
                        .filter(
                          (l) =>
                            l.deletedAt !== null && l.op === 'PICTURE' && l.payload.mediaId,
                        )
                        .map((l) => l.payload.mediaId!),
                    );
                    if (deletedMediaIds.size === 0) return next;
                    const now = Date.now();
                    return {
                      ...next,
                      media: next.media.map((m) =>
                        deletedMediaIds.has(m.id) && m.deletedAt === null
                          ? { ...m, deletedAt: now }
                          : m,
                      ),
                    };
                  }, 'Deleted log statement');
                  showUndo('Moved log statement to Bin');
                }}
                onSaveChapterJournal={(ch, title, summary) => {
                  const parts = [`CHAPTER(${quoteString(title || `${activeStory.vocabulary.unitSingular} ${ch}`)}`];
                  if (summary.trim()) parts.push(`, summary: ${quoteString(summary.trim())}`);
                  parts.push(')');
                  runQuickFormula(parts.join(''), ch);
                }}
                onOpenDumpForChapter={(ch) => {
                  handleOpenConsoleTab('extract', ch);
                }}
              />
            )}

            {route === 'capture' && (
              <div className="mx-auto max-w-4xl">
                <div className="mb-4">
                  <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">
                    Capture
                  </h1>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Tap for quick Kind-adapted updates, Batch to log many connected discoveries at
                    once, or Text for formulas.
                  </p>
                </div>
                <CaptureSurface
                  story={activeStory}
                  kinds={storyKinds}
                  relationTypes={storyRelations}
                  entries={storyEntries}
                  media={storyMedia}
                  index={index}
                  draftText={db.drafts[activeStory.id] ?? ''}
                  onDraftChange={(txt) =>
                    setDb((prev) =>
                      (prev.drafts[activeStory.id] ?? '') === txt
                        ? prev
                        : {
                            ...prev,
                            drafts: { ...prev.drafts, [activeStory.id]: txt },
                          },
                    )
                  }
                  recentFormulas={db.recentFormulas[activeStory.id] ?? []}
                  onApplyPlan={handleApplyPlan}
                  onSaveQuickNote={handleSaveQuickNote}
                  onCreateRelationInline={handleCreateRelationInline}
                  onLinkIdentity={handleLinkIdentity}
                  onAssignRole={(role: RoleName, relId: string) =>
                    updateActiveStory({ roleMap: { ...activeStory.roleMap, [role]: relId } })
                  }
                  onEnableFeature={(feat) =>
                    updateActiveStory({ features: { ...activeStory.features, [feat]: true } })
                  }
                  onPeekEntry={(id) => setPeekEntryId(id)}
                  onOpenEntry={(id) => handleOpenEntry(id)}
                  onOpenPortraitModal={(entryId, ch) =>
                    setCapturePortraitModal({ entryId, chapter: ch })
                  }
                  onAttachBatchPortraits={handleAttachBatchPortraits}
                  organicActions={organicActions}
                  capturePresets={activeStory.capturePresets ?? []}
                  onSaveCapturePresets={(presets: CapturePreset[]) =>
                    updateActiveStory({ capturePresets: presets })
                  }
                />
              </div>
            )}

            {route === 'logs' && (
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex-1 min-w-[240px]">
                    <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">
                      Full Log
                    </h1>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Every recorded statement across {activeStory.name}. Click any entry or{' '}
                      {activeStory.vocabulary.unitSingular.toLowerCase()}, filter, edit in place, or
                      restore from the bin.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCaptureModal({ open: true })}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log New Change
                  </button>
                </div>

                <LogStreamList
                    key={activeStory.id}
                    db={db}
                    story={activeStory}
                    kinds={storyKinds}
                    entries={storyEntries}
                    ops={db.logs.filter((l) => l.storyId === activeStory.id)}
                    showFullFilters
                    showDeletedToggle
                    defaultSort="newest"
                    initialPageSize={60}
                    onOpenEntry={handleOpenEntry}
                    onOpenChapterPage={handleOpenChapterPage}
                    onEditStatement={(statementId, formulaText, chapter) =>
                      setCaptureModal({
                        open: true,
                        editingStatement: { statementId, formulaText, chapter },
                      })
                    }
                    onDeleteStatement={(statementId, cascade) => {
                      commitDb((prev) => {
                        const next = softDeleteStatement(prev, statementId, cascade);
                        const deletedMediaIds = new Set(
                          next.logs
                            .filter((l) => l.deletedAt !== null && l.op === 'PICTURE' && l.payload.mediaId)
                            .map((l) => l.payload.mediaId!),
                        );
                        if (deletedMediaIds.size === 0) return next;
                        const now = Date.now();
                        return {
                          ...next,
                          media: next.media.map((m) =>
                            deletedMediaIds.has(m.id) && m.deletedAt === null
                              ? { ...m, deletedAt: now }
                              : m,
                          ),
                        };
                      }, 'Deleted log statement');
                      showUndo('Moved log statement to Bin');
                    }}
                    onRestoreStatement={(statementId) => {
                      commitDb((prev) => {
                        const next = restoreSoftDeletedStatement(prev, statementId);
                        const restoredMediaIds = new Set(
                          next.logs
                            .filter((l) => l.statementId === statementId && l.op === 'PICTURE' && l.payload.mediaId)
                            .map((l) => l.payload.mediaId!),
                        );
                        if (restoredMediaIds.size === 0) return next;
                        return {
                          ...next,
                          media: next.media.map((m) =>
                            restoredMediaIds.has(m.id) ? { ...m, deletedAt: null } : m,
                          ),
                        };
                      }, 'Restored log statement');
                      showUndo('Restored log statement');
                    }}
                    onBulkDeleteStatements={(statementIds, cascade) => {
                      if (statementIds.length === 0) return;
                      commitDb((prev) => {
                        let next = prev;
                        for (const stmtId of statementIds) {
                          next = softDeleteStatement(next, stmtId, cascade);
                        }
                        const deletedMediaIds = new Set(
                          next.logs
                            .filter((l) => l.deletedAt !== null && l.op === 'PICTURE' && l.payload.mediaId)
                            .map((l) => l.payload.mediaId!),
                        );
                        if (deletedMediaIds.size === 0) return next;
                        const now = Date.now();
                        return {
                          ...next,
                          media: next.media.map((m) =>
                            deletedMediaIds.has(m.id) && m.deletedAt === null
                              ? { ...m, deletedAt: now }
                              : m,
                          ),
                        };
                      }, `Deleted ${statementIds.length} log statements`);
                      showUndo(
                        `Moved ${statementIds.length} log ${statementIds.length === 1 ? 'statement' : 'statements'} to Bin`,
                      );
                    }}
                    onBulkRestoreStatements={(statementIds) => {
                      if (statementIds.length === 0) return;
                      commitDb((prev) => {
                        let next = prev;
                        for (const stmtId of statementIds) {
                          next = restoreSoftDeletedStatement(next, stmtId);
                        }
                        const idSet = new Set(statementIds);
                        const restoredMediaIds = new Set(
                          next.logs
                            .filter((l) => idSet.has(l.statementId) && l.op === 'PICTURE' && l.payload.mediaId)
                            .map((l) => l.payload.mediaId!),
                        );
                        if (restoredMediaIds.size === 0) return next;
                        return {
                          ...next,
                          media: next.media.map((m) =>
                            restoredMediaIds.has(m.id) ? { ...m, deletedAt: null } : m,
                          ),
                        };
                      }, `Restored ${statementIds.length} log statements`);
                      showUndo(
                        `Restored ${statementIds.length} log ${statementIds.length === 1 ? 'statement' : 'statements'}`,
                      );
                    }}
                    onBulkChangeChapter={(statementIds, nextChapter) => {
                      if (statementIds.length === 0) return;
                      const idSet = new Set(statementIds);
                      const now = Date.now();
                      commitDb(
                        (prev) => ({
                          ...prev,
                          logs: prev.logs.map((l) =>
                            idSet.has(l.statementId) && l.deletedAt === null
                              ? { ...l, chapter: nextChapter, editedAt: now }
                              : l,
                          ),
                        }),
                        `Moved ${statementIds.length} log statements to ${activeStory.vocabulary.unitShort} ${nextChapter}`,
                      );
                      showUndo(
                        `Moved ${statementIds.length} ${statementIds.length === 1 ? 'statement' : 'statements'} to ${activeStory.vocabulary.unitShort} ${nextChapter}`,
                      );
                    }}
                  onUndoBatch={(batchId) => {
                    commitDb((prev) => undoBatch(prev, batchId), 'Undid log batch');
                    showUndo('Undid log batch');
                  }}
                />
              </div>
            )}

            {route === 'inbox' && (
              <InboxView
                    key={activeStory.id}
                    story={activeStory}
                    kinds={storyKinds}
                    relationTypes={storyRelations}
                    entries={storyEntries}
                    media={storyMedia}
                    notes={storyNotes}
                    proposals={storyProposals}
                    index={index}
                    onSaveQuickNote={handleSaveQuickNote}
                    onMarkNoteProcessed={(noteId) =>
                      setDb((prev) => ({
                        ...prev,
                        notes: prev.notes.map((n) =>
                          n.id === noteId
                            ? { ...n, status: 'processed', processedAt: Date.now() }
                            : n,
                        ),
                      }))
                    }
                    onAttachNoteToEntry={(noteId, entryId, mode = 'note') => {
                      const note = storyNotes.find((n) => n.id === noteId);
                      const entry = storyEntries.find((e) => e.id === entryId);
                      if (!note || !entry) return;
                      const kind = storyKinds.find((k) => k.id === entry.kindId);
                      if (!kind) return;
                      const ref = formatReference(kind.sigil, entry.name);
                      const cmd =
                        mode === 'quote'
                          ? `QUOTE(${ref}, ${quoteString(note.text)})`
                          : mode === 'desc'
                            ? `DESC(${ref}, ${quoteString(note.text)})`
                            : `NOTE(${ref}, ${quoteString(note.text)})`;
                      runQuickFormula(cmd, note.chapter, 'note');
                      setDb((prev) => ({
                        ...prev,
                        notes: prev.notes.map((n) =>
                          n.id === noteId
                            ? {
                                ...n,
                                status: 'processed',
                                processedAt: Date.now(),
                                mentionEntryIds: Array.from(new Set([...n.mentionEntryIds, entryId])),
                              }
                            : n,
                        ),
                      }));
                    }}
                    onDeleteNote={(noteId) => {
                      commitDb(
                        (prev) => ({
                          ...prev,
                          notes: prev.notes.map((n) =>
                            n.id === noteId ? { ...n, deletedAt: Date.now() } : n,
                          ),
                        }),
                        'Deleted note',
                      );
                      showUndo('Moved note to Bin');
                    }}
                    onConvertNoteToFormula={(note) => {
                      setCaptureModal({
                        open: true,
                        formula: note.text,
                        chapter: note.chapter,
                      });
                    }}
                    onMakeEntryFromClip={(text, kindId, chapter, noteId) => {
                      const kind = storyKinds.find((k) => k.id === kindId);
                      if (!kind) return;
                      runQuickFormula(`NEW(${formatReference(kind.sigil, text)})`, chapter, 'note');
                      setDb((prev) => ({
                        ...prev,
                        notes: prev.notes.map((n) =>
                          n.id === noteId
                            ? { ...n, status: 'processed', processedAt: Date.now() }
                            : n,
                        ),
                      }));
                    }}
                    onAcceptProposal={handleAcceptProposal}
                    onRejectProposal={handleRejectProposal}
                    onOpenProposalInCapture={(prop) => {
                      setCaptureModal({
                        open: true,
                        mode: 'text',
                        formula: (prop.formulas ?? []).join('\n'),
                        chapter: prop.chapter,
                      });
                    }}
                    onAcceptHighConfidenceProposals={handleAcceptHighConfidenceProposals}
                    onClearPendingProposals={handleClearPendingProposals}
                    onOpenConsole={() => handleOpenConsoleTab('console')}
                    onPeekEntry={(id) => setPeekEntryId(id)}
                    onOpenChapter={(ch) => handleOpenChapterPage(ch)}
                    onConfirmTheory={(theory: TheoryRecord, ch: UnitNumber) => {
                      if (!theory.confirmFormula) return;
                      runQuickFormula(theory.confirmFormula, ch, 'tap');
                      showToast(
                        `Confirmed theory at ${formatUnitLabel(activeStory.vocabulary.unitShort, ch)}`,
                      );
                    }}
                    onRefuteTheory={(theory: TheoryRecord, ch: UnitNumber, reason: string) => {
                      const noteFormula =
                        reason.trim() && theory.subjectRef
                          ? buildRefutationNoteFormula(theory.subjectRef, reason, theory.summary)
                          : null;
                      if (theory.refuteUnlinkFormula) {
                        const script = noteFormula
                          ? `${theory.refuteUnlinkFormula}\n${noteFormula}`
                          : theory.refuteUnlinkFormula;
                        runQuickFormula(script, ch, 'tap');
                        showUndo(
                          `Refuted theory at ${formatUnitLabel(activeStory.vocabulary.unitShort, ch)}`,
                        );
                      } else {
                        commitDb(
                          (prev) => softDeleteStatement(prev, theory.statementId, false),
                          'Refuted theory',
                        );
                        if (noteFormula) {
                          runQuickFormula(noteFormula, ch, 'tap');
                        }
                        showUndo('Refuted theory (moved suspected statement to Bin)');
                      }
                    }}
                  />
            )}

            {(route === 'console' || route === 'dump') && (
              <MathConsoleView
                key={activeStory.id}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                index={index}
                initialTab={route === 'dump' ? 'extract' : consoleInitialTab}
                pendingProposalsCount={pendingProposalsCount}
                appMemory={db.appMemory}
                onQueueProposal={handleQueueProposal}
                onDismissAuditSuggestion={handleDismissAuditSuggestion}
                onTeachPhrase={handleTeachPhrase}
                onForgetLearnedPhrase={handleForgetLearnedPhrase}
                onRestoreDismissedRule={handleRestoreDismissedRule}
                onResetStoryLearning={handleResetStoryLearning}
                onRecordInteraction={handleRecordConsoleInteraction}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={handleOpenEntry}
                onOpenInbox={() => handleNavigateRoute('inbox')}
                onUpdateMathSettings={(patch: Partial<MathConsoleSettings>) => {
                  updateActiveStory({
                    mathSettings: {
                      ...ensureMathSettings(activeStory.mathSettings),
                      ...patch,
                    },
                  });
                }}
                otherStoriesWithMemory={otherStoriesWithMemory}
                onImportLearnedPhrases={(sourceStoryId) => {
                  const sourceStory = db.stories.find((s) => s.id === sourceStoryId);
                  if (!sourceStory) return 0;
                  const sourceRelNamesById = new Map(
                    db.relationTypes
                      .filter((r) => r.storyId === sourceStoryId)
                      .map((r) => [r.id, r.name]),
                  );
                  const targetRelIdsByNormName = new Map(
                    storyRelations
                      .filter((r) => !r.archived)
                      .map((r) => [r.name.trim().toLowerCase(), r.id]),
                  );
                  const res = importLearnedPhrasesByRelationName(
                    activeStory.mathMemory,
                    sourceStory.mathMemory,
                    sourceRelNamesById,
                    targetRelIdsByNormName,
                  );
                  if (res.importedCount > 0) {
                    updateActiveStory({ mathMemory: res.nextMemory });
                    showToast(`Imported ${res.importedCount} learned phrase weights`);
                  }
                  return res.importedCount;
                }}
                onUpdateSavedQueries={handleUpdateSavedConsoleQueries}
                onOpenFolioWithWidget={handleOpenFolioWithWidget}
                onAddFolioWidget={handleAddFolioWidget}
                onCreateFolioBoard={handleCreateFolioBoard}
                onOpenLibraryWithKind={handleOpenLibraryWithKind}
                onOpenMindmapFocus={handleOpenMindmapFocus}
                onNavigateFromConsole={(action) => {
                  if (action.type === 'set_chapter') {
                    handleChangeViewChapter(action.chapter, false);
                    showToast(`Jumped to ${activeStory.vocabulary.unitShort} ${action.chapter}`);
                  } else if (action.type === 'set_spoiler_lock') {
                    handleUpdateWorkspaceSettings({
                      spoilerLocked: action.locked,
                      spoilerMaxChapter: action.locked
                        ? (action.maxChapter ?? activeStory.viewChapter)
                        : null,
                    });
                    showToast(
                      action.locked
                        ? `Spoiler Lock active at ${activeStory.vocabulary.unitShort} ${action.maxChapter ?? activeStory.viewChapter}`
                        : 'Spoiler Lock disabled',
                    );
                  } else if (action.type === 'navigate') {
                    if (action.focusEntryId && action.route === 'map') {
                      handleOpenMindmapFocus(action.focusEntryId);
                    } else {
                      handleNavigateRoute(action.route);
                    }
                  }
                }}
                batchExtractProps={{
                  initialChapter: dumpInitialChapter,
                  onUpdatePromptTemplate: (tpl, pushHistory) => {
                    const nextHist =
                      pushHistory && activeStory.aiPromptTemplate
                        ? [activeStory.aiPromptTemplate, ...activeStory.aiPromptHistory].slice(0, 5)
                        : activeStory.aiPromptHistory;
                    updateActiveStory({ aiPromptTemplate: tpl, aiPromptHistory: nextHist });
                    showToast('Saved AI prompt template');
                  },
                  onRestorePreviousPrompt: () => {
                    const [prevTpl, ...rest] = activeStory.aiPromptHistory;
                    if (prevTpl !== undefined) {
                      updateActiveStory({ aiPromptTemplate: prevTpl, aiPromptHistory: rest });
                      showToast('Restored previous prompt template');
                    }
                  },
                  onApplyPlan: handleApplyPlan,
                  onSendToInboxProposals: (proposals: InboxProposal[]) => {
                    if (proposals.length === 0) return;
                    setDb((prev) => ({
                      ...prev,
                      stories: prev.stories.map((s) =>
                        s.id === activeStory.id
                          ? {
                              ...s,
                              proposals: [...proposals, ...(s.proposals ?? [])].slice(0, 120),
                            }
                          : s,
                      ),
                    }));
                    showToast(
                      `Sent ${proposals.length} Batch Extract ${proposals.length === 1 ? 'proposal' : 'proposals'} to Inbox`,
                    );
                  },
                  onRecordDumpMetric: (appliedUnedited, appliedEdited, rejected) =>
                    setDb((prev) => ({
                      ...prev,
                      dumpMetrics: [
                        {
                          id: createId('dm'),
                          storyId: activeStory.id,
                          timestamp: Date.now(),
                          appliedUnedited,
                          appliedEdited,
                          rejected,
                        },
                        ...prev.dumpMetrics,
                      ].slice(0, 50),
                    })),
                }}
              />
            )}

            {route === 'folio' && (
              <FolioView
                key={activeStory.id}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                index={index}
                activeBoardIdHint={folioBoardIdHint}
                onUpdateFolio={handleUpdateFolio}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={handleOpenEntry}
                onOpenLibraryWithKind={handleOpenLibraryWithKind}
                onOpenMindmapFocus={handleOpenMindmapFocus}
              />
            )}

            {route === 'map' && (
              <MindmapView
                key={activeStory.id}
                compact={chromeHidden}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                layouts={storyLayouts}
                index={index}
                settings={db.settings}
                storyColors={storyUsedColors}
                onSaveRelation={handleSaveRelation}
                onAutoStyleRelationsSemantic={handleAutoStyleRelationsSemantic}
                onUpdateSettings={handleUpdateSettings}
                organicActions={organicActions}
                initialFocusEntryId={mapFocusEntryId}
                initialKindFilterId={mapKindFilterId}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={handleOpenEntry}
                onOpenCaptureForEntry={(id) => setCaptureModal({ open: true, entryId: id })}
                onUpdateWorkspaceSettings={handleUpdateWorkspaceSettings}
                onSaveLayoutPositions={(positions: LayoutPosition[]) => {
                  setDb((prev) => {
                    const updated = prev.layouts.slice();
                    for (const pos of positions) {
                      const idx = updated.findIndex(
                        (l) => l.storyId === pos.storyId && l.entryId === pos.entryId,
                      );
                      if (idx >= 0) updated[idx] = pos;
                      else updated.push(pos);
                    }
                    return { ...prev, layouts: updated };
                  });
                }}
              />
            )}

            {route === 'gallery' && (
              <GalleryView
                story={activeStory}
                index={index}
                entries={storyEntries}
                kinds={storyKinds}
                media={storyMedia}
                maps={storyMaps}
                settings={db.settings}
                scopedEntryId={galleryScopedEntryId}
                onClearScopedEntry={() => setGalleryScopedEntryId(null)}
                onOpenEntry={handleOpenEntry}
                onOpenChapter={(ch) => {
                  handleChangeViewChapter(ch, false);
                  handleOpenChapterPage(ch);
                }}
                onOpenAtlasMap={(mapId) => {
                  setAtlasFocusMapId(mapId);
                  navigateTo('atlas');
                }}
                onUploadPortrait={async ({ entryId, compressed, chapter, caption }) => {
                  const now = Date.now();
                  const mediaId = createId('med');
                  const blobKey = `portrait_${mediaId}`;
                  const targetEntry = storyEntries.find((e) => e.id === entryId);
                  const targetKind = targetEntry
                    ? storyKinds.find((k) => k.id === targetEntry.kindId)
                    : null;
                  const entryRef =
                    targetEntry && targetKind
                      ? formatReference(targetKind.sigil, targetEntry.name)
                      : entryId;
                  await saveMediaBlob(blobKey, compressed.blob, {
                    mimeType: compressed.mimeType,
                    width: compressed.width,
                    height: compressed.height,
                  });
                  commitDb((prev) => {
                    const nextSeq =
                      prev.logs.reduce(
                        (m, l) => (l.storyId === activeStory.id ? Math.max(m, l.seq) : m),
                        0,
                      ) + 1;
                    return {
                      ...prev,
                      media: [
                        ...prev.media,
                        {
                          id: mediaId,
                          storyId: activeStory.id,
                          entryId,
                          chapter,
                          dataUrl: '',
                          blobKey,
                          mimeType: compressed.mimeType,
                          byteSize: compressed.byteSize,
                          width: compressed.width,
                          height: compressed.height,
                          focalX: 50,
                          focalY: 40,
                          caption,
                          createdAt: now,
                          deletedAt: null,
                        },
                      ],
                      logs: [
                        ...prev.logs,
                        {
                          id: createId('op'),
                          storyId: activeStory.id,
                          chapter,
                          seq: nextSeq,
                          sub: 0,
                          batchId: createId('batch'),
                          statementId: createId('stmt'),
                          op: 'PICTURE',
                          entryId,
                          targetId: null,
                          payload: { mediaId, text: caption },
                          source: 'tap',
                          formulaText: caption
                            ? `PICTURE(${entryRef}, ${quoteString(caption)})`
                            : `PICTURE(${entryRef})`,
                          createdAt: now,
                          editedAt: null,
                          deletedAt: null,
                        },
                      ],
                    };
                  }, `Added image to gallery at ${formatUnitLabel(activeStory.vocabulary.unitShort, chapter)}`);
                  showUndo('Added image to gallery');
                }}
                onUploadStoryCover={saveCroppedStoryCover}
                onReplaceMediaImage={handleReplaceMediaImage}
                onReplaceMapImage={handleReplaceMapImage}
                onDeleteMedia={(mediaId) => {
                  const now = Date.now();
                  commitDb(
                    (prev) => ({
                      ...prev,
                      media: prev.media.map((m) =>
                        m.id === mediaId ? { ...m, deletedAt: now } : m,
                      ),
                      logs: prev.logs.map((l) =>
                        l.op === 'PICTURE' && l.payload.mediaId === mediaId
                          ? { ...l, deletedAt: now }
                          : l,
                      ),
                    }),
                    'Removed image from gallery',
                  );
                  showUndo('Removed image');
                }}
                onDeleteStoryCover={handleRemoveStoryCover}
              />
            )}

            {route === 'atlas' && (
              <AtlasMapView
                key={activeStory.id}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                maps={storyMaps}
                index={index}
                settings={db.settings}
                organicActions={organicActions}
                focusEntryId={atlasFocusEntryId}
                onClearFocusEntry={() => setAtlasFocusEntryId(null)}
                focusMapId={atlasFocusMapId}
                onClearFocusMap={() => setAtlasFocusMapId(null)}
                onCreateMap={(newMap: StoryMap) => {
                  commitDb(
                    (prev) => ({
                      ...prev,
                      storyMaps: [...(prev.storyMaps ?? []), newMap],
                    }),
                    `Added map "${newMap.name}"`,
                  );
                  showUndo(`Added map "${newMap.name}"`);
                }}
                onUpdateMap={(mapId, updater) => {
                  commitDb(
                    (prev) => ({
                      ...prev,
                      storyMaps: (prev.storyMaps ?? []).map((m) =>
                        m.id === mapId ? updater(m) : m,
                      ),
                    }),
                    'Updated story map',
                  );
                }}
                onDeleteMap={(mapId) => {
                  const target = storyMaps.find((m) => m.id === mapId);
                  commitDb(
                    (prev) => ({
                      ...prev,
                      storyMaps: (prev.storyMaps ?? []).map((m) =>
                        m.id === mapId ? { ...m, deletedAt: Date.now() } : m,
                      ),
                    }),
                    `Deleted map "${target?.name ?? ''}"`,
                  );
                  showUndo(`Deleted map "${target?.name ?? 'Map'}"`);
                }}
                onChangeViewChapter={handleChangeViewChapter}
                onOpenChapterPage={handleOpenChapterPage}
                onUpdateAtlasSettings={(patch) =>
                  updateActiveStory({
                    atlasSettings: { ...activeStory.atlasSettings, ...patch },
                  })
                }
                onUpdateWorkspaceSettings={handleUpdateWorkspaceSettings}
                onOpenEntry={handleOpenEntry}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenAtlasSettings={() => {
                  setSettingsTab('story');
                  navigateTo('settings');
                }}
              />
            )}

            {route === 'chart' && (
              <EventChartView
                key={activeStory.id}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                index={index}
                organicActions={organicActions}
                initialFocusEntryId={chartFocusEntryId}
                initialKindFilterId={chartKindFilterId}
                initialViewMode={chartViewMode}
                initialDiffEntryId={chartDiffEntryId}
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={handleOpenEntry}
                onOpenChapterPage={handleOpenChapterPage}
                onOpenCaptureAtChapter={(ch) => setCaptureModal({ open: true, chapter: ch })}
              />
            )}

            {route === 'settings' && (
              <SettingsDesignersView
                key={activeStory.id}
                db={db}
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                index={index}
                maps={storyMaps}
                storyColors={storyUsedColors}
                initialTab={settingsTab}
                organicActions={organicActions}
                safetySnapshots={safetySnapshots}
                onCreateSafetySnapshot={async () => {
                  await captureSafetySnapshot(dbRef.current, `Manual snapshot (${activeStory.name})`);
                  showToast('Saved local safety restore point');
                }}
                onRestoreSafetySnapshot={async (snapshotId) => {
                  const restored = await loadSafetySnapshotById(snapshotId);
                  if (!restored) {
                    showToast('Could not load that safety snapshot');
                    return;
                  }
                  await captureSafetySnapshot(dbRef.current, 'Auto-saved before snapshot restore');
                  resetStorageWriteCache();
                  setDbHistoryState({
                    present: restored,
                    history: createEmptyHistory(),
                  });
                  showToast('Restored workspace from safety snapshot');
                }}
                onDeleteSafetySnapshot={async (snapshotId) => {
                  await removeSafetySnapshotById(snapshotId);
                  showToast('Deleted safety restore point');
                }}
                onOpenCloudSync={() => setCloudModalOpen(true)}
                cloudUserEmail={
                  ghConfig && driveConnected
                    ? `${ghConfig.owner}/${ghConfig.repo} · Drive`
                    : ghConfig
                      ? `${ghConfig.owner}/${ghConfig.repo}`
                      : driveConnected
                        ? cloudUser?.email ?? 'Google Drive'
                        : null
                }
                cloudSyncStatusLabel={
                  ghSyncState === 'syncing' || ghSyncState === 'checking' || driveSyncing
                    ? 'Syncing…'
                    : ghSyncState === 'needs_choice'
                      ? 'Action needed'
                      : ghSyncState === 'error' || driveError
                        ? 'Sync issue'
                        : ghConfig && driveConnected
                          ? 'GitHub + Drive'
                          : ghConfig
                            ? 'GitHub Vault'
                            : driveConnected
                              ? 'Drive Images'
                              : 'Connect'
                }
                onUpdateStory={updateActiveStory}
                onApplyStoryPalette={handleApplyStoryPalette}
                onAutoStyleRelationsSemantic={handleAutoStyleRelationsSemantic}
                onAddArc={(name, from, to) =>
                  runQuickFormula(`ARC(${quoteString(name)}, ${from}, ${to})`, from)
                }
                onDeleteArcStatement={(stmtId) => {
                  commitDb(
                    (prev) => softDeleteStatement(prev, stmtId, false),
                    'Removed arc',
                  );
                  showUndo('Removed arc');
                }}
                onSaveKind={handleSaveKind}
                onDeleteKind={(kindId, reassignToKindId) => {
                  const now = Date.now();
                  commitDb(
                    (prev) => ({
                      ...prev,
                      kinds: reassignToKindId
                        ? prev.kinds.filter((k) => k.id !== kindId)
                        : prev.kinds.map((k) =>
                            k.id === kindId ? { ...k, deletedAt: now } : k,
                          ),
                      entries: prev.entries.map((e) => {
                        if (e.kindId !== kindId) return e;
                        return reassignToKindId
                          ? { ...e, kindId: reassignToKindId }
                          : { ...e, deletedAt: now };
                      }),
                    }),
                    'Deleted kind',
                  );
                  showUndo(
                    reassignToKindId
                      ? 'Deleted kind & reassigned entries'
                      : 'Moved kind & entries to Bin',
                  );
                }}
                onReorderKinds={(orderedKindIds) => {
                  const orderMap = new Map(orderedKindIds.map((id, idx) => [id, idx]));
                  commitDb(
                    (prev) => ({
                      ...prev,
                      kinds: prev.kinds.map((k) =>
                        orderMap.has(k.id) ? { ...k, sort: orderMap.get(k.id)! } : k,
                      ),
                    }),
                    'Reordered kinds',
                  );
                }}
                onSaveUserKindPreset={(kind, label) => {
                  const preset = createUserKindPresetFromKind(kind, label);
                  let wasUpdated = false;
                  setDb((prev) => {
                    const res = upsertUserKindPreset(prev.userKindPresets ?? [], preset);
                    wasUpdated = res.updated;
                    return {
                      ...prev,
                      userKindPresets: res.presets,
                    };
                  });
                  showToast(
                    wasUpdated
                      ? `Updated kind preset "${preset.label}"`
                      : `Saved kind preset "${preset.label}"`,
                  );
                }}
                onDeleteUserKindPreset={(presetId) => {
                  setDb((prev) => ({
                    ...prev,
                    userKindPresets: (prev.userKindPresets ?? []).filter((p) => p.id !== presetId),
                  }));
                  showToast('Deleted kind preset');
                }}
                onSaveRelation={handleSaveRelation}
                onDeleteRelation={(relId, reassignToRelId) => {
                  commitDb(
                    (prev) =>
                      reassignRelationAndArchive(prev, activeStory.id, relId, reassignToRelId),
                    'Archived relation',
                  );
                  showUndo(
                    reassignToRelId
                      ? 'Reassigned links & archived relation'
                      : 'Archived relation',
                  );
                }}
                onPermanentDeleteRelation={(relId, reassignToRelId) => {
                  commitDb(
                    (prev) =>
                      deleteRelationPermanently(prev, activeStory.id, relId, reassignToRelId),
                    'Deleted relation permanently',
                  );
                  showUndo(
                    reassignToRelId
                      ? 'Reassigned links & deleted relation'
                      : 'Deleted relation permanently',
                  );
                }}
                onRestoreRelation={(relId) => {
                  commitDb(
                    (prev) => restoreArchivedRelation(prev, activeStory.id, relId),
                    'Restored relation',
                  );
                  showToast('Restored relation');
                }}
                onSaveAsTemplate={(name, description) => {
                  const tpl = extractTemplateFromStory(db, activeStory.id, name, description);
                  setDb((prev) => ({ ...prev, userTemplates: [tpl, ...prev.userTemplates] }));
                  showToast(`Saved story preset "${name}"`);
                }}
                onImportTemplate={(tpl) => {
                  setDb((prev) => ({ ...prev, userTemplates: [tpl, ...prev.userTemplates] }));
                  showToast(`Imported story preset "${tpl.name}"`);
                }}
                onUpdateTemplate={(templateId, patch) => {
                  setDb((prev) => ({
                    ...prev,
                    userTemplates: prev.userTemplates.map((t) =>
                      t.id === templateId
                        ? { ...t, name: patch.name, description: patch.description }
                        : t,
                    ),
                  }));
                  showToast(`Updated preset "${patch.name}"`);
                }}
                onDeleteTemplate={(templateId) => {
                  setDb((prev) => ({
                    ...prev,
                    userTemplates: prev.userTemplates.map((t) =>
                      t.id === templateId ? { ...t, deletedAt: Date.now() } : t,
                    ),
                  }));
                  showToast('Deleted story preset');
                }}
                onExportFullZip={() => {
                  void handleExportFullZip();
                }}
                onExportSingleStoryZip={() => {
                  void handleExportSingleStoryZip();
                }}
                onExportSingleStoryJson={() => {
                  void handleExportSingleStoryJson();
                }}
                onExportObsidianVaultZip={() => {
                  const slug =
                    activeStory.name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '') || 'story';
                  const zipBytes = buildObsidianVaultZip(
                    db,
                    activeStory.id,
                    activeStory.viewChapter,
                  );
                  downloadBinaryFile(
                    `${slug}-obsidian-vault-ch${activeStory.viewChapter}.zip`,
                    zipBytes,
                    'application/zip',
                  );
                  showToast('Exported Obsidian Vault (.zip)');
                }}
                onRepairDatabase={() => {
                  const res = migrateAndNormalizeDatabase(dbRef.current, dbRef.current.settings);
                  if (res.db) {
                    setDb(res.db);
                    showToast(
                      res.repairs.length > 0
                        ? `Repaired: ${res.repairs[0]}`
                        : 'Database verified — no repairs needed',
                    );
                  }
                }}
                onImportBackupFile={(file) => {
                  void handleImportBackupFile(file);
                }}
                onExportFullJson={async () => {
                  const includeImages = db.settings.mediaIncludeInExport === true;
                  try {
                    let payload: ChronicleDatabase = db;
                    if (includeImages) {
                      const hydratedMedia = await Promise.all(
                        db.media.map(async (m) => {
                          if (m.deletedAt !== null || !m.blobKey || m.dataUrl) return m;
                          const stored = await loadMediaBlob(m.blobKey);
                          if (!stored) return m;
                          const dataUrl = await blobToDataUrl(stored.blob);
                          return { ...m, dataUrl };
                        }),
                      );
                      const hydratedMaps = await Promise.all(
                        (db.storyMaps ?? []).map(async (sm) => {
                          if (sm.deletedAt !== null || !sm.imageBlobKey || sm.imageDataUrl) {
                            return sm;
                          }
                          const stored = await loadMediaBlob(sm.imageBlobKey);
                          if (!stored) return sm;
                          const imageDataUrl = await blobToDataUrl(stored.blob);
                          return { ...sm, imageDataUrl };
                        }),
                      );
                      payload = {
                        ...db,
                        media: hydratedMedia,
                        storyMaps: hydratedMaps,
                      };
                    } else {
                      payload = {
                        ...db,
                        media: db.media.map((m) => (m.blobKey ? { ...m, dataUrl: '' } : m)),
                        storyMaps: (db.storyMaps ?? []).map((sm) =>
                          sm.imageBlobKey ? { ...sm, imageDataUrl: undefined } : sm,
                        ),
                      };
                    }
                    downloadTextFile(
                      `chronicle-backup-${new Date().toISOString().slice(0, 10)}.json`,
                      JSON.stringify(payload, null, 2),
                    );
                    setDb((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        lastBackupAt: Date.now(),
                        lastBackupFormat: 'json',
                      },
                    }));
                    setBackupNudgeState(resetBackupNudgeAfterSave());
                    showToast(
                      includeImages
                        ? 'Exported full JSON backup (with images)'
                        : 'Exported text-only JSON backup',
                    );
                  } catch {
                    showToast('Could not export JSON backup');
                  }
                }}
                onImportFullJson={async (jsonText) => {
                  await handleImportJsonText(jsonText);
                }}
                onExportObsidianMarkdown={() => {
                  const md = exportStoryMarkdown(db, activeStory.id, activeStory.viewChapter);
                  downloadTextFile(
                    `${activeStory.name.toLowerCase().replace(/\s+/g, '-')}-wiki.md`,
                    md,
                    'text/markdown',
                  );
                  showToast('Exported Obsidian Markdown');
                }}
                onLoadScaleFixture={() => {
                  let opsCount = 0;
                  setDb((prev) => {
                    const fx = generateScaleFixture(prev);
                    opsCount = fx.generatedOps;
                    return { ...fx.db, activeStoryId: fx.storyId };
                  });
                  setSelectedKindId(null);
                  navigateTo('library');
                  showToast(`Loaded Scale Benchmark (${opsCount.toLocaleString()} ops)`);
                }}
                onRestoreStatement={(stmtId) => {
                  commitDb(
                    (prev) => restoreSoftDeletedStatement(prev, stmtId),
                    'Restored log statement',
                  );
                  showUndo('Restored log statement');
                }}
                onRestoreEntry={(entryId) => {
                  commitDb(
                    (prev) => {
                      const target = prev.entries.find((e) => e.id === entryId);
                      const restoreKindId = target?.kindId ?? null;
                      return {
                        ...prev,
                        kinds: restoreKindId
                          ? prev.kinds.map((k) =>
                              k.id === restoreKindId && k.deletedAt
                                ? { ...k, deletedAt: null }
                                : k,
                            )
                          : prev.kinds,
                        entries: prev.entries.map((e) =>
                          e.id === entryId ? { ...e, deletedAt: null } : e,
                        ),
                      };
                    },
                    'Restored entry',
                  );
                  showUndo('Restored entry');
                }}
                onRestoreNote={(noteId) => {
                  commitDb(
                    (prev) => ({
                      ...prev,
                      notes: prev.notes.map((n) => (n.id === noteId ? { ...n, deletedAt: null } : n)),
                    }),
                    'Restored note',
                  );
                  showUndo('Restored note');
                }}
                onPurgeBin={() => {
                  commitDb(
                    (prev) => ({
                      ...prev,
                      entries: prev.entries.filter(
                        (e) => !(e.storyId === activeStory.id && e.deletedAt !== null),
                      ),
                      logs: prev.logs.filter(
                        (l) => !(l.storyId === activeStory.id && l.deletedAt !== null),
                      ),
                      notes: prev.notes.filter(
                        (n) => !(n.storyId === activeStory.id && n.deletedAt !== null),
                      ),
                    }),
                    'Emptied Bin',
                  );
                  showUndo('Emptied Bin');
                }}
                onRestoreStory={handleRestoreStory}
                onPurgeStory={handlePurgeStory}
                onPurgeAllDeletedStories={handlePurgeAllDeletedStories}
                onUpdateSettings={(patch) =>
                  setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
                }
                onSaveCapturePresets={(presets: CapturePreset[]) =>
                  updateActiveStory({ capturePresets: presets })
                }
                onOpenCaptureCreateKind={(kindId) =>
                  setCaptureModal({ open: true, mode: 'tap', newKindId: kindId })
                }
                onOpenCaptureWithRelation={(relId) =>
                  setCaptureModal({ open: true, mode: 'tap', relationId: relId })
                }
                onRunPresetInCapture={(presetId) =>
                  setCaptureModal({ open: true, mode: 'tap', presetId })
                }
              />
            )}
            </Suspense>
            </div>
          </main>

          {/* Docked Time-Travel Slider Bar */}
          {showSlider && (
            <div className={`${route === 'map' ? 'mb-14 md:mb-0' : 'sticky bottom-14 md:bottom-0'} z-20 border-t border-[var(--border)] bg-[var(--surface)]/95`}>
              <ChapterSliderBar
                story={activeStory}
                index={index}
                onChangeViewChapter={handleChangeViewChapter}
                onOpenChapterPage={handleOpenChapterPage}
                onToggleSpoilerLock={handleToggleSpoilerLock}
                onStepSpoilerLock={handleStepSpoilerLock}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Navigation (Overview + press-slide-release Explore, Record, Workshop trays) */}
      <MobileGroupedBottomBar
        items={desktopNavItems}
        activeRoute={route}
        onSelectRoute={handleNavigateRoute}
        hapticsEnabled={effectiveMotion.allowHaptics}
      />

      {/* Draggable Floating Quick-Capture Edge Arrow (A6.10) — hidden when native Android overlay is active */}
      {db.settings.floatingArrowEnabled && !androidOverlayActive && (
        <Suspense fallback={null}>
          <FloatingArrowOverlay
            stories={db.stories}
            activeStory={activeStory}
            kinds={storyKinds}
            relationTypes={storyRelations}
            entries={storyEntries}
            media={storyMedia}
            index={index}
            side={db.settings.floatingArrowSide}
            yPercent={db.settings.floatingArrowYPercent}
            opacity={db.settings.floatingArrowOpacity}
            shape={db.settings.floatingArrowShape}
            size={db.settings.floatingArrowSize}
            color={db.settings.floatingArrowColor}
            compactMode={db.settings.floatingArrowCompact}
            onUpdatePosition={(side, yPercent) =>
              setDb((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  floatingArrowSide: side,
                  floatingArrowYPercent: yPercent,
                },
              }))
            }
            onToggleCompact={() =>
              setDb((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  floatingArrowCompact: !prev.settings.floatingArrowCompact,
                },
              }))
            }
            onSelectStory={handleSelectStory}
            onApplyPlan={handleApplyPlan}
            onSaveQuickNote={handleSaveQuickNote}
            onCreateRelationInline={handleCreateRelationInline}
            onLinkIdentity={handleLinkIdentity}
            onOpenDumpInApp={() => handleOpenConsoleTab('extract')}
            onOpenEntryInApp={handleOpenEntry}
            onOpenOverlaySettings={() => {
              setSettingsTab('appearance');
              navigateTo('settings');
            }}
            onOpenPortraitModal={(entryId, ch) =>
              setCapturePortraitModal({ entryId, chapter: ch })
            }
            onAttachBatchPortraits={handleAttachBatchPortraits}
            capturePresets={activeStory.capturePresets ?? []}
            onSaveCapturePresets={(presets: CapturePreset[]) =>
              updateActiveStory({ capturePresets: presets })
            }
            organicActions={organicActions}
          />
        </Suspense>
      )}

      {/* Action Command Palette (⌘K) */}
      {searchOpen && (
        <Suspense fallback={null}>
          <SearchModal
            open={searchOpen}
            story={activeStory}
            kinds={storyKinds}
            entries={storyEntries}
            notes={storyNotes}
            media={storyMedia}
            index={index}
            actions={commandPaletteActions}
            onClose={() => setSearchOpen(false)}
            onPeekEntry={(id) => {
              setSearchOpen(false);
              setPeekEntryId(id);
            }}
            onOpenEntry={(id) => {
              setSearchOpen(false);
              handleOpenEntry(id);
            }}
          />
        </Suspense>
      )}

      {/* Docked Split Peek Drawer (Desktop) & Slide-Over Sheet (Mobile) */}
      {peekEntryId && (
        <Suspense fallback={null}>
          <PeekCardModal
            entryId={peekEntryId}
            story={activeStory}
            kinds={storyKinds}
            relationTypes={storyRelations}
            entries={storyEntries}
            media={storyMedia}
            index={index}
            onClose={() => setPeekEntryId(null)}
            onPeekEntry={(id) => setPeekEntryId(id)}
            onTogglePin={handleToggleEntryPin}
            onCompareEntry={(id) => handleOpenCompareDiff(id)}
            onOpenSheet={(id) => {
              setPeekEntryId(null);
              setCaptureModal({ open: false });
              handleOpenEntry(id);
            }}
            onShowOnMap={(id) => {
              setPeekEntryId(null);
              setCaptureModal({ open: false });
              setMapFocusEntryId(id);
              setMapKindFilterId(null);
              navigateTo('map');
            }}
            onOpenCaptureForEntry={(id) => {
              setPeekEntryId(null);
              setCaptureModal({ open: true, entryId: id });
            }}
          />
        </Suspense>
      )}

      {/* Story Switcher Modal */}
      {storySwitcherOpen && (
        <Suspense fallback={null}>
          <StorySwitcherModal
            stories={db.stories}
            activeStoryId={activeStory.id}
            userTemplates={db.userTemplates}
            initialView={storySwitcherInitialView}
            binRetentionDays={db.settings.binRetentionDays || 30}
            duplicateCount={duplicateStoryCount}
            onSelectStory={handleSelectStory}
            onCreateFromTemplate={(tpl: StoryTemplate, opts) => {
              const created = createStoryFromTemplate(tpl, opts);
              setDb((prev) => ({
                ...prev,
                activeStoryId: created.story.id,
                stories: [...prev.stories, created.story],
                kinds: [...prev.kinds, ...created.kinds],
                relationTypes: [...prev.relationTypes, ...created.relationTypes],
              }));
              setSelectedKindId(null);
              navigateTo('overview', { storyId: created.story.id });
              showToast(`Created "${created.story.name}"`);
            }}
            onDuplicateStory={(sourceStoryId, mode, newName) => {
              let newStoryId = activeStory.id;
              setDb((prev) => {
                const dup = duplicateStory(prev, sourceStoryId, {
                  name: newName,
                  scope: mode,
                });
                newStoryId = dup.db.activeStoryId;
                return dup.db;
              });
              setSelectedKindId(null);
              navigateTo('overview', { storyId: newStoryId });
              showToast(`Created "${newName}"`);
            }}
            onToggleArchiveStory={(storyId) =>
              setDb((prev) => ({
                ...prev,
                stories: prev.stories.map((s) =>
                  s.id === storyId ? { ...s, archived: !s.archived } : s,
                ),
              }))
            }
            onDeleteStory={handleDeleteStory}
            onRestoreStory={handleRestoreStory}
            onPurgeStory={handlePurgeStory}
            onPurgeAllDeletedStories={handlePurgeAllDeletedStories}
            onDeduplicateStories={() => void handleDeduplicateStories(true)}
            onExportStoryJson={(storyId) => {
              const st = db.stories.find((s) => s.id === storyId);
              if (!st) return;
              const payload = {
                story: st,
                kinds: db.kinds.filter((k) => k.storyId === storyId),
                relationTypes: db.relationTypes.filter((r) => r.storyId === storyId),
                entries: db.entries.filter((e) => e.storyId === storyId),
                logs: db.logs.filter((l) => l.storyId === storyId),
                notes: db.notes.filter((n) => n.storyId === storyId),
              };
              downloadTextFile(
                `${st.name.toLowerCase().replace(/\s+/g, '-')}.json`,
                JSON.stringify(payload, null, 2),
              );
            }}
            onSaveStoryAsPreset={(sourceStoryId, name, description) => {
              const st = db.stories.find((s) => s.id === sourceStoryId);
              if (!st) return null;
              const tpl = createStoryPresetFromStory({
                story: st,
                kinds: db.kinds.filter((k) => k.storyId === sourceStoryId),
                relationTypes: db.relationTypes.filter((r) => r.storyId === sourceStoryId),
                name,
                description,
              });
              setDb((prev) => ({ ...prev, userTemplates: [tpl, ...prev.userTemplates] }));
              showToast(`Saved story preset "${tpl.name}"`);
              return tpl;
            }}
            onCreateCustomPreset={(params) => {
              const tpl = createCustomBlankStoryPreset(params);
              setDb((prev) => ({ ...prev, userTemplates: [tpl, ...prev.userTemplates] }));
              showToast(`Created story preset "${tpl.name}"`);
            }}
            onUpdateUserPreset={(templateId, patch) => {
              setDb((prev) => ({
                ...prev,
                userTemplates: prev.userTemplates.map((t) =>
                  t.id === templateId
                    ? { ...t, name: patch.name, description: patch.description }
                    : t,
                ),
              }));
              showToast(`Updated preset "${patch.name}"`);
            }}
            onDeleteUserPreset={(templateId) => {
              setDb((prev) => ({
                ...prev,
                userTemplates: prev.userTemplates.map((t) =>
                  t.id === templateId ? { ...t, deletedAt: Date.now() } : t,
                ),
              }));
              showToast('Deleted story preset');
            }}
            onClose={() => {
              setStorySwitcherOpen(false);
              setStorySwitcherInitialView('list');
            }}
          />
        </Suspense>
      )}

      {/* Slide-over Quick Appearance & Palettes Drawer */}
      {appearanceDrawerOpen && (
        <Suspense fallback={null}>
          <AppearanceDrawer
            open={appearanceDrawerOpen}
            onClose={() => setAppearanceDrawerOpen(false)}
            onOpenFullStudioAppearance={() => {
              setSettingsTab('appearance');
              navigateTo('settings');
            }}
            story={activeStory}
            kinds={storyKinds}
            relationTypes={storyRelations}
            maps={storyMaps}
            settings={db.settings}
            onUpdateSettings={handleUpdateSettings}
            onUpdateStory={updateActiveStory}
            onApplyStoryPalette={handleApplyStoryPalette}
            onAutoStyleRelationsSemantic={handleAutoStyleRelationsSemantic}
          />
        </Suspense>
      )}

      {/* Unified Sync Modal (Stories on GitHub + High-Quality Images on Google Drive) */}
      {cloudModalOpen && (
        <Suspense fallback={null}>
          <CloudSyncModal
            open={cloudModalOpen}
            onClose={() => setCloudModalOpen(false)}
            user={cloudUser}
            authReady={cloudAuthReady}
            duplicateStoryCount={duplicateStoryCount}
            binnedStoryCount={binnedStoryCount}
            binRetentionDays={db.settings.binRetentionDays || 30}
            onDeduplicateAndSync={() => void handleDeduplicateStories(true)}
            onSyncAllConnected={() => void handleSyncAllConnected()}
            onPullAllConnected={() => void handlePullAllConnected()}
            onOpenStoryBin={() => {
              setStorySwitcherInitialView('bin');
              setStorySwitcherOpen(true);
            }}
            driveSync={{
              connected: driveConnected,
              syncing: driveSyncing,
              autoSync: driveAutoSync,
              onToggleAutoSync: setDriveAutoSync,
              progress: driveProgress,
              remoteCount: driveRemoteCount,
              remoteBytes: driveRemoteBytes,
              lastSyncedAt: driveLastSyncedAt,
              orphans: driveOrphans,
              errorMessage: driveError,
              onConnect: () => void handleConnectGoogleDrive(),
              onDisconnect: () => void handleCloudSignOut(),
              onSyncNow: () => void runDriveMediaSync({ silent: false }),
              onConfirmDeleteOrphans: () => void handleConfirmDeleteDriveOrphans(),
            }}
            githubVault={{
              connected: Boolean(ghConfig),
              repoLabel: ghConfig ? `${ghConfig.owner}/${ghConfig.repo}` : null,
              branch: ghConfig?.branch ?? 'main',
              syncState: ghSyncState,
              autoSync: ghConfig?.autoSync ?? true,
              syncImages: ghConfig?.syncImages ?? false,
              lastSyncedAt: ghLastSyncedAt,
              storyCount: ghStoryCount,
              mediaCount: ghMediaCount,
              mediaBytes: ghMediaBytes,
              progress: ghProgress,
              errorMessage: ghError,
              conflictInfo: ghConflictInfo,
              onConnect: handleGitHubConnect,
              onDisconnect: handleGitHubDisconnect,
              onToggleAutoSync: handleGitHubToggleAutoSync,
              onToggleSyncImages: handleGitHubToggleSyncImages,
              onPushNow: () => void handleGitHubPush({ forceAll: ghSyncState === 'needs_choice' }),
              onPullNow: () => void handleGitHubPull(false),
              onMergeBoth: () => void handleGitHubMerge(),
            }}
          />
        </Suspense>
      )}

      {/* Contextual Capture Modal (triggered from Top Bar +Capture, Entry Sheet, or Edit Statement) */}
      {captureModal.open && (
        <ModalSheet
          open={captureModal.open}
          onClose={() => setCaptureModal({ open: false })}
          title={captureModal.editingStatement ? 'Edit Log Statement' : 'Capture'}
          icon={<Wand2 className="h-4 w-4 text-[var(--accent)] shrink-0" />}
          maxWidthClass="max-w-3xl"
        >
          <div className="overflow-y-auto p-4 sm:p-5">
            <Suspense
              fallback={
                <div className="py-12 text-center text-xs text-[var(--muted)]">
                  Loading capture…
                </div>
              }
            >
              <CaptureSurface
                story={activeStory}
                kinds={storyKinds}
                relationTypes={storyRelations}
                entries={storyEntries}
                media={storyMedia}
                index={index}
                initialEntryId={captureModal.entryId}
                initialFormula={captureModal.formula}
                initialChapter={captureModal.chapter}
                initialMode={captureModal.mode}
                initialNewKindId={captureModal.newKindId}
                initialRelationId={captureModal.relationId}
                initialBatchEntryIds={captureModal.batchEntryIds}
                initialBatchDrafts={captureModal.batchDrafts ?? null}
                initialPresetId={captureModal.presetId}
                capturePresets={activeStory.capturePresets ?? []}
                onSaveCapturePresets={(presets: CapturePreset[]) =>
                  updateActiveStory({ capturePresets: presets })
                }
                editingStatement={captureModal.editingStatement}
                recentFormulas={db.recentFormulas[activeStory.id] ?? []}
                onApplyPlan={handleApplyPlan}
                onSaveQuickNote={handleSaveQuickNote}
                onCreateRelationInline={handleCreateRelationInline}
                onLinkIdentity={handleLinkIdentity}
                onAssignRole={(role: RoleName, relId: string) =>
                  updateActiveStory({ roleMap: { ...activeStory.roleMap, [role]: relId } })
                }
                onEnableFeature={(feat) =>
                  updateActiveStory({ features: { ...activeStory.features, [feat]: true } })
                }
                onPeekEntry={(id) => setPeekEntryId(id)}
                onOpenEntry={(id) => {
                  setCaptureModal({ open: false });
                  handleOpenEntry(id);
                }}
                onOpenPortraitModal={(entryId, ch) =>
                  setCapturePortraitModal({ entryId, chapter: ch })
                }
                onAttachBatchPortraits={handleAttachBatchPortraits}
                organicActions={organicActions}
                onDone={() => setCaptureModal({ open: false })}
              />
            </Suspense>
          </div>
        </ModalSheet>
      )}

      {/* Capture Portrait Studio Modal (triggered from Capture → Tap → Portrait) */}
      {capturePortraitModal && (() => {
        const pEntry = storyEntries.find(
          (e) => e.id === capturePortraitModal.entryId && e.deletedAt === null,
        );
        const pKind = pEntry ? storyKinds.find((k) => k.id === pEntry.kindId) : null;
        if (!pEntry || !pKind) return null;
        const allForEntry = storyMedia.filter(
          (m) => m.entryId === pEntry.id && m.deletedAt === null,
        );
        const visibleForEntry = allForEntry.filter(
          (m) => m.chapter === 0 || m.chapter <= activeStory.viewChapter,
        );
        const hiddenFutureCount = allForEntry.length - visibleForEntry.length;
        const snapForEntry = getEntrySnapshot(
          index,
          new Map(storyEntries.map((e) => [e.id, e])),
          new Map(storyKinds.map((k) => [k.id, k])),
          pEntry.id,
          activeStory.viewChapter,
        );
        return (
          <Suspense fallback={null}>
            <PortraitModal
              open={true}
              onClose={() => setCapturePortraitModal(null)}
              story={activeStory}
              entry={pEntry}
              kind={pKind}
              entryMedia={visibleForEntry}
              activeMediaId={snapForEntry?.pictureId ?? null}
              initialChapter={capturePortraitModal.chapter}
              hiddenFutureCount={hiddenFutureCount}
              settings={db.settings}
              onSavePortrait={async (payload) => {
                await handleSavePortrait(pEntry.id, payload);
              }}
              onDeletePortrait={handleDeletePortrait}
              onJumpToChapter={(ch) => {
                setCapturePortraitModal(null);
                handleChangeViewChapter(ch, false);
              }}
            />
          </Suspense>
        );
      })()}

      {/* Image Crop Modal for Story & Entry Cover Banners */}
      {pendingCoverCrop && (
        <Suspense fallback={null}>
          <ImageCropModal
            open={true}
            title={pendingCoverCrop.title}
            sourceUrl={pendingCoverCrop.url}
            originalBytes={pendingCoverCrop.originalBytes}
            initialAspect="16:9"
            maxPx={1440}
            quality={0.85}
            confirmLabel="Save Cover Banner"
            onConfirm={async (compressed) => {
              const current = pendingCoverCrop;
              if (!current) return;
              if (current.target === 'story') {
                await saveCroppedStoryCover(compressed);
              } else if (current.entryId) {
                await saveCroppedEntryCover(current.entryId, compressed);
              }
            }}
            onClose={() => {
              setPendingCoverCrop((prev) => {
                if (prev?.url) {
                  try {
                    URL.revokeObjectURL(prev.url);
                  } catch {
                    // ignore
                  }
                }
                return null;
              });
            }}
          />
        </Suspense>
      )}

      {/* Desktop Keyboard Shortcuts Cheat Sheet Modal (? key or sidebar trigger) */}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      {/* Global Undo Snackbar (10s window — unified with Header Back / Undo arrow) */}
      {undoBanner && (
        <div
          className={`chronicle-toast-enter fixed left-1/2 z-[100] -translate-x-1/2 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--ink)] px-4 py-2.5 text-xs font-medium text-[var(--canvas)] shadow-xl max-w-[92vw] top-[62px] md:top-auto ${
            showSlider ? 'md:bottom-20' : 'md:bottom-6'
          }`}
        >
          <span>{undoBanner.label}</span>
          <button
            type="button"
            onClick={handleUndo}
            className="chronicle-tactile inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss undo"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Toast */}
      {toastMsg && !undoBanner && (
        <div
          className={`chronicle-toast-enter pointer-events-none fixed left-1/2 z-[100] -translate-x-1/2 rounded-xl border border-[var(--border)] bg-[var(--ink)] px-4 py-2 text-xs font-medium text-[var(--canvas)] shadow-lg max-w-[92vw] top-[62px] md:top-auto ${
            showSlider ? 'md:bottom-20' : 'md:bottom-6'
          }`}
        >
          {toastMsg}
        </div>
      )}
      <OfflineIndicator />
    </div>
    </HoverPreviewProvider>
  );
}
