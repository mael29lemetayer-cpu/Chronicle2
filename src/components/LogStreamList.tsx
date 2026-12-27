import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Edit3,
  Filter,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChronicleDatabase,
  Entry,
  Kind,
  LogOp,
  OpType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import { findDependentOps } from '../engine/formulaEngine';
import {
  filterAndSortLogStatements,
  groupLogsByStatement,
  type LogSortMode,
} from '../utils/logStreamHelpers';
import { ClickableFormulaText } from './ClickableFormulaText';
import { MediaImage } from './KindIcon';
import {
  SearchableOptionSelect,
  type SearchableSelectOption,
} from './SearchablePickers';
import { StandardFilterBar } from './StandardFilterBar';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';

export interface LogStreamListProps {
  db: ChronicleDatabase;
  story: Story;
  kinds: Kind[];
  entries: Entry[];
  /** Raw LogOps for this view (either all story logs or entry-scoped logs). */
  ops: LogOp[];
  /** Show Kind, Entry, Chapter, and Sort filters (Full Log view). */
  showFullFilters?: boolean;
  /** Allow switching to Recently Deleted statements and restoring them. */
  showDeletedToggle?: boolean;
  /** Current entry ID when rendered inside an Entry Sheet (powers "via" tag and skips self-nav). */
  currentEntryId?: string | null;
  includeRolledUpIdentity?: boolean;
  defaultSort?: LogSortMode;
  initialPageSize?: number;
  emptyMessage?: string;
  onOpenEntry: (entryId: string) => void;
  onOpenChapterPage: (chapter: UnitNumber) => void;
  onEditStatement: (statementId: string, formulaText: string, chapter: UnitNumber) => void;
  onDeleteStatement: (statementId: string, cascade: boolean) => void;
  onRestoreStatement?: (statementId: string) => void;
  onBulkDeleteStatements?: (statementIds: string[], cascade: boolean) => void;
  onBulkRestoreStatements?: (statementIds: string[]) => void;
  onBulkChangeChapter?: (statementIds: string[], nextChapter: UnitNumber) => void;
  onUndoBatch?: (batchId: string) => void;
}

const OP_LABELS: Partial<Record<OpType, string>> = {
  NEW: 'New',
  SET: 'Set',
  LINK: 'Link',
  UNLINK: 'Unlink',
  EVENT: 'Event',
  DESC: 'Desc',
  ALIAS: 'Alias',
  RENAME: 'Rename',
  QUOTE: 'Quote',
  NOTE: 'Note',
  PICTURE: 'Picture',
  MERGE: 'Merge',
  ARC: 'Arc',
  CHAPTER: 'Chapter',
};

/**
 * Reusable log stream component used identically in both the Full Log view
 * and the History Log section of every Entry Sheet.
 */
