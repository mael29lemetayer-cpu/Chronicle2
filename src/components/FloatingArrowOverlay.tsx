import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Link2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CapturePreset,
  CompiledStoryIndex,
  Entry,
  ExecutionPlan,
  FloatingArrowShape,
  FloatingArrowSize,
  Kind,
  MediaItem,
  OpSource,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import type { OrganicActions } from '../utils/organicResolver';
import type { CompressedImageResult } from '../data/mediaStore';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import { getEntrySnapshot, getVisibleEntrySnapshots } from '../engine/storyIndex';
import { sanitizeOverlayHexColor } from '../engine/androidBridge';
import { CaptureSurface } from './CaptureSurface';
import { EntryAvatar } from './KindIcon';
import {
  MiniKindEditorModal,
  MiniRelationEditorModal,
  type MiniRelationSaveOptions,
} from './MiniStudioModals';
import { SearchableOptionSelect } from './SearchablePickers';

export const FLOATING_ARROW_SHAPES: Array<{
  id: FloatingArrowShape;
  label: string;
  desc: string;
}> = [
  { id: 'tab', label: 'Edge Tab', desc: 'Docked curved tab' },
  { id: 'pill', label: 'Pill', desc: 'Floating capsule' },
  { id: 'circle', label: 'Circle', desc: 'Compact orb' },
  { id: 'bookmark', label: 'Ribbon', desc: 'Sharp bookmark flag' },
  { id: 'chevron', label: 'Minimal', desc: 'Borderless arrow' },
];

export const FLOATING_ARROW_SIZES: Array<{
  id: FloatingArrowSize;
  label: string;
}> = [
  { id: 'xs', label: 'XS' },
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
];

