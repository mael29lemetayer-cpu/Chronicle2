import type { Kind, KindField, RelationType } from '../types/chronicle';
import { normalizeName } from '../engine/normalize';

export type BuiltinCaptureActionId =
  | 'desc'
  | 'alias'
  | 'rename'
  | 'portrait'
  | 'quote'
  | 'note'
  | 'event'
  | 'seen'
  | 'identity';

export type CaptureActionGroup = 'fields' | 'relations' | 'identity' | 'notes';

export interface ResolvedCaptureAction {
  /** Canonical action ID stored in `Kind.captureLayout`: `field:<id>`, `rel:<id>`, or core id */
  id: string;
  kind: 'field' | 'relation' | 'core';
  group: CaptureActionGroup;
  label: string;
  field?: KindField;
  relation?: RelationType;
  coreAction?: BuiltinCaptureActionId;
  color?: string;
  /** True when enabled in curated Quick mode (Studio captureLayout / showOnCapture) */
  pinned?: boolean;
  /** Searchable keywords (phrases, reverse names, aliases) */
  keywords?: string[];
}

export interface GroupedCaptureActions {
  group: CaptureActionGroup;
  title: string;
  items: ResolvedCaptureAction[];
}

const CORE_ACTION_LABELS: Record<BuiltinCaptureActionId, string> = {
  desc: 'Description',
  alias: 'Alias',
  rename: 'Update Name',
  portrait: 'Portrait',
  quote: 'Quote',
  note: 'Note',
  event: 'Event',
  seen: 'Seen Here',
  identity: 'Identity',
};

const GROUP_TITLES: Record<CaptureActionGroup, string> = {
  fields: 'Attributes & Fields',
  relations: 'Connections & Location',
  identity: 'Identity & Media',
  notes: 'Story, Notes & Events',
};

const GROUP_ORDER: CaptureActionGroup[] = ['fields', 'relations', 'identity', 'notes'];

/**
 * Normalizes legacy action IDs used in built-in templates (`describe` -> `desc`).
 */
export function normalizeCaptureActionId(rawId: string): string {
  const clean = rawId.trim();
  if (clean === 'describe') return 'desc';
  return clean;
}

function isRelationCompatibleWithKind(kind: Kind, rel: RelationType): boolean {
  return (
    rel.allowedSourceKindIds.length === 0 ||
    rel.allowedSourceKindIds.includes(kind.id) ||
    (!rel.directed &&
      (rel.allowedTargetKindIds.length === 0 || rel.allowedTargetKindIds.includes(kind.id)))
  );
}

/**
 * Computes curated Tap Capture actions for a Kind (fields with showOnCapture,
 * compatible relations with showOnCapture, and core entry actions).
 */
export function getAvailableCaptureActions(
  kind: Kind,
  relationTypes: RelationType[],
): ResolvedCaptureAction[] {
  const out: ResolvedCaptureAction[] = [];

  for (const field of kind.fields) {
    if (field.archived || !field.showOnCapture) continue;
    out.push({
      id: `field:${field.id}`,
      kind: 'field',
      group: 'fields',
      label: field.label,
      field,
      pinned: true,
      keywords: [field.label, field.type],
    });
  }

  for (const rel of relationTypes) {
    if (rel.archived || !rel.showOnCapture) continue;
    if (!isRelationCompatibleWithKind(kind, rel)) continue;
    out.push({
      id: `rel:${rel.id}`,
      kind: 'relation',
      group: 'relations',
      label: rel.captureLabel || rel.name,
      relation: rel,
      color: rel.color,
      pinned: true,
      keywords: [rel.name, rel.reverseName, rel.captureLabel ?? '', ...rel.phrases].filter(Boolean),
    });
  }

  const coreOrder: Array<{ id: BuiltinCaptureActionId; group: CaptureActionGroup; keywords: string[] }> = [
    { id: 'rename', group: 'identity', keywords: ['rename', 'name', 'reveal', 'identity', 'change name'] },
    { id: 'alias', group: 'identity', keywords: ['alias', 'nickname', 'title', 'aka'] },
    { id: 'portrait', group: 'identity', keywords: ['portrait', 'picture', 'image', 'photo', 'avatar', 'gallery'] },
    { id: 'desc', group: 'notes', keywords: ['description', 'bio', 'summary', 'appearance', 'describe'] },
    { id: 'quote', group: 'notes', keywords: ['quote', 'dialogue', 'line', 'speech'] },
    { id: 'note', group: 'notes', keywords: ['note', 'memo', 'observation', 'theory'] },
    { id: 'event', group: 'notes', keywords: ['event', 'scene', 'milestone', 'timeline', 'happened'] },
    { id: 'seen', group: 'notes', keywords: ['seen'] },
  ];
  for (const core of coreOrder) {
    out.push({
      id: core.id,
      kind: 'core',
      group: core.group,
      label: CORE_ACTION_LABELS[core.id],
      coreAction: core.id,
      pinned: true,
      keywords: core.keywords,
    });
  }

  return out;
}

