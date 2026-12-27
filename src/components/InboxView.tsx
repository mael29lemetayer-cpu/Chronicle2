import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Inbox as InboxIcon,
  Link2,
  Pencil,
  Plus,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  InboxProposal,
  Kind,
  MediaItem,
  NoteItem,
  ProposalOrigin,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import { compileFormulas } from '../engine/formulaEngine';
import { getEntrySnapshot } from '../engine/storyIndex';
import { ensureMathSettings } from '../utils/mathSettings';
import { EntryAvatar } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import { EmptyState, SearchInput, UnderlineTabs } from './UiPrimitives';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import { collectStoryTheories, type TheoryRecord } from '../utils/theoryTracker';
import { TheoriesTrackerPanel } from './TheoriesTrackerPanel';

interface InboxViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: MediaItem[];
  notes: NoteItem[];
  proposals: InboxProposal[];
  index: CompiledStoryIndex;
  onSaveQuickNote: (text: string, chapter: UnitNumber) => void;
  onMarkNoteProcessed: (noteId: string) => void;
  onAttachNoteToEntry: (noteId: string, entryId: string, mode?: 'note' | 'quote' | 'desc') => void;
  onDeleteNote: (noteId: string) => void;
  onConvertNoteToFormula: (note: NoteItem) => void;
  onMakeEntryFromClip: (text: string, kindId: string, chapter: UnitNumber, noteId: string) => void;
  onAcceptProposal: (
    proposal: InboxProposal,
    edited?: { formulas: string[]; chapter: UnitNumber },
  ) => void;
  onRejectProposal: (proposal: InboxProposal) => void;
  onOpenProposalInCapture: (proposal: InboxProposal) => void;
  onAcceptHighConfidenceProposals: () => void;
  onClearPendingProposals: () => void;
  onOpenConsole?: () => void;
  onPeekEntry: (entryId: string) => void;
  onOpenChapter?: (chapter: UnitNumber) => void;
  onConfirmTheory?: (theory: TheoryRecord, chapter: UnitNumber) => void;
  onRefuteTheory?: (theory: TheoryRecord, chapter: UnitNumber, reason: string) => void;
}

const ORIGIN_LABELS: Record<ProposalOrigin, string> = {
  console: 'Console',
  story_audit: 'Story Audit',
  app_advisor: 'Workspace',
  ai_dump: 'Batch Extract',
};

