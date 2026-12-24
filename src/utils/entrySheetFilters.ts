/**
 * Pure, schema-agnostic Entry Sheet connection filtering, sorting, shared-links/path explorer,
 * and Overview discovery spotlights. Zero hardcoded Kinds, Fields, Statuses, or Relations.
 */
import type {
  ArcRecord,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { normalizeName } from '../engine/normalize';
import {
  findShortestPath,
  getActiveLinks,
  getVisibleEntrySnapshots,
  resolveMergedId,
} from '../engine/storyIndex';
import { clampChapterForSpoilerLock } from './temporalAnalytics';

export interface SheetConnectionItem {
  otherId: string;
  otherName: string;
  otherKind?: Kind;
  start: UnitNumber;
  end: UnitNumber | null;
  role?: string;
  certainty?: 'confirmed' | 'suspected';
  isPast?: boolean;
}

export type SheetConnectionSort = 'az' | 'recent' | 'first_joined' | 'role' | 'most_connected';

export interface SheetConnectionFilterState {
  search: string;
  kindId: string;
  role: string;
  status: 'all' | 'active' | 'inactive';
  certainty: 'all' | 'confirmed' | 'suspected';
  temporal: 'current' | 'past' | 'all';
  fieldId: string;
  fieldValue: string;
  arcId: string;
  sort: SheetConnectionSort;
}

export const DEFAULT_SHEET_CONNECTION_FILTER: SheetConnectionFilterState = {
  search: '',
  kindId: '',
  role: '',
  status: 'all',
  certainty: 'all',
  temporal: 'current',
  fieldId: '',
  fieldValue: '',
  arcId: '',
  sort: 'az',
};

export interface SheetFilterContext {
  snapshotsById: Map<string, EntrySnapshot>;
  degreeById: Map<string, number>;
  arcs: ArcRecord[];
}

export function isConnectionFilterActive(f: SheetConnectionFilterState): boolean {
  return Boolean(
    f.search.trim() ||
      f.kindId ||
      f.role ||
      f.status !== 'all' ||
      f.certainty !== 'all' ||
      f.temporal !== 'current' ||
      (f.fieldId && f.fieldValue) ||
      f.arcId ||
      f.sort !== 'az',
  );
}

export function collectConnectionSectionFacets(
  items: SheetConnectionItem[],
  pastItems: SheetConnectionItem[],
  ctx: SheetFilterContext,
): {
  kinds: Kind[];
  roles: string[];
  filterableFields: Array<{ id: string; label: string; values: string[] }>;
} {
  const combined = [...items, ...pastItems];
  const kindMap = new Map<string, Kind>();
  const roleSet = new Set<string>();
  const fieldValues = new Map<string, { label: string; values: Set<string> }>();

  for (const it of combined) {
    if (it.otherKind) kindMap.set(it.otherKind.id, it.otherKind);
    if (it.role && it.role.trim()) roleSet.add(it.role.trim());
    const snap = ctx.snapshotsById.get(it.otherId);
    if (snap) {
      for (const f of snap.kind.fields) {
        if (f.archived || (f.type !== 'choice' && f.type !== 'entry' && f.type !== 'text')) continue;
        const val = snap.fields[f.id]?.value?.trim();
        if (!val) continue;
        const bucket = fieldValues.get(f.id) ?? { label: f.label, values: new Set<string>() };
        bucket.values.add(val);
        fieldValues.set(f.id, bucket);
      }
    }
  }

  const filterableFields = Array.from(fieldValues.entries())
    .filter(([, b]) => b.values.size >= 1 && b.values.size <= 40)
    .map(([id, b]) => ({
      id,
      label: b.label,
      values: Array.from(b.values).sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return {
    kinds: Array.from(kindMap.values()).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)),
    roles: Array.from(roleSet).sort((a, b) => a.localeCompare(b)),
    filterableFields,
  };
}

export function filterAndSortConnectionItems(
  currentItems: SheetConnectionItem[],
  pastItems: SheetConnectionItem[],
  filter: SheetConnectionFilterState,
  ctx: SheetFilterContext,
): SheetConnectionItem[] {
  const source: SheetConnectionItem[] =
    filter.temporal === 'current'
      ? currentItems.map((i) => ({ ...i, isPast: false }))
      : filter.temporal === 'past'
        ? pastItems.map((i) => ({ ...i, isPast: true }))
        : [
            ...currentItems.map((i) => ({ ...i, isPast: false })),
            ...pastItems.map((i) => ({ ...i, isPast: true })),
          ];

  const normQ = normalizeName(filter.search);
  const normRole = normalizeName(filter.role);
  const normFieldVal = normalizeName(filter.fieldValue);
  const arc = filter.arcId ? ctx.arcs.find((a) => a.id === filter.arcId) ?? null : null;

  const filtered = source.filter((item) => {
    if (filter.kindId && item.otherKind?.id !== filter.kindId) return false;
    if (normRole && normalizeName(item.role ?? '') !== normRole) return false;
    if (filter.certainty !== 'all') {
      const cert = item.certainty ?? 'confirmed';
      if (cert !== filter.certainty) return false;
    }
    const snap = ctx.snapshotsById.get(item.otherId);
    if (filter.status === 'active' && snap?.statusInactive) return false;
    if (filter.status === 'inactive' && !snap?.statusInactive) return false;
    if (filter.fieldId && normFieldVal) {
      const val = snap?.fields[filter.fieldId]?.value ?? '';
      if (normalizeName(val) !== normFieldVal) return false;
    }
    if (arc && (item.start < arc.from || item.start > arc.to)) return false;
    if (normQ) {
      const hay = normalizeName(
        `${item.otherName} ${item.role ?? ''} ${item.otherKind?.name ?? ''} ${snap?.status ?? ''}`,
      );
      if (!hay.includes(normQ)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (filter.sort === 'recent') {
      const aLast = ctx.snapshotsById.get(a.otherId)?.lastSeen ?? a.start;
      const bLast = ctx.snapshotsById.get(b.otherId)?.lastSeen ?? b.start;
      return bLast - aLast || a.otherName.localeCompare(b.otherName);
    }
    if (filter.sort === 'first_joined') {
      return a.start - b.start || a.otherName.localeCompare(b.otherName);
    }
    if (filter.sort === 'role') {
      return (a.role || 'zzz').localeCompare(b.role || 'zzz') || a.otherName.localeCompare(b.otherName);
    }
    if (filter.sort === 'most_connected') {
      const aDeg = ctx.degreeById.get(a.otherId) ?? 0;
      const bDeg = ctx.degreeById.get(b.otherId) ?? 0;
      return bDeg - aDeg || a.otherName.localeCompare(b.otherName);
    }
    return a.otherName.localeCompare(b.otherName);
  });

  return filtered;
}

export interface SharedConnectionsResult {
  connected: boolean;
  pathSteps: Array<{
    fromId: string;
    fromName: string;
    toId: string;
    toName: string;
    relationName: string;
    relationColor: string;
  }>;
  sharedNeighbors: Array<{
    entryId: string;
    name: string;
    kindName: string;
    kindColor: string;
    kindSigil: string;
    relFromA: string;
    relFromB: string;
  }>;
}

export function computeSharedConnectionsAndPath(
  entryAId: string,
  entryBId: string,
  story: Story,
  kinds: Kind[],
  relationTypes: RelationType[],
  entries: Entry[],
  index: CompiledStoryIndex,
): SharedConnectionsResult {
  const ch = clampChapterForSpoilerLock(story, story.viewChapter);
  const aId = resolveMergedId(index, entryAId, ch);
  const bId = resolveMergedId(index, entryBId, ch);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));

  const activeLinks = getActiveLinks(index, ch);
  const neighborsA = new Map<string, string>();
  const neighborsB = new Map<string, string>();

  for (const l of activeLinks) {
    const rel = relsById.get(l.relationTypeId);
    const label = rel?.name ?? 'Linked';
    if (l.fromId === aId && l.toId !== aId) neighborsA.set(l.toId, label);
    else if (l.toId === aId && l.fromId !== aId) neighborsA.set(l.fromId, rel?.reverseName || label);

    if (l.fromId === bId && l.toId !== bId) neighborsB.set(l.toId, label);
    else if (l.toId === bId && l.fromId !== bId) neighborsB.set(l.fromId, rel?.reverseName || label);
  }

  const sharedNeighbors: SharedConnectionsResult['sharedNeighbors'] = [];
  for (const [nbId, relFromA] of neighborsA.entries()) {
    if (nbId === bId || !neighborsB.has(nbId)) continue;
    const ent = entriesById.get(nbId);
    if (!ent || ent.deletedAt !== null) continue;
    const k = kindsById.get(ent.kindId);
    sharedNeighbors.push({
      entryId: ent.id,
      name: ent.name,
      kindName: k?.name ?? '',
      kindColor: k?.color ?? '#64748B',
      kindSigil: k?.sigil ?? '',
      relFromA,
      relFromB: neighborsB.get(nbId)!,
    });
  }
  sharedNeighbors.sort((x, y) => x.name.localeCompare(y.name));

  const rawPath = findShortestPath(index, aId, bId, ch);
  if (!rawPath || rawPath.length === 0) {
    return { connected: aId === bId, pathSteps: [], sharedNeighbors };
  }

  const pathSteps = rawPath.slice(0, 6).map((step) => {
    const rel = relsById.get(step.link.relationTypeId);
    const fromId = step.forward ? step.link.fromId : step.link.toId;
    const toId = step.forward ? step.link.toId : step.link.fromId;
    return {
      fromId,
      fromName: entriesById.get(fromId)?.name ?? fromId,
      toId,
      toName: entriesById.get(toId)?.name ?? toId,
      relationName: step.forward
        ? (rel?.name ?? 'Linked')
        : (rel?.reverseName || rel?.name || 'Linked'),
      relationColor: rel?.color ?? '#64748B',
    };
  });

  return { connected: true, pathSteps, sharedNeighbors };
}

export interface DiscoverySpotlights {
  risingEntries: Array<{
    entryId: string;
    name: string;
    kindName: string;
    kindColor: string;
    pictureId: string | null;
    recentUpdates: number;
    lastSeen: UnitNumber;
  }>;
  bridgeEntries: Array<{
    entryId: string;
    name: string;
    kindName: string;
    kindColor: string;
    pictureId: string | null;
    connectedKinds: number;
    degree: number;
  }>;
  totalDiscovered: number;
}

export function computeDiscoverySpotlights(
  story: Story,
  kinds: Kind[],
  entries: Entry[],
  index: CompiledStoryIndex,
  lookbackChapters = 15,
): DiscoverySpotlights {
  const ch = clampChapterForSpoilerLock(story, story.viewChapter);
  const snaps = getVisibleEntrySnapshots(index, entries, kinds, ch, { showFuture: false });
  const snapsById = new Map(snaps.map((s) => [s.entry.id, s]));

  // Rising: entries with the most log activity in the last N chapters
  const minCh = Math.max(0, ch - lookbackChapters);
  const opCount = new Map<string, number>();
  for (const op of index.opsByChapter) {
    if (op.chapter < minCh || op.chapter > ch) continue;
    if (op.entryId) opCount.set(op.entryId, (opCount.get(op.entryId) ?? 0) + 1);
    if (op.targetId) opCount.set(op.targetId, (opCount.get(op.targetId) ?? 0) + 1);
  }
  const risingEntries = snaps
    .map((s) => ({
      entryId: s.entry.id,
      name: s.name,
      kindName: s.kind.name,
      kindColor: s.kind.color,
      pictureId: s.pictureId,
      recentUpdates: opCount.get(s.entry.id) ?? 0,
      lastSeen: s.lastSeen,
    }))
    .filter((r) => r.recentUpdates > 0)
    .sort((a, b) => b.recentUpdates - a.recentUpdates || b.lastSeen - a.lastSeen)
    .slice(0, 6);

  // Key Bridges: entries connecting the widest diversity of neighbor Kinds & total links
  const activeLinks = getActiveLinks(index, ch);
  const neighborKinds = new Map<string, Set<string>>();
  const degree = new Map<string, number>();
  for (const l of activeLinks) {
    degree.set(l.fromId, (degree.get(l.fromId) ?? 0) + 1);
    degree.set(l.toId, (degree.get(l.toId) ?? 0) + 1);
    const toSnap = snapsById.get(l.toId);
    const fromSnap = snapsById.get(l.fromId);
    if (toSnap) {
      const s = neighborKinds.get(l.fromId) ?? new Set<string>();
      s.add(toSnap.kind.id);
      neighborKinds.set(l.fromId, s);
    }
    if (fromSnap) {
      const s = neighborKinds.get(l.toId) ?? new Set<string>();
      s.add(fromSnap.kind.id);
      neighborKinds.set(l.toId, s);
    }
  }

  const bridgeEntries = snaps
    .map((s) => ({
      entryId: s.entry.id,
      name: s.name,
      kindName: s.kind.name,
      kindColor: s.kind.color,
      pictureId: s.pictureId,
      connectedKinds: neighborKinds.get(s.entry.id)?.size ?? 0,
      degree: degree.get(s.entry.id) ?? 0,
    }))
    .filter((b) => b.degree >= 2)
    .sort((a, b) => b.connectedKinds - a.connectedKinds || b.degree - a.degree)
    .slice(0, 6);

  return {
    risingEntries,
    bridgeEntries,
    totalDiscovered: snaps.length,
  };
}
