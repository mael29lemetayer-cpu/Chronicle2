import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronUp, Compass, Home, PenTool, SlidersHorizontal } from 'lucide-react';
import { triggerMicroHaptic } from '../utils/motionEngine';

export type NavGroupKey = 'explore' | 'record' | 'workshop';

export interface MobileNavItem {
  id: string;
  label: string;
  group: NavGroupKey;
  icon: React.ReactNode;
  badge?: number;
}

interface MobileGroupedBottomBarProps {
  items: MobileNavItem[];
  activeRoute: string;
  onSelectRoute: (routeId: string) => void;
  hapticsEnabled?: boolean;
}

const GROUP_META: ReadonlyArray<{
  key: NavGroupKey;
  label: string;
  icon: React.ReactNode;
  anchorClass: string;
  caretLeftClass: string;
}> = [
  {
    key: 'explore',
    label: 'Explore',
    icon: <Compass className="h-[19px] w-[19px]" />,
    anchorClass: 'left-1/2 -translate-x-1/2',
    caretLeftClass: 'left-[37.5%]',
  },
  {
    key: 'record',
    label: 'Record',
    icon: <PenTool className="h-[19px] w-[19px]" />,
    anchorClass: 'left-[62.5%] -translate-x-1/2',
    caretLeftClass: 'left-[62.5%]',
  },
  {
    key: 'workshop',
    label: 'Workshop',
    icon: <SlidersHorizontal className="h-[19px] w-[19px]" />,
    anchorClass: 'right-2.5',
    caretLeftClass: 'left-[87.5%]',
  },
];

function isRouteMatchingItem(activeRoute: string, itemId: string): boolean {
  if (activeRoute === itemId) return true;
  if (itemId === 'library' && (activeRoute === 'entry' || activeRoute === 'chapter')) return true;
  if (itemId === 'console' && activeRoute === 'dump') return true;
  return false;
}