export function LogStreamList({
  db,
  story,
  kinds,
  entries,
  ops,
  showFullFilters = false,
  showDeletedToggle = false,
  currentEntryId = null,
  includeRolledUpIdentity = false,
  defaultSort = 'chapter_asc',
  initialPageSize = 60,
  emptyMessage = 'No log lines recorded yet.',
  onOpenEntry,
  onOpenChapterPage,
  onEditStatement,
  onDeleteStatement,
  onRestoreStatement,
  onBulkDeleteStatements,
  onBulkRestoreStatements,
  onBulkChangeChapter,
  onUndoBatch,
}: LogStreamListProps) {
  const initialLogsMemory = useMemo(
    () => (showFullFilters ? loadStoryPageMemory(story.id).logs ?? {} : {}),
    [story.id, showFullFilters],
  );

  const [query, setQuery] = useState(() => initialLogsMemory.query ?? '');
  const [opType, setOpType] = useState<OpType | 'ALL'>(
    () => (initialLogsMemory.opType as OpType | 'ALL') || 'ALL',
  );
  const [kindId, setKindId] = useState(() => initialLogsMemory.kindId ?? '');
  const [entryId, setEntryId] = useState(() => initialLogsMemory.entryId ?? '');
  const [chapterFilter, setChapterFilter] = useState(() => initialLogsMemory.chapterFilter ?? '');
  const [showDeleted, setShowDeleted] = useState(() => Boolean(initialLogsMemory.showDeleted));
  const [sort, setSort] = useState<LogSortMode>(
    () => (initialLogsMemory.sort as LogSortMode) || defaultSort,
  );
  useEffect(() => {
    if (!showFullFilters) {
      setSort(defaultSort);
    }
  }, [defaultSort, showFullFilters]);
  const [visibleCount, setVisibleCount] = useState(initialPageSize);
  const [filtersOpen, setFiltersOpen] = useState(
    () => Boolean(initialLogsMemory.kindId || initialLogsMemory.entryId || initialLogsMemory.chapterFilter),
  );

  // Multi-select state (matching LibraryView selection ergonomics)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkChapterInput, setBulkChapterInput] = useState('');
  const [copiedBulk, setCopiedBulk] = useState(false);
  const lastClickedIndexRef = useRef<number | null>(null);

  useEffect(() => {
    if (!showFullFilters) return;
    saveStoryPageMemoryPatch(story.id, {
      logs: {
        query,
        opType,
        kindId,
        entryId,
        chapterFilter,
        showDeleted,
        sort,
      },
    });
  }, [story.id, showFullFilters, query, opType, kindId, entryId, chapterFilter, showDeleted, sort]);

  const [deleteStmtConfirm, setDeleteStmtConfirm] = useState<{
    statementId: string;
    formulaText: string;
    deps: LogOp[];
  } | null>(null);

  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState<{
    statementIds: string[];
    depsCount: number;
  } | null>(null);

  // Clear selection when story or bin partition changes
  useEffect(() => {
    setSelectedIds([]);
    lastClickedIndexRef.current = null;
  }, [story.id, showDeleted]);

  // Escape exits select mode cleanly when no confirmation modal is open
  useEffect(() => {
    if (!selectMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteStmtConfirm && !bulkDeleteConfirm) {
        setSelectMode(false);
        setSelectedIds([]);
        lastClickedIndexRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectMode, deleteStmtConfirm, bulkDeleteConfirm]);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const mediaById = useMemo(() => new Map(db.media.map((m) => [m.id, m])), [db.media]);

  const groupedAll = useMemo(() => groupLogsByStatement(ops), [ops]);

  const activeCount = useMemo(
    () => groupedAll.filter((s) => !s.deleted).length,
    [groupedAll],
  );
  const deletedCount = useMemo(
    () => groupedAll.filter((s) => s.deleted).length,
    [groupedAll],
  );

  // Dynamically derive available op types from the actual logs (zero hardcoding)
  const availableOpTypes = useMemo(() => {
    const present = new Set<OpType>();
    for (const stmt of groupedAll) {
      if (showDeleted ? !stmt.deleted : stmt.deleted) continue;
      for (const t of stmt.opTypes) present.add(t);
    }
    return Array.from(present).sort();
  }, [groupedAll, showDeleted]);

  const entryFilterOptions = useMemo<SearchableSelectOption[]>(() => {
    if (!showFullFilters) return [];
    return entries
      .filter((e) => e.storyId === story.id && e.deletedAt === null)
      .filter((e) => !kindId || e.kindId === kindId)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => {
        const k = kindsById.get(e.kindId);
        return {
          value: e.id,
          label: e.name,
          sigil: k?.sigil,
          color: k?.color,
          sublabel: k?.name,
        };
      });
  }, [showFullFilters, entries, story.id, kindId, kindsById]);

  const filtered = useMemo(
    () =>
      filterAndSortLogStatements(
        groupedAll,
        {
          query,
          opType,
          kindId,
          entryId,
          chapterFilter,
          showDeleted,
          sort,
        },
        { story, entriesById, kindsById },
      ),
    [groupedAll, query, opType, kindId, entryId, chapterFilter, showDeleted, sort, story, entriesById, kindsById],
  );

  const hasActiveFilters = Boolean(
    query.trim() || opType !== 'ALL' || kindId || entryId || chapterFilter.trim(),
  );

  const resetFilters = () => {
    setQuery('');
    setOpType('ALL');
    setKindId('');
    setEntryId('');
    setChapterFilter('');
    setVisibleCount(initialPageSize);
  };

  const visibleStatements = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visibleStatements.length);

  const validPartitionIds = useMemo(
    () => new Set(groupedAll.filter((s) => (showDeleted ? s.deleted : !s.deleted)).map((s) => s.statementId)),
    [groupedAll, showDeleted],
  );
  const selectedSet = useMemo(
    () => new Set(selectedIds.filter((id) => validPartitionIds.has(id))),
    [selectedIds, validPartitionIds],
  );
  const activeSelectedIds = useMemo(() => Array.from(selectedSet), [selectedSet]);

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) {
        setSelectedIds([]);
        lastClickedIndexRef.current = null;
      }
      return !prev;
    });
  };

  const toggleRowSelection = (statementId: string, index: number, shiftKey: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev.filter((id) => validPartitionIds.has(id)));
      if (shiftKey && lastClickedIndexRef.current !== null) {
        const start = Math.min(lastClickedIndexRef.current, index);
        const end = Math.max(lastClickedIndexRef.current, index);
        const shouldSelect = !next.has(statementId);
        for (let i = start; i <= end; i += 1) {
          const item = visibleStatements[i];
          if (!item) continue;
          if (shouldSelect) next.add(item.statementId);
          else next.delete(item.statementId);
        }
      } else if (next.has(statementId)) {
        next.delete(statementId);
      } else {
        next.add(statementId);
      }
      return Array.from(next);
    });
    lastClickedIndexRef.current = index;
  };

  const handleCopySelectedFormulas = () => {
    if (activeSelectedIds.length === 0) return;
    const byId = new Map(groupedAll.map((s) => [s.statementId, s]));
    const lines = activeSelectedIds
      .map((id) => byId.get(id)?.primaryOp.formulaText)
      .filter((t): t is string => Boolean(t));
    if (lines.length === 0) return;
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedBulk(true);
    window.setTimeout(() => setCopiedBulk(false), 1800);
  };

  const handleRequestBulkDelete = () => {
    if (activeSelectedIds.length === 0) return;
    const selectedIdSet = new Set(activeSelectedIds);
    const depOpIds = new Set<string>();
    for (const stmtId of activeSelectedIds) {
      for (const dep of findDependentOps(db, stmtId)) {
        if (!selectedIdSet.has(dep.statementId)) {
          depOpIds.add(dep.id);
        }
      }
    }
    setBulkDeleteConfirm({
      statementIds: activeSelectedIds,
      depsCount: depOpIds.size,
    });
  };

  const handleConfirmBulkDelete = () => {
    if (!bulkDeleteConfirm) return;
    const { statementIds, depsCount } = bulkDeleteConfirm;
    if (onBulkDeleteStatements) {
      onBulkDeleteStatements(statementIds, depsCount > 0);
    } else {
      for (const stmtId of statementIds) {
        onDeleteStatement(stmtId, depsCount > 0);
      }
    }
    setBulkDeleteConfirm(null);
    setSelectedIds([]);
    lastClickedIndexRef.current = null;
  };

  const handleBulkRestore = () => {
    if (activeSelectedIds.length === 0) return;
    if (onBulkRestoreStatements) {
      onBulkRestoreStatements(activeSelectedIds);
    } else if (onRestoreStatement) {
      for (const stmtId of activeSelectedIds) {
        onRestoreStatement(stmtId);
      }
    }
    setSelectedIds([]);
    lastClickedIndexRef.current = null;
  };

  const handleApplyBulkChapter = () => {
    if (!onBulkChangeChapter || activeSelectedIds.length === 0) return;
    const parsed = Number(bulkChapterInput.trim());
    if (!Number.isFinite(parsed) || parsed < 0) return;
    onBulkChangeChapter(activeSelectedIds, parsed);
    setBulkChapterInput('');
    setSelectedIds([]);
    lastClickedIndexRef.current = null;
  };

  const allVisibleSelected =
    visibleStatements.length > 0 &&
    visibleStatements.every((s) => selectedSet.has(s.statementId));

  const secondaryFilterCount = [
    Boolean(kindId),
    Boolean(entryId),
    Boolean(chapterFilter.trim()),
    opType !== 'ALL',
  ].filter(Boolean).length;

  return (
    <div className="space-y-3">
      {/* Standardized Search + Primary Controls + Collapsible Filter Drawer */}
      <StandardFilterBar
        search={query}
        onSearchChange={(val) => {
          setQuery(val);
          setVisibleCount(initialPageSize);
        }}
        searchPlaceholder={
          showFullFilters ? 'Search formulas, entries, chapters, evidence…' : 'Filter history log…'
        }
        searchAriaLabel="Search logs"
        count={{ shown: filtered.length, total: showDeleted ? deletedCount : activeCount }}
        activeFilterCount={showFullFilters ? secondaryFilterCount : opType !== 'ALL' ? 1 : 0}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((v) => !v)}
        onResetFilters={resetFilters}
        primaryControls={
          <>
            {/* Sort selector */}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as LogSortMode)}
              aria-label="Sort logs"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            >
              <option value="newest">Newest edits first</option>
              <option value="oldest">Oldest edits first</option>
              <option value="chapter_desc">{story.vocabulary.unitSingular} high → low</option>
              <option value="chapter_asc">{story.vocabulary.unitSingular} low → high</option>
            </select>

            {/* Select Mode Toggle (mirrors Library multi-select) */}
            {(activeCount > 0 || deletedCount > 0) && (
              <button
                type="button"
                onClick={toggleSelectMode}
                aria-pressed={selectMode}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectMode
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                {selectMode ? 'Done' : 'Select'}
              </button>
            )}

            {showDeletedToggle && (
              <button
                type="button"
                onClick={() => {
                  setShowDeleted((v) => !v);
                  setOpType('ALL');
                  setVisibleCount(initialPageSize);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  showDeleted
                    ? 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {showDeleted ? `Viewing Deleted (${deletedCount})` : `Deleted Bin (${deletedCount})`}
              </button>
            )}
          </>
        }
        drawerContent={
          showFullFilters || availableOpTypes.length > 1 ? (
            <div className="flex flex-wrap items-center gap-2">
              {availableOpTypes.length > 1 && (
                <select
                  value={opType}
                  onChange={(e) => {
                    setOpType(e.target.value as OpType | 'ALL');
                    setVisibleCount(initialPageSize);
                  }}
                  aria-label="Filter by operation type"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="ALL">All types</option>
                  {availableOpTypes.map((t) => (
                    <option key={t} value={t}>
                      {OP_LABELS[t] ?? t} ({t})
                    </option>
                  ))}
                </select>
              )}

              {showFullFilters && (
                <>
                  <SearchableOptionSelect
                    value={kindId}
                    onChange={(val) => {
                      setKindId(val);
                      setEntryId('');
                      setVisibleCount(initialPageSize);
                    }}
                    placeholder="All kinds"
                    searchPlaceholder="Search kinds…"
                    ariaLabel="Filter logs by kind"
                    className="w-40"
                    options={kinds.map((k) => ({
                      value: k.id,
                      label: k.name,
                      sigil: k.sigil,
                      color: k.color,
                    }))}
                  />

                  <SearchableOptionSelect
                    options={entryFilterOptions}
                    value={entryId}
                    onChange={(val) => {
                      setEntryId(val);
                      setVisibleCount(initialPageSize);
                    }}
                    placeholder="Any entry..."
                    searchPlaceholder="Search entry..."
                    ariaLabel="Filter logs by entry"
                    className="w-48 sm:w-56"
                  />

                  <input
                    type="number"
                    step="0.5"
                    value={chapterFilter}
                    onChange={(e) => {
                      setChapterFilter(e.target.value);
                      setVisibleCount(initialPageSize);
                    }}
                    placeholder={`${story.vocabulary.unitShort} #`}
                    aria-label={`Filter by ${story.vocabulary.unitSingular}`}
                    className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-code text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                </>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Bulk Action Bar (visible while Select Mode is active) */}
      {selectMode && (
        <div
          role="region"
          aria-label="Bulk log actions"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-3 py-2 text-xs"
        >
          <span className="font-semibold text-[var(--ink)] tabular-nums">
            {activeSelectedIds.length} selected
          </span>

          <button
            type="button"
            onClick={() => {
              if (allVisibleSelected) {
                setSelectedIds([]);
              } else {
                setSelectedIds(visibleStatements.map((s) => s.statementId));
              }
            }}
            disabled={visibleStatements.length === 0}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
          >
            {allVisibleSelected ? 'Deselect visible' : `Select visible (${visibleStatements.length})`}
          </button>

          {filtered.length > visibleStatements.length && (
            <button
              type="button"
              onClick={() => setSelectedIds(filtered.map((s) => s.statementId))}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
            >
              Select all {filtered.length}
            </button>
          )}

          {activeSelectedIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  lastClickedIndexRef.current = null;
                }}
                className="rounded-lg px-2 py-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Clear
              </button>

              <div className="h-4 w-px bg-[var(--border)] hidden sm:block" />

              <button
                type="button"
                onClick={handleCopySelectedFormulas}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                {copiedBulk ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedBulk ? 'Copied' : 'Copy formulas'}
              </button>

              {!showDeleted && onBulkChangeChapter && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-2 pr-1 py-0.5">
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Move to {story.vocabulary.unitShort}
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={bulkChapterInput}
                    onChange={(e) => setBulkChapterInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyBulkChapter();
                      }
                    }}
                    placeholder="#"
                    aria-label={`Move selected logs to ${story.vocabulary.unitSingular}`}
                    className="w-14 bg-transparent px-1 py-0.5 font-mono-code text-xs text-[var(--ink)] outline-none"
                  />
                  <button
                    type="button"
                    disabled={!bulkChapterInput.trim() || !Number.isFinite(Number(bulkChapterInput))}
                    onClick={handleApplyBulkChapter}
                    className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}

              {showDeleted ? (
                (onBulkRestoreStatements || onRestoreStatement) && (
                  <button
                    type="button"
                    onClick={handleBulkRestore}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore ({activeSelectedIds.length})
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleRequestBulkDelete}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Move to Bin ({activeSelectedIds.length})
                </button>
              )}
            </>
          )}
        </div>
      )}



      {/* Results Count Header */}
      <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
        <span className="tabular-nums">
          {filtered.length === (showDeleted ? deletedCount : activeCount)
            ? `${filtered.length.toLocaleString()} ${showDeleted ? 'deleted ' : ''}log ${filtered.length === 1 ? 'statement' : 'statements'}`
            : `Showing ${filtered.length.toLocaleString()} of ${(showDeleted ? deletedCount : activeCount).toLocaleString()} statements`}
          {selectMode && ' · Tap rows to select (Shift+click for range)'}
        </span>
        {!showFullFilters && hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-[var(--accent)] hover:underline cursor-pointer"
          >
            Reset filter
          </button>
        )}
      </div>

      {/* Log Rows */}
      <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        {visibleStatements.map((stmt, rowIndex) => {
          const op = stmt.primaryOp;
          const isSelected = selectedSet.has(stmt.statementId);
          const sourceEntry =
            includeRolledUpIdentity &&
            currentEntryId &&
            op.entryId &&
            op.entryId !== currentEntryId
              ? entriesById.get(op.entryId)
              : null;

          return (
            <div
              key={stmt.statementId}
              onClick={
                selectMode
                  ? (e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('button, a, input')) return;
                      toggleRowSelection(stmt.statementId, rowIndex, e.shiftKey);
                    }
                  : undefined
              }
              className={`px-3.5 py-2.5 flex items-start justify-between gap-3 transition-colors ${
                selectMode ? 'cursor-pointer hover:bg-[var(--surface-subtle)]/70' : ''
              } ${
                isSelected
                  ? 'bg-[var(--accent-soft)]/55'
                  : stmt.deleted
                    ? 'opacity-75 bg-amber-500/5'
                    : ''
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {selectMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleRowSelection(stmt.statementId, rowIndex, e.shiftKey);
                    }}
                    aria-label={isSelected ? `Deselect log line ${op.formulaText}` : `Select log line ${op.formulaText}`}
                    aria-checked={isSelected}
                    role="checkbox"
                    className={`mt-0.5 shrink-0 rounded-md p-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                )}

                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenChapterPage(op.chapter)}
                      className="font-mono-code tabular-nums whitespace-nowrap shrink-0 font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {formatUnitLabel(story.vocabulary.unitShort, op.chapter)}
                    </button>
                    <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase tracking-wide text-[var(--ink)]">
                      {OP_LABELS[op.op] ?? op.op}
                    </span>
                    <span>{op.source}</span>
                    {stmt.opsCount > 1 && (
                      <span className="text-[10px] tabular-nums">({stmt.opsCount} ops)</span>
                    )}
                    {sourceEntry && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenEntry(sourceEntry.id)}
                          className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          via {sourceEntry.name}
                        </button>
                      </>
                    )}
                    {op.editedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>edited</span>
                      </>
                    )}
                    {stmt.deleted && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">deleted</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-start gap-2.5">
                    {op.op === 'PICTURE' && op.payload.mediaId && mediaById.get(op.payload.mediaId) && (
                      <div className="h-9 w-9 shrink-0 rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--surface-subtle)]">
                        <MediaImage
                          blobKey={mediaById.get(op.payload.mediaId)?.blobKey}
                          dataUrl={mediaById.get(op.payload.mediaId)?.dataUrl}
                          focalX={mediaById.get(op.payload.mediaId)?.focalX}
                          focalY={mediaById.get(op.payload.mediaId)?.focalY}
                          alt={op.payload.text || 'Portrait'}
                        />
                      </div>
                    )}
                    <div className="font-mono-code text-xs text-[var(--ink)] break-words">
                      <ClickableFormulaText
                        text={op.formulaText}
                        entries={entries}
                        kinds={kinds}
                        onClickEntry={(clickedId) => {
                          if (selectMode) {
                            toggleRowSelection(stmt.statementId, rowIndex, false);
                            return;
                          }
                          if (clickedId !== currentEntryId) onOpenEntry(clickedId);
                        }}
                      />
                    </div>
                  </div>

                  {op.payload.evidence && (
                    <div className="text-xs italic text-[var(--ink-muted)]">
                      “{op.payload.evidence}”
                    </div>
                  )}
                </div>
              </div>

              {/* Row Actions: hidden during Select Mode to keep rows uncluttered */}
              {!selectMode && (
                <div className="flex items-center gap-1 shrink-0">
                  {stmt.deleted ? (
                    onRestoreStatement && (
                      <button
                        type="button"
                        onClick={() => onRestoreStatement(stmt.statementId)}
                        aria-label={`Restore log line ${op.formulaText}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    )
                  ) : (
                    <>
                      {onUndoBatch && (
                        <button
                          type="button"
                          onClick={() => onUndoBatch(op.batchId)}
                          title="Undo entire batch"
                          aria-label={`Undo batch for ${op.formulaText}`}
                          className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {op.op !== 'PICTURE' && (
                        <button
                          type="button"
                          onClick={() => onEditStatement(op.statementId, op.formulaText, op.chapter)}
                          title="Edit log line"
                          aria-label={`Edit log line ${op.formulaText}`}
                          className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const deps = findDependentOps(db, op.statementId);
                          setDeleteStmtConfirm({
                            statementId: op.statementId,
                            formulaText: op.formulaText,
                            deps,
                          });
                        }}
                        title="Delete log line"
                        aria-label={`Delete log line ${op.formulaText}`}
                        className="p-1.5 rounded text-[var(--ink-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {visibleStatements.length === 0 && (
          <div className="px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
            {hasActiveFilters
              ? 'No log entries match your current filters.'
              : showDeleted
                ? 'The Recently Deleted log bin is empty.'
                : emptyMessage}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      {remaining > 0 && (
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + initialPageSize)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
          >
            Load {Math.min(initialPageSize, remaining)} more ({remaining} left)
          </button>
          {remaining <= 500 && (
            <button
              type="button"
              onClick={() => setVisibleCount(filtered.length)}
              className="rounded-lg px-2.5 py-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Show all
            </button>
          )}
        </div>
      )}

      {/* Shared Delete Statement Dependency Confirmation Modal */}
      {deleteStmtConfirm && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold">Delete Log Line</h3>
            <p className="font-mono-code text-xs p-2.5 rounded bg-[var(--canvas)] border border-[var(--border)] break-words">
              {deleteStmtConfirm.formulaText}
            </p>
            {deleteStmtConfirm.deps.length > 0 ? (
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-medium">
                  {deleteStmtConfirm.deps.length} other log operation(s) depend on an entry created by this line.
                </p>
                <p>Deleting will move this line and its dependent lines to the Recently Deleted bin.</p>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                This line will be moved to the Recently Deleted bin where it can be restored anytime.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStmtConfirm(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStatement(deleteStmtConfirm.statementId, deleteStmtConfirm.deps.length > 0);
                  setDeleteStmtConfirm(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white cursor-pointer"
              >
                {deleteStmtConfirm.deps.length > 0 ? 'Delete With Dependents' : 'Move to Bin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Statements Confirmation Modal */}
      {bulkDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold">
              Move {bulkDeleteConfirm.statementIds.length} Log{' '}
              {bulkDeleteConfirm.statementIds.length === 1 ? 'Line' : 'Lines'} to Bin
            </h3>
            {bulkDeleteConfirm.depsCount > 0 ? (
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-medium">
                  {bulkDeleteConfirm.depsCount} other log operation(s) depend on entries created by the selected lines.
                </p>
                <p>
                  Moving these lines will also move their dependent lines to the Recently Deleted bin, where everything can be restored anytime.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                All {bulkDeleteConfirm.statementIds.length} selected statements will be moved to the Recently Deleted bin where they can be restored anytime.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeleteConfirm(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white cursor-pointer"
              >
                {bulkDeleteConfirm.depsCount > 0
                  ? `Move ${bulkDeleteConfirm.statementIds.length} + Dependents`
                  : `Move ${bulkDeleteConfirm.statementIds.length} to Bin`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
