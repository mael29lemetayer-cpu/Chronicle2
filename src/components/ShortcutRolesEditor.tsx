import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  CustomShortcutRole,
  Kind,
  RelationType,
  RoleName,
  Story,
} from '../types/chronicle';
import { createId } from '../engine/normalize';
import { isLocationKind } from '../utils/kindCapabilities';
import {
  SearchableOptionSelect,
  type SearchableSelectOption as SelectOption,
} from './SearchablePickers';
import { StudioAccordionSection } from './StudioAccordionSection';
import { SearchInput } from './UiPrimitives';

const SHORTCUT_COLORS = [
  '#4F46E5',
  '#0D9488',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#2563EB',
  '#059669',
  '#C2410C',
];

const CORE_ROLE_META: Record<RoleName, { label: string; hint: string }> = {
  membership: { label: 'Membership (JOIN)', hint: 'Used by JOIN() and group rollups' },
  ownership: { label: 'Ownership (OWN)', hint: 'Used by OWN() and item transfers' },
  location: { label: 'Location (MOVE)', hint: 'Used by MOVE() and scene setting' },
  participation: { label: 'Participation (EVENT)', hint: 'Used by timeline event participants' },
};

const DESKTOP_NAV_CHOICES: Array<{
  id: string;
  label: string;
  group: 'Explore' | 'Record' | 'Workshop';
  locked?: boolean;
}> = [
  { id: 'overview', label: 'Overview', group: 'Explore' },
  { id: 'library', label: 'Library', group: 'Explore', locked: true },
  { id: 'atlas', label: 'Maps', group: 'Explore' },
  { id: 'map', label: 'Mindmap', group: 'Explore' },
  { id: 'chart', label: 'Timeline', group: 'Explore' },
  { id: 'capture', label: 'Capture', group: 'Record' },
  { id: 'inbox', label: 'Inbox', group: 'Record' },
  { id: 'logs', label: 'Log', group: 'Record' },
  { id: 'console', label: 'Console', group: 'Workshop' },
  { id: 'settings', label: 'Studio', group: 'Workshop', locked: true },
];

const LEGACY_NAV_ALIAS: Record<string, string> = {
  home: 'overview',
  maps: 'atlas',
  timeline: 'chart',
  ai: 'console',
  dump: 'console',
  studio: 'settings',
};

const DEFAULT_DESKTOP_TAB_IDS = DESKTOP_NAV_CHOICES.map((c) => c.id);

interface ShortcutRolesEditorProps {
  story: Story;
  kinds: Kind[];
  activeRelations: RelationType[];
  onUpdateStory: (patch: Partial<Story>) => void;
  onOpenCaptureCreateKind?: (kindId: string) => void;
  onOpenCaptureWithRelation?: (relId: string) => void;
  shortcutsOpen?: boolean;
  onToggleShortcuts?: (open: boolean) => void;
  mobileNavOpen?: boolean;
  onToggleMobileNav?: (open: boolean) => void;
  renderMode?: 'both' | 'shortcuts' | 'nav';
}

