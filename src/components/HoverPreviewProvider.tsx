import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  RelationType,
  Story,
} from '../types/chronicle';
import { getActiveLinks, getEntryNameAt, getEntrySnapshot } from '../engine/storyIndex';
import { formatUnitLabel } from '../engine/normalize';
import { EntryAvatar } from './KindIcon';
import { getFloatingPortalContainer } from '../utils/floatingMenuPosition';

interface HoverPreviewContextValue {
  enabled: boolean;
  showPreview: (entryId: string, anchorRect: DOMRect) => void;
  hidePreview: () => void;
}

const HoverPreviewContext = createContext<HoverPreviewContextValue>({
  enabled: false,
  showPreview: () => {},
  hidePreview: () => {},
});

export function useHoverPreview() {
  return useContext(HoverPreviewContext);
}

interface HoverPreviewProviderProps {
  enabled: boolean;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  children: React.ReactNode;
}

export function HoverPreviewProvider({
  enabled,
  story,
  kinds,
  relationTypes,
  entries,
  media,
  index,
  children,
}: HoverPreviewProviderProps) {
  const [active, setActive] = useState<{ entryId: string; rect: DOMRect } | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const supportsHoverPointer = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, []);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      setActive(null);
    }
  }, [enabled, clearTimers]);

  // Dismiss lingering tooltip immediately on any click/tap or scroll
  useEffect(() => {
    if (!active) return;
    const dismissNow = () => {
      clearTimers();
      setActive(null);
    };
    window.addEventListener('pointerdown', dismissNow, { passive: true });
    window.addEventListener('scroll', dismissNow, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', dismissNow);
      window.removeEventListener('scroll', dismissNow, true);
    };
  }, [active, clearTimers]);

  const showPreview = useCallback(
    (entryId: string, anchorRect: DOMRect) => {
      if (!enabled || !supportsHoverPointer()) return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (active?.entryId === entryId) return;
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      openTimerRef.current = window.setTimeout(() => {
        setActive({ entryId, rect: anchorRect });
      }, 240);
    },
    [enabled, supportsHoverPointer, active?.entryId],
  );

  const hidePreview = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setActive(null);
    }, 120);
  }, []);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  const previewData = useMemo(() => {
    if (!active) return null;
    const snap = getEntrySnapshot(index, entriesById, kindsById, active.entryId, story.viewChapter, {
      showFuture: false,
    });
    if (!snap) return null;
    const links = getActiveLinks(index, story.viewChapter).filter(
      (l) => l.fromId === snap.entry.id || l.toId === snap.entry.id,
    );
    const locRelId = story.roleMap.location;
    const locLink = locRelId
      ? links.find((l) => l.relationTypeId === locRelId && l.fromId === snap.entry.id)
      : undefined;
    const locName = locLink
      ? getEntryNameAt(index, entriesById, locLink.toId, story.viewChapter) || undefined
      : undefined;

    const topFields = snap.kind.fields
      .filter((f) => !f.archived && f.type !== 'list' && snap.fields[f.id]?.value)
      .slice(0, 3)
      .map((f) => ({ label: f.label, value: snap.fields[f.id].value }));

    return {
      snap,
      linkCount: links.length,
      locName,
      topFields,
      portrait: snap.pictureId ? mediaById.get(snap.pictureId) ?? null : null,
    };
  }, [active, index, entriesById, kindsById, mediaById, story.viewChapter, story.roleMap.location, relationTypes]);

  const cardPos = useMemo(() => {
    if (!active || typeof window === 'undefined') return null;
    const cardW = 304;
    const cardH = 190;
    let left = active.rect.left + active.rect.width / 2 - cardW / 2;
    left = Math.max(12, Math.min(window.innerWidth - cardW - 12, left));
    const spaceBelow = window.innerHeight - active.rect.bottom;
    const top =
      spaceBelow >= cardH + 16
        ? active.rect.bottom + 8
        : Math.max(12, active.rect.top - cardH - 8);
    return { left, top, width: cardW };
  }, [active]);

  const ctxValue = useMemo(
    () => ({ enabled, showPreview, hidePreview }),
    [enabled, showPreview, hidePreview],
  );

  const tooltipNode =
    enabled && previewData && cardPos ? (
      <div
        role="tooltip"
        style={{ left: cardPos.left, top: cardPos.top, width: cardPos.width }}
        className="fixed z-[110] pointer-events-none rounded-xl border border-[var(--border)] bg-[var(--surface)]/98 backdrop-blur-md shadow-[var(--shadow-elevated)] p-3.5 space-y-2 transition-opacity duration-150"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <EntryAvatar
            name={previewData.snap.entry.name}
            kind={previewData.snap.kind}
            mediaItem={previewData.portrait}
            inactive={previewData.snap.statusInactive}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-semibold text-[var(--ink)] truncate">
              {previewData.snap.entry.name}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] truncate">
              <span className="font-medium" style={{ color: previewData.snap.kind.color }}>
                {previewData.snap.kind.name}
              </span>
              {previewData.snap.status ? ` · ${previewData.snap.status}` : ''}
              {` · ${formatUnitLabel(story.vocabulary.unitShort, previewData.snap.lastSeen)}`}
            </div>
          </div>
        </div>

        {previewData.snap.summary && (
          <p className="text-xs text-[var(--ink)]/90 line-clamp-2 leading-relaxed">
            {previewData.snap.summary}
          </p>
        )}

        {(previewData.topFields.length > 0 || previewData.locName) && (
          <div className="pt-1.5 border-t border-[var(--border)] flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
            {previewData.locName && (
              <div>
                <span className="text-[var(--ink-muted)]">At: </span>
                <span className="font-medium text-[var(--ink)]">{previewData.locName}</span>
              </div>
            )}
            {previewData.topFields.map((f) => (
              <div key={f.label}>
                <span className="text-[var(--ink-muted)]">{f.label}: </span>
                <span className="font-medium text-[var(--ink)]">{f.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="text-[10.5px] font-mono-code tabular-nums text-[var(--ink-muted)] flex items-center justify-between pt-0.5">
          <span>
            {previewData.linkCount} connection{previewData.linkCount === 1 ? '' : 's'}
          </span>
          <span>As of {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}</span>
        </div>
      </div>
    ) : null;

  const portalTarget = getFloatingPortalContainer();

  return (
    <HoverPreviewContext.Provider value={ctxValue}>
      {children}
      {tooltipNode && (portalTarget ? createPortal(tooltipNode, portalTarget) : tooltipNode)}
    </HoverPreviewContext.Provider>
  );
}