/**
 * Resolves the ordered, enabled Tap Capture actions for a Kind according to
 * `kind.captureLayout`. When `captureLayout` is empty, returns all curated
 * actions in default order. Unknown/deleted action IDs are silently skipped.
 */
export function resolveOrderedCaptureActions(
  kind: Kind,
  relationTypes: RelationType[],
): ResolvedCaptureAction[] {
  const available = getAvailableCaptureActions(kind, relationTypes);
  if (!kind.captureLayout || kind.captureLayout.length === 0) {
    return available;
  }

  const byId = new Map(available.map((a) => [a.id, a]));
  const ordered: ResolvedCaptureAction[] = [];
  const seen = new Set<string>();

  for (const raw of kind.captureLayout) {
    const id = normalizeCaptureActionId(raw);
    if (seen.has(id)) continue;
    const match = byId.get(id);
    if (match) {
      ordered.push(match);
      seen.add(id);
    }
  }

  // Always ensure newly added built-in actions (rename, portrait, event) remain reachable even on legacy captureLayouts
  for (const modernCore of ['rename', 'portrait', 'event'] as const) {
    if (!seen.has(modernCore)) {
      const match = byId.get(modernCore);
      if (match) {
        ordered.push(match);
        seen.add(modernCore);
      }
    }
  }

  return ordered.length > 0 ? ordered : available;
}

/**
 * Returns the complete catalog of every possible chapter-stamped update for a Kind:
 * all non-archived fields, all compatible non-archived relations, and all core actions,
 * annotated with `pinned: true` if included in the Kind's curated Quick layout.
 */
export function getCompleteCaptureCatalog(
  kind: Kind,
  relationTypes: RelationType[],
  opts?: {
    allowQuotes?: boolean;
    allowPortrait?: boolean;
    allowEvents?: boolean;
  },
): ResolvedCaptureAction[] {
  const curated = resolveOrderedCaptureActions(kind, relationTypes);
  const pinnedIds = new Set(curated.map((a) => a.id));
  const out: ResolvedCaptureAction[] = [];
  const seen = new Set<string>();

  const pushIfValid = (act: ResolvedCaptureAction) => {
    if (seen.has(act.id)) return;
    if (act.coreAction === 'seen') return;
    if (act.coreAction === 'quote' && opts?.allowQuotes === false) return;
    if (act.coreAction === 'portrait' && opts?.allowPortrait === false) return;
    if (act.coreAction === 'event' && opts?.allowEvents === false) return;
    seen.add(act.id);
    out.push(act);
  };

  // 1. Add curated items first to respect Studio ordering
  for (const act of curated) {
    pushIfValid({ ...act, pinned: true });
  }

  // 2. Append any remaining non-archived fields not in Quick layout
  for (const field of kind.fields) {
    if (field.archived) continue;
    const id = `field:${field.id}`;
    pushIfValid({
      id,
      kind: 'field',
      group: 'fields',
      label: field.label,
      field,
      pinned: pinnedIds.has(id),
      keywords: [field.label, field.type, 'field', 'attribute'],
    });
  }

  // 3. Append any remaining compatible non-archived relations not in Quick layout
  for (const rel of relationTypes) {
    if (rel.archived) continue;
    if (!isRelationCompatibleWithKind(kind, rel)) continue;
    const id = `rel:${rel.id}`;
    pushIfValid({
      id,
      kind: 'relation',
      group: 'relations',
      label: rel.captureLabel || rel.name,
      relation: rel,
      color: rel.color,
      pinned: pinnedIds.has(id),
      keywords: [
        rel.name,
        rel.reverseName,
        rel.captureLabel ?? '',
        ...rel.phrases,
        'link',
        'connection',
        'relation',
      ].filter(Boolean),
    });
  }

  // 4. Append any remaining core actions not in Quick layout
  for (const act of getAvailableCaptureActions(kind, relationTypes)) {
    if (act.kind !== 'core') continue;
    pushIfValid({ ...act, pinned: pinnedIds.has(act.id) });
  }

  return out;
}

