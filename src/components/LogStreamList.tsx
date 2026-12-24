import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Filter,
  RotateCcw,
  Search,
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
import { SearchInput } from './UiPrimitives';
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
  const [visibleCount, setVisibleCount] = useState(initialPageSize);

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

  return (
    <div className="space-y-3">
      {/* Unified Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={(val) => {
            setQuery(val);
            setVisibleCount(initialPageSize);
          }}
          placeholder={showFullFilters ? 'Search formulas, entries, chapters, evidence…' : 'Filter history log…'}
          ariaLabel="Search logs"
          size="sm"
          surface="canvas"
          className="flex-1 min-w-[180px]"
          count={{ shown: filtered.length, total: showDeleted ? deletedCount : activeCount }}
        />

        {/* Dynamic Op Type Filter */}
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

        {showDeletedToggle && (
          <button
            type="button"
            onClick={() => {
              setShowDeleted((v) => !v);
              setOpType('ALL');
              setVisibleCount(initialPageSize);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              showDeleted
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {showDeleted ? `Viewing Deleted (${deletedCount})` : `Deleted Bin (${deletedCount})`}
          </button>
        )}
      </div>

      {/* Extended Filters Row (Full Log View) */}
      {showFullFilters && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            <Filter className="h-3 w-3" />
            Filter
          </span>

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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3 w-3" />
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Results Count Header */}
      <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
        <span className="tabular-nums">
          {filtered.length === (showDeleted ? deletedCount : activeCount)
            ? `${filtered.length.toLocaleString()} ${showDeleted ? 'deleted ' : ''}log ${filtered.length === 1 ? 'statement' : 'statements'}`
            : `Showing ${filtered.length.toLocaleString()} of ${(showDeleted ? deletedCount : activeCount).toLocaleString()} statements`}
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
      <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {visibleStatements.map((stmt) => {
          const op = stmt.primaryOp;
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
              className={`px-3.5 py-2.5 flex items-start justify-between gap-3 ${
                stmt.deleted ? 'opacity-75 bg-amber-500/5' : ''
              }`}
            >
              <div className="min-w-0 space-y-1">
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

              {/* Row Actions: identical across Full Log & Entry Sheet */}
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
    </div>
  );
}
