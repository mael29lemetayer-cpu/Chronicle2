import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Minimize2,
  MoreHorizontal,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  ExecutionPlan,
  Kind,
  MediaItem,
  OpSource,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import { getEntrySnapshot, getVisibleEntrySnapshots } from '../engine/storyIndex';
import { CaptureSurface } from './CaptureSurface';
import { EntryAvatar } from './KindIcon';
import { SearchableOptionSelect } from './SearchablePickers';

interface FloatingArrowOverlayProps {
  stories: Story[];
  activeStory: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: MediaItem[];
  index: CompiledStoryIndex;
  side: 'left' | 'right';
  yPercent: number;
  opacity: number;
  compactMode: boolean;
  onUpdatePosition: (side: 'left' | 'right', yPercent: number) => void;
  onToggleCompact: () => void;
  onSelectStory: (storyId: string) => void;
  onApplyPlan: (
    plan: ExecutionPlan,
    source: OpSource,
    options?: { replaceStatementId?: string; autoAcknowledgeRelations?: boolean },
  ) => void;
  onSaveQuickNote: (text: string, chapter: UnitNumber) => void;
  onCreateRelationInline?: (params: {
    name: string;
    directed: boolean;
    color: string;
    roleLabel?: string;
  }) => RelationType;
  onLinkIdentity?: (params: {
    sourceEntryId: string;
    targetEntryId: string | null;
    newName?: string;
    newKindId?: string;
    chapter: UnitNumber;
  }) => void;
  onOpenDumpInApp: () => void;
  onOpenEntryInApp: (entryId: string) => void;
  onOpenOverlaySettings: () => void;
  standaloneWindow?: boolean;
  onCollapseStandalone?: () => void;
  onOpenFullApp?: () => void;
}

