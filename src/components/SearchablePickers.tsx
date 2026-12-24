import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronDown, Search, X } from 'lucide-react';
import type { EntrySnapshot } from '../types/chronicle';
import {
  filterSearchableOptions,
  findSimilarEntries,
  type SearchableSelectOption,
} from '../utils/entryMatchHelpers';
import {
  computeFloatingMenuRect,
  getFloatingPortalContainer,
  type FloatingMenuPositionResult,
} from '../utils/floatingMenuPosition';

export type { SearchableSelectOption };

interface SearchableOptionSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  ariaLabel: string;
  allowClear?: boolean;
  className?: string;
  emptyText?: string;
}

/**
 * Compact searchable dropdown replacement for long native <select> lists.
 * Portaled to document.body (or active fullscreen element) so ancestor transforms,
 * backdrop-blur toolbars, and overflow-hidden modals can never offset or clip it.
 * Supports keyboard navigation (ArrowUp/Down, Enter, Escape), optional grouping,
 * search across labels/aliases/sublabels, and one-tap clearing.
 */
export function SearchableOptionSelect({
  options,
  value,
  onChange,
  placeholder = '— Select —',
  searchPlaceholder = 'Search...',
  ariaLabel,
  allowClear = true,
  className = '',
  emptyText = 'No matches found.',
}: SearchableOptionSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [menuPos, setMenuPos] = useState<FloatingMenuPositionResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(
    () => filterSearchableOptions(options, query),
    [options, query],
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus({ preventScroll: true }));
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }

    const updatePosition = () => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const next = computeFloatingMenuRect({
        triggerRect: rect,
        viewportWidth: vv ? vv.width : window.innerWidth,
        viewportHeight: vv ? vv.height : window.innerHeight,
        viewportOffsetLeft: vv ? vv.offsetLeft : 0,
        viewportOffsetTop: vv ? vv.offsetTop : 0,
        minWidth: 230,
        maxWidth: 340,
        preferredHeight: 260,
        chromeHeight: 54,
        maxListCap: 224,
      });
      setMenuPos(next);
    };

    updatePosition();

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };

    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };

    const vv = window.visualViewport;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    vv?.addEventListener('resize', updatePosition);
    vv?.addEventListener('scroll', updatePosition);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      vv?.removeEventListener('resize', updatePosition);
      vv?.removeEventListener('scroll', updatePosition);
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDownCapture, true);
    };
  }, [open]);

  const pick = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
  };

  const onSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      pick(filtered[activeIdx].value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  // Group filtered options while preserving order
  const grouped = useMemo(() => {
    const sections: Array<{ group: string | null; items: Array<{ opt: SearchableSelectOption; flatIdx: number }> }> = [];
    const byGroup = new Map<string | null, Array<{ opt: SearchableSelectOption; flatIdx: number }>>();
    filtered.forEach((opt, flatIdx) => {
      const g = opt.group ?? null;
      if (!byGroup.has(g)) {
        const list: Array<{ opt: SearchableSelectOption; flatIdx: number }> = [];
        byGroup.set(g, list);
        sections.push({ group: g, items: list });
      }
      byGroup.get(g)!.push({ opt, flatIdx });
    });
    return sections;
  }, [filtered]);

  const portalTarget = getFloatingPortalContainer();
  const menuNode =
    open && menuPos && menuPos.visible ? (
      <div
        ref={menuRef}
        style={{
          position: 'fixed',
          left: `${menuPos.left}px`,
          top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
          bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
          width: `${menuPos.width}px`,
          zIndex: 120,
        }}
        className="chronicle-popover-enter rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-2xl"
      >
        <div className="relative mb-1.5">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder={searchPlaceholder}
            aria-label={`Search ${ariaLabel}`}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-7 pr-6 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div
          ref={listRef}
          role="listbox"
          style={{ maxHeight: `${menuPos.maxListHeight}px` }}
          className="overflow-y-auto overscroll-contain"
        >
          {allowClear && value && !query && (
            <button
              type="button"
              onClick={() => pick('')}
              className="mb-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-3 w-3" />
              Clear selection
            </button>
          )}
          {grouped.map((section, sIdx) => (
            <div key={section.group ?? `sec_${sIdx}`} className={sIdx > 0 ? 'mt-1 pt-1 border-t border-[var(--border)]/70' : ''}>
              {section.group && (
                <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  {section.group}
                </div>
              )}
              {section.items.map(({ opt, flatIdx }) => {
                const isActive = flatIdx === activeIdx;
                const isSelected = opt.value === value;
                return (
                  <button
                    key={`${opt.group ?? ''}_${opt.value}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-active={isActive}
                    onMouseEnter={() => setActiveIdx(flatIdx)}
                    onClick={() => pick(opt.value)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : isActive
                          ? 'bg-[var(--surface-2)] text-[var(--text)]'
                          : 'text-[var(--text)]'
                    }`}
                  >
                    {opt.sigil ? (
                      <span className="shrink-0 font-bold" style={{ color: opt.color }}>
                        {opt.sigil}
                      </span>
                    ) : opt.color ? (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="shrink-0 text-[10px] text-[var(--muted)]">
                        {opt.sublabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="px-2 py-2.5 text-center text-[11px] text-[var(--muted)]">
              {emptyText}
            </div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <div className="relative flex items-center">
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          onClick={() => setOpen((v) => !v)}
          className={`flex w-full items-center justify-between gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-left text-xs outline-none transition-colors cursor-pointer hover:border-[var(--accent)]/60 focus:border-[var(--accent)] ${
            selected ? 'text-[var(--text)] font-medium' : 'text-[var(--muted)]'
          } ${selected && allowClear ? 'pr-7' : ''}`}
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
            {selected?.sigil ? (
              <span className="shrink-0 font-bold" style={{ color: selected.color }}>
                {selected.sigil}
              </span>
            ) : selected?.color ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: selected.color }}
              />
            ) : null}
            <span className="truncate">{selected ? selected.label : placeholder}</span>
          </span>
          {(!selected || !allowClear) && (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
          )}
        </button>

        {selected && allowClear && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              pick('');
            }}
            aria-label={`Clear ${ariaLabel}`}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {menuNode && (portalTarget ? createPortal(menuNode, portalTarget) : menuNode)}
    </div>
  );
}

interface DuplicateNameHintProps {
  query: string;
  visibleSnapshots: EntrySnapshot[];
  preferredKindId?: string;
  excludeEntryId?: string;
  limit?: number;
  actionHint?: string;
  onSelectExisting?: (snapshot: EntrySnapshot) => void;
}

/**
 * Compact live list of matching existing entries rendered beneath a name input
 * while the user types, reducing the risk of creating duplicate entries.
 */
export function DuplicateNameHint({
  query,
  visibleSnapshots,
  preferredKindId,
  excludeEntryId,
  limit = 5,
  actionHint,
  onSelectExisting,
}: DuplicateNameHintProps) {
  const matches = useMemo(
    () =>
      findSimilarEntries(query, visibleSnapshots, {
        preferredKindId,
        excludeEntryId,
        limit,
      }),
    [query, visibleSnapshots, preferredKindId, excludeEntryId, limit],
  );

  if (matches.length === 0) return null;

  const hasExact = matches.some((m) => m.matchType === 'exact' || m.matchType === 'alias');

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mt-1 flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] ${
        hasExact
          ? 'border-amber-500/50 bg-amber-500/10 text-[var(--text)]'
          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
      }`}
    >
      <span className="inline-flex items-center gap-1 font-semibold shrink-0">
        {hasExact && <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-400" />}
        {hasExact ? 'Already exists:' : 'Existing matches:'}
      </span>
      {matches.map(({ snapshot, matchType, matchedAlias }) => (
        <button
          key={snapshot.entry.id}
          type="button"
          onClick={() => onSelectExisting?.(snapshot)}
          disabled={!onSelectExisting}
          title={
            onSelectExisting
              ? actionHint || `Use existing ${snapshot.kind.name}: ${snapshot.entry.name}`
              : `${snapshot.entry.name} (${snapshot.kind.name})`
          }
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
            matchType === 'exact' || matchType === 'alias'
              ? 'border-amber-500/50 bg-[var(--surface)] text-[var(--text)]'
              : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
          } ${onSelectExisting ? 'hover:border-[var(--accent)] cursor-pointer' : 'cursor-default'}`}
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: snapshot.kind.color }}
          />
          <span className="max-w-[160px] truncate">{snapshot.entry.name}</span>
          {matchedAlias && (
            <span className="text-[10px] text-[var(--muted)] truncate max-w-[90px]">
              ({matchedAlias})
            </span>
          )}
          <span className="text-[10px] text-[var(--muted)]">{snapshot.kind.name}</span>
        </button>
      ))}
    </div>
  );
}
