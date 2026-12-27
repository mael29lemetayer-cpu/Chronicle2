import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarRange,
  Command,
  Download,
  EyeOff,
  GitBranch,
  History,
  Image as ImageIcon,
  Lock,
  Map as MapIcon,
  Maximize2,
  Moon,
  Pin,
  Search,
  Settings,
  Sun,
  Terminal,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  NoteItem,
  RelationType,
  Story,
  ThemeMode,
  UnitNumber,
} from '../types/chronicle';
import {
  formatChapterSpan,
  formatUnitLabel,
  isFuzzyNameMatch,
  normalizeName,
} from '../engine/normalize';
import {
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import { EntryAvatar, KindIcon } from './KindIcon';
import { getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { exportEntrySpoilerSafeHtml, exportEntrySpoilerSafePng } from '../utils/spoilerSafeExport';
import { loadMediaBlob } from '../data/mediaStore';

export interface CommandPaletteActions {
  onNavigate?: (route: string) => void;
  onJumpChapter?: (chapter: UnitNumber) => void;
  onToggleSpoilerLock?: () => void;
  onCycleFogOfWar?: () => void;
  onCycleTheme?: () => void;
  onOpenStorySwitcher?: () => void;
  onOpenCompareDiff?: () => void;
  theme?: ThemeMode;
}

interface SearchModalProps {
  open: boolean;
  story: Story;
  kinds: Kind[];
  entries: Entry[];
  notes: NoteItem[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  onClose: () => void;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  actions?: CommandPaletteActions;
}

interface PaletteCommand {
  id: string;
  label: string;
  detail: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

export function SearchModal({
  open,
  story,
  kinds,
  entries,
  notes,
  media,
  index,
  onClose,
  onPeekEntry,
  onOpenEntry,
  actions,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const ws = useMemo(() => getEffectiveWorkspaceSettings(story), [story]);
  const snapshots = useMemo(
    () => getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter),
    [index, entries, kinds, story.viewChapter],
  );

  // Instant Raycast-style commands
  const commands = useMemo<PaletteCommand[]>(() => {
    if (!actions) return [];
    const list: PaletteCommand[] = [];
    const raw = query.trim().replace(/^>\s*/, '');

    // Dynamic "Jump to chapter N" command if user typed a chapter number
    const chMatch = raw.match(/^(?:ch|chapter|ep|episode|goto|jump)?\s*(\d+(?:\.\d+)?)$/i);
    if (chMatch && actions.onJumpChapter) {
      const targetCh = Number(chMatch[1]);
      list.push({
        id: 'cmd_jump_ch',
        label: `Jump to ${formatUnitLabel(story.vocabulary.unitSingular, targetCh)}`,
        detail: ws.spoilerLocked
          ? `Clamped by Spoiler Lock (${formatUnitLabel(story.vocabulary.unitShort, ws.spoilerMaxChapter ?? story.readingChapter)})`
          : 'Scrub timeline immediately',
        keywords: `chapter ch jump ${targetCh}`,
        icon: <History className="w-4 h-4 text-[var(--accent)]" />,
        run: () => actions.onJumpChapter?.(targetCh),
      });
    }

    if (actions.onToggleSpoilerLock) {
      list.push({
        id: 'cmd_spoiler_lock',
        label: ws.spoilerLocked ? 'Unlock Spoiler Lock' : `Enable Spoiler Lock at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`,
        detail: ws.spoilerLocked
          ? 'Allow scrubbing past reading bookmark'
          : 'Hide future chapters, portraits & pins',
        keywords: 'spoiler lock reading mode safe protect hide future',
        icon: ws.spoilerLocked ? (
          <Unlock className="w-4 h-4 text-[var(--accent)]" />
        ) : (
          <Lock className="w-4 h-4 text-[var(--accent)]" />
        ),
        run: () => actions.onToggleSpoilerLock?.(),
      });
    }

    if (actions.onCycleFogOfWar) {
      list.push({
        id: 'cmd_fog',
        label: `Cycle Chapter Fog of War (currently: ${ws.fogOfWarMode})`,
        detail: 'Off → Dim undiscovered → Hide undiscovered on Maps & Mindmap',
        keywords: 'fog of war map discover hide dim',
        icon: <EyeOff className="w-4 h-4 text-[var(--ink-muted)]" />,
        run: () => actions.onCycleFogOfWar?.(),
      });
    }

    if (actions.onOpenCompareDiff) {
      list.push({
        id: 'cmd_diff',
        label: `Compare Two ${story.vocabulary.unitPlural} (Diff)`,
        detail: 'Before/after evolution card for any character or whole story',
        keywords: 'diff compare evolution before after recap',
        icon: <CalendarRange className="w-4 h-4 text-[var(--ink-muted)]" />,
        run: () => actions.onOpenCompareDiff?.(),
      });
    }

    if (actions.onNavigate) {
      const navItems: Array<{ route: string; label: string; kw: string; icon: React.ReactNode }> = [
        { route: 'overview', label: 'Go to Story Overview & Recap', kw: 'home overview recap previously on dashboard', icon: <BookOpen className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'library', label: 'Go to Library (Cards · Table · Board)', kw: 'library table board cards entries', icon: <Search className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'atlas', label: 'Go to Atlas Maps', kw: 'atlas maps territories pins', icon: <MapIcon className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'map', label: 'Go to Mindmap Graph', kw: 'mindmap graph web relations', icon: <GitBranch className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'chart', label: 'Go to Timeline & Swimlanes', kw: 'timeline chart swimlane arcs events', icon: <CalendarRange className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'capture', label: 'Go to Capture (Log Event)', kw: 'capture write log add entry new', icon: <Zap className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'console', label: 'Go to Mathematical Console & Batch Extract', kw: 'console math audit batch extract ai query', icon: <Terminal className="w-4 h-4 text-[var(--ink-muted)]" /> },
        { route: 'settings', label: 'Go to Studio Settings', kw: 'studio settings kinds relations schema', icon: <Settings className="w-4 h-4 text-[var(--ink-muted)]" /> },
      ];
      for (const n of navItems) {
        list.push({
          id: `cmd_nav_${n.route}`,
          label: n.label,
          detail: 'Navigate workspace',
          keywords: n.kw,
          icon: n.icon,
          run: () => actions.onNavigate?.(n.route),
        });
      }
    }

    if (actions.onCycleTheme) {
      list.push({
        id: 'cmd_theme',
        label: 'Switch Appearance Theme (Light / Dark / AMOLED)',
        detail: `Current: ${actions.theme ?? 'light'}`,
        keywords: 'theme dark light amoled mode appearance',
        icon: actions.theme === 'light' ? <Moon className="w-4 h-4 text-[var(--ink-muted)]" /> : <Sun className="w-4 h-4 text-[var(--ink-muted)]" />,
        run: () => actions.onCycleTheme?.(),
      });
    }

    if (actions.onOpenStorySwitcher) {
      list.push({
        id: 'cmd_stories',
        label: 'Switch Story / Create New Story',
        detail: `Active: ${story.name}`,
        keywords: 'switch story book novel new story',
        icon: <Command className="w-4 h-4 text-[var(--ink-muted)]" />,
        run: () => actions.onOpenStorySwitcher?.(),
      });
    }

    const qNorm = normalizeName(raw);
    if (!qNorm) return list.slice(0, 4);
    if (query.trim().startsWith('>')) {
      return list.filter(
        (c) =>
          normalizeName(c.label).includes(qNorm) ||
          normalizeName(c.keywords).includes(qNorm),
      );
    }
    return list
      .filter(
        (c) =>
          c.id === 'cmd_jump_ch' ||
          normalizeName(c.label).includes(qNorm) ||
          normalizeName(c.keywords).includes(qNorm),
      )
      .slice(0, 5);
  }, [actions, query, story.name, story.readingChapter, story.viewChapter, story.vocabulary.unitPlural, story.vocabulary.unitShort, story.vocabulary.unitSingular, ws]);

  const results = useMemo(() => {
    if (query.trim().startsWith('>')) return [];
    const q = normalizeName(query);
    if (!q) return snapshots.slice(0, 8).map((snap) => ({ snap, score: 50, matchedAlias: null as string | null }));
    return snapshots
      .map((snap) => {
        const normName = normalizeName(snap.entry.name);
        let score = 0;
        let matchedAlias: string | null = null;
        if (normName === q) score = 100;
        else if (normName.startsWith(q)) score = 85;
        else if (normName.includes(q)) score = 70;
        else if (isFuzzyNameMatch(q, normName)) score = 55;

        for (const al of snap.aliases) {
          const na = normalizeName(al.name);
          if (na === q) {
            score = Math.max(score, 95);
            matchedAlias = al.ctx ? `${al.name} (${al.ctx})` : al.name;
          } else if (na.includes(q)) {
            score = Math.max(score, 75);
            matchedAlias = al.ctx ? `${al.name} (${al.ctx})` : al.name;
          }
        }
        if (score === 0 && normalizeName(snap.description).includes(q)) {
          score = 40;
        }
        return { snap, score, matchedAlias };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 16);
  }, [query, snapshots]);

  const matchingNotes = useMemo(() => {
    if (query.trim().startsWith('>')) return [];
    const q = normalizeName(query);
    if (!q) return [];
    return notes
      .filter(
        (n) =>
          n.storyId === story.id &&
          n.deletedAt === null &&
          n.chapter <= story.viewChapter &&
          normalizeName(n.text).includes(q),
      )
      .slice(0, 4);
  }, [query, notes, story.id, story.viewChapter]);

  const totalSelectable = commands.length + results.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (totalSelectable > 0) setActiveIndex((i) => (i + 1) % totalSelectable);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalSelectable > 0) setActiveIndex((i) => (i - 1 + totalSelectable) % totalSelectable);
    } else if (e.key === 'Enter' && totalSelectable > 0) {
      e.preventDefault();
      if (activeIndex < commands.length) {
        onClose();
        commands[activeIndex].run();
      } else {
        const hit = results[activeIndex - commands.length];
        if (hit) {
          onClose();
          onPeekEntry(hit.snap.entry.id);
        }
      }
    }
  };

  const searchNode = (
    <div
      className="chronicle-backdrop-enter fixed inset-0 z-[88] bg-black/45 backdrop-blur-[2px] flex items-start justify-center pt-14 sm:pt-20 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Command palette and search"
        className="chronicle-modal-enter w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-elevated)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border)]">
          <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search entries, type "ch 24", or ">" for commands (${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)})…`}
            aria-label="Search or run command"
            className="flex-1 text-sm bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto divide-y divide-[var(--border)]/70">
          {commands.length > 0 && (
            <div className="py-1.5">
              <div className="px-4 py-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                Quick Actions
              </div>
              {commands.map((cmd, idx) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    cmd.run();
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-4 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    activeIndex === idx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="shrink-0">{cmd.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--ink)] truncate">{cmd.label}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">{cmd.detail}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {results.length === 0 && matchingNotes.length === 0 && commands.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
              No matches visible as of {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
            </div>
          ) : (
            <>
              {results.length > 0 && (
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                    Entries ({results.length})
                  </div>
                  {results.map((item, idx) => {
                    const globalIdx = commands.length + idx;
                    const { snap, matchedAlias } = item;
                    return (
                      <div
                        key={snap.entry.id}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        className={`px-4 py-2 flex items-center justify-between gap-3 transition-colors ${
                          activeIndex === globalIdx
                            ? 'bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onPeekEntry(snap.entry.id);
                          }}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <EntryAvatar
                            name={snap.entry.name}
                            kind={snap.kind}
                            mediaItem={snap.pictureId ? mediaById.get(snap.pictureId) : null}
                            inactive={snap.statusInactive}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--ink)] truncate">
                              <span className="font-mono-code mr-1" style={{ color: snap.kind.color }}>
                                {snap.kind.sigil}
                              </span>
                              {snap.entry.name}
                              {matchedAlias && (
                                <span className="text-xs text-[var(--accent)] ml-2">
                                  aka {matchedAlias}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--ink-muted)] truncate">
                              {snap.kind.name}
                              {snap.status ? ` · ${snap.status}` : ''}
                              {snap.summary ? ` · ${snap.summary}` : ''}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenEntry(snap.entry.id);
                          }}
                          aria-label={`Open ${snap.entry.name} sheet`}
                          title="Open full sheet"
                          className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {matchingNotes.length > 0 && (
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                    Notes
                  </div>
                  {matchingNotes.map((n) => (
                    <div key={n.id} className="px-4 py-2 text-xs text-[var(--ink-muted)] space-y-0.5">
                      <div className="font-mono-code tabular-nums">
                        {formatUnitLabel(story.vocabulary.unitShort, n.chapter)}
                      </div>
                      <p className="text-sm text-[var(--ink)]">{n.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--canvas)]/60 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
          <span>↑↓ navigate · Enter select · Esc close</span>
          <span className="font-mono-code tabular-nums">
            {ws.spoilerLocked ? 'Spoiler Lock On' : formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
          </span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(searchNode, document.body) : searchNode;
}

interface PeekCardModalProps {
  entryId: string | null;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  onClose: () => void;
  onOpenSheet: (entryId: string) => void;
  onShowOnMap: (entryId: string) => void;
  onOpenCaptureForEntry: (entryId: string) => void;
  onPeekEntry?: (entryId: string) => void;
  onTogglePin?: (entryId: string) => void;
  onCompareEntry?: (entryId: string) => void;
}

/**
 * Docked Split Peek Drawer on Desktop (keeps Map/Mindmap/Library live on the left!)
 * and crisp Slide-Over Sheet on Mobile.
 */
export function PeekCardModal({
  entryId,
  story,
  kinds,
  relationTypes,
  entries,
  media,
  index,
  onClose,
  onOpenSheet,
  onShowOnMap,
  onOpenCaptureForEntry,
  onPeekEntry,
  onTogglePin,
  onCompareEntry,
}: PeekCardModalProps) {
  const entriesById = useMemo(() => {
    const raw = new Map(entries.map((e) => [e.id, e]));
    const resolved = new Map<string, Entry>();
    for (const e of entries) {
      const nameAt = getEntryNameAt(index, raw, e.id, story.viewChapter);
      resolved.set(e.id, nameAt && nameAt !== e.name ? { ...e, name: nameAt } : e);
    }
    return resolved;
  }, [entries, index, story.viewChapter]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);
  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [portraitUrl, setPortraitUrl] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const snap = useMemo(() => {
    if (!entryId) return null;
    return getEntrySnapshot(index, entriesById, kindsById, entryId, story.viewChapter);
  }, [entryId, index, entriesById, kindsById, story.viewChapter]);

  const activeLinks = useMemo(
    () => (entryId ? getActiveLinks(index, story.viewChapter) : []),
    [entryId, index, story.viewChapter],
  );

  // Resolve Cover & Portrait URLs for display & spoiler-safe export
  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    const item = snap?.entry.coverMediaId ? mediaById.get(snap.entry.coverMediaId) : null;
    if (!item) {
      setCoverUrl(null);
      return;
    }
    if (item.dataUrl) {
      setCoverUrl(item.dataUrl);
      return;
    }
    if (item.blobKey) {
      loadMediaBlob(item.blobKey).then((stored) => {
        if (!alive || !stored) return;
        objUrl = URL.createObjectURL(stored.blob);
        setCoverUrl(objUrl);
      });
    }
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [snap?.entry.coverMediaId, mediaById]);

  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    const item = snap?.pictureId ? mediaById.get(snap.pictureId) : null;
    if (!item) {
      setPortraitUrl(null);
      return;
    }
    if (item.dataUrl) {
      setPortraitUrl(item.dataUrl);
      return;
    }
    if (item.blobKey) {
      loadMediaBlob(item.blobKey).then((stored) => {
        if (!alive || !stored) return;
        objUrl = URL.createObjectURL(stored.blob);
        setPortraitUrl(objUrl);
      });
    }
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [snap?.pictureId, mediaById]);

  useEffect(() => {
    setExportOpen(false);
  }, [entryId]);

  if (!entryId || !snap) return null;

  const entryLinks = activeLinks.filter(
    (l) => l.fromId === snap.entry.id || l.toId === snap.entry.id,
  );

  const populatedFields = snap.kind.fields
    .filter((f) => !f.archived && (f.type === 'list' ? (snap.listFields[f.id]?.length ?? 0) > 0 : Boolean(snap.fields[f.id]?.value)))
    .slice(0, 8);

  const recentEvents = index.events
    .filter((ev) => ev.chapter <= story.viewChapter && ev.entryId === snap.entry.id)
    .slice(-4)
    .reverse();

  const handleExportHtml = () => {
    setExportOpen(false);
    void exportEntrySpoilerSafeHtml({
      story,
      snapshot: snap,
      chapter: story.viewChapter,
      activeLinks: entryLinks,
      entriesById,
      relationTypesById: relsById,
      portraitUrl,
      coverUrl,
    });
  };

  const handleExportPng = () => {
    setExportOpen(false);
    void exportEntrySpoilerSafePng({
      story,
      snapshot: snap,
      chapter: story.viewChapter,
      activeLinks: entryLinks,
      entriesById,
      relationTypesById: relsById,
      portraitUrl,
      coverUrl,
    });
  };

  const peekNode = (
    <>
      {/* Mobile backdrop only — on desktop lg+, left workspace stays live and interactive! */}
      <div
        className="chronicle-backdrop-enter fixed inset-0 z-[94] bg-black/35 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label={`Peek ${snap.entry.name}`}
        className="chronicle-peek-drawer chronicle-drawer-enter fixed inset-x-0 bottom-0 max-h-[88dvh] lg:inset-x-auto lg:top-14 lg:bottom-0 lg:right-0 lg:max-h-none lg:w-[410px] z-[95] rounded-t-2xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden"
      >
        {/* Optional Hero Cover Strip */}
        {coverUrl && (
          <div className="relative h-24 w-full shrink-0 overflow-hidden bg-[var(--surface-subtle)]">
            <img
              src={coverUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
          </div>
        )}

        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-start justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <EntryAvatar
              name={snap.entry.name}
              kind={snap.kind}
              mediaItem={snap.pictureId ? mediaById.get(snap.pictureId) : null}
              inactive={snap.statusInactive}
              size="md"
            />
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-[var(--ink)] truncate">
                {snap.entry.name}
              </h3>
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)] flex-wrap">
                <span className="inline-flex items-center gap-1 font-medium" style={{ color: snap.kind.color }}>
                  <KindIcon name={snap.kind.icon} className="w-3 h-3" />
                  {snap.kind.name}
                </span>
                {snap.status && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--ink)]">{snap.status}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono-code tabular-nums">
                  {formatUnitLabel(story.vocabulary.unitShort, snap.lastSeen)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onTogglePin && (
              <button
                type="button"
                onClick={() => onTogglePin(snap.entry.id)}
                title={snap.entry.pinned ? 'Unpin from Overview' : 'Pin to Overview'}
                aria-label={snap.entry.pinned ? 'Unpin entry' : 'Pin entry'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  snap.entry.pinned
                    ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Pin className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSheet(snap.entry.id);
              }}
              title="Expand to full Editorial Sheet"
              aria-label="Expand to full sheet"
              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close peek drawer"
              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Dossier Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 text-sm">
          {snap.aliases.length > 0 && (
            <div className="text-xs text-[var(--ink-muted)]">
              Also known as{' '}
              <span className="text-[var(--ink)]">
                {snap.aliases.map((a) => (a.ctx ? `${a.name} (${a.ctx})` : a.name)).join(' · ')}
              </span>
            </div>
          )}

          {snap.description && (
            <p className="text-sm text-[var(--ink)]/92 leading-relaxed whitespace-pre-wrap">
              {snap.description}
            </p>
          )}

          {populatedFields.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] grid grid-cols-2 gap-x-4 gap-y-2.5">
              {populatedFields.map((f) => {
                const val =
                  f.type === 'list'
                    ? (snap.listFields[f.id] ?? []).join(', ')
                    : snap.fields[f.id]?.value ?? '';
                const targetId = f.type === 'entry' ? snap.fields[f.id]?.targetId : undefined;
                const refTarget = targetId ? entriesById.get(targetId) : null;
                return (
                  <div key={f.id} className="min-w-0">
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">{f.label}</div>
                    {refTarget && onPeekEntry ? (
                      <button
                        type="button"
                        onClick={() => onPeekEntry(refTarget.id)}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline truncate block cursor-pointer"
                      >
                        {refTarget.name}
                      </button>
                    ) : (
                      <div className="text-xs font-medium text-[var(--ink)] break-words">{val}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {entryLinks.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <div className="text-xs font-semibold text-[var(--ink-muted)]">
                Active Connections ({entryLinks.length})
              </div>
              <div className="space-y-1.5">
                {entryLinks.slice(0, 12).map((l) => {
                  const rel = relsById.get(l.relationTypeId);
                  if (!rel) return null;
                  const out = l.fromId === snap.entry.id;
                  const other = entriesById.get(out ? l.toId : l.fromId);
                  if (!other) return null;
                  const verb = out || !rel.directed ? rel.name : rel.reverseName || rel.name;
                  return (
                    <div key={l.interval.id} className="text-xs flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate">
                        <span style={{ color: rel.color }} className="font-medium mr-1">
                          {verb}
                        </span>
                        {onPeekEntry ? (
                          <button
                            type="button"
                            onClick={() => onPeekEntry(other.id)}
                            className="font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {other.name}
                          </button>
                        ) : (
                          <span className="font-medium text-[var(--ink)]">{other.name}</span>
                        )}
                        {l.role && <span className="text-[var(--ink-muted)]"> · {l.role}</span>}
                      </span>
                      <span className="font-mono-code tabular-nums text-[10.5px] text-[var(--ink-muted)] shrink-0">
                        {formatChapterSpan(
                          story.vocabulary.unitShort,
                          l.interval.start,
                          l.interval.end,
                          story.viewChapter,
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {recentEvents.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] space-y-1.5">
              <div className="text-xs font-semibold text-[var(--ink-muted)]">
                Recent Milestones
              </div>
              {recentEvents.map((ev) => (
                <div key={ev.opId} className="text-xs flex items-baseline justify-between gap-2">
                  <span className="text-[var(--ink)]">{ev.title}</span>
                  <span className="font-mono-code tabular-nums text-[10.5px] text-[var(--ink-muted)] shrink-0">
                    {formatUnitLabel(story.vocabulary.unitShort, ev.chapter)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 py-3 border-t border-[var(--border)] bg-[var(--canvas)]/70 flex flex-wrap items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSheet(snap.entry.id);
            }}
            className="flex-1 py-2 px-3 text-xs font-medium rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            Open Full Sheet
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCaptureForEntry(snap.entry.id);
            }}
            className="py-2 px-2.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Update
          </button>
          {onCompareEntry && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onCompareEntry(snap.entry.id);
              }}
              title="Compare evolution across two chapters"
              className="py-2 px-2.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              Diff
            </button>
          )}
          {story.features.map && snap.kind.linkable && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onShowOnMap(snap.entry.id);
              }}
              aria-label="Show on Mindmap"
              title="Show on Mindmap"
              className="py-2 px-2.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              title="Export spoiler-safe dossier"
              aria-label="Export spoiler-safe dossier"
              className="py-2 px-2.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            {exportOpen && (
              <div className="absolute bottom-full right-0 mb-1.5 w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-elevated)] p-1 z-20">
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="w-full px-3 py-2 text-left text-xs text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Share Card (.png)
                </button>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="w-full px-3 py-2 text-left text-xs text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  Wiki Dossier (.html)
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );

  return typeof document !== 'undefined' ? createPortal(peekNode, document.body) : peekNode;
}
