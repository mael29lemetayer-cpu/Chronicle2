import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import { normalizeName } from '../engine/normalize';
import {
  computeFloatingMenuRect,
  getFloatingPortalContainer,
  type FloatingMenuPositionResult,
} from '../utils/floatingMenuPosition';

export interface ComboItem {
  id: string;
  name: string;
  aliases: string[];
  kindId: string;
  kindName: string;
  sigil: string;
  color: string;
  degree: number; // number of connections
}

interface Props {
  items: ComboItem[];
  value: string | null;
  onSelect: (id: string | null) => void;
  allLabel: string;
  ariaLabel: string;
}

export const EntryCombobox = React.memo(function EntryCombobox({ items, value, onSelect, allLabel, ariaLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [active, setActive] = useState(0);
  const [menuPos, setMenuPos] = useState<FloatingMenuPositionResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => (value ? items.find((i) => i.id === value) ?? null : null), [items, value]);

  const kinds = useMemo(
    () => (open ? [...new Map(items.map((i) => [i.kindId, i])).values()] : []),
    [items, open],
  );

  const results = useMemo(() => {
    if (!open) return [];
    const q = normalizeName(query);
    const rank = (i: ComboItem) => {
      if (!q) return 0;
      const names = [i.name, ...i.aliases].map(normalizeName);
      if (names.some((n) => n === q)) return 0;
      if (names.some((n) => n.startsWith(q))) return 1;
      if (names.some((n) => n.includes(q))) return 2;
      return -1;
    };
    return items
      .filter((i) => !kind || i.kindId === kind)
      .map((i) => ({ i, r: rank(i) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || b.i.degree - a.i.degree || a.i.name.localeCompare(b.i.name))
      .map((x) => x.i);
  }, [items, query, kind, open]);

  useEffect(() => setActive(0), [query, kind, open]);
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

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
      setMenuPos(
        computeFloatingMenuRect({
          triggerRect: rect,
          viewportWidth: vv ? vv.width : window.innerWidth,
          viewportHeight: vv ? vv.height : window.innerHeight,
          viewportOffsetLeft: vv ? vv.offsetLeft : 0,
          viewportOffsetTop: vv ? vv.offsetTop : 0,
          minWidth: 272,
          maxWidth: 320,
          preferredHeight: 300,
          chromeHeight: 46,
          maxListCap: 288,
        }),
      );
    };

    updatePosition();

    const close = (e: PointerEvent) => {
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
    document.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      vv?.removeEventListener('resize', updatePosition);
      vv?.removeEventListener('scroll', updatePosition);
      document.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', onKeyDownCapture, true);
    };
  }, [open]);

  const pick = (id: string | null) => {
    onSelect(id);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.max(0, Math.min(results.length - 1, a + step)));
    } else if (e.key === 'Enter' && open && results[active]) {
      e.preventDefault();
      pick(results[active].id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const chip = (on: boolean) =>
    `shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] cursor-pointer ${
      on ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--muted)]'
    }`;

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
        className="chronicle-popover-enter rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-2xl"
      >
        <div className="flex gap-1 overflow-x-auto no-scrollbar p-1">
          <button type="button" onClick={() => setKind('')} className={chip(!kind)}>All</button>
          {kinds.map((k) => (
            <button key={k.kindId} type="button" title={k.kindName} onClick={() => setKind(k.kindId)} className={chip(kind === k.kindId)}>
              {k.sigil} {k.kindName}
            </button>
          ))}
        </div>
        <div
          ref={listRef}
          role="listbox"
          style={{ maxHeight: `${menuPos.maxListHeight}px` }}
          className="overflow-y-auto overscroll-contain"
        >
          {results.map((i, n) => (
            <button
              key={i.id}
              type="button"
              role="option"
              aria-selected={n === active}
              data-active={n === active}
              onMouseEnter={() => setActive(n)}
              onClick={() => pick(i.id)}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs cursor-pointer ${n === active ? 'bg-[var(--surface-2)]' : ''}`}
            >
              <span className="font-bold" style={{ color: i.color }}>{i.sigil}</span>
              <span className="min-w-0 flex-1 truncate text-[var(--text)]">{i.name}</span>
              <span className="tabular-nums text-[10px] text-[var(--muted)]">{i.degree} links</span>
            </button>
          ))}
          {results.length === 0 && <div className="px-2 py-2 text-xs text-[var(--muted)]">Nothing matches “{query}”.</div>}
        </div>
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="relative w-56 max-w-full">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
      <input
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel}
        value={open ? query : selected ? selected.name : ''}
        placeholder={open && selected ? selected.name : allLabel}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 pl-8 pr-7 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
      />
      {selected ? (
        <button type="button" aria-label="Show everything" onClick={() => pick(null)} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] cursor-pointer">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : (
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
      )}
      {menuNode && (portalTarget ? createPortal(menuNode, portalTarget) : menuNode)}
    </div>
  );
});