export const FLOATING_ARROW_COLOR_SWATCHES = [
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#DC2626', label: 'Crimson' },
  { hex: '#059669', label: 'Emerald' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#0284C7', label: 'Azure' },
  { hex: '#7C3AED', label: 'Violet' },
  { hex: '#334155', label: 'Slate' },
  { hex: '#0F172A', label: 'Obsidian' },
];

function getContrastInkForHex(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 170 ? '#0F172A' : '#FFFFFF';
}

export function getFloatingArrowHandleStyle(params: {
  side: 'left' | 'right';
  shape?: FloatingArrowShape;
  size?: FloatingArrowSize;
  color?: string;
  opacity: number;
}): {
  className: string;
  style: React.CSSProperties;
  iconClassName: string;
  safeOpacity: number;
} {
  const shape: FloatingArrowShape = params.shape ?? 'tab';
  const size: FloatingArrowSize = params.size ?? 'md';
  const customHex = sanitizeOverlayHexColor(params.color);
  const rawOpacity = Number(params.opacity);
  const safeOpacity = Math.max(0, Math.min(1, Number.isFinite(rawOpacity) ? rawOpacity : 0.9));

  const dimByShapeSize: Record<FloatingArrowShape, Record<FloatingArrowSize, string>> = {
    tab: {
      xs: 'h-9 w-5',
      sm: 'h-10 w-6',
      md: 'h-12 w-7',
      lg: 'h-16 w-9',
    },
    pill: {
      xs: 'h-9 w-6',
      sm: 'h-11 w-7',
      md: 'h-13 w-8',
      lg: 'h-16 w-10',
    },
    circle: {
      xs: 'h-7 w-7',
      sm: 'h-9 w-9',
      md: 'h-11 w-11',
      lg: 'h-14 w-14',
    },
    bookmark: {
      xs: 'h-9 w-6',
      sm: 'h-10 w-7',
      md: 'h-12 w-8',
      lg: 'h-16 w-10',
    },
    chevron: {
      xs: 'h-8 w-6',
      sm: 'h-10 w-7',
      md: 'h-12 w-8',
      lg: 'h-14 w-10',
    },
  };

  const iconBySize: Record<FloatingArrowSize, string> = {
    xs: 'h-3 w-3',
    sm: 'h-3.5 w-3.5',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };

  const shapeClass = (() => {
    if (shape === 'circle') {
      return `rounded-full border shadow-md backdrop-blur-sm ${
        params.side === 'right' ? 'right-1.5' : 'left-1.5'
      }`;
    }
    if (shape === 'pill') {
      return `rounded-full border shadow-md backdrop-blur-sm ${
        params.side === 'right' ? 'right-1.5' : 'left-1.5'
      }`;
    }
    if (shape === 'bookmark') {
      return `border shadow-md backdrop-blur-sm ${
        params.side === 'right'
          ? 'right-0 rounded-l-sm border-r-0'
          : 'left-0 rounded-r-sm border-l-0'
      }`;
    }
    if (shape === 'chevron') {
      return `bg-transparent border-transparent shadow-none ${
        params.side === 'right' ? 'right-0.5' : 'left-0.5'
      }`;
    }
    return `border shadow-md backdrop-blur-sm ${
      params.side === 'right'
        ? 'right-0 rounded-l-xl border-r-0'
        : 'left-0 rounded-r-xl border-l-0'
    }`;
  })();

  const colorClass =
    shape === 'chevron'
      ? customHex
        ? ''
        : 'text-[var(--accent)]'
      : customHex
        ? 'border-white/25'
        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]';

  const stealthHoverClass = safeOpacity <= 0.04 ? 'hover:opacity-45' : '';

  const style: React.CSSProperties = {
    opacity: safeOpacity,
  };

  if (shape === 'bookmark') {
    style.clipPath =
      params.side === 'right'
        ? 'polygon(22% 0%, 100% 0%, 100% 100%, 22% 100%, 0% 50%)'
        : 'polygon(0% 0%, 78% 0%, 100% 50%, 78% 100%, 0% 100%)';
  }

  if (customHex) {
    if (shape === 'chevron') {
      style.color = customHex;
      style.filter = 'drop-shadow(0 1px 3px rgba(0,0,0,0.45))';
    } else {
      style.backgroundColor = customHex;
      style.color = getContrastInkForHex(customHex);
      style.borderColor = 'rgba(255,255,255,0.28)';
    }
  } else if (shape === 'chevron') {
    style.filter = 'drop-shadow(0 1px 3px rgba(0,0,0,0.35))';
  }

  return {
    className: `flex items-center justify-center transition-all ${dimByShapeSize[shape][size]} ${shapeClass} ${colorClass} ${stealthHoverClass}`,
    style,
    iconClassName: shape === 'chevron' ? `${iconBySize[size]} scale-125 stroke-[2.5]` : iconBySize[size],
    safeOpacity,
  };
}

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
  shape?: FloatingArrowShape;
  size?: FloatingArrowSize;
  color?: string;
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
  onOpenPortraitModal?: (entryId: string, chapter: UnitNumber) => void;
  onAttachBatchPortraits?: (
    items: Array<{
      kindId: string;
      name: string;
      file: File;
      caption: string;
      chapter: UnitNumber;
      cropped?: CompressedImageResult;
    }>,
  ) => void;
  capturePresets?: CapturePreset[];
  onSaveCapturePresets?: (presets: CapturePreset[]) => void;
  organicActions?: OrganicActions;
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
  shape = 'tab',
  size = 'md',
  color = '',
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
  onOpenPortraitModal,
  onAttachBatchPortraits,
  capturePresets,
  onSaveCapturePresets,
  organicActions,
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
  const [schemaMenu, setSchemaMenu] = useState<'kinds' | 'relations' | null>(null);
  const [schemaMenuQuery, setSchemaMenuQuery] = useState('');
  const [overlayMiniKind, setOverlayMiniKind] = useState<{ kind: Kind | null } | null>(null);
  const [overlayMiniRel, setOverlayMiniRel] = useState<{ relation: RelationType | null } | null>(
    null,
  );

  // Dismiss expanded overlay drawer with Escape unless a modal dialog sits above it
  useEffect(() => {
    if (!expanded || standaloneWindow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (schemaMenu) {
        setSchemaMenu(null);
        setSchemaMenuQuery('');
        return;
      }
      if (peekEntryId) {
        setPeekEntryId(null);
        return;
      }
      if (showSearch) {
        setShowSearch(false);
        return;
      }
      if (showOverflow) {
        setShowOverflow(false);
        return;
      }
      setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, standaloneWindow, schemaMenu, peekEntryId, showSearch, showOverflow]);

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
    const visuals = getFloatingArrowHandleStyle({
      side: activeSide,
      shape,
      size,
      color,
      opacity,
    });
    return (
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          ...visuals.style,
          top: `${activeY}%`,
        }}
        title={
          visuals.safeOpacity <= 0.04
            ? 'Quick Capture (stealth 0% visibility — tap or drag edge)'
            : 'Quick Capture (drag vertically or across to dock on either edge)'
        }
        aria-label="Open Quick Capture overlay"
        className={`fixed z-40 -translate-y-1/2 hover:shadow-lg touch-none select-none cursor-grab active:cursor-grabbing ${visuals.className}`}
      >
        {activeSide === 'right' ? (
          <ChevronLeft className={visuals.iconClassName} />
        ) : (
          <ChevronRight className={visuals.iconClassName} />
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
            <div className="absolute right-0 top-full z-20 mt-1 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl text-xs">
              {organicActions && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOverflow(false);
                      setSchemaMenu(null);
                      setOverlayMiniKind({ kind: null });
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
                    New Kind (Mini-Studio)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOverflow(false);
                      setSchemaMenu(null);
                      setOverlayMiniRel({ relation: null });
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    New Relation (Mini-Studio)
                  </button>
                  <div className="my-1 border-t border-[var(--border)]" />
                </>
              )}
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

      {/* Two Tabs ONLY: Capture and Note + 1-tap Kinds / Relations create-or-edit menus */}
      <div className="relative flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setTab('capture');
              setSchemaMenu(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
            onClick={() => {
              setTab('note');
              setSchemaMenu(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === 'note'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Note
          </button>
        </div>

        {organicActions && (
          <div className="flex items-center gap-1 py-1.5">
            <button
              type="button"
              onClick={() => {
                setSchemaMenu((prev) => (prev === 'kinds' ? null : 'kinds'));
                setSchemaMenuQuery('');
              }}
              aria-expanded={schemaMenu === 'kinds'}
              aria-label="Create or edit Kinds"
              title="Create a new Kind or update an existing Kind"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                schemaMenu === 'kinds'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
              }`}
            >
              <span>Kinds</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSchemaMenu((prev) => (prev === 'relations' ? null : 'relations'));
                setSchemaMenuQuery('');
              }}
              aria-expanded={schemaMenu === 'relations'}
              aria-label="Create or edit Relations"
              title="Create a new Relation or update an existing Relation"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                schemaMenu === 'relations'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
              }`}
            >
              <span>Relations</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>
          </div>
        )}

        {/* Anchored Quick Create / Edit Popover for Kinds & Relations */}
        {schemaMenu && organicActions && (() => {
          const q = schemaMenuQuery.trim().toLowerCase();
          const activeRels = relationTypes.filter((r) => !r.archived);
          const filteredKinds = q
            ? kinds.filter(
                (k) =>
                  k.name.toLowerCase().includes(q) ||
                  k.sigil.toLowerCase().includes(q),
              )
            : kinds;
          const filteredRels = q
            ? activeRels.filter(
                (r) =>
                  r.name.toLowerCase().includes(q) ||
                  r.reverseName.toLowerCase().includes(q) ||
                  r.phrases.some((p) => p.toLowerCase().includes(q)),
              )
            : activeRels;
          const showFilter =
            schemaMenu === 'kinds' ? kinds.length > 5 : activeRels.length > 5;

          return (
            <div className="absolute right-2.5 top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl text-xs font-normal">
              <button
                type="button"
                onClick={() => {
                  const target = schemaMenu;
                  setSchemaMenu(null);
                  setSchemaMenuQuery('');
                  if (target === 'kinds') {
                    setOverlayMiniKind({ kind: null });
                  } else {
                    setOverlayMiniRel({ relation: null });
                  }
                }}
                aria-label={schemaMenu === 'kinds' ? 'Create new Kind' : 'Create new Relation'}
                className="flex w-full items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-2 text-left text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {schemaMenu === 'kinds' ? 'New Kind' : 'New Relation'}
              </button>

              {showFilter && (
                <div className="mt-1.5">
                  <input
                    type="text"
                    value={schemaMenuQuery}
                    onChange={(e) => setSchemaMenuQuery(e.target.value)}
                    placeholder={
                      schemaMenu === 'kinds' ? 'Filter kinds to edit…' : 'Filter relations to edit…'
                    }
                    autoFocus
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}

              <div className="mt-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {schemaMenu === 'kinds' ? 'Update existing kind' : 'Update existing relation'}
              </div>

              <div className="mt-1 flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                {schemaMenu === 'kinds' ? (
                  filteredKinds.length === 0 ? (
                    <div className="px-2 py-2 text-[11px] text-[var(--muted)]">No matching kinds.</div>
                  ) : (
                    filteredKinds.map((k) => {
                      const activeFieldCount = k.fields.filter((f) => !f.archived).length;
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => {
                            setSchemaMenu(null);
                            setSchemaMenuQuery('');
                            setOverlayMiniKind({ kind: k });
                          }}
                          className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 text-center font-mono text-xs font-bold shrink-0"
                              style={{ color: k.color }}
                            >
                              {k.sigil}
                            </span>
                            <span className="truncate font-medium text-[var(--text)]">{k.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--muted)]">
                            <span>{activeFieldCount}f</span>
                            <Pencil className="h-3 w-3 opacity-60 group-hover:opacity-100 group-hover:text-[var(--accent)]" />
                          </div>
                        </button>
                      );
                    })
                  )
                ) : filteredRels.length === 0 ? (
                  <div className="px-2 py-2 text-[11px] text-[var(--muted)]">
                    No matching relations.
                  </div>
                ) : (
                  filteredRels.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSchemaMenu(null);
                        setSchemaMenuQuery('');
                        setOverlayMiniRel({ relation: r });
                      }}
                      className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="truncate font-medium text-[var(--text)]">{r.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--muted)]">
                        <span>{r.directed ? '→' : '↔'}</span>
                        <Pencil className="h-3 w-3 opacity-60 group-hover:opacity-100 group-hover:text-[var(--accent)]" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })()}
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
            onOpenEntry={onOpenEntryInApp}
            onOpenPortraitModal={onOpenPortraitModal}
            onAttachBatchPortraits={onAttachBatchPortraits}
            capturePresets={capturePresets}
            onSaveCapturePresets={onSaveCapturePresets}
            organicActions={organicActions}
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

      {overlayMiniKind && organicActions && (
        <MiniKindEditorModal
          key={overlayMiniKind.kind?.id ?? 'new-kind'}
          open={true}
          onClose={() => setOverlayMiniKind(null)}
          storyId={activeStory.id}
          existingKinds={kinds}
          userKindPresets={organicActions.userKindPresets}
          initialKind={overlayMiniKind.kind}
          organicActions={organicActions}
          onSave={(savedKind) => {
            organicActions.saveKindInline(savedKind);
            setOverlayMiniKind(null);
          }}
        />
      )}

      {overlayMiniRel && organicActions && (
        <MiniRelationEditorModal
          key={overlayMiniRel.relation?.id ?? 'new-rel'}
          open={true}
          onClose={() => setOverlayMiniRel(null)}
          story={activeStory}
          kinds={kinds}
          existingRelations={relationTypes}
          userRelationPresets={organicActions.userRelationPresets}
          initialRelation={overlayMiniRel.relation}
          submitLabel={overlayMiniRel.relation ? 'Save Relation' : 'Create Relation'}
          organicActions={organicActions}
          onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
            organicActions.saveRelationAndMaybeLink({
              relation: rel,
              isNew: opts.isNew,
              bindRole: opts.bindRole,
              addToAtlasLocations: opts.addToAtlasLocations,
              saveAsPreset: opts.saveAsPreset,
              presetIntent: opts.presetIntent,
            });
            setOverlayMiniRel(null);
          }}
        />
      )}
    </div>
  );
}
