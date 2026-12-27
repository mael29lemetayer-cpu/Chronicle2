import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  LogOp,
  MediaItem,
  NoteItem,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import { getEntrySnapshot } from '../engine/storyIndex';
import { getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { EntryAvatar } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import { SearchInput } from './UiPrimitives';

interface ChapterPageViewProps {
  story: Story;
  chapter: UnitNumber;
  kinds: Kind[];
  entries: Entry[];
  media?: MediaItem[];
  notes: NoteItem[];
  index: CompiledStoryIndex;
  onBack: () => void;
  backLabel?: string;
  onPeekEntry: (id: string) => void;
  onNavigateChapter?: (chapter: UnitNumber) => void;
  onOpenCaptureAtChapter?: (chapter: UnitNumber) => void;
  onOpenCastInBatch?: (entryIds: string[], chapter: UnitNumber) => void;
  onEditStatement?: (statementId: string, formulaText: string, chapter: UnitNumber) => void;
  onDeleteStatement?: (statementId: string) => void;
  onSaveChapterJournal: (chapter: UnitNumber, title: string, summary: string) => void;
  onOpenDumpForChapter: (chapter: UnitNumber) => void;
}

export function ChapterPageView({
  story,
  chapter,
  kinds,
  entries,
  media = [],
  notes,
  index,
  onBack,
  backLabel = 'Back',
  onPeekEntry,
  onNavigateChapter,
  onOpenCaptureAtChapter,
  onOpenCastInBatch,
  onEditStatement,
  onDeleteStatement,
  onSaveChapterJournal,
  onOpenDumpForChapter,
}: ChapterPageViewProps) {
  const journal = index.chapters.get(chapter);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(journal?.title ?? '');
  const [summary, setSummary] = useState(journal?.summary ?? '');
  const [entrySearch, setEntrySearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [notesSearch, setNotesSearch] = useState('');
  const [editingStmtId, setEditingStmtId] = useState<string | null>(null);
  const [editStmtText, setEditStmtText] = useState('');
  const [confirmDeleteStmtId, setConfirmDeleteStmtId] = useState<string | null>(null);
  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const [jumpInput, setJumpInput] = useState('');
  const jumpMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEditing(false);
    setTitle(journal?.title ?? '');
    setSummary(journal?.summary ?? '');
    setEditingStmtId(null);
    setConfirmDeleteStmtId(null);
    setJumpMenuOpen(false);
    setJumpInput('');
  }, [chapter, journal?.title, journal?.summary]);

  useEffect(() => {
    if (!jumpMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (jumpMenuRef.current && !jumpMenuRef.current.contains(e.target as Node)) {
        setJumpMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJumpMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [jumpMenuOpen]);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );
  const getMediaAtChapter = (eid: string): MediaItem | null => {
    const snap = getEntrySnapshot(index, entriesById, kindsById, eid, chapter, { showFuture: true });
    return snap?.pictureId ? mediaById.get(snap.pictureId) ?? null : null;
  };

  const activeArc = index.arcs.find((a) => chapter >= a.from && chapter <= a.to);

  const chapterOps = useMemo(() => {
    const map = new Map<string, LogOp>();
    for (const op of index.opsByChapter) {
      if (op.chapter === chapter && !map.has(op.statementId)) {
        map.set(op.statementId, op);
      }
    }
    return Array.from(map.values());
  }, [index.opsByChapter, chapter]);

  const firstSeenEntries = useMemo(() => {
    const list: Entry[] = [];
    for (const [eid, tl] of index.entryTimelines.entries()) {
      if (tl.firstSeen === chapter) {
        const e = entriesById.get(eid);
        if (e && e.deletedAt === null) list.push(e);
      }
    }
    return list;
  }, [index.entryTimelines, entriesById, chapter]);

  const seenEntries = useMemo(() => {
    const list: Entry[] = [];
    for (const [eid, tl] of index.entryTimelines.entries()) {
      if (tl.seenChapters.includes(chapter) && tl.firstSeen !== chapter) {
        const e = entriesById.get(eid);
        if (e && e.deletedAt === null) list.push(e);
      }
    }
    return list;
  }, [index.entryTimelines, entriesById, chapter]);

  const chapterNotes = useMemo(
    () => notes.filter((n) => n.storyId === story.id && n.deletedAt === null && n.chapter === chapter),
    [notes, story.id, chapter],
  );

  const filteredFirstSeen = useMemo(() => {
    const q = normalizeName(entrySearch);
    if (!q) return firstSeenEntries;
    return firstSeenEntries.filter((e) => {
      const k = kindsById.get(e.kindId);
      return normalizeName(e.name).includes(q) || (k ? normalizeName(k.name).includes(q) : false);
    });
  }, [firstSeenEntries, entrySearch, kindsById]);

  const filteredSeen = useMemo(() => {
    const q = normalizeName(entrySearch);
    if (!q) return seenEntries;
    return seenEntries.filter((e) => {
      const k = kindsById.get(e.kindId);
      return normalizeName(e.name).includes(q) || (k ? normalizeName(k.name).includes(q) : false);
    });
  }, [seenEntries, entrySearch, kindsById]);

  const filteredChapterOps = useMemo(() => {
    const q = normalizeName(logSearch);
    if (!q) return chapterOps;
    return chapterOps.filter((op) => normalizeName(op.formulaText).includes(q));
  }, [chapterOps, logSearch]);

  const filteredChapterNotes = useMemo(() => {
    const q = normalizeName(notesSearch);
    if (!q) return chapterNotes;
    return chapterNotes.filter((n) => normalizeName(n.text).includes(q));
  }, [chapterNotes, notesSearch]);

  const totalChapterEntries = firstSeenEntries.length + seenEntries.length;

  const chapterCastIds = useMemo(
    () => Array.from(new Set([...firstSeenEntries, ...seenEntries].map((e) => e.id))),
    [firstSeenEntries, seenEntries],
  );

  // Prev / Next chapter navigation (respects Spoiler Lock!)
  const ws = getEffectiveWorkspaceSettings(story);
  const spoilerCap = ws.spoilerLocked ? story.readingChapter : null;
  const loggedChapters = useMemo(() => {
    const set = new Set<number>();
    for (const op of index.opsByChapter) {
      if (spoilerCap !== null && op.chapter > spoilerCap) continue;
      set.add(op.chapter);
    }
    for (const ch of index.chapters.keys()) {
      if (spoilerCap !== null && ch > spoilerCap) continue;
      set.add(ch);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [index.opsByChapter, index.chapters, spoilerCap]);

  const prevLoggedChapter = useMemo(() => {
    for (let i = loggedChapters.length - 1; i >= 0; i--) {
      if (loggedChapters[i] < chapter) return loggedChapters[i];
    }
    return chapter > 1 ? chapter - 1 : null;
  }, [loggedChapters, chapter]);

  const nextLoggedChapter = useMemo(() => {
    for (let i = 0; i < loggedChapters.length; i++) {
      if (loggedChapters[i] > chapter) return loggedChapters[i];
    }
    const candidate = chapter + 1;
    if (spoilerCap !== null && candidate > spoilerCap) return null;
    if (story.totalChapters && candidate > story.totalChapters) return null;
    return candidate;
  }, [loggedChapters, chapter, spoilerCap, story.totalChapters]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[180px] sm:max-w-[260px]">{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateChapter && (
            <div ref={jumpMenuRef} className="relative inline-flex items-center">
              <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                <button
                  type="button"
                  disabled={prevLoggedChapter === null}
                  onClick={() => prevLoggedChapter !== null && onNavigateChapter(prevLoggedChapter)}
                  aria-label={
                    prevLoggedChapter !== null
                      ? `Previous ${story.vocabulary.unitSingular} (${prevLoggedChapter})`
                      : `No previous ${story.vocabulary.unitSingular}`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline font-mono-code tabular-nums">
                    {prevLoggedChapter !== null
                      ? formatUnitLabel(story.vocabulary.unitShort, prevLoggedChapter)
                      : 'Prev'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setJumpMenuOpen((v) => !v)}
                  aria-expanded={jumpMenuOpen}
                  aria-label={`Jump to another ${story.vocabulary.unitSingular.toLowerCase()}`}
                  title={`Click to jump to any ${story.vocabulary.unitSingular.toLowerCase()}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-[11px] font-mono-code font-semibold tabular-nums text-[var(--text)] hover:bg-[var(--surface-2)] border-x border-[var(--border)] cursor-pointer whitespace-nowrap"
                >
                  <span>{formatUnitLabel(story.vocabulary.unitShort, chapter)}</span>
                  <ChevronDown className="w-3 h-3 text-[var(--muted)]" />
                </button>
                <button
                  type="button"
                  disabled={nextLoggedChapter === null}
                  onClick={() => nextLoggedChapter !== null && onNavigateChapter(nextLoggedChapter)}
                  aria-label={
                    nextLoggedChapter !== null
                      ? `Next ${story.vocabulary.unitSingular} (${nextLoggedChapter})`
                      : `No next ${story.vocabulary.unitSingular}`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <span className="hidden sm:inline font-mono-code tabular-nums">
                    {nextLoggedChapter !== null
                      ? formatUnitLabel(story.vocabulary.unitShort, nextLoggedChapter)
                      : 'Next'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {jumpMenuOpen && (
                <div className="absolute right-0 sm:left-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-xl space-y-2">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = Number.parseInt(jumpInput.trim(), 10);
                      if (!Number.isFinite(parsed) || parsed < 0) return;
                      const maxAllowed =
                        spoilerCap !== null
                          ? spoilerCap
                          : story.totalChapters
                            ? story.totalChapters
                            : null;
                      const clamped =
                        maxAllowed !== null ? Math.min(parsed, maxAllowed) : parsed;
                      onNavigateChapter(clamped);
                      setJumpMenuOpen(false);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="number"
                      min={0}
                      max={spoilerCap ?? story.totalChapters ?? undefined}
                      value={jumpInput}
                      onChange={(e) => setJumpInput(e.target.value)}
                      placeholder={`Jump to ${story.vocabulary.unitSingular.toLowerCase()} #…`}
                      aria-label={`Jump to ${story.vocabulary.unitSingular.toLowerCase()} number`}
                      autoFocus
                      className="flex-1 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-mono-code tabular-nums text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer shrink-0"
                    >
                      Go
                    </button>
                  </form>

                  {loggedChapters.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-1 text-[11px] font-medium text-[var(--muted)]">
                        Logged {story.vocabulary.unitPlural.toLowerCase()} (newest first)
                      </div>
                      <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border)]/60 rounded-lg border border-[var(--border)] bg-[var(--canvas)]/60">
                        {loggedChapters
                          .slice()
                          .reverse()
                          .map((chNum) => {
                            const j = index.chapters.get(chNum);
                            const isCurrent = chNum === chapter;
                            return (
                              <button
                                key={chNum}
                                type="button"
                                onClick={() => {
                                  onNavigateChapter(chNum);
                                  setJumpMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                    : 'text-[var(--text)] hover:bg-[var(--surface)]'
                                }`}
                              >
                                <span className="font-mono-code tabular-nums shrink-0">
                                  {formatUnitLabel(story.vocabulary.unitShort, chNum)}
                                </span>
                                <span className="truncate text-[11px] text-[var(--muted)]">
                                  {j?.title || ''}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {onOpenCaptureAtChapter && (
            <button
              type="button"
              onClick={() => onOpenCaptureAtChapter(chapter)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold rounded-lg bg-[var(--accent)] text-white hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Log {formatUnitLabel(story.vocabulary.unitShort, chapter)}
            </button>
          )}

          {onOpenCastInBatch && chapterCastIds.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenCastInBatch(chapterCastIds, chapter)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              Open Cast in Batch ({chapterCastIds.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenDumpForChapter(chapter)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            Batch Extract {formatUnitLabel(story.vocabulary.unitShort, chapter)}
          </button>
        </div>
      </div>

      {/* Chapter Header */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 flex-1">
            <div className="text-xs font-mono-code tabular-nums text-[var(--muted)]">
              {story.vocabulary.unitSingular} {chapter}
              {activeArc ? ` · ${story.vocabulary.arcSingular}: ${activeArc.name}` : ''}
            </div>
            {editing ? (
              <div className="space-y-2.5 pt-1">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`${story.vocabulary.unitSingular} title`}
                  className="w-full px-3 py-2 text-base font-display rounded-lg border border-[var(--border)] bg-[var(--canvas)]"
                />
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="One-sentence summary (optional)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--canvas)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (title.trim()) {
                        onSaveChapterJournal(chapter, title.trim(), summary.trim());
                        setEditing(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h1 className="font-display text-2xl font-semibold text-[var(--text)]">
                  {journal?.title || `${story.vocabulary.unitSingular} ${chapter}`}
                </h1>
                {journal?.summary && (
                  <p className="text-sm text-[var(--muted)]">{journal.summary}</p>
                )}
              </>
            )}
          </div>

          {!editing && story.features.journal && (
            <button
              type="button"
              onClick={() => {
                setTitle(journal?.title ?? '');
                setSummary(journal?.summary ?? '');
                setEditing(true);
              }}
              aria-label="Edit chapter title"
              className="p-2 rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* First Seen & Present */}
      {totalChapterEntries > 0 && (
        <div className="space-y-3">
          {totalChapterEntries > 3 && (
            <SearchInput
              value={entrySearch}
              onChange={setEntrySearch}
              placeholder="Search entries in this chapter by name or kind…"
              ariaLabel="Search entries in this chapter"
              size="sm"
              surface="surface"
              count={{
                shown: filteredFirstSeen.length + filteredSeen.length,
                total: totalChapterEntries,
              }}
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold">
                First Appeared ({filteredFirstSeen.length}
                {entrySearch.trim() ? `/${firstSeenEntries.length}` : ''})
              </h2>
              <div className="space-y-1.5">
                {filteredFirstSeen.map((e) => {
                  const k = kindsById.get(e.kindId);
                  if (!k) return null;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onPeekEntry(e.id)}
                      className="w-full py-1 flex items-center gap-2.5 text-left hover:text-[var(--accent)] cursor-pointer"
                    >
                      <EntryAvatar
                        name={e.name}
                        kind={k}
                        mediaItem={getMediaAtChapter(e.id)}
                        size="sm"
                      />
                      <span className="text-sm font-medium">{e.name}</span>
                      <span className="text-xs text-[var(--muted)]">· {k.name}</span>
                    </button>
                  );
                })}
                {filteredFirstSeen.length === 0 && (
                  <p className="text-xs text-[var(--muted)]">
                    {entrySearch.trim() ? 'No matching debut entries.' : 'None introduced here.'}
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold">
                Also Present ({filteredSeen.length}
                {entrySearch.trim() ? `/${seenEntries.length}` : ''})
              </h2>
              <div className="space-y-1.5">
                {filteredSeen.map((e) => {
                  const k = kindsById.get(e.kindId);
                  if (!k) return null;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onPeekEntry(e.id)}
                      className="w-full py-1 flex items-center gap-2.5 text-left hover:text-[var(--accent)] cursor-pointer"
                    >
                      <EntryAvatar
                        name={e.name}
                        kind={k}
                        mediaItem={getMediaAtChapter(e.id)}
                        size="sm"
                      />
                      <span className="text-sm font-medium">{e.name}</span>
                      <span className="text-xs text-[var(--muted)]">· {k.name}</span>
                    </button>
                  );
                })}
                {filteredSeen.length === 0 && (
                  <p className="text-xs text-[var(--muted)]">
                    {entrySearch.trim() ? 'No matching present entries.' : 'No other entries logged here.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* All Log Lines */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Logged Changes ({chapterOps.length})
          </h2>
          {chapterOps.length > 0 && (
            <SearchInput
              value={logSearch}
              onChange={setLogSearch}
              placeholder="Filter chapter log…"
              ariaLabel="Filter chapter log"
              size="sm"
              surface="canvas"
              className="w-56"
              count={{ shown: filteredChapterOps.length, total: chapterOps.length }}
            />
          )}
        </div>
        {chapterOps.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            Nothing logged at {formatUnitLabel(story.vocabulary.unitShort, chapter)} yet.
          </p>
        ) : filteredChapterOps.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">No log lines match “{logSearch}”.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredChapterOps.map((op) => {
              const isEditingThis = editingStmtId === op.statementId;
              const isDeletingThis = confirmDeleteStmtId === op.statementId;

              return (
                <div
                  key={op.statementId}
                  className="py-2.5 flex flex-col gap-2"
                >
                  {isEditingThis ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editStmtText}
                        onChange={(e) => setEditStmtText(e.target.value)}
                        aria-label="Edit formula statement"
                        className="flex-1 min-w-[220px] rounded-md border border-[var(--accent)] bg-[var(--canvas)] px-2.5 py-1.5 font-mono-code text-xs text-[var(--text)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={!editStmtText.trim()}
                        onClick={() => {
                          if (editStmtText.trim() && onEditStatement) {
                            onEditStatement(op.statementId, editStmtText.trim(), chapter);
                            setEditingStmtId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStmtId(null)}
                        aria-label="Cancel statement edit"
                        className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2 group">
                      <div className="font-mono-code text-xs text-[var(--text)] min-w-0 flex-1 break-words pt-0.5">
                        <ClickableFormulaText
                          text={op.formulaText}
                          entries={entries}
                          kinds={kinds}
                          onClickEntry={onPeekEntry}
                        />
                      </div>

                      {(onEditStatement || onDeleteStatement) && (
                        <div className="flex items-center gap-1 shrink-0">
                          {isDeletingThis ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteStatement?.(op.statementId);
                                  setConfirmDeleteStmtId(null);
                                }}
                                className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStmtId(null)}
                                className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              {onEditStatement && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStmtId(op.statementId);
                                    setEditStmtText(op.formulaText);
                                    setConfirmDeleteStmtId(null);
                                  }}
                                  aria-label={`Edit statement ${op.formulaText}`}
                                  className="p-1 rounded text-[var(--muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-2)] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onDeleteStatement && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteStmtId(op.statementId);
                                    setEditingStmtId(null);
                                  }}
                                  aria-label={`Delete statement ${op.formulaText}`}
                                  className="p-1 rounded text-[var(--muted)] hover:text-rose-600 hover:bg-[var(--surface-2)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {chapterNotes.length > 0 && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Captured Notes ({chapterNotes.length})</h2>
            {chapterNotes.length > 2 && (
              <SearchInput
                value={notesSearch}
                onChange={setNotesSearch}
                placeholder="Filter notes…"
                ariaLabel="Filter chapter notes"
                size="sm"
                surface="canvas"
                className="w-48"
                count={{ shown: filteredChapterNotes.length, total: chapterNotes.length }}
              />
            )}
          </div>
          {filteredChapterNotes.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No notes match “{notesSearch}”.</p>
          ) : (
            <div className="space-y-2">
              {filteredChapterNotes.map((n) => (
                <p key={n.id} className="text-sm text-[var(--text)]">
                  <ClickableFormulaText
                    text={n.text}
                    entries={entries}
                    kinds={kinds}
                    onClickEntry={onPeekEntry}
                  />
                </p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
