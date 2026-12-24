import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarRange, Clock, History, Users } from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import { getVisibleEntrySnapshots } from '../engine/storyIndex';
import {
  buildEntryChapterDiff,
  buildPreviouslyOnRecap,
  buildSwimlaneMatrix,
  findAbsentEntries,
  getEffectiveMaxChapter,
} from '../utils/temporalAnalytics';
import { EntryAvatar } from './KindIcon';
import { SearchInput } from './UiPrimitives';
import { SearchableOptionSelect } from './SearchablePickers';
import { useHoverPreview } from './HoverPreviewProvider';

interface SwimlaneMatrixPanelProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  onPeekEntry: (entryId: string) => void;
  onOpenChapterPage: (chapter: UnitNumber) => void;
}

export function SwimlaneMatrixPanel({
  story,
  kinds,
  relationTypes,
  entries,
  media,
  index,
  onPeekEntry,
  onOpenChapterPage,
}: SwimlaneMatrixPanelProps) {
  const [mode, setMode] = useState<'chapters' | 'arcs'>(
    index.arcs.length > 0 ? 'arcs' : 'chapters',
  );
  const [selectedKindId, setSelectedKindId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showAbsentOnly, setShowAbsentOnly] = useState(false);
  const { showPreview, hidePreview } = useHoverPreview();

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);

  const matrix = useMemo(
    () =>
      buildSwimlaneMatrix(story, index, entries, kinds, relationTypes, story.viewChapter, {
        mode,
        kindIds: selectedKindId === 'all' ? undefined : [selectedKindId],
        searchQuery: search,
        maxRows: 45,
        maxColumns: 22,
      }),
    [story, index, entries, kinds, relationTypes, mode, selectedKindId, search],
  );

  const absentList = useMemo(
    () =>
      findAbsentEntries(index, entries, kinds, story.viewChapter, 8, {
        kindId: selectedKindId === 'all' ? null : selectedKindId,
      }),
    [index, entries, kinds, story.viewChapter, selectedKindId],
  );

  const displayRows = useMemo(() => {
    if (!showAbsentOnly) return matrix.rows;
    const absentSet = new Set(absentList.map((a) => a.entryId));
    return matrix.rows.filter((r) => absentSet.has(r.entryId));
  }, [matrix.rows, showAbsentOnly, absentList]);

  return (
    <div className="space-y-4">
      {/* Controls bar */}
      <div className="surface-card rounded-xl p-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
          <div className="w-full sm:w-52">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Filter entries…"
              ariaLabel="Filter swimlane entries"
              size="sm"
              surface="canvas"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => setSelectedKindId('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedKindId === 'all'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              All Kinds
            </button>
            {kinds
              .filter((k) => !k.hiddenInLibrary)
              .slice(0, 6)
              .map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setSelectedKindId(k.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedKindId === k.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {k.plural}
                </button>
              ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAbsentOnly((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              showAbsentOnly
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            Absent 8+ ({absentList.length})
          </button>

          {index.arcs.length > 0 && (
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5">
              <button
                type="button"
                onClick={() => setMode('chapters')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  matrix.mode === 'chapters'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {story.vocabulary.unitPlural}
              </button>
              <button
                type="button"
                onClick={() => setMode('arcs')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  matrix.mode === 'arcs'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {story.vocabulary.arcPlural}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Swimlane Table */}
      {displayRows.length === 0 || matrix.columns.length === 0 ? (
        <div className="surface-card rounded-xl p-10 text-center text-sm text-[var(--ink-muted)]">
          No swimlane activity found up to {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
        </div>
      ) : (
        <div className="surface-card rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/55">
                <th className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 sm:px-3.5 py-2.5 font-semibold text-[var(--ink-muted)] min-w-[126px] max-w-[140px] sm:min-w-[200px] sm:max-w-none border-r border-[var(--border)]">
                  Entry ({displayRows.length})
                </th>
                {matrix.columns.map((col) => (
                  <th
                    key={col.key}
                    className="px-2 py-2.5 text-center font-mono-code tabular-nums text-[11px] font-medium text-[var(--ink-muted)] whitespace-nowrap min-w-[48px] sm:min-w-[54px]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenChapterPage(col.from)}
                      className="hover:text-[var(--accent)] hover:underline cursor-pointer"
                      title={`Open ${col.label}`}
                    >
                      {col.label}
                    </button>
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right font-semibold text-[var(--ink-muted)] whitespace-nowrap">
                  Last Seen
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/70">
              {displayRows.map((row) => {
                const k = kindsById.get(row.kindId);
                return (
                  <tr key={row.entryId} className="hover:bg-[var(--surface-subtle)]/40 transition-colors">
                    <td className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 sm:px-3.5 py-2 border-r border-[var(--border)] max-w-[140px] sm:max-w-none">
                      <button
                        type="button"
                        onClick={() => onPeekEntry(row.entryId)}
                        onPointerEnter={(e) => {
                          if (e.pointerType === 'mouse') {
                            showPreview(row.entryId, e.currentTarget.getBoundingClientRect());
                          }
                        }}
                        onPointerLeave={hidePreview}
                        className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 w-full cursor-pointer group"
                      >
                        {k && (
                          <EntryAvatar
                            name={row.name}
                            kind={k}
                            mediaItem={row.pictureId ? mediaById.get(row.pictureId) : null}
                            size="xs"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] truncate">
                            {row.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                            {row.kindName} · {row.totalAppearances} logs
                          </div>
                        </div>
                      </button>
                    </td>

                    {matrix.columns.map((col) => {
                      const cell = row.cells[col.key];
                      if (!cell || cell.count === 0) {
                        return (
                          <td key={col.key} className="px-1.5 py-2 text-center">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--border)]/60" />
                          </td>
                        );
                      }
                      const intensity =
                        cell.count >= 5 ? 0.95 : cell.count >= 3 ? 0.72 : cell.count >= 2 ? 0.5 : 0.32;
                      return (
                        <td key={col.key} className="px-1 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => onOpenChapterPage(col.from)}
                            title={`${row.name} in ${col.label}: ${cell.summaryHint}${cell.locationName ? ` (${cell.locationName})` : ''} · ${cell.count} updates`}
                            style={{
                              backgroundColor: `color-mix(in srgb, ${row.color} ${Math.round(intensity * 100)}%, transparent)`,
                            }}
                            className="w-7 h-6 rounded-md mx-auto flex items-center justify-center text-[10px] font-mono-code tabular-nums font-semibold text-white cursor-pointer transition-transform hover:scale-110"
                          >
                            {cell.count}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-3 py-2 text-right font-mono-code tabular-nums whitespace-nowrap">
                      <div className="text-[var(--ink)]">
                        {formatUnitLabel(story.vocabulary.unitShort, row.lastSeen)}
                      </div>
                      {row.absentGap >= 8 && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400">
                          −{row.absentGap} ago
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface ChapterDiffPanelProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  initialEntryId?: string | null;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
}

export function ChapterDiffPanel({
  story,
  kinds,
  relationTypes,
  entries,
  media,
  index,
  initialEntryId = null,
  onPeekEntry,
  onOpenEntry,
}: ChapterDiffPanelProps) {
  const maxCh = getEffectiveMaxChapter(story, index);
  const [scope, setScope] = useState<'entry' | 'world'>(initialEntryId ? 'entry' : 'world');
  const [fromCh, setFromCh] = useState<number>(Math.max(0, Math.min(1, story.viewChapter)));
  const [toCh, setToCh] = useState<number>(story.viewChapter);
  const [selectedEntryId, setSelectedEntryId] = useState<string>(initialEntryId ?? '');

  useEffect(() => {
    if (initialEntryId) {
      setScope('entry');
      setSelectedEntryId(initialEntryId);
    }
  }, [initialEntryId]);

  useEffect(() => {
    setToCh((prev) => Math.min(prev, maxCh));
    setFromCh((prev) => Math.min(prev, maxCh));
  }, [maxCh]);

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);

  const visibleSnaps = useMemo(
    () => getVisibleEntrySnapshots(index, entries, kinds, maxCh),
    [index, entries, kinds, maxCh],
  );

  useEffect(() => {
    if (!selectedEntryId && visibleSnaps.length > 0) {
      setSelectedEntryId(visibleSnaps[0].entry.id);
    }
  }, [selectedEntryId, visibleSnaps]);

  const entryOptions = useMemo(
    () =>
      visibleSnaps.map((s) => ({
        value: s.entry.id,
        label: s.entry.name,
        sublabel: s.kind.name,
      })),
    [visibleSnaps],
  );

  const entryDiff = useMemo(() => {
    if (scope !== 'entry' || !selectedEntryId) return null;
    return buildEntryChapterDiff(
      index,
      entries,
      kinds,
      relationTypes,
      selectedEntryId,
      fromCh,
      toCh,
    );
  }, [scope, selectedEntryId, index, entries, kinds, relationTypes, fromCh, toCh]);

  const worldRecap = useMemo(() => {
    if (scope !== 'world') return null;
    return buildPreviouslyOnRecap(story, index, entries, kinds, relationTypes, fromCh, toCh);
  }, [scope, story, index, entries, kinds, relationTypes, fromCh, toCh]);

  const diffKind = entryDiff
    ? kindsById.get(entries.find((e) => e.id === entryDiff.entryId)?.kindId ?? '')
    : null;

  return (
    <div className="space-y-4">
      {/* Diff Selector Bar */}
      <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5">
          <button
            type="button"
            onClick={() => setScope('world')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 ${
              scope === 'world'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            Whole Story Recap
          </button>
          <button
            type="button"
            onClick={() => setScope('entry')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 ${
              scope === 'entry'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Single Entry Evolution
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {scope === 'entry' && (
            <div className="w-52">
              <SearchableOptionSelect
                value={selectedEntryId}
                onChange={setSelectedEntryId}
                options={entryOptions}
                ariaLabel="Entry to compare"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5 font-mono-code tabular-nums">
            <label className="text-[var(--ink-muted)]">{story.vocabulary.unitShort}</label>
            <input
              type="number"
              min={0}
              max={maxCh}
              value={fromCh}
              onChange={(e) => setFromCh(Math.max(0, Math.min(maxCh, Number(e.target.value) || 0)))}
              aria-label="From chapter"
              className="w-16 px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] text-center"
            />
            <ArrowRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            <input
              type="number"
              min={0}
              max={maxCh}
              value={toCh}
              onChange={(e) => setToCh(Math.max(0, Math.min(maxCh, Number(e.target.value) || 0)))}
              aria-label="To chapter"
              className="w-16 px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] text-center"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFromCh(Math.min(1, maxCh));
              setToCh(story.viewChapter);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Start → Now
          </button>
        </div>
      </div>

      {/* Single Entry Evolution Card */}
      {scope === 'entry' && entryDiff && (
        <div className="surface-card rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-4">
              {diffKind && (
                <div className="flex items-center gap-2">
                  <div className="text-center">
                    <EntryAvatar
                      name={entryDiff.entryName}
                      kind={diffKind}
                      mediaItem={
                        entryDiff.portraitBefore ? mediaById.get(entryDiff.portraitBefore) : null
                      }
                      size="md"
                    />
                    <div className="text-[10px] font-mono-code tabular-nums text-[var(--ink-muted)] mt-1">
                      {formatUnitLabel(story.vocabulary.unitShort, entryDiff.fromChapter)}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--ink-muted)]" />
                  <div className="text-center">
                    <EntryAvatar
                      name={entryDiff.entryName}
                      kind={diffKind}
                      mediaItem={
                        entryDiff.portraitAfter ? mediaById.get(entryDiff.portraitAfter) : null
                      }
                      size="md"
                    />
                    <div className="text-[10px] font-mono-code tabular-nums text-[var(--accent)] font-semibold mt-1">
                      {formatUnitLabel(story.vocabulary.unitShort, entryDiff.toChapter)}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h3 className="font-display text-xl font-semibold text-[var(--ink)]">
                  {entryDiff.entryName}
                </h3>
                <div className="text-xs text-[var(--ink-muted)]">
                  {entryDiff.kindName}
                  {!entryDiff.existedBefore && entryDiff.existsAfter
                    ? ' · Introduced during this span'
                    : ''}
                  {entryDiff.statusBefore !== entryDiff.statusAfter
                    ? ` · ${entryDiff.statusBefore || 'Unset'} → ${entryDiff.statusAfter || 'Unset'}`
                    : ''}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenEntry(entryDiff.entryId)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              Open Full Sheet
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Field & Attribute Changes */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-[var(--ink-muted)]">
                Attribute Changes ({entryDiff.fieldDiffs.length + entryDiff.listDiffs.length})
              </h4>
              {entryDiff.fieldDiffs.length === 0 && entryDiff.listDiffs.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No attribute changes recorded.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]/70">
                  {entryDiff.fieldDiffs.map((f) => (
                    <div key={f.fieldId} className="py-2 text-xs flex items-baseline justify-between gap-2">
                      <span className="text-[var(--ink-muted)]">{f.label}</span>
                      <span className="text-right">
                        <span className="line-through text-[var(--ink-muted)] mr-1.5">{f.before}</span>
                        <span className="font-semibold text-[var(--ink)]">{f.after}</span>
                      </span>
                    </div>
                  ))}
                  {entryDiff.listDiffs.map((ld) => (
                    <div key={ld.fieldId} className="py-2 text-xs space-y-1">
                      <div className="text-[var(--ink-muted)]">{ld.label}</div>
                      {ld.added.length > 0 && (
                        <div className="text-emerald-600 dark:text-emerald-400">
                          + {ld.added.join(', ')}
                        </div>
                      )}
                      {ld.removed.length > 0 && (
                        <div className="text-rose-600 dark:text-rose-400">
                          − {ld.removed.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Relationship Shifts */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-[var(--ink-muted)]">
                Relationship Shifts ({entryDiff.addedLinks.length + entryDiff.endedLinks.length})
              </h4>
              {entryDiff.addedLinks.length === 0 && entryDiff.endedLinks.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No relationship shifts in this span.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {entryDiff.addedLinks.map((l, i) => (
                    <div key={`add_${i}`} className="flex items-baseline gap-1.5">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">+</span>
                      <span style={{ color: l.relationColor }} className="font-medium">
                        {l.relationName}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPeekEntry(l.otherId)}
                        className="font-semibold text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {l.otherName}
                      </button>
                      {l.role && <span className="text-[var(--ink-muted)]">· {l.role}</span>}
                    </div>
                  ))}
                  {entryDiff.endedLinks.map((l, i) => (
                    <div key={`end_${i}`} className="flex items-baseline gap-1.5 opacity-80">
                      <span className="text-rose-600 dark:text-rose-400 font-bold">−</span>
                      <span className="line-through text-[var(--ink-muted)]">
                        {l.relationName} {l.otherName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {entryDiff.eventsBetween.length > 0 && (
            <div className="pt-4 border-t border-[var(--border)] space-y-2">
              <h4 className="text-xs font-semibold text-[var(--ink-muted)]">
                Key Events Between ({entryDiff.eventsBetween.length})
              </h4>
              <div className="space-y-1.5 text-xs">
                {entryDiff.eventsBetween.map((ev) => (
                  <div key={ev.opId} className="flex items-baseline justify-between gap-2">
                    <span className="text-[var(--ink)]">{ev.title}</span>
                    <span className="font-mono-code tabular-nums text-[var(--ink-muted)]">
                      {formatUnitLabel(story.vocabulary.unitShort, ev.chapter)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Whole-Story Recap Diff */}
      {scope === 'world' && worldRecap && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <History className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                World Diff · {formatUnitLabel(story.vocabulary.unitShort, worldRecap.fromChapter)} →{' '}
                {formatUnitLabel(story.vocabulary.unitShort, worldRecap.toChapter)}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums">
                {worldRecap.headlineSummary}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[var(--ink-muted)]">
                New Introductions ({worldRecap.newEntries.length})
              </div>
              {worldRecap.newEntries.length === 0 ? (
                <p className="text-[var(--ink-muted)]">None in this range.</p>
              ) : (
                <div className="space-y-1.5">
                  {worldRecap.newEntries.slice(0, 16).map((ne) => (
                    <div key={ne.entryId} className="flex items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onPeekEntry(ne.entryId)}
                        className="font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer truncate"
                      >
                        {ne.name} <span className="text-[var(--ink-muted)] font-normal">· {ne.kindName}</span>
                      </button>
                      <span className="font-mono-code tabular-nums text-[var(--ink-muted)] shrink-0">
                        {formatUnitLabel(story.vocabulary.unitShort, ne.firstSeen)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--ink-muted)]">
                Movements & Field Shifts ({worldRecap.movements.length + worldRecap.fieldChanges.length})
              </div>
              {worldRecap.movements.length === 0 && worldRecap.fieldChanges.length === 0 ? (
                <p className="text-[var(--ink-muted)]">None in this range.</p>
              ) : (
                <div className="space-y-1.5">
                  {worldRecap.movements.slice(0, 10).map((mv, i) => (
                    <div key={`mv_${i}`} className="flex items-baseline justify-between gap-2">
                      <span className="truncate">
                        <button
                          type="button"
                          onClick={() => onPeekEntry(mv.entryId)}
                          className="font-medium text-[var(--ink)] hover:underline cursor-pointer"
                        >
                          {mv.entryName}
                        </button>{' '}
                        →{' '}
                        <button
                          type="button"
                          onClick={() => onPeekEntry(mv.toPlaceId)}
                          className="text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {mv.toPlaceName}
                        </button>
                      </span>
                      <span className="font-mono-code tabular-nums text-[var(--ink-muted)] shrink-0">
                        {formatUnitLabel(story.vocabulary.unitShort, mv.chapter)}
                      </span>
                    </div>
                  ))}
                  {worldRecap.fieldChanges.slice(0, 10).map((fc, i) => (
                    <div key={`fc_${i}`} className="flex items-baseline justify-between gap-2">
                      <span className="truncate">
                        <button
                          type="button"
                          onClick={() => onPeekEntry(fc.entryId)}
                          className="font-medium text-[var(--ink)] hover:underline cursor-pointer"
                        >
                          {fc.entryName}
                        </button>{' '}
                        <span className="text-[var(--ink-muted)]">{fc.fieldLabel}:</span>{' '}
                        <span className="line-through text-[var(--ink-muted)]">{fc.before}</span> →{' '}
                        <span className="font-medium text-[var(--ink)]">{fc.after}</span>
                      </span>
                      <span className="font-mono-code tabular-nums text-[var(--ink-muted)] shrink-0">
                        {formatUnitLabel(story.vocabulary.unitShort, fc.chapter)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