export function ShortcutRolesEditor({
  story,
  kinds,
  activeRelations,
  onUpdateStory,
  onOpenCaptureCreateKind,
  onOpenCaptureWithRelation,
  shortcutsOpen,
  onToggleShortcuts,
  mobileNavOpen,
  onToggleMobileNav,
  renderMode = 'both',
}: ShortcutRolesEditorProps) {
  const [shortcutSearch, setShortcutSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<'relation' | 'kind'>('relation');
  const [newRelationId, setNewRelationId] = useState<string>(activeRelations[0]?.id ?? '');
  const [newKindId, setNewKindId] = useState<string>('');
  const [newDefaultRole, setNewDefaultRole] = useState('');
  const [newColor, setNewColor] = useState(SHORTCUT_COLORS[0]);

  const relOptions = useMemo<SelectOption[]>(
    () =>
      activeRelations.map((r) => ({
        value: r.id,
        label: r.name,
        sublabel: r.directed ? `→ ${r.reverseName}` : '↔ mutual',
        color: r.color,
      })),
    [activeRelations],
  );

  const kindOptions = useMemo<SelectOption[]>(
    () =>
      kinds.map((k) => ({
        value: k.id,
        label: k.name,
        sublabel: k.plural,
        sigil: k.sigil,
        color: k.color,
      })),
    [kinds],
  );

  const placeKinds = useMemo(
    () => kinds.filter((k) => isLocationKind(k, kinds, story, activeRelations)),
    [activeRelations, kinds, story],
  );
  const timelineKinds = useMemo(() => kinds.filter((k) => k.isTimeline), [kinds]);
  const groupKinds = useMemo(() => kinds.filter((k) => k.isGroup), [kinds]);

  const customShortcuts = story.customShortcuts ?? [];
  const filteredShortcuts = useMemo(() => {
    const q = shortcutSearch.trim().toLowerCase();
    if (!q) return customShortcuts;
    return customShortcuts.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.defaultRole ?? '').toLowerCase().includes(q),
    );
  }, [customShortcuts, shortcutSearch]);

  const handleAddShortcut = () => {
    const cleanName = newName.trim();
    if (!cleanName) return;
    const relId = newMode === 'relation' ? newRelationId || activeRelations[0]?.id || null : null;
    const kindId =
      newMode === 'kind'
        ? newKindId || kinds[0]?.id || null
        : newKindId || null;
    if (!relId && !kindId) return;

    const created: CustomShortcutRole = {
      id: createId('sc'),
      name: cleanName,
      relationTypeId: relId,
      kindId,
      defaultRole: relId && newDefaultRole.trim() ? newDefaultRole.trim() : undefined,
      color: newColor,
    };
    onUpdateStory({
      customShortcuts: [...customShortcuts, created],
    });
    setNewName('');
    setNewDefaultRole('');
  };

  const handleRemoveShortcut = (id: string) => {
    onUpdateStory({
      customShortcuts: customShortcuts.filter((s) => s.id !== id),
    });
  };

  const currentDesktopVisibleIds = useMemo(() => {
    const raw = story.navConfig?.desktopTabs;
    if (!raw || raw.length === 0) return DEFAULT_DESKTOP_TAB_IDS;
    const validSet = new Set(DEFAULT_DESKTOP_TAB_IDS);
    const isLegacy = raw.includes('dump');
    const cleaned: string[] = [];
    if (isLegacy && !raw.includes('overview')) cleaned.push('overview');
    for (const id of raw) {
      const mapped = LEGACY_NAV_ALIAS[id] ?? id;
      if (validSet.has(mapped) && !cleaned.includes(mapped)) {
        cleaned.push(mapped);
      }
    }
    if (!cleaned.includes('library')) cleaned.unshift('library');
    if (!cleaned.includes('settings')) cleaned.push('settings');
    return cleaned;
  }, [story.navConfig?.desktopTabs]);

  const orderedDesktopRows = useMemo(() => {
    const byId = new Map(DESKTOP_NAV_CHOICES.map((c) => [c.id, c]));
    const visibleRows = currentDesktopVisibleIds
      .map((id) => byId.get(id))
      .filter((x): x is (typeof DESKTOP_NAV_CHOICES)[number] => Boolean(x));
    const hiddenRows = DESKTOP_NAV_CHOICES.filter(
      (c) => !currentDesktopVisibleIds.includes(c.id),
    );
    return [...visibleRows, ...hiddenRows];
  }, [currentDesktopVisibleIds]);

  const updateDesktopTabs = (nextIds: string[]) => {
    const normalized = Array.from(new Set(nextIds));
    if (!normalized.includes('library')) normalized.unshift('library');
    if (!normalized.includes('settings')) normalized.push('settings');
    onUpdateStory({
      navConfig: {
        ...(story.navConfig ?? {}),
        desktopTabs: normalized,
      },
    });
  };

  const moveDesktopTab = (tabId: string, delta: -1 | 1) => {
    const idx = currentDesktopVisibleIds.indexOf(tabId);
    if (idx < 0) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= currentDesktopVisibleIds.length) return;
    const copy = currentDesktopVisibleIds.slice();
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    updateDesktopTabs(copy);
  };

  const toggleDesktopTab = (tabId: string) => {
    const choice = DESKTOP_NAV_CHOICES.find((c) => c.id === tabId);
    if (choice?.locked) return;
    if (currentDesktopVisibleIds.includes(tabId)) {
      updateDesktopTabs(currentDesktopVisibleIds.filter((id) => id !== tabId));
    } else {
      updateDesktopTabs([...currentDesktopVisibleIds, tabId]);
    }
  };

  const currentDefaultRoute =
    LEGACY_NAV_ALIAS[story.navConfig?.defaultRoute ?? ''] ??
    story.navConfig?.defaultRoute ??
    'overview';

  const assignedCoreCount = (['membership', 'ownership', 'location', 'participation'] as RoleName[]).filter(
    (r) => Boolean(story.roleMap[r]),
  ).length;

  return (
    <>
      {(renderMode === 'both' || renderMode === 'shortcuts') && (
      <StudioAccordionSection
        emoji="⌨️"
        title="Shortcut Roles & Custom Actions"
        subtitle="1-tap capture shortcuts and default membership, location & item roles"
        meta={`${assignedCoreCount}/4 roles${customShortcuts.length > 0 ? ` · ${customShortcuts.length} custom` : ''}`}
        open={shortcutsOpen}
        onToggle={onToggleShortcuts}
      >
        <p className="text-xs text-[var(--muted)] -mt-1">
          Map built-in formula shortcuts, inspect kind capabilities, and define your own 1-tap
          Capture shortcuts.
        </p>

        {/* Built-in canonical shortcut roles (searchable!) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {(['membership', 'ownership', 'location', 'participation'] as RoleName[]).map((role) => {
            const assignedId = story.roleMap[role] ?? '';
            return (
              <div
                key={role}
                className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text)]">
                    {CORE_ROLE_META[role].label}
                  </span>
                  {assignedId && onOpenCaptureWithRelation && (
                    <button
                      type="button"
                      onClick={() => onOpenCaptureWithRelation(assignedId)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <Zap className="h-3 w-3" />
                      Use
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-[var(--muted)]">
                  {CORE_ROLE_META[role].hint}
                </span>
                <SearchableOptionSelect
                  value={assignedId}
                  onChange={(nextId) =>
                    onUpdateStory({
                      roleMap: { ...story.roleMap, [role]: nextId || null },
                    })
                  }
                  options={relOptions}
                  placeholder="(Unassigned)"
                  searchPlaceholder={`Search relation for ${role}…`}
                  ariaLabel={`Assign ${role} shortcut role`}
                  allowClear
                />
              </div>
            );
          })}
        </div>

        {/* Live Kind Capability Summary */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2 text-xs">
          <div className="font-semibold text-[var(--text)]">Kind Capability Shortcuts</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { title: 'Places / Settings', items: placeKinds },
              { title: 'Timeline Events', items: timelineKinds },
              { title: 'Groups / Factions', items: groupKinds },
            ].map((grp) => (
              <div key={grp.title} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  {grp.title} ({grp.items.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {grp.items.length === 0 ? (
                    <span className="text-[11px] text-[var(--muted)]">None configured</span>
                  ) : (
                    grp.items.map((k) => (
                      <span
                        key={k.id}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px]"
                      >
                        <span style={{ color: k.color }} className="font-mono font-bold">
                          {k.sigil}
                        </span>
                        <span className="text-[var(--text)]">{k.name}</span>
                        {onOpenCaptureCreateKind && (
                          <button
                            type="button"
                            onClick={() => onOpenCaptureCreateKind(k.id)}
                            title={`Create ${k.name} in Capture`}
                            aria-label={`Create ${k.name} in Capture`}
                            className="text-[var(--accent)] hover:opacity-80 cursor-pointer ml-0.5"
                          >
                            +
                          </button>
                        )}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Custom 1-tap Capture Shortcuts */}
        <div className="border-t border-[var(--border)] pt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="font-semibold text-[var(--text)]">
                Custom Tap Shortcuts ({customShortcuts.length})
              </span>
            </div>
            {customShortcuts.length > 1 && (
              <SearchInput
                value={shortcutSearch}
                onChange={setShortcutSearch}
                placeholder="Filter shortcuts…"
                ariaLabel="Filter custom shortcuts"
                size="sm"
                surface="surface-2"
                className="w-44"
                count={
                  shortcutSearch.trim()
                    ? { shown: filteredShortcuts.length, total: customShortcuts.length }
                    : undefined
                }
              />
            )}
          </div>

          {filteredShortcuts.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {filteredShortcuts.map((sc) => {
                const relName = sc.relationTypeId
                  ? activeRelations.find((r) => r.id === sc.relationTypeId)?.name
                  : null;
                const kindName = sc.kindId
                  ? kinds.find((k) => k.id === sc.kindId)?.name
                  : null;
                return (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sc.color || 'var(--accent)' }}
                      />
                      <span className="font-semibold text-[var(--text)] truncate">{sc.name}</span>
                      <span className="text-[11px] text-[var(--muted)] truncate">
                        → {relName ? relName : `Create ${kindName ?? 'Entry'}`}
                        {sc.defaultRole ? ` (as "${sc.defaultRole}")` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {sc.relationTypeId && onOpenCaptureWithRelation && (
                        <button
                          type="button"
                          onClick={() => onOpenCaptureWithRelation(sc.relationTypeId!)}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Use
                        </button>
                      )}
                      {!sc.relationTypeId && sc.kindId && onOpenCaptureCreateKind && (
                        <button
                          type="button"
                          onClick={() => onOpenCaptureCreateKind(sc.kindId!)}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Create
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveShortcut(sc.id)}
                        aria-label={`Remove shortcut ${sc.name}`}
                        className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Custom Shortcut builder */}
          <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Shortcut label (e.g. Sworn Ally, New Potion)…"
                aria-label="Custom shortcut label"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewMode('relation');
                    setNewRelationId(activeRelations[0]?.id ?? '');
                  }}
                  className={`flex-1 rounded-md py-1 text-xs font-semibold cursor-pointer ${
                    newMode === 'relation'
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Relation action
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewMode('kind');
                    setNewKindId(kinds[0]?.id ?? '');
                  }}
                  className={`flex-1 rounded-md py-1 text-xs font-semibold cursor-pointer ${
                    newMode === 'kind'
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  Create kind
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {newMode === 'relation' ? (
                <>
                  <SearchableOptionSelect
                    value={newRelationId}
                    onChange={setNewRelationId}
                    options={relOptions}
                    placeholder="Pick relation…"
                    searchPlaceholder="Search relations…"
                    ariaLabel="Custom shortcut relation"
                  />
                  <SearchableOptionSelect
                    value={newKindId}
                    onChange={setNewKindId}
                    options={kindOptions}
                    placeholder="Any subject kind"
                    searchPlaceholder="Limit to subject kind…"
                    ariaLabel="Limit custom shortcut to kind"
                    allowClear
                  />
                </>
              ) : (
                <SearchableOptionSelect
                  value={newKindId}
                  onChange={setNewKindId}
                  options={kindOptions}
                  placeholder="Pick kind to create…"
                  searchPlaceholder="Search kinds…"
                  ariaLabel="Custom shortcut kind"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {newMode === 'relation' ? (
                <input
                  type="text"
                  value={newDefaultRole}
                  onChange={(e) => setNewDefaultRole(e.target.value)}
                  placeholder="Default role / note (optional)"
                  aria-label="Default role for shortcut"
                  className="flex-1 min-w-[150px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                />
              ) : (
                <span className="text-[11px] text-[var(--muted)]">
                  Opens New Entry directly for this kind
                </span>
              )}
              <div className="flex items-center gap-1.5">
                {SHORTCUT_COLORS.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    aria-label={`Shortcut color ${c}`}
                    style={{ backgroundColor: c }}
                    className={`h-4 w-4 rounded-full cursor-pointer ${
                      newColor === c ? 'ring-2 ring-offset-1 ring-[var(--text)]' : ''
                    }`}
                  />
                ))}
                <button
                  type="button"
                  onClick={handleAddShortcut}
                  disabled={!newName.trim()}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      </StudioAccordionSection>
      )}

      {/* Navigation Bar & Default View Customization */}
      {(renderMode === 'both' || renderMode === 'nav') && (
      <StudioAccordionSection
        emoji="🧭"
        title="Navigation & Default View"
        subtitle="Pick which page opens first and show or hide workspace tabs"
        meta={`${currentDesktopVisibleIds.length} views · 3 groups`}
        open={mobileNavOpen}
        onToggle={onToggleMobileNav}
      >
        {/* Default Landing View */}
        <div className="space-y-1.5 text-xs">
          <div className="font-semibold text-[var(--text)]">Default Landing View</div>
          <p className="text-[11px] text-[var(--muted)]">
            Choose which workspace view opens first when switching to this story.
          </p>
          <div className="max-w-xs">
            <SearchableOptionSelect
              value={currentDefaultRoute}
              onChange={(nextRoute) =>
                onUpdateStory({
                  navConfig: {
                    ...(story.navConfig ?? {}),
                    defaultRoute: nextRoute || 'overview',
                  },
                })
              }
              options={DESKTOP_NAV_CHOICES.map((c) => ({
                value: c.id,
                label: c.label,
                sublabel: c.group,
              }))}
              allowClear={false}
              placeholder="Overview"
              searchPlaceholder="Search views…"
              ariaLabel="Default landing view"
            />
          </div>
        </div>

        {/* Desktop Sidebar Order & Visibility */}
        <div className="border-t border-[var(--border)] pt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text)]">Navigation Order & Visibility</div>
              <p className="text-[11px] text-[var(--muted)]">
                Reorder or hide views in the desktop sidebar and mobile grouped trays. Library and Studio stay pinned so you can always manage your workspace.
              </p>
            </div>
            {story.navConfig?.desktopTabs && (
              <button
                type="button"
                onClick={() =>
                  onUpdateStory({
                    navConfig: {
                      ...(story.navConfig ?? {}),
                      desktopTabs: undefined,
                    },
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {orderedDesktopRows.map((row) => {
              const visibleIdx = currentDesktopVisibleIds.indexOf(row.id);
              const visible = visibleIdx >= 0;
              return (
                <div
                  key={row.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                    visible
                      ? 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      : 'border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] opacity-70'
                  }`}
                >
                  <span className="font-medium truncate">
                    {row.label}
                    <span className="ml-1.5 text-[10px] font-normal text-[var(--muted)]">
                      · {row.group}
                      {row.locked ? ' (required)' : ''}
                    </span>
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {visible && (
                      <>
                        <button
                          type="button"
                          disabled={visibleIdx === 0}
                          onClick={() => moveDesktopTab(row.id, -1)}
                          aria-label={`Move ${row.label} up`}
                          className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={visibleIdx === currentDesktopVisibleIds.length - 1}
                          onClick={() => moveDesktopTab(row.id, 1)}
                          aria-label={`Move ${row.label} down`}
                          className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={row.locked}
                      onClick={() => toggleDesktopTab(row.id)}
                      aria-label={visible ? `Hide ${row.label}` : `Show ${row.label}`}
                      title={
                        row.locked
                          ? 'Always visible'
                          : visible
                            ? 'Visible in sidebar — click to hide'
                            : 'Hidden in sidebar — click to show'
                      }
                      className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-30 cursor-pointer"
                    >
                      {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile Bottom Bar */}
        <div className="border-t border-[var(--border)] pt-3 space-y-1.5 text-xs">
          <div className="font-semibold text-[var(--text)]">Mobile Bottom Bar</div>
          <p className="text-[11px] text-[var(--muted)]">
            Shows Overview alongside Explore, Record, and Workshop. Press and slide up on Explore,
            Record, or Workshop—then release on any tab above—to switch views smoothly. Tab order
            and visibility follow your Workspace list above.
          </p>
        </div>
      </StudioAccordionSection>
      )}
    </>
  );
}