export function FloatingArrowOverlay({
  stories,
  activeStory,
  kinds,
  relationTypes,
  entries,
  media = [],
  index,
  side,
  yPercent,
  opacity,
  compactMode,
  onUpdatePosition,
  onToggleCompact,
  onSelectStory,
  onApplyPlan,
  onSaveQuickNote,
  onCreateRelationInline,
  onLinkIdentity,
  onOpenDumpInApp,
  onOpenEntryInApp,
  onOpenOverlaySettings,
  standaloneWindow = false,
  onCollapseStandalone,
  onOpenFullApp,
}: FloatingArrowOverlayProps) {
  const [expanded, setExpanded] = useState(standaloneWindow);
  const [tab, setTab] = useState<'capture' | 'note'>('capture');
  const [noteText, setNoteText] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [peekEntryId, setPeekEntryId] = useState<string | null>(null);
  const [showOverflow, setShowOverflow] = useState(false);

  // Dragging state for edge arrow
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const [dragSide, setDragSide] = useState<'left' | 'right' | null>(null);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );

  const visibleSnapshots = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, activeStory.readingChapter, {
        showFuture: false,
      }),
    [index, entries, kinds, activeStory.readingChapter],
  );

  const searchResults = useMemo(() => {
    const q = normalizeName(searchQuery);
    if (!q) return visibleSnapshots.slice(0, 6);
    return visibleSnapshots
      .filter(
        (s) =>
          normalizeName(s.entry.name).includes(q) ||
          s.aliases.some((a) => normalizeName(a.name).includes(q)),
      )
      .slice(0, 8);
  }, [searchQuery, visibleSnapshots]);

  const peekSnapshot = useMemo(() => {
    if (!peekEntryId) return null;
    return getEntrySnapshot(index, entriesById, kindsById, peekEntryId, activeStory.readingChapter);
  }, [peekEntryId, entriesById, kindsById, index, activeStory.readingChapter]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    draggingRef.current = true;
    movedRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    movedRef.current = true;
    const pct = Math.max(12, Math.min(84, (e.clientY / window.innerHeight) * 100));
    const nextSide: 'left' | 'right' = e.clientX < window.innerWidth / 2 ? 'left' : 'right';
    setDragY(pct);
    setDragSide(nextSide);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (movedRef.current && dragY !== null && dragSide !== null) {
      onUpdatePosition(dragSide, Math.round(dragY));
    } else {
      setExpanded(true);
    }
    setDragY(null);
    setDragSide(null);
  };

  const activeSide = dragSide ?? side;
  const activeY = dragY ?? yPercent;

  if (!standaloneWindow && !expanded) {
    return (
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          top: `${activeY}%`,
          opacity: opacity,
        }}
        title="Quick Capture (drag vertically or across to dock on either edge)"
        aria-label="Open Quick Capture overlay"
        className={`fixed z-40 -translate-y-1/2 flex h-12 w-7 items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)] shadow-md backdrop-blur-sm transition-shadow hover:opacity-100 hover:shadow-lg touch-none select-none cursor-grab active:cursor-grabbing ${
          activeSide === 'right'
            ? 'right-0 rounded-l-xl border-r-0'
            : 'left-0 rounded-r-xl border-l-0'
        }`}
      >
        {activeSide === 'right' ? (
          <ChevronLeft className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
      </button>
    );
  }

  return (
    <div
      className={
        standaloneWindow
          ? 'flex h-screen w-screen flex-col bg-[var(--surface)] text-[var(--text)] overflow-hidden'
          : `fixed z-50 ${
              activeSide === 'right' ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
            } bottom-20 sm:bottom-6 w-[calc(100vw-1.5rem)] ${
              compactMode ? 'max-w-sm' : 'max-w-md'
            } max-h-[82vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden`
      }
    >
      {/* Floating Rectangle Header (A6.10) */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-[148px] shrink-0">
            <SearchableOptionSelect
              value={activeStory.id}
              onChange={(nextId) => {
                if (nextId) onSelectStory(nextId);
              }}
              options={stories
                .filter((s) => !s.archived && s.deletedAt === null)
                .map((s) => ({
                  value: s.id,
                  label: s.name,
                  sigil: s.emoji,
                  sublabel: formatUnitLabel(s.vocabulary.unitShort, s.readingChapter),
                }))}
              allowClear={false}
              placeholder="Story…"
              searchPlaceholder="Search stories…"
              ariaLabel="Switch story"
            />
          </div>

          <span className="px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[11px] font-semibold tabular-nums text-[var(--text)]">
            {formatUnitLabel(activeStory.vocabulary.unitShort, Math.max(index.maxChapter, activeStory.readingChapter))}
          </span>
        </div>

        <div className="flex items-center gap-1 relative">
          <button
            type="button"
            onClick={() => {
              setShowSearch((v) => !v);
              setPeekEntryId(null);
            }}
            className={`rounded-lg p-1.5 transition-colors ${
              showSearch
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
            title="Search & Peek"
            aria-label="Search and Peek"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          {standaloneWindow && onOpenFullApp && (
            <button
              type="button"
              onClick={onOpenFullApp}
              className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
              title="Open full Chronicle app"
              aria-label="Open full Chronicle app"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowOverflow((v) => !v)}
            className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
            title="More options"
            aria-label="More options"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (standaloneWindow) {
                onCollapseStandalone?.();
              } else {
                setExpanded(false);
              }
            }}
            className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
            title="Collapse back to edge arrow"
            aria-label="Collapse overlay"
          >
            <X className="h-4 w-4" />
          </button>

          {showOverflow && (
            <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowOverflow(false);
                  setExpanded(false);
                  onOpenDumpInApp();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                Open Batch Extract in app
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleCompact();
                  setShowOverflow(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                <Minimize2 className="h-3.5 w-3.5 text-[var(--muted)]" />
                {compactMode ? 'Standard size' : 'Compact mode'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowOverflow(false);
                  setExpanded(false);
                  onOpenOverlaySettings();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                Overlay settings
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Search & Peek inside Floating Rectangle */}
      {showSearch && (
        <div className="border-b border-[var(--border)] bg-[var(--surface)] p-3">
          {peekSnapshot ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <EntryAvatar
                    name={peekSnapshot.entry.name}
                    kind={peekSnapshot.kind}
                    mediaItem={peekSnapshot.pictureId ? mediaById.get(peekSnapshot.pictureId) ?? null : null}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text)]">
                      {peekSnapshot.entry.name}
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      {peekSnapshot.kind.name}
                      {peekSnapshot.status ? ` · ${peekSnapshot.status}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPeekEntryId(null)}
                  className="text-xs text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Back
                </button>
              </div>
              {peekSnapshot.description && (
                <p className="text-xs text-[var(--text)] leading-relaxed">
                  {peekSnapshot.description}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenEntryInApp(peekSnapshot.entry.id);
                  setExpanded(false);
                }}
                className="self-start text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Open full sheet →
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Spoiler-safe search (up to ${formatUnitLabel(activeStory.vocabulary.unitShort, activeStory.readingChapter)})...`}
                autoFocus
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
              />
              <div className="flex flex-col gap-1 max-h-36 overflow-y-auto">
                {searchResults.map((s) => (
                  <button
                    key={s.entry.id}
                    type="button"
                    onClick={() => setPeekEntryId(s.entry.id)}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-2)]"
                  >
                    <span className="font-medium text-[var(--text)]">{s.entry.name}</span>
                    <span className="text-[11px] text-[var(--muted)]">{s.kind.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Two Tabs ONLY: Capture and Note (No Dump tab per A6.10) */}
      <div className="grid grid-cols-2 border-b border-[var(--border)] bg-[var(--surface)] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setTab('capture')}
          className={`flex items-center justify-center gap-1.5 py-2.5 border-b-2 transition-colors ${
            tab === 'capture'
              ? 'border-[var(--accent)] text-[var(--accent)]'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          <Wand2 className="h-3.5 w-3.5" />
          Capture
        </button>
        <button
          type="button"
          onClick={() => setTab('note')}
          className={`flex items-center justify-center gap-1.5 py-2.5 border-b-2 transition-colors ${
            tab === 'note'
              ? 'border-[var(--accent)] text-[var(--accent)]'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Note
        </button>
      </div>

      {/* Body */}
      <div className="overflow-y-auto p-3">
        {tab === 'capture' ? (
          <CaptureSurface
            story={activeStory}
            kinds={kinds}
            relationTypes={relationTypes}
            entries={entries}
            media={media}
            index={index}
            compactMode={compactMode}
            onApplyPlan={onApplyPlan}
            onSaveQuickNote={onSaveQuickNote}
            onCreateRelationInline={onCreateRelationInline}
            onLinkIdentity={onLinkIdentity}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={5}
              placeholder={`Jot a quick note for ${formatUnitLabel(activeStory.vocabulary.unitShort, activeStory.readingChapter)}...\nMention entries with sigils like ${kinds[0]?.sigil ?? '@'}Name`}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--muted)]">
                Saved to Inbox for later triage
              </span>
              <button
                type="button"
                disabled={!noteText.trim()}
                onClick={() => {
                  onSaveQuickNote(noteText.trim(), activeStory.readingChapter);
                  setNoteText('');
                }}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Save Note
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