export function InboxView({
  story,
  kinds,
  relationTypes,
  entries,
  media = [],
  notes,
  proposals,
  index,
  onSaveQuickNote,
  onMarkNoteProcessed,
  onAttachNoteToEntry,
  onDeleteNote,
  onConvertNoteToFormula,
  onMakeEntryFromClip,
  onAcceptProposal,
  onRejectProposal,
  onOpenProposalInCapture,
  onAcceptHighConfidenceProposals,
  onClearPendingProposals,
  onOpenConsole,
  onPeekEntry,
  onOpenChapter,
  onConfirmTheory,
  onRefuteTheory,
}: InboxViewProps) {
  const pendingProposals = useMemo(
    () =>
      proposals
        .filter((p) => p.status === 'pending')
        .sort((a, b) => b.createdAt - a.createdAt),
    [proposals],
  );

  const openTheoriesCount = useMemo(
    () =>
      story.features.theories
        ? collectStoryTheories({
            index,
            entries,
            kinds,
            relationTypes,
            viewChapter: story.viewChapter,
          }).open.length
        : 0,
    [story.features.theories, story.viewChapter, index, entries, kinds, relationTypes],
  );

  const initialInboxMemory = useMemo(() => loadStoryPageMemory(story.id).inbox ?? {}, [story.id]);

  const [section, setSection] = useState<'proposals' | 'notes' | 'theories'>(() => {
    if (
      initialInboxMemory.section === 'proposals' ||
      initialInboxMemory.section === 'notes' ||
      (initialInboxMemory.section === 'theories' && story.features.theories)
    ) {
      return initialInboxMemory.section;
    }
    return pendingProposals.length > 0 ? 'proposals' : 'notes';
  });
  const [originFilter, setOriginFilter] = useState<'all' | ProposalOrigin>(() => {
    const saved = initialInboxMemory.originFilter;
    if (
      saved === 'all' ||
      saved === 'console' ||
      saved === 'story_audit' ||
      saved === 'app_advisor' ||
      saved === 'ai_dump'
    ) {
      return saved;
    }
    return 'all';
  });
  const [proposalSearch, setProposalSearch] = useState('');
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [editFormulaText, setEditFormulaText] = useState('');
  const [editChapter, setEditChapter] = useState<string>('');

  // Existing Quick Notes state (100% preserved)
  const [composerText, setComposerText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'inbox' | 'all'>(() =>
    initialInboxMemory.noteFilter === 'all' ? 'all' : 'inbox',
  );

  useEffect(() => {
    saveStoryPageMemoryPatch(story.id, {
      inbox: {
        section,
        originFilter,
        noteFilter: filter,
      },
    });
  }, [story.id, section, originFilter, filter]);
  const [triageMode, setTriageMode] = useState(false);
  const [attachingNoteId, setAttachingNoteId] = useState<string | null>(null);
  const [attachQuery, setAttachQuery] = useState('');
  const [attachMode, setAttachMode] = useState<'note' | 'quote' | 'desc'>('note');
  const [clipKindNoteId, setClipKindNoteId] = useState<string | null>(null);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);

  const activeNotes = useMemo(
    () =>
      notes
        .filter((n) => n.storyId === story.id && n.deletedAt === null)
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, story.id],
  );

  const inboxNotes = useMemo(
    () => activeNotes.filter((n) => n.status === 'inbox'),
    [activeNotes],
  );

  const displayedProposals = useMemo(() => {
    const q = normalizeName(proposalSearch);
    return pendingProposals.filter((p) => {
      if (originFilter !== 'all' && p.origin !== originFilter) return false;
      if (!q) return true;
      return (
        normalizeName(p.title).includes(q) ||
        normalizeName(p.explanation).includes(q) ||
        (p.formulas ?? []).some((f) => normalizeName(f).includes(q))
      );
    });
  }, [pendingProposals, originFilter, proposalSearch]);

  const autoAcceptThreshold = ensureMathSettings(story.mathSettings).autoAcceptThreshold;

  const highConfidenceCount = useMemo(
    () => pendingProposals.filter((p) => p.confidence >= autoAcceptThreshold).length,
    [pendingProposals, autoAcceptThreshold],
  );

  const editPreviewPlan = useMemo(() => {
    if (!editingProposalId || !editFormulaText.trim()) return null;
    const ch = Number(editChapter);
    return compileFormulas(editFormulaText, {
      story,
      kinds,
      relationTypes,
      entries,
      index,
      defaultChapter: Number.isFinite(ch) ? ch : story.readingChapter,
      allowSigilLess: false,
    });
  }, [editingProposalId, editFormulaText, editChapter, story, kinds, relationTypes, entries, index]);

  const displayedNotes = useMemo(() => {
    const base = filter === 'inbox' ? inboxNotes : activeNotes;
    const q = normalizeName(searchQuery);
    if (!q) return base;
    return base.filter((n) => {
      if (normalizeName(n.text).includes(q)) return true;
      if (normalizeName(formatUnitLabel(story.vocabulary.unitShort, n.chapter)).includes(q)) {
        return true;
      }
      return n.mentionEntryIds.some((id) => {
        const e = entriesById.get(id);
        return e ? normalizeName(e.name).includes(q) : false;
      });
    });
  }, [filter, inboxNotes, activeNotes, searchQuery, story.vocabulary.unitShort, entriesById]);

  const isShortNameClip = (text: string): boolean => {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 48 || /[.!?:\n]/.test(trimmed)) return false;
    const words = trimmed.split(/\s+/);
    return words.length >= 1 && words.length <= 4;
  };

  const attachCandidates = useMemo(() => {
    const q = normalizeName(attachQuery);
    return entries
      .filter((e) => e.storyId === story.id && e.deletedAt === null)
      .filter((e) => !q || normalizeName(e.name).includes(q))
      .slice(0, 8);
  }, [entries, story.id, attachQuery]);

  const handleCreateNote = () => {
    if (!composerText.trim()) return;
    onSaveQuickNote(composerText.trim(), story.readingChapter);
    setComposerText('');
  };

  const startEditingProposal = (prop: InboxProposal) => {
    setEditingProposalId(prop.id);
    setEditFormulaText((prop.formulas ?? []).join('\n'));
    setEditChapter(String(prop.chapter));
  };

  const renderProposalCard = (prop: InboxProposal) => {
    const isEditing = editingProposalId === prop.id;
    const editErrors =
      isEditing && editPreviewPlan
        ? editPreviewPlan.diagnostics.filter((d) => d.severity === 'error').map((d) => d.headline)
        : [];

    return (
      <article
        key={prop.id}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3"
      >
        {/* Clean unboxed metadata row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--text)]">
              {prop.kind === 'app_action' ? 'Workspace Upgrade' : 'Formula Proposal'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{ORIGIN_LABELS[prop.origin]}</span>
            {prop.kind === 'formula' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatUnitLabel(story.vocabulary.unitShort, prop.chapter)}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-[var(--accent)]">
              {prop.confidence}% confidence
            </span>
          </div>
          <span className="tabular-nums">
            {new Date(prop.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })}
          </span>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-[var(--text)]">{prop.title}</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 leading-relaxed">{prop.explanation}</p>
        </div>

        {/* Inline Formula Editor or Formula Preview */}
        {prop.kind === 'formula' && (
          isEditing ? (
            <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface-2)] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text)]">Edit formula before applying</span>
                <label className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                  <span>{story.vocabulary.unitShort}</span>
                  <input
                    type="number"
                    step="0.5"
                    value={editChapter}
                    onChange={(e) => setEditChapter(e.target.value)}
                    aria-label="Proposal chapter"
                    className="w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-mono tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
              </div>
              <textarea
                value={editFormulaText}
                onChange={(e) => setEditFormulaText(e.target.value)}
                rows={Math.min(6, Math.max(2, editFormulaText.split('\n').length))}
                aria-label="Edit proposal formula"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              {editErrors.length > 0 && (
                <div className="text-xs text-[var(--danger)]">{editErrors.join(' · ')}</div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!editFormulaText.trim() || editErrors.length > 0}
                  onClick={() => {
                    const lines = editFormulaText
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean);
                    const ch = Number(editChapter);
                    onAcceptProposal(prop, {
                      formulas: lines,
                      chapter: Number.isFinite(ch) ? ch : prop.chapter,
                    });
                    setEditingProposalId(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save & Accept
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProposalId(null)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs text-[var(--text)] space-y-1 max-h-44 overflow-y-auto">
              {(prop.formulas ?? []).map((line, i) => (
                <div key={i} className="break-words">
                  <ClickableFormulaText
                    text={line}
                    entries={entries}
                    kinds={kinds}
                    onClickEntry={onPeekEntry}
                  />
                </div>
              ))}
            </div>
          )
        )}

        {prop.kind === 'app_action' && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)] flex items-center gap-2">
            <Sliders className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
            <span>
              Applies directly to your workspace configuration (fully reversible via Undo).
            </span>
          </div>
        )}

        {/* Proposal Action Bar: Accept / Modify / Delete */}
        {!isEditing && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => onAcceptProposal(prop)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              Accept
            </button>
            {prop.kind === 'formula' && (
              <>
                <button
                  type="button"
                  onClick={() => startEditingProposal(prop)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Modify
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProposalInCapture(prop)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Open in Capture
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onRejectProposal(prop)}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </article>
    );
  };

  const renderNoteCard = (note: NoteItem, isTriageFocus = false) => {
    const mentions = note.mentionEntryIds
      .map((id) => entriesById.get(id))
      .filter((e): e is Entry => Boolean(e && e.deletedAt === null));
    const looksLikeName = isShortNameClip(note.text);

    return (
      <article
        key={note.id}
        className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
          isTriageFocus ? 'p-5 shadow-sm' : 'p-4'
        } flex flex-col gap-3`}
      >
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums text-[var(--text)]">
              {formatUnitLabel(story.vocabulary.unitShort, note.chapter)}
            </span>
            <span>·</span>
            <span>{note.status === 'inbox' ? 'Needs triage' : 'Kept'}</span>
          </div>
          <span className="tabular-nums">
            {new Date(note.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
          <ClickableFormulaText
            text={note.text}
            entries={entries}
            kinds={kinds}
            onClickEntry={onPeekEntry}
          />
        </p>

        {mentions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--muted)]">Mentions:</span>
            {mentions.map((m) => {
              const mk = kindsById.get(m.kindId);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onPeekEntry(m.id)}
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: mk?.color ?? 'var(--accent)' }}
                  />
                  {m.name}
                </button>
              );
            })}
          </div>
        )}

        {looksLikeName && note.status === 'inbox' && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--muted)]">
              Looks like a short name clip. Turn "{note.text.trim()}" into an entry?
            </span>
            {clipKindNoteId === note.id ? (
              <div className="flex flex-wrap gap-1.5">
                {kinds.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      onMakeEntryFromClip(note.text.trim(), k.id, note.chapter, note.id);
                      setClipKindNoteId(null);
                    }}
                    className="rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)]"
                  >
                    + {k.name}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setClipKindNoteId(note.id)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Make entry
              </button>
            )}
          </div>
        )}

        {attachingNoteId === note.id && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--muted)]">Save as:</span>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                {(['note', 'quote', 'desc'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAttachMode(m)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      attachMode === m
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m === 'note' ? 'Note' : m === 'quote' ? 'Quote' : 'Description'}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={attachQuery}
              onChange={(e) => setAttachQuery(e.target.value)}
              placeholder={`Search entry to save as ${attachMode === 'desc' ? 'description' : attachMode}...`}
              autoFocus
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {attachCandidates.map((e) => {
                const k = kindsById.get(e.kindId);
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => {
                      onAttachNoteToEntry(note.id, e.id, attachMode);
                      setAttachingNoteId(null);
                      setAttachQuery('');
                      setAttachMode('note');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {k && (() => {
                      const entrySnap = getEntrySnapshot(
                        index,
                        new Map(entries.map((item) => [item.id, item])),
                        kindsById,
                        e.id,
                        story.viewChapter,
                        { showFuture: true },
                      );
                      const pic = entrySnap?.pictureId
                        ? media.find((m) => m.id === entrySnap.pictureId && m.deletedAt === null) ?? null
                        : null;
                      return <EntryAvatar name={e.name} kind={k} mediaItem={pic} size="sm" />;
                    })()}
                    {e.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
          {note.status === 'inbox' && (
            <button
              type="button"
              onClick={() => onMarkNoteProcessed(note.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
            >
              <Check className="h-3.5 w-3.5 text-[var(--success)]" />
              Keep
            </button>
          )}
          <button
            type="button"
            onClick={() => setAttachingNoteId(attachingNoteId === note.id ? null : note.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Link2 className="h-3.5 w-3.5" />
            Attach
          </button>
          <button
            type="button"
            onClick={() => onConvertNoteToFormula(note)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)]"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Make formula
          </button>
          <button
            type="button"
            onClick={() => onDeleteNote(note.id)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--text)]">Inbox</h1>
          <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
            {pendingProposals.length} pending{' '}
            {pendingProposals.length === 1 ? 'proposal' : 'proposals'} · {inboxNotes.length}{' '}
            {inboxNotes.length === 1 ? 'note' : 'notes'}
            {story.features.theories ? ` · ${openTheoriesCount} open ${openTheoriesCount === 1 ? 'theory' : 'theories'}` : ''}
          </p>
        </div>
        {onOpenConsole && (
          <button
            type="button"
            onClick={onOpenConsole}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Terminal className="h-3.5 w-3.5 text-[var(--accent)]" />
            Open Math Console
          </button>
        )}
      </div>

      {/* Underline Mode Tabs: Proposals vs Quick Notes vs Theories */}
      <UnderlineTabs
        ariaLabel="Inbox lanes"
        activeId={section}
        onChange={setSection}
        items={[
          { id: 'proposals', label: 'Proposals', count: pendingProposals.length },
          { id: 'notes', label: 'Quick Notes', count: inboxNotes.length },
          ...(story.features.theories
            ? [{ id: 'theories' as const, label: 'Theories', count: openTheoriesCount }]
            : []),
        ]}
      />

      {/* LANE 0: THEORIES & MYSTERIES TRACKER */}
      {section === 'theories' && story.features.theories && onConfirmTheory && onRefuteTheory && (
        <TheoriesTrackerPanel
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          entries={entries}
          media={media}
          index={index}
          onPeekEntry={onPeekEntry}
          onOpenChapter={onOpenChapter}
          onConfirmTheory={onConfirmTheory}
          onRefuteTheory={onRefuteTheory}
        />
      )}

      {/* LANE 1: PROPOSALS QUEUE */}
      {section === 'proposals' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
              {(
                [
                  { id: 'all' as const, label: 'All' },
                  { id: 'console' as const, label: 'Console' },
                  { id: 'story_audit' as const, label: 'Story Audit' },
                  { id: 'app_advisor' as const, label: 'Workspace' },
                  { id: 'ai_dump' as const, label: 'Batch Extract' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOriginFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer whitespace-nowrap ${
                    originFilter === opt.id
                      ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {pendingProposals.length > 0 && (
              <div className="flex items-center gap-2">
                {highConfidenceCount > 0 && (
                  <button
                    type="button"
                    onClick={onAcceptHighConfidenceProposals}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Accept {autoAcceptThreshold}%+ ({highConfidenceCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearPendingProposals}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer whitespace-nowrap"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          <SearchInput
            value={proposalSearch}
            onChange={setProposalSearch}
            placeholder="Search pending proposals or formulas..."
            ariaLabel="Search inbox proposals"
          />

          {displayedProposals.length === 0 ? (
            <EmptyState
              icon={<InboxIcon className="h-8 w-8" />}
              title="No pending proposals"
              description="Commands and audit suggestions from Math Console arrive here so you can accept, modify, or reject them."
              action={
                onOpenConsole ? (
                  <button
                    type="button"
                    onClick={onOpenConsole}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    Go to Math Console
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {displayedProposals.map((prop) => renderProposalCard(prop))}
            </div>
          )}
        </div>
      )}

      {/* LANE 2: QUICK NOTES (100% preserved) */}
      {section === 'notes' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setFilter('inbox');
                  setTriageMode(false);
                }}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  filter === 'inbox' && !triageMode
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                Unprocessed ({inboxNotes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setTriageMode(false);
                }}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  filter === 'all' && !triageMode
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                All ({activeNotes.length})
              </button>
            </div>
            {inboxNotes.length > 0 && (
              <button
                type="button"
                onClick={() => setTriageMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  triageMode
                    ? 'bg-[var(--accent)] text-white'
                    : 'border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent-soft)]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {triageMode ? 'Exit Triage' : 'Triage Mode'}
              </button>
            )}
          </div>

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search notes, chapters, or mentioned entries..."
            ariaLabel="Search inbox notes"
          />

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-2.5">
            <textarea
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              rows={2}
              placeholder={`Jot a note for ${formatUnitLabel(story.vocabulary.unitShort, story.readingChapter)}... Use sigils like ${kinds[0]?.sigil ?? '@'}Name to auto-link entries.`}
              className="w-full resize-none bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
            />
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-2">
              <span className="text-[11px] text-[var(--muted)]">
                Numbers like $5 or 100% are never mistaken for entries.
              </span>
              <button
                type="button"
                disabled={!composerText.trim()}
                onClick={handleCreateNote}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Note
              </button>
            </div>
          </div>

          {triageMode && inboxNotes.length > 0 ? (
            <div className="flex flex-col gap-3">
              <div className="text-xs font-medium text-[var(--muted)]">
                Triaging 1 of {inboxNotes.length} remaining
              </div>
              {renderNoteCard(inboxNotes[0], true)}
            </div>
          ) : displayedNotes.length === 0 ? (
            <EmptyState
              icon={<InboxIcon className="h-8 w-8" />}
              title="Notes inbox is clear"
              description="Quick notes from the overlay or composer appear here until triaged."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {displayedNotes.map((note) => renderNoteCard(note))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