/**
 * Filters and groups the Capture catalog for Tap mode:
 * - When `query` is non-empty, searches across the ENTIRE catalog (including unpinned items).
 * - When `query` is empty and `!showAll`, displays pinned (Quick) actions.
 * - When `showAll` is true, displays every available update grouped cleanly by category.
 */
export function filterAndGroupCaptureActions(
  catalog: ResolvedCaptureAction[],
  opts: { showAll: boolean; query: string },
): {
  groups: GroupedCaptureActions[];
  hiddenCount: number;
  totalCount: number;
  visibleCount: number;
} {
  const q = normalizeName(opts.query);
  const pinnedCount = catalog.filter((a) => a.pinned).length;
  const hiddenCount = Math.max(0, catalog.length - pinnedCount);

  const filtered = catalog.filter((act) => {
    if (!q && !opts.showAll && !act.pinned) return false;
    if (!q) return true;
    const haystack = [act.label, GROUP_TITLES[act.group], ...(act.keywords ?? [])]
      .map(normalizeName)
      .join(' ');
    return haystack.includes(q);
  });

  const groups: GroupedCaptureActions[] = [];
  for (const groupKey of GROUP_ORDER) {
    const items = filtered.filter((a) => a.group === groupKey);
    if (items.length > 0) {
      groups.push({
        group: groupKey,
        title: GROUP_TITLES[groupKey],
        items,
      });
    }
  }

  return {
    groups,
    hiddenCount,
    totalCount: catalog.length,
    visibleCount: filtered.length,
  };
}

/**
 * Toggles an action ID on/off inside a Kind's `captureLayout` list.
 * If `captureLayout` was previously empty (meaning "all enabled"), initializes it
 * from all available actions first so unchecking one hides only that action.
 */
export function toggleCaptureLayoutAction(
  kind: Kind,
  relationTypes: RelationType[],
  actionId: string,
): string[] {
  const normalizedTarget = normalizeCaptureActionId(actionId);
  const current =
    kind.captureLayout && kind.captureLayout.length > 0
      ? kind.captureLayout.map(normalizeCaptureActionId)
      : getAvailableCaptureActions(kind, relationTypes).map((a) => a.id);

  if (current.includes(normalizedTarget)) {
    return current.filter((id) => id !== normalizedTarget);
  }
  return [...current, normalizedTarget];
}

/**
 * Moves an enabled action up or down in a Kind's `captureLayout`.
 */
export function moveCaptureLayoutAction(
  kind: Kind,
  relationTypes: RelationType[],
  actionId: string,
  direction: -1 | 1,
): string[] {
  const normalizedTarget = normalizeCaptureActionId(actionId);
  const current =
    kind.captureLayout && kind.captureLayout.length > 0
      ? kind.captureLayout.map(normalizeCaptureActionId)
      : getAvailableCaptureActions(kind, relationTypes).map((a) => a.id);

  const idx = current.indexOf(normalizedTarget);
  const nextIdx = idx + direction;
  if (idx < 0 || nextIdx < 0 || nextIdx >= current.length) return current;
  const copy = current.slice();
  [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
  return copy;
}

export interface CaptureActiveLinkLike {
  direction: 'out' | 'in';
  rel: Pick<RelationType, 'name' | 'reverseName' | 'phrases' | 'directed'>;
  other: { id: string; name: string };
  link: { role?: string; note?: string };
}

/**
 * Selects active links relevant to a subject in Tap Capture:
 * includes all outgoing links plus incoming undirected (symmetric) links
 * so mutual relations (e.g., allied with, rival of) can be updated or ended from either entry.
 */
export function selectCaptureActiveLinks<T extends CaptureActiveLinkLike>(items: T[]): T[] {
  return items.filter((item) => item.direction === 'out' || !item.rel.directed);
}

/**
 * Filters Tap Capture active links across target display name, canonical name,
 * relation name/reverse name/phrases, role, and note with zero truncation.
 */
export function filterActiveLinksForCapture<T extends CaptureActiveLinkLike>(
  items: T[],
  query: string,
  resolveDisplayName?: (entryId: string, fallbackName: string) => string,
): T[] {
  const q = normalizeName(query);
  if (!q) return items;

  return items.filter((item) => {
    const displayName = resolveDisplayName
      ? resolveDisplayName(item.other.id, item.other.name)
      : item.other.name;
    const haystack = [
      displayName,
      item.other.name,
      item.rel.name,
      item.rel.reverseName,
      ...item.rel.phrases,
      item.link.role ?? '',
      item.link.note ?? '',
    ]
      .filter(Boolean)
      .map(normalizeName)
      .join(' ');
    return haystack.includes(q);
  });
}

