import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Columns3,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  GitBranch,
  ImageOff,
  Inbox,
  Layers,
  LayoutGrid,
  LayoutList,
  Minus,
  Pencil,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import { KIND_PRESETS } from '../templates/builtinTemplates';
import type {
  AppSettings,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  Kind,
  KindPreset,
  MediaItem,
  NoteItem,
  RelationType,
  SavedLibraryView,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatUnitLabel, normalizeName } from '../engine/normalize';
import { getActiveLinks, getVisibleEntrySnapshots } from '../engine/storyIndex';
import { usePersistentState } from '../hooks/usePersistentState';
import { buildActiveLinkIndex, getLinksForEntryAndRelation } from '../utils/linkIndex';
import { STORAGE_KEYS } from '../utils/storageKeys';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import { getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { EntryAvatar, KindIcon } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import {
  SearchableOptionSelect,
  type SearchableSelectOption,
} from './SearchablePickers';
import { LibraryBulkBar } from './LibraryBulkBar';
import { CsvImportExportModal } from './CsvImportExportModal';
import { MiniKindEditorModal } from './MiniStudioModals';
import type { BatchEntryDraft } from '../engine/workspaceHelpers';
import { SearchInput } from './UiPrimitives';
import { InlineStylePopover } from './SmartColorPicker';
import { adaptColorForTheme, getBadgeSurfaceStyle } from '../utils/appearancePalettes';
import {
  DEFAULT_LIBRARY_SEARCH_PREFS,
  filterAndRankLibrarySnapshots,
  LIBRARY_SEARCH_PREFS_STORAGE_KEY,
  type LibrarySearchMatchStyle,
  type LibrarySearchOrderMode,
  type LibrarySearchPrefs,
  type LibrarySearchScope,
} from '../utils/librarySearch';

interface LibraryViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  notes: NoteItem[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  showFutureEntries: boolean;
  selectedKindId: string | null;
  onSelectKindId: (kindId: string | null) => void;
  onOpenEntry: (entryId: string) => void;
  onPeekEntry: (entryId: string) => void;
  onOpenCaptureForEntry: (entryId: string) => void;
  onOpenCaptureBlank: () => void;
  onOpenCaptureCreateKind?: (kindId: string | null) => void;
  onSendEntriesToBatch?: (entryIds: string[]) => void;
  onOpenDraftsInBatch?: (drafts: BatchEntryDraft[], chapter: UnitNumber) => void;
  onRunBulkFormulas?: (script: string, chapter: UnitNumber) => void;
  onBulkTogglePin?: (entryIds: string[]) => void;
  onBulkToggleMinor?: (entryIds: string[]) => void;
  onBulkDelete?: (entryIds: string[]) => void;
  onSaveViews?: (views: SavedLibraryView[]) => void;
  onOpenKindDesigner: () => void;
  onOpenMapForKind: (kindId: string | null) => void;
  onOpenChartForKind: (kindId: string | null) => void;
  onOpenChapterPage: (chapter: UnitNumber) => void;
  onOpenInbox: () => void;
  otherStoryEntries?: Array<{ entry: Entry; kind: Kind; storyName: string }>;
  onFetchEntryFromStory?: (sourceEntryId: string, targetKindId: string) => void;
  userKindPresets?: KindPreset[];
  onQuickAddKindPreset?: (presetId: string) => void;
  settings?: AppSettings;
  storyColors?: string[];
  onSaveKind?: (kind: Kind, isNew: boolean) => void;
  organicActions?: import('../utils/organicResolver').OrganicActions;
}

type SortMode = 'on_stage' | 'recent' | 'az' | 'first_seen';
type LibraryViewStyle = 'cards' | 'compact' | 'table' | 'board';

interface PersistedLibraryPrefs {
  sortMode: SortMode;
  groupBy: string;
  viewStyle: LibraryViewStyle;
  hideTheories: boolean;
  hideInactive: boolean;
  hideMinor: boolean;
  pinnedOnly: boolean;
  missingPortraitOnly?: boolean;
}

const DEFAULT_LIBRARY_PREFS: PersistedLibraryPrefs = {
  sortMode: 'on_stage',
  groupBy: 'none',
  viewStyle: 'cards',
  hideTheories: false,
  hideInactive: false,
  hideMinor: false,
  pinnedOnly: false,
  missingPortraitOnly: false,
};

export function LibraryView({
  story,
  kinds,
  relationTypes,
  entries,
  notes,
  media,
  index,
  showFutureEntries,
  selectedKindId,
  onSelectKindId,
  onOpenEntry,
  onPeekEntry,
  onOpenCaptureForEntry,
  onOpenCaptureBlank,
  onOpenCaptureCreateKind,
  onSendEntriesToBatch,
  onOpenDraftsInBatch,
  onRunBulkFormulas,
  onBulkTogglePin,
  onBulkToggleMinor,
  onBulkDelete,
  onSaveViews,
  onOpenKindDesigner,
  onOpenMapForKind,
  onOpenChartForKind,
  onOpenChapterPage,
  onOpenInbox,
  otherStoryEntries = [],
  onFetchEntryFromStory,
  userKindPresets = [],
  onQuickAddKindPreset,
  settings,
  storyColors = [],
  onSaveKind,
  organicActions,
}: LibraryViewProps) {
  const themeMode = settings?.theme ?? 'light';
  const colorVibrancy = settings?.colorVibrancy ?? 'balanced';
  const badgeStyle = settings?.badgeStyle ?? 'tint';
  const autoDarkContrast = settings?.autoDarkContrast !== false;
  const [stylingKindId, setStylingKindId] = useState<string | null>(null);
  const [editingKindId, setEditingKindId] = useState<string | null>(null);
  const stylingKind = useMemo(
    () => (stylingKindId ? kinds.find((k) => k.id === stylingKindId) ?? null : null),
    [stylingKindId, kinds],
  );
  const editingKind = useMemo(
    () => (editingKindId ? kinds.find((k) => k.id === editingKindId) ?? null : null),
    [editingKindId, kinds],
  );
  const [prefs, setPrefs] = usePersistentState<PersistedLibraryPrefs>(
    STORAGE_KEYS.libraryPrefs(story.id),
    DEFAULT_LIBRARY_PREFS,
  );
  const [searchPrefs, setSearchPrefs] = usePersistentState<LibrarySearchPrefs>(
    LIBRARY_SEARCH_PREFS_STORAGE_KEY,
    DEFAULT_LIBRARY_SEARCH_PREFS,
  );
  const [searchSettingsOpen, setSearchSettingsOpen] = useState(false);
  const searchSettingsRef = useRef<HTMLDivElement | null>(null);
  const savedLibMem = useMemo(() => loadStoryPageMemory(story.id).library ?? {}, [story.id]);
  const [filterText, setFilterText] = useState(() => savedLibMem.filterText ?? '');
  const [recapOpen, setRecapOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pressingEntryId, setPressingEntryId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(() =>
    typeof savedLibMem.visibleLimit === 'number' && savedLibMem.visibleLimit >= 60
      ? savedLibMem.visibleLimit
      : 60,
  );

  useEffect(() => {
    saveStoryPageMemoryPatch(story.id, {
      library: {
        filterText,
        visibleLimit,
      },
    });
  }, [story.id, filterText, visibleLimit]);
  const [savingView, setSavingView] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [fetchOpen, setFetchOpen] = useState(false);
  const [fetchQuery, setFetchQuery] = useState('');
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [fetchSelectedId, setFetchSelectedId] = useState<string>('');
  const [showBuiltinKindStarters, setShowBuiltinKindStarters] = useState(false);
  const [fetchTargetKindId, setFetchTargetKindId] = useState<string>('');

  // Gmail-style long-press selection refs (~550ms scroll-safe hold on touch or mouse)
  const LONG_PRESS_MS = 550;
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClearTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number; entryId: string } | null>(null);
  const suppressClickEntryIdRef = useRef<string | null>(null);
  const lastSelectedAnchorRef = useRef<string | null>(null);

  const scheduleSuppressClear = () => {
    if (suppressClearTimerRef.current !== null) {
      window.clearTimeout(suppressClearTimerRef.current);
    }
    if (suppressClickEntryIdRef.current) {
      suppressClearTimerRef.current = window.setTimeout(() => {
        suppressClickEntryIdRef.current = null;
        suppressClearTimerRef.current = null;
      }, 400);
    }
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
    setPressingEntryId(null);
    scheduleSuppressClear();
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
    lastSelectedAnchorRef.current = null;
    suppressClickEntryIdRef.current = null;
    cancelLongPress();
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (suppressClearTimerRef.current !== null) {
        window.clearTimeout(suppressClearTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        exitSelectMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectMode]);

  useEffect(() => {
    if (!searchSettingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchSettingsRef.current &&
        !searchSettingsRef.current.contains(e.target as Node)
      ) {
        setSearchSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchSettingsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [searchSettingsOpen]);

  const effectiveSearchPrefs = useMemo<LibrarySearchPrefs>(
    () => ({ ...DEFAULT_LIBRARY_SEARCH_PREFS, ...searchPrefs }),
    [searchPrefs],
  );
  const hasCustomSearchPrefs =
    effectiveSearchPrefs.scope !== DEFAULT_LIBRARY_SEARCH_PREFS.scope ||
    effectiveSearchPrefs.matchStyle !== DEFAULT_LIBRARY_SEARCH_PREFS.matchStyle ||
    effectiveSearchPrefs.orderMode !== DEFAULT_LIBRARY_SEARCH_PREFS.orderMode;

  const {
    sortMode,
    groupBy,
    viewStyle,
    hideTheories,
    hideInactive,
    hideMinor,
    pinnedOnly,
    missingPortraitOnly = false,
  } = prefs;
  const compactRows = viewStyle === 'compact';
  const patchPrefs = (patch: Partial<PersistedLibraryPrefs>) =>
    setPrefs((prev) => ({ ...prev, ...patch }));

  const setSortMode = (v: SortMode) => patchPrefs({ sortMode: v });
  const setGroupBy = (v: string) => patchPrefs({ groupBy: v });
  const setHideTheories = (v: boolean | ((p: boolean) => boolean)) =>
    setPrefs((prev) => ({
      ...prev,
      hideTheories: typeof v === 'function' ? v(prev.hideTheories) : v,
    }));
  const setHideInactive = (v: boolean | ((p: boolean) => boolean)) =>
    setPrefs((prev) => ({
      ...prev,
      hideInactive: typeof v === 'function' ? v(prev.hideInactive) : v,
    }));
  const setHideMinor = (v: boolean | ((p: boolean) => boolean)) =>
    setPrefs((prev) => ({
      ...prev,
      hideMinor: typeof v === 'function' ? v(prev.hideMinor) : v,
    }));
  const setPinnedOnly = (v: boolean | ((p: boolean) => boolean)) =>
    setPrefs((prev) => ({
      ...prev,
      pinnedOnly: typeof v === 'function' ? v(prev.pinnedOnly) : v,
    }));
  const setMissingPortraitOnly = (v: boolean | ((p: boolean) => boolean)) =>
    setPrefs((prev) => ({
      ...prev,
      missingPortraitOnly:
        typeof v === 'function' ? v(Boolean(prev.missingPortraitOnly)) : v,
    }));

  const activeFilterCount =
    (pinnedOnly ? 1 : 0) +
    (hideTheories ? 1 : 0) +
    (hideInactive ? 1 : 0) +
    (hideMinor ? 1 : 0) +
    (missingPortraitOnly ? 1 : 0);

  const visibleKinds = useMemo(
    () => kinds.filter((k) => !k.hiddenInLibrary).sort((a, b) => a.sort - b.sort),
    [kinds],
  );
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const selectedKind = useMemo(
    () => visibleKinds.find((k) => k.id === selectedKindId) ?? null,
    [visibleKinds, selectedKindId],
  );

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const allSnapshots = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter, {
        hideTheories,
        showFuture: showFutureEntries,
      }),
    [index, entries, kinds, story.viewChapter, hideTheories, showFutureEntries],
  );

  const activeLinks = useMemo(
    () => getActiveLinks(index, story.viewChapter, { hideTheories }),
    [index, story.viewChapter, hideTheories],
  );

  const linkIndex = useMemo(() => buildActiveLinkIndex(activeLinks), [activeLinks]);

  const inboxCount = useMemo(
    () => notes.filter((n) => n.storyId === story.id && n.status === 'inbox' && n.deletedAt === null).length,
    [notes, story.id],
  );

  // Build searchable Group By options from configured fields and ALL groupable relations
  const groupByOptions = useMemo<SearchableSelectOption[]>(() => {
    const opts: SearchableSelectOption[] = [
      { value: 'none', label: 'No grouping', group: 'Basics' },
    ];

    if (selectedKind) {
      for (const f of selectedKind.fields) {
        if (!f.archived && f.groupBy) {
          opts.push({ value: `field:${f.id}`, label: f.label, group: 'Fields', sublabel: 'field' });
        }
      }
    } else {
      opts.push({ value: 'kind', label: 'By Kind', group: 'Basics' });
      const seenLabels = new Set<string>();
      for (const k of visibleKinds) {
        for (const f of k.fields) {
          if (!f.archived && f.groupBy && !seenLabels.has(f.label)) {
            seenLabels.add(f.label);
            opts.push({
              value: `fieldLabel:${f.label}`,
              label: f.label,
              group: 'Fields',
              sublabel: 'field',
            });
          }
        }
      }
    }

    for (const r of relationTypes) {
      if (r.archived || r.identity) continue;
      const relevantToKind = selectedKind
        ? r.allowedSourceKindIds.length === 0 || r.allowedSourceKindIds.includes(selectedKind.id)
        : r.groupInLibrary ||
          r.hierarchy ||
          r.id === story.roleMap.membership ||
          r.id === story.roleMap.location ||
          r.id === story.roleMap.ownership ||
          linkIndex.activeRelationIds.has(r.id);
      if (relevantToKind) {
        opts.push({
          value: `rel:${r.id}`,
          label: `By ${r.sheetHeading || r.name}`,
          group: 'Connections',
          color: r.color,
          keywords: [r.name, ...r.phrases],
        });
      }
    }
    return opts;
  }, [selectedKind, visibleKinds, relationTypes, story.roleMap, linkIndex.activeRelationIds]);

  const effectiveGroupBy = useMemo(() => {
    const valid = new Set(groupByOptions.map((o) => o.value));
    return valid.has(groupBy) ? groupBy : 'none';
  }, [groupBy, groupByOptions]);

  const noteTextsByEntryId = useMemo(() => {
    if (effectiveSearchPrefs.scope !== 'deep') return undefined;
    const map = new Map<string, string[]>();
    for (const n of notes) {
      if (n.deletedAt !== null || n.storyId !== story.id) continue;
      if (n.chapter > story.viewChapter) continue;
      for (const entryId of n.mentionEntryIds ?? []) {
        const arr = map.get(entryId) ?? [];
        arr.push(n.text);
        map.set(entryId, arr);
      }
    }
    return map;
  }, [effectiveSearchPrefs.scope, notes, story.id, story.viewChapter]);

  // Filter & rank visible snapshots (title-first by default, configurable via persisted search settings)
  const filteredSnapshots = useMemo(() => {
    const base = filterAndRankLibrarySnapshots({
      snapshots: allSnapshots,
      selectedKindId,
      hideInactive,
      hideMinor,
      pinnedOnly,
      filterText,
      searchPrefs: effectiveSearchPrefs,
      sortMode,
      viewChapter: story.viewChapter,
      noteTextsByEntryId,
    });
    if (!missingPortraitOnly) return base;
    return base.filter((snap) => {
      if (!snap.pictureId) return true;
      const m = mediaById.get(snap.pictureId);
      return !m || m.deletedAt !== null;
    });
  }, [
    allSnapshots,
    selectedKindId,
    hideInactive,
    hideMinor,
    pinnedOnly,
    missingPortraitOnly,
    mediaById,
    filterText,
    effectiveSearchPrefs,
    sortMode,
    story.viewChapter,
    noteTextsByEntryId,
  ]);

  // Grouping logic (respects Ladder ordering!)
  const groupedSections = useMemo(() => {
    if (effectiveGroupBy === 'none') {
      return [{ key: 'all', title: '', items: filteredSnapshots }];
    }

    const buckets = new Map<string, EntrySnapshot[]>();
    const pushBucket = (title: string, snap: EntrySnapshot) => {
      const arr = buckets.get(title) ?? [];
      arr.push(snap);
      buckets.set(title, arr);
    };

    let ladderOrder: string[] | null = null;

    if (effectiveGroupBy === 'kind') {
      for (const s of filteredSnapshots) pushBucket(s.kind.plural, s);
    } else if (effectiveGroupBy.startsWith('field:')) {
      const fid = effectiveGroupBy.slice(6);
      const fieldDef = selectedKind?.fields.find((f) => f.id === fid);
      if (fieldDef?.ordered && fieldDef.choices.length > 0) {
        const vals = fieldDef.choices.map((c) => c.label ?? c.value);
        ladderOrder = fieldDef.direction === 'highest_first' ? vals : vals.slice().reverse();
      }
      for (const s of filteredSnapshots) {
        const raw = s.fields[fid]?.value;
        const choice = fieldDef?.choices.find((c) => c.value === raw);
        pushBucket(choice?.label ?? raw ?? 'Unassigned', s);
      }
    } else if (effectiveGroupBy.startsWith('fieldLabel:')) {
      const lbl = effectiveGroupBy.slice(11);
      for (const s of filteredSnapshots) {
        const f = s.kind.fields.find((fld) => !fld.archived && fld.label === lbl);
        const val = f ? s.fields[f.id]?.value : undefined;
        pushBucket(val ?? 'Unassigned', s);
      }
    } else if (effectiveGroupBy.startsWith('rel:')) {
      const rid = effectiveGroupBy.slice(4);
      for (const s of filteredSnapshots) {
        const matching = getLinksForEntryAndRelation(linkIndex, s.entry.id, rid, 'out');
        if (matching.length === 0) {
          pushBucket('None', s);
        } else {
          for (const m of matching) {
            const targetName = entriesById.get(m.toId)?.name ?? 'Unknown';
            pushBucket(targetName, s);
          }
        }
      }
    }

    const entriesArr = Array.from(buckets.entries()).map(([title, items]) => ({
      key: title,
      title,
      items,
    }));

    if (ladderOrder) {
      entriesArr.sort((a, b) => {
        const ia = ladderOrder!.indexOf(a.title);
        const ib = ladderOrder!.indexOf(b.title);
        if (ia === -1 && ib === -1) return a.title.localeCompare(b.title);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    } else {
      entriesArr.sort((a, b) => {
        if (a.title === 'Unassigned' || a.title === 'None') return 1;
        if (b.title === 'Unassigned' || b.title === 'None') return -1;
        return a.title.localeCompare(b.title);
      });
    }

    return entriesArr;
  }, [effectiveGroupBy, filteredSnapshots, selectedKind, linkIndex, entriesById]);

  // Recap card data
  const recentChapters = useMemo(() => {
    return Array.from(index.chapters.values())
      .filter((c) => c.chapter <= story.viewChapter)
      .sort((a, b) => b.chapter - a.chapter)
      .slice(0, 3);
  }, [index.chapters, story.viewChapter]);

  const recentChanges = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ statementId: string; chapter: UnitNumber; formulaText: string }> = [];
    for (let i = index.opsByChapter.length - 1; i >= 0 && out.length < 3; i--) {
      const op = index.opsByChapter[i];
      if (op.chapter > story.viewChapter) continue;
      if (seen.has(op.statementId)) continue;
      seen.add(op.statementId);
      out.push({ statementId: op.statementId, chapter: op.chapter, formulaText: op.formulaText });
    }
    return out;
  }, [index.opsByChapter, story.viewChapter]);

  const filteredOtherEntries = useMemo(() => {
    const q = normalizeName(fetchQuery);
    return otherStoryEntries
      .filter(
        (item) =>
          !q ||
          normalizeName(item.entry.name).includes(q) ||
          normalizeName(item.storyName).includes(q) ||
          normalizeName(item.kind.name).includes(q),
      )
      .slice(0, 20);
  }, [otherStoryEntries, fetchQuery]);

  const recapCounters = useMemo(() => {
    return story.recapConfig.counters.map((cnt) => {
      const count = allSnapshots.filter((s) => {
        if (s.kind.id !== cnt.kindId) return false;
        if (cnt.fieldId && cnt.fieldValue) {
          const val = s.fields[cnt.fieldId]?.value;
          return val?.toLowerCase() === cnt.fieldValue.toLowerCase();
        }
        return true;
      }).length;
      return { ...cnt, count };
    });
  }, [story.recapConfig.counters, allSnapshots]);

  const kindCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allSnapshots) {
      map.set(s.kind.id, (map.get(s.kind.id) ?? 0) + 1);
    }
    return map;
  }, [allSnapshots]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Compact Expandable Story Recap Bar (Amendment A8.6 / A10) */}
      <section className="surface-card rounded-xl overflow-hidden">
        <div
          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
            recapOpen ? 'border-b border-[var(--border)]' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <button
              type="button"
              onClick={() => setRecapOpen((v) => !v)}
              aria-expanded={recapOpen}
              className="inline-flex items-center gap-1.5 font-display text-[15px] font-semibold text-[var(--ink)] hover:text-[var(--accent)] whitespace-nowrap transition-colors cursor-pointer"
            >
              <span>Story Recap</span>
              {recapOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              )}
            </button>
            <span className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums whitespace-nowrap">
              Latest · {formatUnitLabel(story.vocabulary.unitShort, Math.max(index.maxChapter, story.readingChapter))}
            </span>
            <span aria-hidden="true" className="text-xs text-[var(--ink-muted)]">·</span>
            <span className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums whitespace-nowrap">
              {allSnapshots.length} entries
            </span>
            {story.features.inbox && story.recapConfig.inboxCount && inboxCount > 0 && (
              <>
                <span aria-hidden="true" className="text-xs text-[var(--ink-muted)]">·</span>
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <Inbox className="w-3 h-3" />
                  {inboxCount} in Inbox
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRecapOpen((v) => !v)}
              aria-label={recapOpen ? 'Collapse recap' : 'Expand recap'}
              className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] px-2 py-1 rounded cursor-pointer"
            >
              {recapOpen ? 'Hide' : 'Details'}
            </button>
          </div>
        </div>

        {recapOpen && (
          <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Recent Chapters & Recent Changes */}
            {(story.recapConfig.recentChapters || story.recapConfig.recentChanges) && (
              <div className="md:col-span-2 space-y-4">
                {story.recapConfig.recentChapters && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[var(--ink-muted)]">
                      Recent {story.vocabulary.unitPlural}
                    </div>
                    {recentChapters.length > 0 ? (
                      <div className="divide-y divide-[var(--border)]">
                        {recentChapters.map((ch) => (
                          <button
                            key={ch.opId}
                            type="button"
                            onClick={() => onOpenChapterPage(ch.chapter)}
                            className="w-full py-1.5 flex items-baseline justify-between gap-3 text-left hover:text-[var(--accent)] transition-colors cursor-pointer"
                          >
                            <span className="text-sm text-[var(--ink)] font-medium truncate">
                              <span className="font-mono-code tabular-nums text-xs text-[var(--ink-muted)] mr-2">
                                {formatUnitLabel(story.vocabulary.unitShort, ch.chapter)}
                              </span>
                              {ch.title}
                            </span>
                            {ch.summary && (
                              <span className="hidden sm:inline text-xs text-[var(--ink-muted)] truncate max-w-[240px]">
                                {ch.summary}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--ink-muted)]">
                        No {story.vocabulary.unitSingular.toLowerCase()} titles logged yet.
                      </p>
                    )}
                  </div>
                )}

                {story.recapConfig.recentChanges && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[var(--ink-muted)]">
                      Recent changes
                    </div>
                    {recentChanges.length > 0 ? (
                      <div className="divide-y divide-[var(--border)]">
                        {recentChanges.map((chg) => (
                          <div
                            key={chg.statementId}
                            className="w-full py-1.5 flex items-baseline gap-2.5 text-left"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenChapterPage(chg.chapter)}
                              className="font-mono-code tabular-nums text-xs text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                            >
                              {formatUnitLabel(story.vocabulary.unitShort, chg.chapter)}
                            </button>
                            <span className="font-mono-code text-xs text-[var(--ink)] truncate">
                              <ClickableFormulaText
                                text={chg.formulaText}
                                entries={entries}
                                kinds={kinds}
                                onClickEntry={onPeekEntry}
                              />
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--ink-muted)]">No changes logged yet.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Quiet Metrics Column */}
            <div
              className={`flex flex-col justify-between gap-3 ${
                story.recapConfig.recentChapters || story.recapConfig.recentChanges
                  ? 'md:border-l md:border-[var(--border)] md:pl-5'
                  : 'md:col-span-3'
              }`}
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-[var(--ink-muted)]">Visible entries</div>
                  <div className="text-xl font-semibold font-mono-code tabular-nums text-[var(--ink)]">
                    {allSnapshots.length}
                  </div>
                </div>
                {story.features.inbox && story.recapConfig.inboxCount && (
                  <button
                    type="button"
                    onClick={onOpenInbox}
                    className="text-left group cursor-pointer"
                  >
                    <div className="text-xs text-[var(--ink-muted)] group-hover:text-[var(--accent)] flex items-center gap-1">
                      <Inbox className="w-3 h-3" />
                      Inbox
                    </div>
                    <div className="text-xl font-semibold font-mono-code tabular-nums text-[var(--ink)] group-hover:text-[var(--accent)]">
                      {inboxCount}
                    </div>
                  </button>
                )}
                {recapCounters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectKindId(c.kindId)}
                    className="text-left group cursor-pointer"
                  >
                    <div className="text-xs text-[var(--ink-muted)] group-hover:text-[var(--accent)] truncate">
                      {c.label}
                    </div>
                    <div className="text-xl font-semibold font-mono-code tabular-nums text-[var(--ink)]">
                      {c.count}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Kind Filter Tabs Row */}
      <div className="relative flex items-center justify-between gap-3 flex-wrap">
        <div
          role="tablist"
          aria-label="Filter by kind"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedKindId === null}
            onClick={() => onSelectKindId(null)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              selectedKindId === null
                ? 'bg-[var(--ink)] text-[var(--canvas)] border-[var(--ink)] shadow-2xs font-semibold'
                : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
            }`}
          >
            All <span className="font-mono-code tabular-nums opacity-75 ml-0.5">({allSnapshots.length})</span>
          </button>

          {visibleKinds.map((k) => {
            const active = selectedKindId === k.id;
            const count = kindCounts.get(k.id) ?? 0;
            const adaptedColor = adaptColorForTheme(
              k.color,
              themeMode,
              colorVibrancy,
              autoDarkContrast,
            );
            return (
              <div
                key={k.id}
                className={`inline-flex items-center rounded-lg border transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--canvas)] border-[var(--ink)] shadow-2xs font-semibold'
                    : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/70'
                }`}
              >
                {onSaveKind && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setStylingKindId((prev) => (prev === k.id ? null : k.id));
                    }}
                    title={`Recolor ${k.name}`}
                    aria-label={`Recolor ${k.name}`}
                    className="pl-2 pr-0.5 py-1.5 flex items-center justify-center cursor-pointer group"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/20 transition-transform group-hover:scale-125"
                      style={{ backgroundColor: adaptedColor }}
                    />
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectKindId(k.id)}
                  className={`inline-flex items-center gap-1.5 ${
                    onSaveKind ? 'pl-1 pr-3' : 'px-3'
                  } py-1.5 text-xs font-medium cursor-pointer`}
                >
                  <span
                    className="font-mono-code font-bold"
                    style={{ color: active ? undefined : adaptedColor }}
                  >
                    {k.sigil}
                  </span>
                  <span>{k.plural}</span>
                  <span className="font-mono-code tabular-nums opacity-70">{count}</span>
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onOpenKindDesigner}
            aria-label="Add or edit kinds"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-dashed border-[var(--border-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--surface)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Kind
          </button>
        </div>

        {/* Edit-in-place Kind Color Popover (rendered outside overflow-x-auto so it never clips) */}
        {stylingKind && onSaveKind && (
          <InlineStylePopover
            open
            title={stylingKind.name}
            subtitle={`Sigil ${stylingKind.sigil} · Recolor across Library, Mindmap & Maps`}
            color={stylingKind.color}
            storyColors={storyColors}
            onChangeColor={(hex) => onSaveKind({ ...stylingKind, color: hex }, false)}
            onClose={() => setStylingKindId(null)}
          />
        )}

        {/* Contextual Edit Kind / Map / Chart buttons when a single kind is selected (5.2) */}
        {selectedKind && (
          <div className="flex items-center gap-2 shrink-0">
            {organicActions && (
              <button
                type="button"
                onClick={() => setEditingKindId(selectedKind.id)}
                title={`Edit ${selectedKind.name} kind, fields, ladders & links`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit {selectedKind.name}
              </button>
            )}
            {story.features.map && selectedKind.linkable && (
              <button
                type="button"
                onClick={() => onOpenMapForKind(selectedKind.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Map {selectedKind.plural}
              </button>
            )}
            {story.features.chart && (
              <button
                type="button"
                onClick={() => onOpenChartForKind(selectedKind.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Chart {selectedKind.plural}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Saved Smart Views Bar */}
      {((story.savedViews && story.savedViews.length > 0) || savingView) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] mr-0.5">
            <Bookmark className="h-3 w-3" />
            Views:
          </span>
          {(story.savedViews ?? []).map((sv) => (
            <div
              key={sv.id}
              className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs overflow-hidden"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectKindId(sv.kindId);
                  setFilterText(sv.filterText);
                  setPrefs({
                    sortMode: sv.sortMode,
                    groupBy: sv.groupBy,
                    viewStyle: sv.viewStyle ?? 'cards',
                    hideTheories: sv.hideTheories,
                    hideInactive: sv.hideInactive,
                    hideMinor: sv.hideMinor,
                    pinnedOnly: sv.pinnedOnly,
                  });
                  setVisibleLimit(60);
                }}
                className="px-2.5 py-1 text-[var(--ink)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] cursor-pointer font-medium"
              >
                {sv.name}
              </button>
              {onSaveViews && (
                <button
                  type="button"
                  onClick={() =>
                    onSaveViews((story.savedViews ?? []).filter((v) => v.id !== sv.id))
                  }
                  aria-label={`Remove saved view ${sv.name}`}
                  className="px-1.5 py-1 text-[var(--ink-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
          {savingView && onSaveViews && (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newViewName.trim()) {
                    const nextView: SavedLibraryView = {
                      id: createId('view'),
                      name: newViewName.trim(),
                      kindId: selectedKindId,
                      filterText,
                      sortMode,
                      groupBy: effectiveGroupBy,
                      hideTheories,
                      hideInactive,
                      hideMinor,
                      pinnedOnly,
                      viewStyle,
                    };
                    onSaveViews([...(story.savedViews ?? []), nextView]);
                    setNewViewName('');
                    setSavingView(false);
                  } else if (e.key === 'Escape') {
                    setSavingView(false);
                  }
                }}
                placeholder="View name (e.g. Alive Cast)..."
                aria-label="New smart view name"
                autoFocus
                className="w-44 rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)] outline-none"
              />
              <button
                type="button"
                disabled={!newViewName.trim()}
                onClick={() => {
                  if (!newViewName.trim()) return;
                  const nextView: SavedLibraryView = {
                    id: createId('view'),
                    name: newViewName.trim(),
                    kindId: selectedKindId,
                    filterText,
                    sortMode,
                    groupBy: effectiveGroupBy,
                    hideTheories,
                    hideInactive,
                    hideMinor,
                    pinnedOnly,
                    viewStyle,
                  };
                  onSaveViews([...(story.savedViews ?? []), nextView]);
                  setNewViewName('');
                  setSavingView(false);
                }}
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setSavingView(false)}
                aria-label="Cancel saving view"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Unified Filter, Sort, Searchable Group By & View Mode toolbar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
            <SearchInput
              value={filterText}
              onChange={(next) => {
                setFilterText(next);
                setVisibleLimit(60);
              }}
              placeholder={
                effectiveSearchPrefs.scope === 'title_only'
                  ? `Search titles at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}…`
                  : effectiveSearchPrefs.scope === 'title_aliases'
                    ? `Search titles & aliases at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}…`
                    : `Search ${selectedKind ? selectedKind.plural.toLowerCase() : 'entries'} at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}…`
              }
              ariaLabel="Filter library entries"
              count={
                filterText.trim()
                  ? { shown: filteredSnapshots.length, total: allSnapshots.length }
                  : undefined
              }
              className="flex-1 min-w-[160px]"
            />

            {/* Persistent Search Settings Popover */}
            <div ref={searchSettingsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSearchSettingsOpen((v) => !v)}
                aria-expanded={searchSettingsOpen}
                aria-label="Search settings"
                title="Search settings (scope, title-first ranking, match style)"
                className={`relative inline-flex items-center gap-1 px-2 py-2 text-xs rounded-lg border transition-colors cursor-pointer ${
                  searchSettingsOpen || hasCustomSearchPrefs
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">
                  {effectiveSearchPrefs.scope === 'title_only'
                    ? 'Title only'
                    : effectiveSearchPrefs.scope === 'title_aliases'
                      ? 'Titles & Aliases'
                      : effectiveSearchPrefs.scope === 'title_description'
                        ? 'Title + Desc'
                        : effectiveSearchPrefs.scope === 'deep'
                          ? 'Deep'
                          : 'Search'}
                </span>
                {hasCustomSearchPrefs && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>

              {searchSettingsOpen && (
                <div
                  role="dialog"
                  aria-label="Library search settings"
                  className="absolute left-0 sm:left-auto sm:right-0 top-full z-40 mt-1.5 w-[min(320px,calc(100vw-2rem))] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xl space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">Search Settings</span>
                    {hasCustomSearchPrefs && (
                      <button
                        type="button"
                        onClick={() => setSearchPrefs(DEFAULT_LIBRARY_SEARCH_PREFS)}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Reset default
                      </button>
                    )}
                  </div>

                  {/* Scope selector */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      Where to search
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {(
                        [
                          {
                            id: 'smart',
                            label: 'Smart (Title first + fields)',
                            hint: 'Title matches rank first, then aliases, description & fields',
                          },
                          {
                            id: 'title_only',
                            label: 'Title only',
                            hint: 'Match entry names exclusively',
                          },
                          {
                            id: 'title_aliases',
                            label: 'Title & Aliases',
                            hint: 'Match entry names and alternate names / titles',
                          },
                          {
                            id: 'title_description',
                            label: 'Title, Aliases & Description',
                            hint: 'Includes bio/summary text, skips custom fields',
                          },
                          {
                            id: 'deep',
                            label: 'Deep (Everything + Notes)',
                            hint: 'Also searches linked reading notes up to current chapter',
                          },
                        ] as Array<{ id: LibrarySearchScope; label: string; hint: string }>
                      ).map((opt) => {
                        const active = effectiveSearchPrefs.scope === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setSearchPrefs((prev) => ({
                                ...DEFAULT_LIBRARY_SEARCH_PREFS,
                                ...prev,
                                scope: opt.id,
                              }))
                            }
                            className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]'
                                : 'border-[var(--border)] bg-[var(--canvas)]/60 text-[var(--ink)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-medium leading-tight">{opt.label}</div>
                              <div className="text-[10.5px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                                {opt.hint}
                              </div>
                            </div>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Result order while typing */}
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      Result order while searching
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'relevance', label: 'Title first' },
                          { id: 'active_sort', label: 'Keep Library sort' },
                        ] as Array<{ id: LibrarySearchOrderMode; label: string }>
                      ).map((opt) => {
                        const active = effectiveSearchPrefs.orderMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setSearchPrefs((prev) => ({
                                ...DEFAULT_LIBRARY_SEARCH_PREFS,
                                ...prev,
                                orderMode: opt.id,
                              }))
                            }
                            className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-medium text-center transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Match style */}
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      Word matching
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'contains', label: 'Contains anywhere' },
                          { id: 'starts_with', label: 'Starts with' },
                        ] as Array<{ id: LibrarySearchMatchStyle; label: string }>
                      ).map((opt) => {
                        const active = effectiveSearchPrefs.matchStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setSearchPrefs((prev) => ({
                                ...DEFAULT_LIBRARY_SEARCH_PREFS,
                                ...prev,
                                matchStyle: opt.id,
                              }))
                            }
                            className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-medium text-center transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {onOpenCaptureCreateKind && (
              <button
                type="button"
                onClick={() => onOpenCaptureCreateKind(selectedKindId)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                title={`Create new ${selectedKind ? selectedKind.name : 'entry'} in Capture`}
              >
                <Plus className="w-3.5 h-3.5" />
                Create{selectedKind ? ` ${selectedKind.name}` : ''}
              </button>
            )}

            <label className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <select
                aria-label="Sort entries"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="px-2 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
              >
                <option value="on_stage">On-stage first</option>
                <option value="recent">Recent activity</option>
                <option value="az">A – Z</option>
                <option value="first_seen">First seen</option>
              </select>
            </label>

            {/* Searchable Group By Picker (includes all relations with groupInLibrary) */}
            <SearchableOptionSelect
              options={groupByOptions}
              value={effectiveGroupBy}
              onChange={(val) => {
                setGroupBy(val || 'none');
                setVisibleLimit(60);
              }}
              placeholder="Group by..."
              searchPlaceholder="Search fields or relations..."
              ariaLabel="Group entries by"
              allowClear={effectiveGroupBy !== 'none'}
              className="w-40 sm:w-44"
            />

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filtersOpen || activeFilterCount > 0
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            {/* View style selector: Cards / Compact / Table / Board */}
            <div
              role="group"
              aria-label="Library view mode"
              className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => patchPrefs({ viewStyle: 'cards' })}
                aria-pressed={viewStyle === 'cards'}
                title="Gallery cards view"
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs cursor-pointer ${
                  viewStyle === 'cards'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <span className="w-px bg-[var(--border)]" />
              <button
                type="button"
                onClick={() => patchPrefs({ viewStyle: 'compact' })}
                aria-pressed={viewStyle === 'compact'}
                title="Compact list view"
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs cursor-pointer ${
                  viewStyle === 'compact'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Compact</span>
              </button>
              <span className="w-px bg-[var(--border)]" />
              <button
                type="button"
                onClick={() => patchPrefs({ viewStyle: 'table' })}
                aria-pressed={viewStyle === 'table'}
                title="Spreadsheet table view"
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs cursor-pointer ${
                  viewStyle === 'table'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <span className="w-px bg-[var(--border)]" />
              <button
                type="button"
                onClick={() => {
                  const defaultGroup =
                    effectiveGroupBy !== 'none'
                      ? effectiveGroupBy
                      : groupByOptions.find((o) => o.value !== 'none')?.value ?? 'none';
                  patchPrefs({ viewStyle: 'board', groupBy: defaultGroup });
                }}
                aria-pressed={viewStyle === 'board'}
                title="Kanban board grouped columns view"
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs cursor-pointer ${
                  viewStyle === 'board'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Board</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => {
                  if (v) setSelectedIds([]);
                  return !v;
                });
              }}
              aria-pressed={selectMode}
              title="Select multiple entries for bulk actions"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectMode
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Select
            </button>

            {onSaveViews && !savingView && (
              <button
                type="button"
                onClick={() => setSavingView(true)}
                title="Bookmark current filters as a Smart View"
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Save view</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              title="Import or export entries as CSV spreadsheet"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>

            {otherStoryEntries.length > 0 && kinds.length > 0 && onFetchEntryFromStory && (
              <button
                type="button"
                onClick={() => {
                  setFetchQuery('');
                  setFetchSelectedId('');
                  setFetchTargetKindId(selectedKindId ?? visibleKinds[0]?.id ?? kinds[0]?.id ?? '');
                  setFetchOpen(true);
                }}
                title="Import an entry from another story"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Fetch
              </button>
            )}
          </div>
        </div>

        {/* Expandable Secondary Filter Drawer */}
        {filtersOpen && (
          <div className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">Show:</span>
            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              aria-pressed={pinnedOnly}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pinnedOnly
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Pin className="w-3 h-3" />
              Pinned only
            </button>

            {story.features.theories && (
              <button
                type="button"
                onClick={() => setHideTheories((v) => !v)}
                aria-pressed={hideTheories}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hideTheories
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {hideTheories ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {hideTheories ? 'Theories hidden' : 'Hide theories'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setHideInactive((v) => !v)}
              aria-pressed={hideInactive}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hideInactive
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Active only
            </button>

            <button
              type="button"
              onClick={() => setHideMinor((v) => !v)}
              aria-pressed={hideMinor}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hideMinor
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Hide minor
            </button>

            {story.features.pictures && (
              <button
                type="button"
                onClick={() => setMissingPortraitOnly((v) => !v)}
                aria-pressed={missingPortraitOnly}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  missingPortraitOnly
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] font-medium'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <ImageOff className="w-3 h-3" />
                Missing portrait
              </button>
            )}

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPinnedOnly(false);
                  setHideTheories(false);
                  setHideInactive(false);
                  setHideMinor(false);
                  setMissingPortraitOnly(false);
                }}
                className="ml-auto text-xs text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredSnapshots.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-4">
          {kinds.length === 0 ? (
            <>
              <Sparkles className="w-8 h-8 text-[var(--accent)] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[var(--text)]">
                  Create your first kind
                </h3>
                <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
                  Start from a blank kind with your own sigil, fields, and rules — or load one of your saved kind presets.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={onOpenKindDesigner}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Blank Kind
                </button>
              </div>
              {onQuickAddKindPreset && userKindPresets.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
                    Your Kind Presets
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {userKindPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onQuickAddKindPreset(preset.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <span className="font-mono-code font-bold" style={{ color: preset.kind.color }}>
                          {preset.kind.sigil}
                        </span>
                        + {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {onQuickAddKindPreset && (
                <div className="pt-2 border-t border-[var(--border)]/70 max-w-md mx-auto">
                  <button
                    type="button"
                    onClick={() => setShowBuiltinKindStarters((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showBuiltinKindStarters ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    Built-in starter kinds ({KIND_PRESETS.length})
                  </button>
                  {showBuiltinKindStarters && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
                      {KIND_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onQuickAddKindPreset(preset.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <span className="font-mono-code font-bold" style={{ color: preset.kind.color }}>
                            {preset.kind.sigil}
                          </span>
                          + {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                  No entries visible at {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                </h3>
                <p className="text-sm text-[var(--ink-muted)] max-w-md mx-auto">
                  {filterText
                    ? 'Try clearing your search filter or moving the time-travel slider forward.'
                    : `Tap Capture to add your first ${visibleKinds[0]?.name.toLowerCase() ?? 'entry'}, or type ${visibleKinds[0]?.sigil ?? '@'}Name in Text mode.`}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCaptureBlank}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Open Capture
              </button>
            </>
          )}
        </div>
      ) : (
        (() => {
          // Progressive pagination across grouped sections
          let budget = visibleLimit;
          const totalItemsCount = groupedSections.reduce((sum, s) => sum + s.items.length, 0);
          const slicedSections = groupedSections
            .map((sec) => {
              if (budget <= 0) return { ...sec, items: [] as EntrySnapshot[] };
              const take = sec.items.slice(0, budget);
              budget -= take.length;
              return { ...sec, items: take };
            })
            .filter((sec) => sec.items.length > 0);
          const renderedCount = slicedSections.reduce((sum, s) => sum + s.items.length, 0);
          const remainingCount = Math.max(0, totalItemsCount - renderedCount);
          const selectedIdSet = new Set(selectedIds);
          const visibleEntryIds = filteredSnapshots.map((s) => s.entry.id);
          const selectedVisibleCount = visibleEntryIds.filter((id) => selectedIdSet.has(id)).length;
          const allVisibleSelected =
            visibleEntryIds.length > 0 && selectedVisibleCount === visibleEntryIds.length;
          const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

          const toggleSelect = (id: string, shiftKey = false) => {
            if (shiftKey && lastSelectedAnchorRef.current) {
              const anchorIdx = visibleEntryIds.indexOf(lastSelectedAnchorRef.current);
              const targetIdx = visibleEntryIds.indexOf(id);
              if (anchorIdx !== -1 && targetIdx !== -1) {
                const start = Math.min(anchorIdx, targetIdx);
                const end = Math.max(anchorIdx, targetIdx);
                const rangeIds = visibleEntryIds.slice(start, end + 1);
                setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
                lastSelectedAnchorRef.current = id;
                return;
              }
            }
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            );
            lastSelectedAnchorRef.current = id;
          };

          const handleToggleSelectAllVisible = () => {
            if (allVisibleSelected) {
              setSelectedIds([]);
            } else {
              setSelectedIds(visibleEntryIds);
            }
          };

          const startLongPress = (e: React.PointerEvent, entryId: string) => {
            if (selectMode) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if ((e.target as HTMLElement).closest('[data-row-action]')) return;
            cancelLongPress();
            longPressStartRef.current = { x: e.clientX, y: e.clientY, entryId };
            setPressingEntryId(entryId);
            longPressTimerRef.current = window.setTimeout(() => {
              longPressTimerRef.current = null;
              longPressStartRef.current = null;
              suppressClickEntryIdRef.current = entryId;
              setPressingEntryId(null);
              setSelectMode(true);
              setSelectedIds((prev) => (prev.includes(entryId) ? prev : [...prev, entryId]));
              lastSelectedAnchorRef.current = entryId;
              if (
                e.pointerType !== 'mouse' &&
                typeof navigator !== 'undefined' &&
                'vibrate' in navigator &&
                (!('userActivation' in navigator) ||
                  (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
                    .userActivation?.hasBeenActive)
              ) {
                try {
                  navigator.vibrate(18);
                } catch {
                  // ignore unsupported haptic
                }
              }
            }, LONG_PRESS_MS);
          };

          const moveLongPress = (e: React.PointerEvent) => {
            const start = longPressStartRef.current;
            if (!start) return;
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
              cancelLongPress();
            }
          };

          const handleEntryRowClick = (e: React.MouseEvent, entryId: string) => {
            if (suppressClickEntryIdRef.current === entryId) {
              suppressClickEntryIdRef.current = null;
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            if (selectMode) {
              e.preventDefault();
              toggleSelect(entryId, e.shiftKey);
              return;
            }
            if (getEffectiveWorkspaceSettings(story).defaultOpenBehavior === 'peek') {
              onPeekEntry(entryId);
            } else {
              onOpenEntry(entryId);
            }
          };

          const getHighlightLinks = (snap: EntrySnapshot) =>
            snap.kind.peekLayout
              .filter((p) => p.type === 'relation' && p.relationTypeId)
              .slice(0, 2)
              .flatMap((p) => {
                const hits = getLinksForEntryAndRelation(
                  linkIndex,
                  snap.entry.id,
                  p.relationTypeId!,
                  p.direction ?? 'both',
                );
                const first = hits[0];
                if (!first) return [];
                const target = entriesById.get(
                  first.fromId === snap.entry.id ? first.toId : first.fromId,
                );
                if (!target) return [];
                const targetKind = kindsById.get(target.kindId);
                const prefix = targetKind?.sigil ?? '';
                return [
                  first.role
                    ? `${prefix}${target.name} (${first.role})`
                    : `${prefix}${target.name}`,
                ];
              });

          const getHighlightFields = (snap: EntrySnapshot) =>
            snap.kind.fields
              .filter(
                (f) =>
                  !f.archived &&
                  f.showOnPeek &&
                  f.id !== snap.kind.statusFieldId &&
                  f.id !== snap.kind.summaryFieldId &&
                  (compactRows || viewStyle === 'table' || f.id !== snap.kind.librarySubtitleFieldId) &&
                  snap.fields[f.id],
              )
              .slice(0, 2)
              .map((f) => {
                const val = snap.fields[f.id].value;
                if (f.type === 'entry') {
                  const target = snap.fields[f.id].targetId
                    ? entriesById.get(snap.fields[f.id].targetId!)
                    : null;
                  return target ? target.name : val;
                }
                const choice = f.choices.find((c) => c.value === val);
                return choice?.label ?? `${f.label} ${val}`;
              });

          return (
            <div className="space-y-4">
              {selectMode && (
                <LibraryBulkBar
                  story={story}
                  kinds={kinds}
                  relationTypes={relationTypes}
                  allSnapshots={allSnapshots}
                  selectedIds={selectedIds}
                  totalVisibleCount={filteredSnapshots.length}
                  allVisibleSelected={allVisibleSelected}
                  onToggleSelectAllVisible={handleToggleSelectAllVisible}
                  onClearSelection={() => setSelectedIds([])}
                  onExitSelectMode={exitSelectMode}
                  onSendToBatch={onSendEntriesToBatch}
                  onRunBulkFormulas={onRunBulkFormulas}
                  onBulkTogglePin={onBulkTogglePin}
                  onBulkToggleMinor={onBulkToggleMinor}
                  onBulkDelete={onBulkDelete}
                  organicActions={organicActions}
                />
              )}
              {viewStyle === 'board' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                    <span>
                      Grouped into{' '}
                      <strong className="text-[var(--ink)] font-mono-code tabular-nums">
                        {slicedSections.length}
                      </strong>{' '}
                      column{slicedSections.length === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>Columns by:</span>
                      <SearchableOptionSelect
                        value={effectiveGroupBy}
                        onChange={setGroupBy}
                        options={groupByOptions}
                        ariaLabel="Board group columns by"
                      />
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 overflow-x-auto pb-3 -mx-1 px-1">
                    {slicedSections.map((sec) => {
                      const secEntryIds = sec.items.map((s) => s.entry.id);
                      const allSecSelected =
                        secEntryIds.length > 0 && secEntryIds.every((id) => selectedIdSet.has(id));
                      return (
                        <div
                          key={sec.key}
                          className="w-[276px] sm:w-[292px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/55 flex flex-col max-h-[68vh]"
                        >
                          <div className="px-3 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold text-[var(--ink)] truncate">
                              {sec.title || 'All Entries'}
                            </h3>
                            <div className="flex items-center gap-2 shrink-0">
                              {selectMode && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (allSecSelected) {
                                      const removeSet = new Set(secEntryIds);
                                      setSelectedIds((prev) =>
                                        prev.filter((id) => !removeSet.has(id)),
                                      );
                                    } else {
                                      setSelectedIds((prev) =>
                                        Array.from(new Set([...prev, ...secEntryIds])),
                                      );
                                    }
                                  }}
                                  className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                                >
                                  {allSecSelected ? 'None' : 'All'}
                                </button>
                              )}
                              <span className="text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)]">
                                {sec.items.length}
                              </span>
                            </div>
                          </div>
                          <div className="p-2 space-y-2 overflow-y-auto flex-1">
                            {sec.items.map((snap, idx) => {
                              const mediaItem = snap.pictureId
                                ? mediaById.get(snap.pictureId)
                                : null;
                              const isSelected = selectedIdSet.has(snap.entry.id);
                              const isPressing = pressingEntryId === snap.entry.id;
                              const hl = getHighlightLinks(snap).slice(0, 2);
                              return (
                                <div
                                  key={`${selectedKindId ?? 'all'}_board_${sec.key}_${snap.entry.id}`}
                                  data-library-entry-row={snap.entry.id}
                                  style={
                                    idx < 12
                                      ? ({ '--stagger-i': idx } as React.CSSProperties)
                                      : undefined
                                  }
                                  onPointerDown={(e) => startLongPress(e, snap.entry.id)}
                                  onPointerMove={moveLongPress}
                                  onPointerUp={cancelLongPress}
                                  onPointerCancel={cancelLongPress}
                                  onPointerLeave={cancelLongPress}
                                  onClick={(e) => {
                                    if ((e.target as HTMLElement).closest('[data-row-action]'))
                                      return;
                                    handleEntryRowClick(e, snap.entry.id);
                                  }}
                                  className={`chronicle-card-lift ${idx < 12 ? 'chronicle-stagger-item' : ''} rounded-lg border bg-[var(--surface)] p-2.5 space-y-1.5 transition-colors select-none cursor-pointer ${
                                    isSelected
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                                      : isPressing
                                        ? 'border-[var(--accent)]/60'
                                        : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                                  } ${snap.statusInactive ? 'opacity-70' : ''}`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    {selectMode && (
                                      <button
                                        type="button"
                                        data-row-action="true"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleSelect(snap.entry.id, e.shiftKey);
                                        }}
                                        aria-label={`Select ${snap.entry.name}`}
                                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer ${
                                          isSelected
                                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                            : 'border-[var(--border-strong)] bg-[var(--surface)]'
                                        }`}
                                      >
                                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                                      </button>
                                    )}
                                    <EntryAvatar
                                      name={snap.entry.name}
                                      kind={snap.kind}
                                      mediaItem={mediaItem}
                                      inactive={snap.statusInactive}
                                      size="sm"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-semibold text-[var(--ink)] truncate flex items-center gap-1">
                                        <span className="truncate">{snap.entry.name}</span>
                                        {snap.entry.pinned && (
                                          <Pin className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                        )}
                                      </div>
                                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                        {snap.status || snap.kind.name} ·{' '}
                                        <span className="font-mono-code tabular-nums">
                                          {formatUnitLabel(story.vocabulary.unitShort, snap.lastSeen)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  {snap.summary && (
                                    <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2 leading-snug">
                                      {snap.summary}
                                    </p>
                                  )}
                                  {hl.length > 0 && (
                                    <div className="text-[10.5px] text-[var(--ink-muted)] truncate pt-1 border-t border-[var(--border)]/60">
                                      {hl.join(' · ')}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : slicedSections.map((sec) => {
                const secEntryIds = sec.items.map((s) => s.entry.id);
                const allSecSelected =
                  secEntryIds.length > 0 && secEntryIds.every((id) => selectedIdSet.has(id));
                return (
                  <div key={sec.key} className="space-y-2">
                    {sec.title && (
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="text-xs font-semibold text-[var(--ink-muted)] tracking-wide truncate">
                            {sec.title}
                          </h3>
                          {selectMode && (
                            <button
                              type="button"
                              onClick={() => {
                                if (allSecSelected) {
                                  const removeSet = new Set(secEntryIds);
                                  setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
                                } else {
                                  setSelectedIds((prev) =>
                                    Array.from(new Set([...prev, ...secEntryIds])),
                                  );
                                }
                              }}
                              className="text-[11px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
                            >
                              {allSecSelected ? 'Deselect group' : 'Select group'}
                            </button>
                          )}
                        </div>
                        <span className="text-xs font-mono-code tabular-nums text-[var(--ink-muted)]">
                          {sec.items.length}
                        </span>
                      </div>
                    )}

                    {viewStyle === 'table' ? (
                      <div className="surface-card rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/55 text-[11px] font-semibold text-[var(--ink-muted)]">
                              {selectMode && (
                                <th className="w-10 px-3 py-2">
                                  <button
                                    type="button"
                                    onClick={handleToggleSelectAllVisible}
                                    aria-label={
                                      allVisibleSelected
                                        ? 'Deselect all visible entries'
                                        : 'Select all visible entries'
                                    }
                                    className={`flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer ${
                                      allVisibleSelected || someVisibleSelected
                                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                        : 'border-[var(--border-strong)] bg-[var(--surface)]'
                                    }`}
                                  >
                                    {allVisibleSelected ? (
                                      <Check className="h-3 w-3 stroke-[3]" />
                                    ) : someVisibleSelected ? (
                                      <Minus className="h-3 w-3 stroke-[3]" />
                                    ) : null}
                                  </button>
                                </th>
                              )}
                              <th className="px-3 py-2">Name</th>
                              <th className="px-3 py-2">Kind</th>
                              <th className="px-3 py-2">Status / Details</th>
                              <th className="px-3 py-2 hidden md:table-cell">Connections</th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">Last seen</th>
                              <th className="px-2 py-2 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {sec.items.map((snap) => {
                              const hl = getHighlightLinks(snap);
                              const hf = getHighlightFields(snap);
                              const isSelected = selectedIdSet.has(snap.entry.id);
                              const isPressing = pressingEntryId === snap.entry.id;
                              return (
                                <tr
                                  key={snap.entry.id}
                                  data-library-entry-row={snap.entry.id}
                                  onPointerDown={(e) => startLongPress(e, snap.entry.id)}
                                  onPointerMove={moveLongPress}
                                  onPointerUp={cancelLongPress}
                                  onPointerCancel={cancelLongPress}
                                  onPointerLeave={cancelLongPress}
                                  onContextMenu={(e) => {
                                    if (isPressing || suppressClickEntryIdRef.current === snap.entry.id) {
                                      e.preventDefault();
                                    }
                                  }}
                                  onClick={(e) => {
                                    if ((e.target as HTMLElement).closest('[data-row-action]')) return;
                                    if (selectMode || suppressClickEntryIdRef.current === snap.entry.id) {
                                      handleEntryRowClick(e, snap.entry.id);
                                    }
                                  }}
                                  className={`transition-colors select-none ${
                                    isSelected
                                      ? 'bg-[var(--accent-soft)]/55'
                                      : isPressing
                                        ? 'bg-[var(--accent-soft)]/30'
                                        : 'hover:bg-[var(--surface-subtle)]/60'
                                  } ${selectMode ? 'cursor-pointer' : ''} ${
                                    snap.statusInactive ? 'opacity-70' : ''
                                  }`}
                                >
                                  {selectMode && (
                                    <td className="px-3 py-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleSelect(snap.entry.id, e.shiftKey);
                                        }}
                                        aria-label={`Select ${snap.entry.name}`}
                                        aria-pressed={isSelected}
                                        className={`flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer ${
                                          isSelected
                                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                            : 'border-[var(--border-strong)] bg-[var(--surface)]'
                                        }`}
                                      >
                                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                                      </button>
                                    </td>
                                  )}
                                  <td className="px-3 py-2 font-semibold text-[var(--ink)]">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEntryRowClick(e, snap.entry.id);
                                      }}
                                      className="inline-flex items-center gap-1.5 hover:text-[var(--accent)] cursor-pointer text-left"
                                    >
                                      <span
                                        className="font-mono-code font-bold"
                                        style={{
                                          color: adaptColorForTheme(
                                            snap.kind.color,
                                            themeMode,
                                            colorVibrancy,
                                            autoDarkContrast,
                                          ),
                                        }}
                                      >
                                        {snap.kind.sigil}
                                      </span>
                                      <span>{snap.entry.name}</span>
                                      {snap.entry.pinned && <Pin className="w-3 h-3 text-[var(--accent)]" />}
                                    </button>
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <span
                                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                                      style={getBadgeSurfaceStyle(snap.kind.color, {
                                        theme: themeMode,
                                        vibrancy: colorVibrancy,
                                        badgeStyle,
                                        autoDarkContrast,
                                      })}
                                    >
                                      {snap.kind.name}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-[var(--ink-muted)] max-w-[240px] truncate">
                                    {[snap.status, ...hf].filter(Boolean).join(' · ') || '—'}
                                  </td>
                                  <td className="px-3 py-2 text-[var(--ink-muted)] hidden md:table-cell max-w-[220px] truncate">
                                    {hl.join(' · ') || '—'}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-code tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                                    {formatUnitLabel(story.vocabulary.unitShort, snap.lastSeen)}
                                  </td>
                                  <td className="px-2 py-2 text-right whitespace-nowrap" data-row-action="true">
                                    <button
                                      type="button"
                                      onClick={() => onOpenCaptureForEntry(snap.entry.id)}
                                      aria-label={`Quick capture for ${snap.entry.name}`}
                                      className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                                    >
                                      <Zap className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onPeekEntry(snap.entry.id)}
                                      aria-label={`Peek ${snap.entry.name}`}
                                      className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="surface-card rounded-xl divide-y divide-[var(--border)] overflow-hidden">
                        {sec.items.map((snap, idx) => {
                          const mediaItem = snap.pictureId ? mediaById.get(snap.pictureId) : null;
                          const subtitleField = snap.kind.librarySubtitleFieldId
                            ? snap.fields[snap.kind.librarySubtitleFieldId]?.value
                            : null;
                          const displaySummary = subtitleField || snap.summary;
                          const highlightFields = getHighlightFields(snap);
                          const highlightLinks = getHighlightLinks(snap);
                          const isSelected = selectedIdSet.has(snap.entry.id);
                          const isPressing = pressingEntryId === snap.entry.id;

                          return (
                            <div
                              key={`${selectedKindId ?? 'all'}_${viewStyle}_${sec.key}_${snap.entry.id}`}
                              data-library-entry-row={snap.entry.id}
                              style={
                                idx < 12
                                  ? ({ '--stagger-i': idx } as React.CSSProperties)
                                  : undefined
                              }
                              onPointerDown={(e) => startLongPress(e, snap.entry.id)}
                              onPointerMove={moveLongPress}
                              onPointerUp={cancelLongPress}
                              onPointerCancel={cancelLongPress}
                              onPointerLeave={cancelLongPress}
                              onContextMenu={(e) => {
                                if (isPressing || suppressClickEntryIdRef.current === snap.entry.id) {
                                  e.preventDefault();
                                }
                              }}
                              onClick={(e) => {
                                if ((e.target as HTMLElement).closest('[data-row-action]')) return;
                                if (selectMode || suppressClickEntryIdRef.current === snap.entry.id) {
                                  handleEntryRowClick(e, snap.entry.id);
                                }
                              }}
                              className={`${idx < 12 ? 'chronicle-stagger-item' : ''} group px-3 sm:px-4 ${compactRows ? 'py-2' : 'py-3 sm:py-3.5'} flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3.5 transition-all select-none ${
                                isSelected
                                  ? 'bg-[var(--accent-soft)]/55 border-l-2 border-l-[var(--accent)]'
                                  : isPressing
                                    ? 'bg-[var(--accent-soft)]/30 scale-[0.995]'
                                    : 'hover:bg-[var(--surface-subtle)]/55'
                              } ${selectMode ? 'cursor-pointer' : ''} ${snap.statusInactive ? 'opacity-70' : ''}`}
                            >
                              <div className="flex items-start sm:items-center gap-2.5 sm:gap-3.5 flex-1 min-w-0">
                                {selectMode && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleSelect(snap.entry.id, e.shiftKey);
                                    }}
                                    aria-label={`Select ${snap.entry.name}`}
                                    aria-pressed={isSelected}
                                    className={`mt-1 sm:mt-0 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all cursor-pointer ${
                                      isSelected
                                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-2xs scale-105'
                                        : 'border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--accent)]'
                                    }`}
                                  >
                                    {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEntryRowClick(e, snap.entry.id);
                                  }}
                                  className="flex items-start sm:items-center gap-3 sm:gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  {!compactRows && (
                                    <div className="pt-0.5 sm:pt-0 shrink-0">
                                      <EntryAvatar
                                        name={snap.entry.name}
                                        kind={snap.kind}
                                        mediaItem={mediaItem}
                                        inactive={snap.statusInactive}
                                        disablePortrait={snap.kind.showPortraitInLibrary === false}
                                      />
                                    </div>
                                  )}

                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {compactRows && (
                                        <span
                                          className="font-mono-code text-xs font-bold shrink-0"
                                          style={{
                                            color: adaptColorForTheme(
                                              snap.kind.color,
                                              themeMode,
                                              colorVibrancy,
                                              autoDarkContrast,
                                            ),
                                          }}
                                        >
                                          {snap.kind.sigil}
                                        </span>
                                      )}
                                      <span className="font-semibold text-[14.5px] text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate">
                                        {snap.entry.name}
                                      </span>
                                      {snap.entry.pinned && (
                                        <Pin className="w-3 h-3 text-[var(--accent)] shrink-0" aria-label="Pinned" />
                                      )}
                                      {snap.aliases.length > 0 && (
                                        <span className="text-xs text-[var(--ink-muted)] truncate hidden sm:inline">
                                          aka {snap.aliases.map((a) => a.name).join(', ')}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-x-1.5 gap-y-1 text-xs text-[var(--ink-muted)] flex-wrap mt-1 sm:mt-0.5">
                                      <span
                                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium shrink-0"
                                        style={getBadgeSurfaceStyle(snap.kind.color, {
                                          theme: themeMode,
                                          vibrancy: colorVibrancy,
                                          badgeStyle,
                                          autoDarkContrast,
                                        })}
                                      >
                                        <KindIcon name={snap.kind.icon} className="w-3 h-3" />
                                        {snap.kind.name}
                                      </span>
                                      {snap.status && (
                                        <span className="inline-flex items-center gap-1.5">
                                          <span aria-hidden="true">·</span>
                                          <span className={snap.statusInactive ? 'line-through' : 'text-[var(--ink)]'}>
                                            {snap.status}
                                          </span>
                                        </span>
                                      )}
                                      {highlightLinks.map((hl, i) => (
                                        <span key={`hl_${i}`} className="inline-flex items-center gap-1.5 max-w-full">
                                          <span aria-hidden="true">·</span>
                                          <span className="text-[var(--ink)] font-medium truncate">{hl}</span>
                                        </span>
                                      ))}
                                      {highlightFields.map((hf, i) => (
                                        <span key={i} className="inline-flex items-center gap-1.5 max-w-full">
                                          <span aria-hidden="true">·</span>
                                          <span className="text-[var(--ink)] truncate">{hf}</span>
                                        </span>
                                      ))}
                                      <span className="inline-flex items-center gap-1.5 shrink-0">
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono-code tabular-nums">
                                          {formatUnitLabel(story.vocabulary.unitShort, snap.lastSeen)}
                                        </span>
                                      </span>
                                    </div>

                                    {!compactRows && displaySummary && (
                                      <p className="text-xs text-[var(--ink-muted)] truncate mt-1">
                                        {displaySummary}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              </div>

                              {/* Row actions: inline right on desktop, compact right-aligned footer strip on mobile */}
                              <div className="flex items-center justify-end gap-1 shrink-0 border-t border-[var(--border)]/50 pt-1.5 sm:border-t-0 sm:pt-0" data-row-action="true">
                                <button
                                  type="button"
                                  onClick={() => onOpenCaptureForEntry(snap.entry.id)}
                                  title={`Capture update for ${snap.entry.name}`}
                                  aria-label={`Quick capture for ${snap.entry.name}`}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:p-2 rounded-lg text-xs text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                                >
                                  <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                  <span className="sm:hidden">Update</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPeekEntry(snap.entry.id)}
                                  title={`Peek ${snap.entry.name}`}
                                  aria-label={`Peek ${snap.entry.name}`}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:p-2 rounded-lg text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                  <span className="sm:hidden">Peek</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenEntry(snap.entry.id)}
                                  aria-label={`Open sheet for ${snap.entry.name}`}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:p-2 rounded-lg text-xs font-medium text-[var(--accent)] sm:text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                                >
                                  <span className="sm:hidden">Sheet</span>
                                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {remainingCount > 0 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Load {Math.min(60, remainingCount)} more ({remainingCount} left)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(totalItemsCount)}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
              )}

            </div>
          );
        })()
      )}

      {/* Fetch Entry from Another Story Modal (Section 7) */}
      {fetchOpen && onFetchEntryFromStory && (
        <div className="chronicle-backdrop-enter fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="chronicle-modal-enter w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                  Fetch Entry from Another Story
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Imports a clean copy of an entry (name, latest description, aliases, matching fields) at{' '}
                  {formatUnitLabel(story.vocabulary.unitShort, 0)} for sequels or shared universes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFetchOpen(false)}
                aria-label="Close"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={fetchQuery}
              onChange={(e) => setFetchQuery(e.target.value)}
              placeholder="Search entries across your other stories..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--canvas)] min-h-[160px] max-h-[260px]">
              {filteredOtherEntries.length === 0 ? (
                <p className="p-4 text-xs text-[var(--ink-muted)] text-center">
                  No matching entries in other stories.
                </p>
              ) : (
                filteredOtherEntries.map(({ entry: oe, kind: ok, storyName }) => {
                  const selected = fetchSelectedId === oe.id;
                  return (
                    <button
                      key={oe.id}
                      type="button"
                      onClick={() => {
                        setFetchSelectedId(oe.id);
                        const sameNameKind = kinds.find(
                          (k) => k.name.toLowerCase() === ok.name.toLowerCase(),
                        );
                        if (sameNameKind) setFetchTargetKindId(sameNameKind.id);
                      }}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
                          : 'hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">
                          <span className="font-mono-code font-bold mr-1.5" style={{ color: ok.color }}>
                            {ok.sigil}
                          </span>
                          {oe.name}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] truncate">
                          {storyName} · {ok.name}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">
                Import into kind in {story.name}
              </span>
              <SearchableOptionSelect
                value={fetchTargetKindId}
                onChange={setFetchTargetKindId}
                options={kinds.map((k) => ({
                  value: k.id,
                  label: k.name,
                  sigil: k.sigil,
                  color: k.color,
                  sublabel: k.plural,
                }))}
                allowClear={false}
                placeholder="Choose destination kind…"
                searchPlaceholder="Search kinds…"
                ariaLabel="Import destination kind"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFetchOpen(false)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!fetchSelectedId || !fetchTargetKindId}
                onClick={() => {
                  onFetchEntryFromStory(fetchSelectedId, fetchTargetKindId);
                  setFetchOpen(false);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-white disabled:opacity-40 cursor-pointer"
              >
                Import at {formatUnitLabel(story.vocabulary.unitShort, 0)}
              </button>
            </div>
          </div>
        </div>
      )}

      <CsvImportExportModal
        open={csvModalOpen}
        story={story}
        kinds={kinds}
        relationTypes={relationTypes}
        entries={entries}
        allSnapshots={allSnapshots}
        index={index}
        initialKindId={selectedKindId}
        onApplyFormulas={(script, ch) => onRunBulkFormulas?.(script, ch)}
        onOpenDraftsInBatch={onOpenDraftsInBatch}
        onClose={() => setCsvModalOpen(false)}
      />

      {editingKind && organicActions && (
        <MiniKindEditorModal
          key={editingKind.id}
          open={true}
          onClose={() => setEditingKindId(null)}
          storyId={story.id}
          existingKinds={kinds}
          userKindPresets={organicActions.userKindPresets}
          initialKind={editingKind}
          organicActions={organicActions}
          onAfterDuplicate={(copy) => {
            onSelectKindId(copy.id);
          }}
          onAfterDelete={(deletedId) => {
            if (selectedKindId === deletedId) {
              onSelectKindId(null);
            }
          }}
          onSave={(savedKind) => {
            organicActions.saveKindInline(savedKind);
            setEditingKindId(null);
          }}
        />
      )}
    </div>
  );
}
