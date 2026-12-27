import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import { getEntrySnapshot } from '../engine/storyIndex';
import {
  collectStoryTheories,
  type TheoryCategory,
  type TheoryRecord,
} from '../utils/theoryTracker';
import { EntryAvatar } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import { EmptyState } from './UiPrimitives';
import { StandardFilterBar } from './StandardFilterBar';

interface TheoriesTrackerPanelProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: MediaItem[];
  index: CompiledStoryIndex;
  onPeekEntry: (entryId: string) => void;
  onOpenChapter?: (chapter: UnitNumber) => void;
  onConfirmTheory: (theory: TheoryRecord, chapter: UnitNumber) => void;
  onRefuteTheory: (theory: TheoryRecord, chapter: UnitNumber, reason: string) => void;
}

const CATEGORY_LABELS: Record<TheoryCategory, string> = {
  link: 'Connection',
  field: 'Field',
  alias: 'Alias',
  rename: 'Identity',
  description: 'Description',
  note: 'Note',
  quote: 'Quote',
  entry: 'Entry',
};

export function TheoriesTrackerPanel({
  story,
  kinds,
  relationTypes,
  entries,
  media = [],
  index,
  onPeekEntry,
  onOpenChapter,
  onConfirmTheory,
  onRefuteTheory,
}: TheoriesTrackerPanelProps) {
  const [statusTab, setStatusTab] = useState<'open' | 'confirmed'>('open');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TheoryCategory>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [refutingId, setRefutingId] = useState<string | null>(null);
  const [refuteReason, setRefuteReason] = useState('');

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );

  const { open, confirmed } = useMemo(
    () =>
      collectStoryTheories({
        index,
        entries,
        kinds,
        relationTypes,
        viewChapter: story.viewChapter,
      }),
    [index, entries, kinds, relationTypes, story.viewChapter],
  );

  const activeList = statusTab === 'open' ? open : confirmed;

  const filteredList = useMemo(() => {
    const q = normalizeName(query);
    return activeList.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        normalizeName(item.entryName).includes(q) ||
        normalizeName(item.summary).includes(q) ||
        normalizeName(item.formulaText).includes(q) ||
        (item.targetEntryName ? normalizeName(item.targetEntryName).includes(q) : false)
      );
    });
  }, [activeList, categoryFilter, query]);

  const getMediaForEntry = (entryId: string): MediaItem | null => {
    const snap = getEntrySnapshot(index, entriesById, kindsById, entryId, story.viewChapter);
    return snap?.pictureId ? mediaById.get(snap.pictureId) ?? null : null;
  };

  const chapterLabel = formatUnitLabel(story.vocabulary.unitShort, story.viewChapter);

  return (
    <div className="space-y-4">
      {/* Standardized Filter & Controls Bar */}
      <StandardFilterBar
        search={query}
        onSearchChange={setQuery}
        searchPlaceholder="Filter theories…"
        searchAriaLabel="Filter theories"
        count={{ shown: filteredList.length, total: activeList.length }}
        surface="surface"
        activeFilterCount={categoryFilter === 'all' ? 0 : 1}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((v) => !v)}
        onResetFilters={() => {
          setQuery('');
          setCategoryFilter('all');
        }}
        primaryControls={
          <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-2)] p-0.5 border border-[var(--border)] shrink-0">
            <button
              type="button"
              onClick={() => setStatusTab('open')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusTab === 'open'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Open ({open.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusTab('confirmed')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusTab === 'confirmed'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Confirmed ({confirmed.length})
            </button>
          </div>
        }
        drawerContent={
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-medium text-[var(--muted)]" htmlFor="theory-cat-filter">
              Category
            </label>
            <select
              id="theory-cat-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | TheoryCategory)}
              aria-label="Filter theories by category"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              <option value="all">All types</option>
              <option value="link">Connections</option>
              <option value="field">Fields</option>
              <option value="alias">Aliases</option>
              <option value="rename">Identity reveals</option>
              <option value="note">Notes</option>
              <option value="description">Descriptions</option>
            </select>
          </div>
        }
      />

      {/* Empty state */}
      {filteredList.length === 0 ? (
        <EmptyState
          compact
          icon={<HelpCircle className="w-5 h-5" />}
          title={
            activeList.length === 0
              ? statusTab === 'open'
                ? `No open theories up to ${chapterLabel}`
                : `No confirmed theories up to ${chapterLabel}`
              : 'No theories match your filter'
          }
          description={
            statusTab === 'open'
              ? 'Check “Theory” in Tap or Batch Capture—or prefix any formula with MAYBE—to track mysteries and confirm or refute them later.'
              : 'When you confirm an open theory, its original speculation and confirmation chapter are logged here.'
          }
        />
      ) : (
        <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {filteredList.map((item) => {
            const kind = kindsById.get(item.kindId);
            const isRefuting = refutingId === item.id;

            return (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {kind && (
                      <button
                        type="button"
                        onClick={() => onPeekEntry(item.entryId)}
                        className="shrink-0 mt-0.5 cursor-pointer"
                        aria-label={`Peek ${item.entryName}`}
                      >
                        <EntryAvatar
                          name={item.entryName}
                          kind={kind}
                          mediaItem={getMediaForEntry(item.entryId)}
                          size="sm"
                        />
                      </button>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
                        <button
                          type="button"
                          onClick={() => onPeekEntry(item.entryId)}
                          className="font-semibold text-[var(--text)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          {item.entryName}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[item.category]}</span>
                        <span aria-hidden="true">·</span>
                        {onOpenChapter ? (
                          <button
                            type="button"
                            onClick={() => onOpenChapter(item.chapter)}
                            className="font-mono-code tabular-nums hover:text-[var(--accent)] cursor-pointer"
                          >
                            Suspected {formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
                          </button>
                        ) : (
                          <span className="font-mono-code tabular-nums">
                            Suspected {formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
                          </span>
                        )}
                        {item.status === 'confirmed' && item.confirmedAtChapter !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-emerald-600 dark:text-emerald-400 font-mono-code tabular-nums">
                              Confirmed {formatUnitLabel(story.vocabulary.unitShort, item.confirmedAtChapter)}
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-sm text-[var(--text)] leading-snug">{item.summary}</p>

                      <div className="font-mono-code text-[11px] text-[var(--muted)] truncate">
                        <ClickableFormulaText
                          text={item.formulaText}
                          entries={entries}
                          kinds={kinds}
                          onClickEntry={onPeekEntry}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actions for open theories */}
                  {item.status === 'open' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onConfirmTheory(item, story.viewChapter)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm at {chapterLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isRefuting) {
                            setRefutingId(null);
                            setRefuteReason('');
                          } else {
                            setRefutingId(item.id);
                            setRefuteReason('');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:border-rose-500/60 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Refute
                      </button>
                    </div>
                  )}

                  {item.status === 'confirmed' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                      Confirmed
                    </span>
                  )}
                </div>

                {/* Inline Refute panel */}
                {isRefuting && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={refuteReason}
                      onChange={(e) => setRefuteReason(e.target.value)}
                      placeholder={`Why was this disproved at ${chapterLabel}? (optional note)`}
                      aria-label={`Refutation reason for ${item.summary}`}
                      className="flex-1 min-w-[200px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onRefuteTheory(item, story.viewChapter, refuteReason.trim());
                        setRefutingId(null);
                        setRefuteReason('');
                      }}
                      className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer whitespace-nowrap"
                    >
                      {item.refuteUnlinkFormula ? `End & Refute at ${chapterLabel}` : 'Refute Theory'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefutingId(null);
                        setRefuteReason('');
                      }}
                      aria-label="Cancel refutation"
                      className="p-1.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
