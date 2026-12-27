import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  GitBranch,
  Maximize2,
  Merge,
  Minimize2,
  Pencil,
  Plus,
  RotateCcw,
  Split,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { RoleHierarchyTier } from '../types/chronicle';
import {
  addRoleToHierarchy,
  computeOrgChartLayout,
  duplicateRoleInHierarchy,
  mergeRoleWithTierAbove,
  moveRoleDown,
  moveRoleUp,
  removeRoleFromHierarchy,
  renameRoleInHierarchy,
  splitRoleToOwnTier,
  type HierarchyMemberItem,
  type HierarchySubGroupItem,
  type OrgChartOrientation,
} from '../utils/roleHierarchy';

/* ==================== INLINE ROLE LADDER EDITOR ==================== */

export interface RoleLadderEditorProps {
  tiers: RoleHierarchyTier[];
  onChange: (nextTiers: RoleHierarchyTier[]) => void;
  /** Optional organization override status */
  isCustomOverride?: boolean;
  hasKindDefault?: boolean;
  onResetToDefault?: () => void;
  /** Optional quick suggestions (e.g., roles currently used by unranked members) */
  suggestedRoles?: string[];
  compact?: boolean;
}

export function RoleLadderEditor({
  tiers,
  onChange,
  isCustomOverride = false,
  hasKindDefault = false,
  onResetToDefault,
  suggestedRoles = [],
  compact = false,
}: RoleLadderEditorProps) {
  const [newRoleText, setNewRoleText] = useState('');
  const [targetTierId, setTargetTierId] = useState<string>('__new__');
  const [editingRole, setEditingRole] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const handleAdd = (roleName?: string, tierId?: string) => {
    const clean = (roleName ?? newRoleText).trim();
    if (!clean) return;
    const chosenTier = tierId ?? (targetTierId === '__new__' ? undefined : targetTierId);
    onChange(addRoleToHierarchy(tiers, clean, chosenTier ? { tierId: chosenTier } : undefined));
    if (!roleName) setNewRoleText('');
  };

  const startRename = (role: string) => {
    setEditingRole(role);
    setEditValue(role);
  };

  const commitRename = () => {
    if (editingRole && editValue.trim()) {
      onChange(renameRoleInHierarchy(tiers, editingRole, editValue.trim()));
    }
    setEditingRole(null);
    setEditValue('');
  };

  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--canvas)] ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--ink)]">
            Role Hierarchy Ladder
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Top row is highest rank. Use ↑ / ↓ to shift rank, or Peer / Split to place roles on the same line.
          </p>
        </div>
        {onResetToDefault && isCustomOverride && hasKindDefault && (
          <button
            type="button"
            onClick={onResetToDefault}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset to Kind default
          </button>
        )}
      </div>

      {tiers.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-xs text-[var(--ink-muted)]">
          No rank tiers yet. Add your top role below (for example: Commander, Captain, Member).
        </p>
      ) : (
        <div className="space-y-1.5">
          {tiers.map((tier, tIdx) => {
            const isPeerRow = tier.roles.length > 1;
            return (
              <div
                key={tier.id}
                className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2"
              >
                <div className="flex items-center justify-between sm:justify-start gap-2 sm:w-20 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums font-medium text-[var(--ink-muted)]">
                    Tier {tIdx + 1}
                  </span>
                  {isPeerRow && (
                    <span className="text-[10px] text-[var(--ink-muted)] sm:hidden">
                      {tier.roles.length} peer roles
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                  {tier.roles.map((role) => {
                    const isEditing = editingRole === role;
                    const canMoveUp = tIdx > 0 || isPeerRow;
                    const canMoveDown = tIdx < tiers.length - 1 || isPeerRow;
                    const canMergeAbove = tIdx > 0;

                    return (
                      <div
                        key={role}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] pl-2 pr-1 py-1 text-xs text-[var(--ink)] max-w-full"
                      >
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              value={editValue}
                              autoFocus
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') {
                                  setEditingRole(null);
                                  setEditValue('');
                                }
                              }}
                              aria-label={`Rename role ${role}`}
                              className="w-28 rounded border border-[var(--accent)] bg-[var(--surface)] px-1.5 py-0.5 text-xs text-[var(--ink)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={commitRename}
                              aria-label={`Save rename for ${role}`}
                              className="p-1 rounded text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-medium truncate max-w-[140px]">{role}</span>
                            <div className="inline-flex items-center gap-0.5 border-l border-[var(--border)] pl-1 ml-0.5">
                              <button
                                type="button"
                                disabled={!canMoveUp}
                                onClick={() => onChange(moveRoleUp(tiers, role))}
                                title="Move up the ladder"
                                aria-label={`Move ${role} up`}
                                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={!canMoveDown}
                                onClick={() => onChange(moveRoleDown(tiers, role))}
                                title="Move down the ladder"
                                aria-label={`Move ${role} down`}
                                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              {canMergeAbove && (
                                <button
                                  type="button"
                                  onClick={() => onChange(mergeRoleWithTierAbove(tiers, role))}
                                  title="Put on same rank line as tier above"
                                  aria-label={`Put ${role} on same line as Tier ${tIdx}`}
                                  className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface)] cursor-pointer"
                                >
                                  <Merge className="h-3 w-3" />
                                </button>
                              )}
                              {isPeerRow && (
                                <button
                                  type="button"
                                  onClick={() => onChange(splitRoleToOwnTier(tiers, role))}
                                  title="Split onto its own rank line"
                                  aria-label={`Split ${role} to own tier`}
                                  className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface)] cursor-pointer"
                                >
                                  <Split className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const res = duplicateRoleInHierarchy(tiers, role);
                                  onChange(res.tiers);
                                  if (res.createdRole) {
                                    setEditingRole(res.createdRole);
                                    setEditValue(res.createdRole);
                                  }
                                }}
                                title="Duplicate role on same line"
                                aria-label={`Duplicate ${role}`}
                                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startRename(role)}
                                title="Rename role"
                                aria-label={`Rename ${role}`}
                                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onChange(removeRoleFromHierarchy(tiers, role))}
                                title="Remove role"
                                aria-label={`Remove ${role}`}
                                className="p-1 rounded text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Add Role Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 pt-1">
        <input
          type="text"
          value={newRoleText}
          onChange={(e) => setNewRoleText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Add role name (e.g., Captain, Sniper)…"
          aria-label="New hierarchy role name"
          className="flex-1 min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
        />
        {tiers.length > 0 && (
          <select
            aria-label="Target rank tier for new role"
            value={targetTierId}
            onChange={(e) => setTargetTierId(e.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)]"
          >
            <option value="__new__">New tier at bottom</option>
            {tiers.map((t, idx) => (
              <option key={t.id} value={t.id}>
                Same line as Tier {idx + 1} ({t.roles[0]})
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => handleAdd()}
          disabled={!newRoleText.trim()}
          className="inline-flex items-center justify-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Role
        </button>
      </div>

      {suggestedRoles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)] pt-0.5">
          <span>Unranked roles in this group:</span>
          {suggestedRoles.map((sr) => (
            <button
              key={sr}
              type="button"
              onClick={() => handleAdd(sr)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5" />
              {sr}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ==================== EMBEDDED GROUP ORG CHART / HIERARCHY MINDMAP ==================== */

export interface OrgHierarchyChartProps {
  orgId: string;
  orgName: string;
  orgColor: string;
  tiers: RoleHierarchyTier[];
  members: HierarchyMemberItem[];
  subGroups?: HierarchySubGroupItem[];
  onOpenEntry: (entryId: string) => void;
  onPeekEntry?: (entryId: string) => void;
}

export function OrgHierarchyChart({
  orgId,
  orgName,
  orgColor,
  tiers,
  members,
  subGroups = [],
  onOpenEntry,
  onPeekEntry,
}: OrgHierarchyChartProps) {
  const [orientation, setOrientation] = useState<OrgChartOrientation>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'left-right' : 'top-down',
  );
  const [hideEmptyRoles, setHideEmptyRoles] = useState(() => members.length > 0);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  const layout = useMemo(
    () =>
      computeOrgChartLayout({
        orgId,
        orgName,
        orgColor,
        tiers,
        members,
        subGroups,
        orientation,
        hideEmptyRoles,
      }),
    [orgId, orgName, orgColor, tiers, members, subGroups, orientation, hideEmptyRoles],
  );

  const fitToContainer = () => {
    const el = containerRef.current;
    if (!el) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const cw = Math.max(260, el.clientWidth - 20);
    const ch = Math.max(240, el.clientHeight - 20);
    const scale = Math.min(1, Math.max(0.45, Math.min(cw / layout.width, ch / layout.height)));
    setZoom(Number(scale.toFixed(2)));
    setPan({
      x: Math.round((cw - layout.width * scale) / 2),
      y: Math.round(Math.max(8, (ch - layout.height * scale) / 2)),
    });
  };

  useEffect(() => {
    const timer = window.setTimeout(fitToContainer, 30);
    const el = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        fitToContainer();
      });
      observer.observe(el);
    }
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orientation, fullscreen, layout.width, layout.height]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const chartBody = (
    <div
      className={`flex flex-col ${
        fullscreen
          ? 'h-full w-full bg-[var(--surface)]'
          : 'rounded-xl border border-[var(--border)] bg-[var(--canvas)] overflow-hidden'
      }`}
    >
      {/* Compact Cross-Platform Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <GitBranch className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--ink)] truncate">
            {fullscreen ? `${orgName} — Hierarchy Chart` : 'Hierarchy Chart'}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)] hidden sm:inline">
            · {Math.round(zoom * 100)}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setOrientation('top-down')}
              className={`rounded px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                orientation === 'top-down'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Top-Down
            </button>
            <button
              type="button"
              onClick={() => setOrientation('left-right')}
              className={`rounded px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                orientation === 'left-right'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Left-Right
            </button>
          </div>

          <button
            type="button"
            onClick={() => setHideEmptyRoles((v) => !v)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              hideEmptyRoles
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {hideEmptyRoles ? 'Populated only' : 'All tiers'}
          </button>

          <div className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--canvas)]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out hierarchy chart"
              className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={fitToContainer}
              className="px-1.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] border-x border-[var(--border)] cursor-pointer"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in hierarchy chart"
              className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? 'Exit fullscreen hierarchy chart' : 'Expand hierarchy chart fullscreen'}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? 'Close' : 'Expand'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Pan/Zoom Canvas */}
      <div
        ref={containerRef}
        data-testid="org-hierarchy-chart"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
          fullscreen ? 'flex-1 min-h-0' : 'h-[360px] sm:h-[420px]'
        }`}
      >
        <div
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="relative"
        >
          {/* Connector Lines Layer */}
          <svg
            width={layout.width}
            height={layout.height}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            {layout.edges.map((edge) => (
              <path
                key={edge.id}
                d={edge.d}
                fill="none"
                stroke="var(--ink-muted)"
                strokeOpacity={0.35}
                strokeWidth={1.6}
                strokeDasharray={edge.dashed ? '4 4' : undefined}
              />
            ))}
          </svg>

          {/* Interactive HTML Nodes Layer */}
          {layout.nodes.map((node) => {
            if (node.kind === 'root') {
              return (
                <div
                  key={node.id}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                    borderColor: node.accentColor || 'var(--accent)',
                  }}
                  className="absolute flex flex-col justify-center rounded-xl border-2 bg-[var(--surface)] px-3 py-2 text-center shadow-xs"
                >
                  <div className="text-xs font-semibold text-[var(--ink)] truncate">
                    {node.title}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)] truncate">
                    {node.subtitle}
                  </div>
                </div>
              );
            }

            if (node.kind === 'subgroup' && node.subGroupEntryId) {
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onOpenEntry(node.subGroupEntryId!)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                  }}
                  className="absolute flex flex-col justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--ink)] truncate">
                    {node.title}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)] truncate">
                    {node.subtitle}
                  </div>
                </button>
              );
            }

            const visibleMembers = node.members.slice(0, 6);
            const overflowCount = Math.max(0, node.members.length - visibleMembers.length);

            return (
              <div
                key={node.id}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  minHeight: node.height,
                }}
                className="absolute rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-2)]/60 px-2.5 py-1.5">
                  <span className="text-xs font-semibold text-[var(--ink)] truncate">
                    {node.title}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-[var(--ink-muted)] shrink-0">
                    {node.subtitle} · {node.members.length}
                  </span>
                </div>
                <div className="p-1.5 space-y-1">
                  {visibleMembers.length === 0 ? (
                    <div className="px-1.5 py-1 text-[11px] text-[var(--ink-muted)]">
                      Vacant role
                    </div>
                  ) : (
                    visibleMembers.map((m) => (
                      <button
                        key={m.entryId}
                        type="button"
                        onClick={() => onOpenEntry(m.entryId)}
                        onContextMenu={(e) => {
                          if (!onPeekEntry) return;
                          e.preventDefault();
                          onPeekEntry(m.entryId);
                        }}
                        className="flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-1 text-left text-xs text-[var(--ink)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                      >
                        <span className="truncate font-medium">{m.name}</span>
                        {m.viaGroupName && (
                          <span className="text-[10px] text-[var(--ink-muted)] truncate max-w-[70px]">
                            {m.viaGroupName}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                  {overflowCount > 0 && (
                    <div className="px-1.5 pt-0.5 text-[10px] font-mono tabular-nums text-[var(--ink-muted)]">
                      +{overflowCount} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pointer-events-none absolute bottom-2 right-2.5 text-[10px] text-[var(--ink-muted)] bg-[var(--surface)]/85 px-2 py-0.5 rounded border border-[var(--border)]">
          Drag to pan · Click any member to open
        </div>
      </div>
    </div>
  );

  if (fullscreen && typeof document !== 'undefined') {
    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${orgName} Hierarchy Chart`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
      >
        <div className="h-full w-full max-w-6xl rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xl">
          {chartBody}
        </div>
      </div>,
      document.body,
    );
  }

  return chartBody;
}