export const MobileGroupedBottomBar = React.memo(function MobileGroupedBottomBar({
  items,
  activeRoute,
  onSelectRoute,
  hapticsEnabled = true,
}: MobileGroupedBottomBarProps) {
  const [openGroup, setOpenGroup] = useState<NavGroupKey | null>(null);
  const [interactionMode, setInteractionMode] = useState<'idle' | 'pressing' | 'pinned'>('idle');
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);

  const trayRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const groupButtonRefs = useRef<Map<NavGroupKey | 'overview', HTMLButtonElement>>(new Map());
  const openGroupRef = useRef<NavGroupKey | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const hoveredTabIdRef = useRef<string | null>(null);
  const pressMetaRef = useRef<{
    groupKey: NavGroupKey;
    startX: number;
    startY: number;
    startTime: number;
    moved: boolean;
    wasPinnedSameGroup: boolean;
  } | null>(null);

  useEffect(() => {
    openGroupRef.current = openGroup;
  }, [openGroup]);

  // Organize child tabs under Explore (excluding Overview), Record, Workshop
  const groupedItems = useMemo<Record<NavGroupKey, MobileNavItem[]>>(() => {
    const explore = items.filter((i) => i.group === 'explore' && i.id !== 'overview');
    const record = items.filter((i) => i.group === 'record');
    const workshop = items.filter((i) => i.group === 'workshop');
    return { explore, record, workshop };
  }, [items]);

  const activeGroupItems = openGroup ? groupedItems[openGroup] : [];
  const activeGroupMeta = openGroup
    ? GROUP_META.find((g) => g.key === openGroup) ?? null
    : null;

  const vibrateLight = useCallback(() => {
    triggerMicroHaptic(hapticsEnabled, 7);
  }, [hapticsEnabled]);

  const closeTray = useCallback(() => {
    setOpenGroup(null);
    openGroupRef.current = null;
    setInteractionMode('idle');
    setHoveredTabId(null);
    hoveredTabIdRef.current = null;
    activePointerIdRef.current = null;
    pressMetaRef.current = null;
  }, []);

  // Hit-test floating child tabs above the bottom bar
  const hitTestTab = useCallback((clientX: number, clientY: number): string | null => {
    const entries = Array.from(tabButtonRefs.current.entries());
    if (entries.length === 0) return null;

    // 1. Direct hit test with generous +8px touch cushion
    const pad = 8;
    for (const [id, el] of entries) {
      const r = el.getBoundingClientRect();
      if (
        clientX >= r.left - pad &&
        clientX <= r.right + pad &&
        clientY >= r.top - pad &&
        clientY <= r.bottom + pad
      ) {
        return id;
      }
    }

    // 2. Thumb-friendly scrub band: allow sliding smoothly across gaps & slightly above the tray
    // so the user's thumb never hides the label they are targeting
    const trayEl = trayRef.current;
    if (trayEl) {
      const trayRect = trayEl.getBoundingClientRect();
      if (
        clientX >= trayRect.left - 14 &&
        clientX <= trayRect.right + 14 &&
        clientY >= trayRect.top - 32 &&
        clientY <= trayRect.bottom + 8
      ) {
        let closestId: string | null = null;
        let closestDist = Number.POSITIVE_INFINITY;
        for (const [id, el] of entries) {
          const r = el.getBoundingClientRect();
          const cx = (r.left + r.right) / 2;
          const cy = (r.top + r.bottom) / 2;
          const dx = clientX - cx;
          const dy = clientY - cy;
          const dist = dx * dx + dy * dy;
          if (dist < closestDist) {
            closestDist = dist;
            closestId = id;
          }
        }
        return closestId;
      }
    }

    return null;
  }, []);

  // Hit-test bottom bar group slots so sliding sideways switches groups seamlessly
  const hitTestBottomSlot = useCallback(
    (clientX: number, clientY: number): NavGroupKey | 'overview' | null => {
      for (const [slotKey, el] of groupButtonRefs.current.entries()) {
        const r = el.getBoundingClientRect();
        if (
          clientX >= r.left &&
          clientX <= r.right &&
          clientY >= r.top - 4 &&
          clientY <= r.bottom + 8
        ) {
          return slotKey;
        }
      }
      return null;
    },
    [],
  );

  // Global pointer tracking during active press-hold-slide gesture
  useEffect(() => {
    if (interactionMode !== 'pressing') return;

    const handlePointerMove = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      const meta = pressMetaRef.current;
      if (meta && !meta.moved) {
        if (Math.hypot(e.clientX - meta.startX, e.clientY - meta.startY) > 10) {
          meta.moved = true;
        }
      }

      // First check if finger slid onto a floating tab above
      const nextTabId = hitTestTab(e.clientX, e.clientY);
      if (nextTabId) {
        if (nextTabId !== hoveredTabIdRef.current) {
          hoveredTabIdRef.current = nextTabId;
          setHoveredTabId(nextTabId);
          vibrateLight();
        }
        return;
      }

      // Otherwise check if finger scrubbed horizontally onto another group slot in the bottom bar
      const slotHit = hitTestBottomSlot(e.clientX, e.clientY);
      if (slotHit && slotHit !== 'overview' && slotHit !== openGroupRef.current) {
        tabButtonRefs.current.clear();
        openGroupRef.current = slotHit;
        setOpenGroup(slotHit);
        hoveredTabIdRef.current = null;
        setHoveredTabId(null);
        vibrateLight();
        return;
      }

      if (hoveredTabIdRef.current !== null) {
        hoveredTabIdRef.current = null;
        setHoveredTabId(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      const meta = pressMetaRef.current;
      const finalTabId = hitTestTab(e.clientX, e.clientY) ?? hoveredTabIdRef.current;

      if (finalTabId) {
        onSelectRoute(finalTabId);
        closeTray();
        return;
      }

      // If the user scrubbed sideways over Overview and released directly on it, navigate to Overview
      if (meta?.moved && hitTestBottomSlot(e.clientX, e.clientY) === 'overview') {
        onSelectRoute('overview');
        closeTray();
        return;
      }

      const elapsed = meta ? performance.now() - meta.startTime : 999;
      if (meta && !meta.moved && elapsed < 320) {
        // Quick tap on the group trigger toggles pinned open/closed
        if (meta.wasPinnedSameGroup) {
          closeTray();
        } else {
          setInteractionMode('pinned');
          activePointerIdRef.current = null;
          pressMetaRef.current = null;
        }
      } else {
        // Released away from tabs after holding/sliding -> cancel cleanly
        closeTray();
      }
    };

    const handlePointerCancel = () => {
      closeTray();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [interactionMode, hitTestTab, hitTestBottomSlot, onSelectRoute, closeTray, vibrateLight]);

  // Escape key closes pinned tray
  useEffect(() => {
    if (!openGroup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTray();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openGroup, closeTray]);

  const handleGroupPointerDown = (
    groupKey: NavGroupKey,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Pointer capture ensures mobile Safari & Chrome never drop touch tracking mid-slide
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer cannot be captured
    }
    const wasPinnedSameGroup = openGroup === groupKey && interactionMode === 'pinned';
    activePointerIdRef.current = e.pointerId;
    hoveredTabIdRef.current = null;
    setHoveredTabId(null);
    pressMetaRef.current = {
      groupKey,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      moved: false,
      wasPinnedSameGroup,
    };
    tabButtonRefs.current.clear();
    openGroupRef.current = groupKey;
    setOpenGroup(groupKey);
    setInteractionMode('pressing');
  };

  const handleGroupKeyDown = (groupKey: NavGroupKey, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (openGroup === groupKey && interactionMode === 'pinned') {
        closeTray();
      } else {
        openGroupRef.current = groupKey;
        setOpenGroup(groupKey);
        setInteractionMode('pinned');
        setHoveredTabId(null);
      }
    }
  };

  const isOverviewActive = activeRoute === 'overview';

  return (
    <>
      {/* Subtle focus scrim when a group tray is open */}
      {openGroup && (
        <div
          aria-hidden="true"
          onClick={closeTray}
          className={`chronicle-backdrop-enter fixed inset-0 z-30 md:hidden transition-opacity duration-150 ${
            interactionMode === 'pressing'
              ? 'bg-black/15 pointer-events-none'
              : 'bg-black/25 backdrop-blur-[1px]'
          }`}
        />
      )}

      {/* Floating Tab Tray appearing directly above the bottom bar */}
      {openGroup && activeGroupMeta && activeGroupItems.length > 0 && (
        <div
          className="fixed bottom-[64px] inset-x-0 z-40 md:hidden pointer-events-none"
          aria-live="polite"
        >
          <div className="relative w-full">
            <div
              key={openGroup}
              ref={trayRef}
              role="menu"
              aria-label={`${activeGroupMeta.label} tabs`}
              className={`chronicle-bloom-enter pointer-events-auto absolute bottom-2 ${activeGroupMeta.anchorClass} max-w-[calc(100vw-16px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/96 backdrop-blur-xl p-1.5 pt-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.22)] select-none`}
            >
              <div className="flex items-center justify-between gap-2 px-2 pb-1 text-[10px] font-medium text-[var(--ink-muted)]">
                <span className="font-semibold text-[var(--ink)]">{activeGroupMeta.label}</span>
                {interactionMode === 'pressing' && (
                  <span>{hoveredTabId ? 'Release to open' : 'Slide onto a tab'}</span>
                )}
              </div>
              <div
                className={
                  activeGroupItems.length > 4
                    ? 'grid grid-cols-3 gap-1.5 w-[min(calc(100vw-32px),310px)]'
                    : 'flex items-stretch gap-1'
                }
              >
                {activeGroupItems.map((item) => {
                  const isHovered = hoveredTabId === item.id;
                  const isActive = isRouteMatchingItem(activeRoute, item.id);
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        if (el) {
                          tabButtonRefs.current.set(item.id, el);
                        } else {
                          tabButtonRefs.current.delete(item.id);
                        }
                      }}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectRoute(item.id);
                        closeTray();
                      }}
                      className={`relative flex ${
                        activeGroupItems.length > 4
                          ? 'w-full px-1.5'
                          : 'min-w-[74px] px-2.5 shrink-0'
                      } min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10.5px] font-semibold whitespace-nowrap transition-transform duration-100 cursor-pointer ${
                        isHovered
                          ? 'scale-[1.06] -translate-y-0.5 border-[var(--accent)] bg-[var(--accent)] text-white shadow-md z-10'
                          : isActive
                            ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-transparent bg-[var(--canvas)]/70 text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <span
                        className={
                          isHovered
                            ? 'text-white'
                            : isActive
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--ink-muted)]'
                        }
                      >
                        {item.icon}
                      </span>
                      <span className="leading-none tracking-tight">{item.label}</span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`absolute right-1.5 top-1.5 min-w-[16px] rounded-full px-1 py-px text-[9.5px] font-mono-code font-bold tabular-nums leading-tight ${
                            isHovered
                              ? 'bg-white text-[var(--accent)]'
                              : 'bg-[var(--accent)] text-white'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtle downward pointer notch aligned directly over the active group button */}
            <div
              aria-hidden="true"
              className={`absolute bottom-[3px] ${activeGroupMeta.caretLeftClass} -translate-x-1/2 h-2.5 w-2.5 rotate-45 border-r border-b border-[var(--border-strong)] bg-[var(--surface)]`}
            />
          </div>
        </div>
      )}

      {/* Fixed 4-Tab Mobile Bottom Bar: Overview · Explore · Record · Workshop
          (The active child tab dynamically replaces its parent group slot until you switch elsewhere) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 md:hidden h-14 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-1 select-none"
      >
        {/* 1. Overview (direct tap) */}
        <button
          ref={(el) => {
            if (el) groupButtonRefs.current.set('overview', el);
            else groupButtonRefs.current.delete('overview');
          }}
          type="button"
          onClick={() => {
            closeTray();
            onSelectRoute('overview');
          }}
          className={`chronicle-tactile relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10.5px] font-medium tracking-tight transition-colors cursor-pointer ${
            isOverviewActive ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink-muted)]'
          }`}
        >
          <Home className="h-[19px] w-[19px]" />
          <span className="truncate whitespace-nowrap max-w-full">Overview</span>
          {isOverviewActive && (
            <span className="absolute bottom-1 h-0.5 w-5 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        {/* 2–4. Explore, Record, Workshop (dynamically replaced by their active child tab) */}
        {GROUP_META.map((group) => {
          const children = groupedItems[group.key];
          const isGroupOpen = openGroup === group.key;
          const activeChild = children.find((child) => isRouteMatchingItem(activeRoute, child.id));
          const isGroupActive = Boolean(activeChild);
          const badgeTotal = children.reduce((sum, c) => sum + (c.badge ?? 0), 0);

          // Dynamic substitution: show the active child's icon & label when viewing a tab in this group
          const displayIcon = activeChild ? activeChild.icon : group.icon;
          const displayLabel = activeChild ? activeChild.label : group.label;

          return (
            <button
              key={group.key}
              ref={(el) => {
                if (el) groupButtonRefs.current.set(group.key, el);
                else groupButtonRefs.current.delete(group.key);
              }}
              type="button"
              aria-haspopup="menu"
              aria-expanded={isGroupOpen}
              aria-label={
                activeChild
                  ? `${activeChild.label} (${group.label} group) — press and slide up to switch tabs`
                  : `${group.label} menu — press and slide up to pick a tab`
              }
              onPointerDown={(e) => handleGroupPointerDown(group.key, e)}
              onKeyDown={(e) => handleGroupKeyDown(group.key, e)}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10.5px] font-medium tracking-tight touch-none select-none transition-colors cursor-pointer ${
                isGroupOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : isGroupActive
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--ink-muted)]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                {displayIcon}
                <ChevronUp
                  aria-hidden="true"
                  className={`absolute -right-2.5 -top-1 h-2.5 w-2.5 transition-transform duration-150 ${
                    isGroupOpen ? 'rotate-180 opacity-90' : 'opacity-45'
                  }`}
                />
              </span>
              <span className="truncate whitespace-nowrap max-w-full">{displayLabel}</span>
              {isGroupActive && !isGroupOpen && (
                <span className="absolute bottom-1 h-0.5 w-5 rounded-full bg-[var(--accent)]" />
              )}
              {badgeTotal > 0 && (
                <span className="absolute right-2.5 top-1.5 min-w-[15px] rounded-full bg-[var(--accent)] px-1 py-px text-[9px] font-mono-code font-bold tabular-nums leading-tight text-white">
                  {badgeTotal}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
});
