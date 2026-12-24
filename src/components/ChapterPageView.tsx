import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Edit3, Sparkles } from 'lucide-react';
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

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[200px] sm:max-w-[280px]">{backLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenDumpForChapter(chapter)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
          Batch Extract {formatUnitLabel(story.vocabulary.unitShort, chapter)}
        </button>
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
            {filteredChapterOps.map((op) => (
              <div key={op.statementId} className="py-2 font-mono-code text-xs text-[var(--text)]">
                <ClickableFormulaText
                  text={op.formulaText}
                  entries={entries}
                  kinds={kinds}
                  onClickEntry={onPeekEntry}
                />
              </div>
            ))}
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
