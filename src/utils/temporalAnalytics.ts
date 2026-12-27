/**
 * Pure, zero-AI Temporal & Reading Analytics Engine for Chronicle.
 * Powers Spoiler Lock, Chapter Fog of War, "Previously On..." Recaps,
 * Chapter Cast Strips, Entry & World Before/After Diffs, Swimlanes, and Absence Detection.
 * Zero hardcoded genre, kind, field, or relation literals.
 */
import type {
  ActiveLinkView,
  ArcRecord,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  EventRecord,
  Kind,
  RelationType,
  Story,
  StoryWorkspaceSettings,
  UnitNumber,
} from '../types/chronicle';
import {
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
  resolveMergedId,
} from '../engine/storyIndex';
import { getLocationKindIds } from './kindCapabilities';
import { censorEndChapter, formatUnitLabel } from '../engine/normalize';

export const DEFAULT_WORKSPACE_SETTINGS: StoryWorkspaceSettings = {
  spoilerLocked: false,
  spoilerMaxChapter: null,
  fogOfWarMode: 'off',
  defaultOpenBehavior: 'peek',
  enableHoverPreviews: true,
  enableEditorialBanners: true,
  libraryViewByKind: {},
  boardGroupByKind: {},
  recapLookbackChapters: 5,
  overviewWidgets: {
    heroBanner: true,
    recap: true,
    chapterCast: true,
    quickMap: true,
    pinnedFavorites: true,
    recentChanges: true,
  },
  storyCoverMediaId: null,
  swimlaneKindIds: [],
};

export function getEffectiveWorkspaceSettings(story: Story): StoryWorkspaceSettings {
  const ws = story.workspaceSettings;
  return {
    ...DEFAULT_WORKSPACE_SETTINGS,
    ...ws,
    libraryViewByKind: { ...(ws?.libraryViewByKind ?? {}) },
    boardGroupByKind: { ...(ws?.boardGroupByKind ?? {}) },
    overviewWidgets: {
      ...DEFAULT_WORKSPACE_SETTINGS.overviewWidgets,
      ...(ws?.overviewWidgets ?? {}),
    },
    swimlaneKindIds: ws?.swimlaneKindIds ? [...ws.swimlaneKindIds] : [],
  };
}

/**
 * Determines whether Mindmap should include entries whose firstSeen > viewChapter.
 * - 'hide': always hides undiscovered entries (strict debut gate)
 * - 'dim': includes undiscovered entries so the canvas can ghost them at 28% opacity
 * - 'off': respects the global `showFutureEntries` preference (defaults to false,
 *   so scrubbing to Chapter 0 never leaks future entries from later chapters).
 */
export function shouldShowFutureNodesOnMindmap(
  fogMode: StoryWorkspaceSettings['fogOfWarMode'],
  showFutureEntries: boolean,
): boolean {
  if (fogMode === 'hide') return false;
  if (fogMode === 'dim') return true;
  return Boolean(showFutureEntries);
}

/**
 * Returns the hard chapter ceiling enforced when Spoiler Lock is enabled,
 * or the story's natural max chapter when unlocked.
 */
export function getEffectiveMaxChapter(
  story: Story,
  index: CompiledStoryIndex,
): UnitNumber {
  const naturalMax = Math.max(
    1,
    index.maxChapter,
    story.readingChapter,
    story.viewChapter,
    story.totalChapters ?? 0,
  );
  const ws = getEffectiveWorkspaceSettings(story);
  if (ws.spoilerLocked) {
    const cap = ws.spoilerMaxChapter ?? story.readingChapter;
    return Math.max(0, Math.min(naturalMax, cap));
  }
  return naturalMax;
}

/**
 * Steps the active Spoiler Lock ceiling by `delta` (e.g. -1 or +1) and computes
 * the matching `viewChapter` so readers stepping forward at their cap smoothly advance
 * while stepping backward clamps `viewChapter` safely inside the new cap.
 */
export function stepSpoilerLockChapter(
  story: Story,
  delta: number,
): { nextCap: UnitNumber; nextViewChapter: UnitNumber } {
  const ws = getEffectiveWorkspaceSettings(story);
  const currentCap = ws.spoilerMaxChapter ?? story.viewChapter;
  const maxCeiling =
    typeof story.totalChapters === 'number' && story.totalChapters > 0
      ? Math.max(story.totalChapters, currentCap)
      : Infinity;
  const rawNext = Number((currentCap + delta).toFixed(2));
  const nextCap = Math.max(0, Math.min(maxCeiling, rawNext));

  let nextViewChapter = story.viewChapter;
  if (delta > 0 && story.viewChapter >= currentCap) {
    nextViewChapter = nextCap;
  } else if (story.viewChapter > nextCap) {
    nextViewChapter = nextCap;
  }

  return { nextCap, nextViewChapter };
}

/**
 * Clamps any chapter request to the active Spoiler Lock ceiling if locked.
 */
export function clampChapterForSpoilerLock(
  story: Story,
  chapter: UnitNumber,
): UnitNumber {
  const ws = getEffectiveWorkspaceSettings(story);
  if (!ws.spoilerLocked) return Math.max(0, chapter);
  const cap = ws.spoilerMaxChapter ?? story.readingChapter;
  return Math.max(0, Math.min(chapter, cap));
}

/**
 * Resolves the earliest chapter an entry (or any entry merged into it) was seen.
 */
export function getEntryFirstSeenChapter(
  index: CompiledStoryIndex,
  entryId: string,
): UnitNumber | null {
  const tl = index.entryTimelines.get(entryId);
  if (!tl || tl.firstSeen === Infinity) return null;
  return tl.firstSeen;
}

/**
 * Determines whether an entry has been discovered on or before `chapter` (for Chapter Fog of War).
 */
export function isEntryDiscoveredAt(
  index: CompiledStoryIndex,
  entryId: string,
  chapter: UnitNumber,
): boolean {
  const resolved = resolveMergedId(index, entryId, chapter);
  const first = getEntryFirstSeenChapter(index, resolved);
  if (first === null) return true; // Undated structural/manual entry stays visible
  return first <= chapter;
}

export interface ChapterCastMember {
  entryId: string;
  name: string;
  kindId: string;
  kindName: string;
  color: string;
  activityCount: number;
  isFirstAppearance: boolean;
  activityHint: string;
  pictureId: string | null;
}

/**
 * Returns every entry actively appearing or mutated at `chapter` (or within `[chapter - window, chapter]`).
 */
export function getChapterCast(
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  chapter: UnitNumber,
  opts?: { windowChapters?: number; kindId?: string | null; limit?: number },
): ChapterCastMember[] {
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const minCh = Math.max(0, chapter - (opts?.windowChapters ?? 0));
  const counts = new Map<string, { count: number; hints: Set<string> }>();

  const bump = (rawId: string | null | undefined, hint: string) => {
    if (!rawId) return;
    const id = resolveMergedId(index, rawId, chapter);
    const ent = entriesById.get(id);
    if (!ent || ent.deletedAt !== null) return;
    if (opts?.kindId && ent.kindId !== opts.kindId) return;
    const cur = counts.get(id) ?? { count: 0, hints: new Set<string>() };
    cur.count += 1;
    cur.hints.add(hint);
    counts.set(id, cur);
  };

  for (const op of index.opsByChapter) {
    if (op.chapter < minCh) continue;
    if (op.chapter > chapter) break;
    if (op.op === 'SEEN') {
      const ids = op.payload.entryIds ?? (op.entryId ? [op.entryId] : []);
      for (const id of ids) bump(id, 'appeared');
    } else if (op.op === 'NEW') {
      bump(op.entryId, 'introduced');
    } else if (op.op === 'EVENT') {
      bump(op.entryId, 'event');
      if (op.payload.atId) bump(op.payload.atId, 'location');
    } else if (op.op === 'LINK' || op.op === 'UNLINK') {
      bump(op.entryId, op.op === 'LINK' ? 'linked' : 'unlinked');
      bump(op.targetId ?? op.payload.targetId, op.op === 'LINK' ? 'linked' : 'unlinked');
    } else if (op.op === 'SET' || op.op === 'ADD' || op.op === 'DROP' || op.op === 'DESC') {
      bump(op.entryId, 'updated');
    } else if (op.op === 'QUOTE') {
      bump(op.entryId, 'quoted');
    } else if (op.op === 'PICTURE') {
      bump(op.entryId, 'portrait');
    }
  }

  const out: ChapterCastMember[] = [];
  for (const [entryId, meta] of counts.entries()) {
    const snap = getEntrySnapshot(index, entriesById, kindsById, entryId, chapter, {
      showFuture: false,
    });
    if (!snap) continue;
    const isFirstAppearance = snap.firstSeen >= minCh && snap.firstSeen <= chapter;
    const hintOrder = ['introduced', 'event', 'linked', 'updated', 'quoted', 'appeared', 'location'];
    const bestHint = hintOrder.find((h) => meta.hints.has(h)) ?? 'active';
    out.push({
      entryId,
      name: snap.entry.name,
      kindId: snap.kind.id,
      kindName: snap.kind.name,
      color: snap.kind.color,
      activityCount: meta.count,
      isFirstAppearance,
      activityHint: isFirstAppearance ? 'First appearance' : bestHint,
      pictureId: snap.pictureId,
    });
  }

  out.sort((a, b) => {
    if (b.activityCount !== a.activityCount) return b.activityCount - a.activityCount;
    return a.name.localeCompare(b.name);
  });

  return opts?.limit ? out.slice(0, opts.limit) : out;
}

export interface RecapDigest {
  fromChapter: UnitNumber;
  toChapter: UnitNumber;
  newEntries: Array<{
    entryId: string;
    name: string;
    kindId: string;
    kindName: string;
    color: string;
    firstSeen: UnitNumber;
    summary: string;
  }>;
  movements: Array<{
    entryId: string;
    entryName: string;
    fromPlaceId?: string;
    fromPlaceName?: string;
    toPlaceId: string;
    toPlaceName: string;
    chapter: UnitNumber;
  }>;
  fieldChanges: Array<{
    entryId: string;
    entryName: string;
    kindColor: string;
    fieldLabel: string;
    before: string;
    after: string;
    chapter: UnitNumber;
  }>;
  newLinks: Array<{
    fromId: string;
    fromName: string;
    relationName: string;
    relationColor: string;
    toId: string;
    toName: string;
    role?: string;
    chapter: UnitNumber;
  }>;
  endedLinks: Array<{
    fromId: string;
    fromName: string;
    relationName: string;
    toId: string;
    toName: string;
    chapter: UnitNumber;
  }>;
  events: Array<{
    opId: string;
    entryId: string;
    entryName: string;
    title: string;
    chapter: UnitNumber;
    atName?: string;
  }>;
  activeCastCount: number;
  headlineSummary: string;
}

function getLocationRelIds(story: Story, kinds: Kind[], relationTypes: RelationType[]): Set<string> {
  const custom = story.atlasSettings?.locationRelationIds;
  if (custom && custom.length > 0) return new Set(custom);
  const out = new Set<string>();
  if (story.roleMap.location) out.add(story.roleMap.location);
  const locKindIds = getLocationKindIds(kinds, story, relationTypes);
  for (const r of relationTypes) {
    if (r.archived || r.hierarchy) continue;
    if (r.allowedTargetKindIds.some((k) => locKindIds.has(k))) {
      out.add(r.id);
    }
  }
  return out;
}

/**
 * Generates a deterministic "Previously On..." digest between `fromChapter` and `toChapter` (inclusive of changes after `fromChapter` up to `toChapter`).
 */
export function buildPreviouslyOnRecap(
  story: Story,
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  relationTypes: RelationType[],
  fromChapter: UnitNumber,
  toChapter: UnitNumber,
  opts?: { hideTheories?: boolean },
): RecapDigest {
  const startCh = Math.max(0, Math.min(fromChapter, toChapter));
  const endCh = Math.max(startCh, toChapter);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const locRelIds = getLocationRelIds(story, kinds, relationTypes);
  const hideTheories = opts?.hideTheories ?? false;

  const snapsBefore = new Map<string, EntrySnapshot>(
    getVisibleEntrySnapshots(index, entries, kinds, startCh, { hideTheories }).map((s) => [
      s.entry.id,
      s,
    ]),
  );
  const snapsAfter = new Map<string, EntrySnapshot>(
    getVisibleEntrySnapshots(index, entries, kinds, endCh, { hideTheories }).map((s) => [
      s.entry.id,
      s,
    ]),
  );

  // 1. Newly introduced entries (when startCh === endCh, include entries introduced at endCh)
  const newEntries: RecapDigest['newEntries'] = [];
  for (const [id, snap] of snapsAfter.entries()) {
    const isNewInRange =
      startCh === endCh
        ? snap.firstSeen === endCh
        : !snapsBefore.has(id) && snap.firstSeen > startCh && snap.firstSeen <= endCh;
    if (isNewInRange) {
      newEntries.push({
        entryId: id,
        name: snap.entry.name,
        kindId: snap.kind.id,
        kindName: snap.kind.name,
        color: snap.kind.color,
        firstSeen: snap.firstSeen,
        summary: snap.summary || snap.description.slice(0, 110),
      });
    }
  }
  newEntries.sort((a, b) => a.firstSeen - b.firstSeen || a.name.localeCompare(b.name));

  // 2. Name & Field changes
  const fieldChanges: RecapDigest['fieldChanges'] = [];
  for (const [id, afterSnap] of snapsAfter.entries()) {
    const beforeSnap = snapsBefore.get(id);
    if (!beforeSnap) continue;
    if (beforeSnap.name !== afterSnap.name) {
      const latestNameChange = afterSnap.nameHistory[afterSnap.nameHistory.length - 1];
      fieldChanges.push({
        entryId: id,
        entryName: afterSnap.name,
        kindColor: afterSnap.kind.color,
        fieldLabel: 'Name',
        before: beforeSnap.name,
        after: afterSnap.name,
        chapter: latestNameChange?.chapter ?? endCh,
      });
    }
    for (const field of afterSnap.kind.fields) {
      if (field.archived) continue;
      const beforeVal = beforeSnap.fields[field.id]?.value ?? '';
      const afterObj = afterSnap.fields[field.id];
      const afterVal = afterObj?.value ?? '';
      if (beforeVal !== afterVal && afterVal) {
        const latestHist = afterObj?.history[afterObj.history.length - 1];
        fieldChanges.push({
          entryId: id,
          entryName: afterSnap.entry.name,
          kindColor: afterSnap.kind.color,
          fieldLabel: field.label,
          before: beforeVal || '—',
          after: afterVal,
          chapter: latestHist?.chapter ?? endCh,
        });
      }
    }
  }
  fieldChanges.sort((a, b) => b.chapter - a.chapter || a.entryName.localeCompare(b.entryName));

  // 3. Link changes & Movements
  const linksBefore = getActiveLinks(index, startCh, { hideTheories });
  const linksAfter = getActiveLinks(index, endCh, { hideTheories });
  const linkKey = (l: ActiveLinkView) => `${l.fromId}|${l.relationTypeId}|${l.toId}`;
  const beforeMap = new Map(linksBefore.map((l) => [linkKey(l), l]));
  const afterMap = new Map(linksAfter.map((l) => [linkKey(l), l]));

  const prevLocByEntry = new Map<string, string>();
  for (const l of linksBefore) {
    if (locRelIds.has(l.relationTypeId)) prevLocByEntry.set(l.fromId, l.toId);
  }

  const movements: RecapDigest['movements'] = [];
  const newLinks: RecapDigest['newLinks'] = [];
  for (const [k, l] of afterMap.entries()) {
    const isFresh =
      startCh === endCh ? l.interval.start === endCh : !beforeMap.has(k) && l.interval.start > startCh;
    if (!isFresh) continue;
    const fromEnt = entriesById.get(l.fromId);
    const toEnt = entriesById.get(l.toId);
    const rel = relsById.get(l.relationTypeId);
    if (!fromEnt || !toEnt || !rel) continue;

    if (locRelIds.has(l.relationTypeId)) {
      const prevPlaceId = prevLocByEntry.get(l.fromId);
      const prevPlace = prevPlaceId ? entriesById.get(prevPlaceId) : undefined;
      movements.push({
        entryId: l.fromId,
        entryName: getEntryNameAt(index, entriesById, l.fromId, endCh, { hideTheories }) || fromEnt.name,
        fromPlaceId: prevPlace?.id,
        fromPlaceName: prevPlace
          ? getEntryNameAt(index, entriesById, prevPlace.id, endCh, { hideTheories }) || prevPlace.name
          : undefined,
        toPlaceId: l.toId,
        toPlaceName: getEntryNameAt(index, entriesById, l.toId, endCh, { hideTheories }) || toEnt.name,
        chapter: l.interval.start,
      });
    } else {
      newLinks.push({
        fromId: l.fromId,
        fromName: getEntryNameAt(index, entriesById, l.fromId, endCh, { hideTheories }) || fromEnt.name,
        relationName: rel.name,
        relationColor: rel.color,
        toId: l.toId,
        toName: getEntryNameAt(index, entriesById, l.toId, endCh, { hideTheories }) || toEnt.name,
        role: l.role,
        chapter: l.interval.start,
      });
    }
  }
  movements.sort((a, b) => b.chapter - a.chapter);
  newLinks.sort((a, b) => b.chapter - a.chapter);

  const endedLinks: RecapDigest['endedLinks'] = [];
  for (const [k, l] of beforeMap.entries()) {
    if (afterMap.has(k)) continue;
    if (locRelIds.has(l.relationTypeId)) continue; // Already captured in movements
    const fromEnt = entriesById.get(l.fromId);
    const toEnt = entriesById.get(l.toId);
    const rel = relsById.get(l.relationTypeId);
    if (!fromEnt || !toEnt || !rel) continue;
    endedLinks.push({
      fromId: l.fromId,
      fromName: getEntryNameAt(index, entriesById, l.fromId, endCh, { hideTheories }) || fromEnt.name,
      relationName: rel.name,
      toId: l.toId,
      toName: getEntryNameAt(index, entriesById, l.toId, endCh, { hideTheories }) || toEnt.name,
      chapter: censorEndChapter(l.interval.end, endCh) ?? endCh,
    });
  }

  // 4. Events in window
  const events: RecapDigest['events'] = [];
  for (const ev of index.events) {
    const inWin =
      startCh === endCh ? ev.chapter === endCh : ev.chapter > startCh && ev.chapter <= endCh;
    if (!inWin) continue;
    const resolvedId = resolveMergedId(index, ev.entryId, endCh);
    const ent = entriesById.get(resolvedId);
    if (!ent || ent.deletedAt !== null) continue;
    const resolvedAtId = ev.atId ? resolveMergedId(index, ev.atId, endCh) : undefined;
    const atEnt = resolvedAtId ? entriesById.get(resolvedAtId) : undefined;
    events.push({
      opId: ev.opId,
      entryId: resolvedId,
      entryName: getEntryNameAt(index, entriesById, resolvedId, endCh, { hideTheories }) || ent.name,
      title: ev.title,
      chapter: ev.chapter,
      atName: atEnt
        ? getEntryNameAt(index, entriesById, atEnt.id, endCh, { hideTheories }) || atEnt.name
        : undefined,
    });
  }
  events.sort((a, b) => a.chapter - b.chapter);

  const cast = getChapterCast(index, entries, kinds, endCh, {
    windowChapters: Math.max(0, endCh - startCh),
  });

  const parts: string[] = [];
  if (events.length > 0) parts.push(`${events.length} event${events.length === 1 ? '' : 's'}`);
  if (newEntries.length > 0)
    parts.push(`${newEntries.length} new entr${newEntries.length === 1 ? 'y' : 'ies'}`);
  if (movements.length > 0)
    parts.push(`${movements.length} movement${movements.length === 1 ? '' : 's'}`);
  if (fieldChanges.length > 0)
    parts.push(`${fieldChanges.length} stat/field shift${fieldChanges.length === 1 ? '' : 's'}`);
  if (newLinks.length + endedLinks.length > 0)
    parts.push(`${newLinks.length + endedLinks.length} relation change${newLinks.length + endedLinks.length === 1 ? '' : 's'}`);

  const rangeLabel =
    startCh === endCh
      ? formatUnitLabel(story.vocabulary.unitShort, endCh)
      : `${formatUnitLabel(story.vocabulary.unitShort, startCh)} → ${formatUnitLabel(story.vocabulary.unitShort, endCh)}`;

  const headlineSummary =
    parts.length > 0
      ? `${rangeLabel}: ${parts.join(' · ')}`
      : `No recorded changes across ${rangeLabel}.`;

  return {
    fromChapter: startCh,
    toChapter: endCh,
    newEntries,
    movements,
    fieldChanges,
    newLinks,
    endedLinks,
    events,
    activeCastCount: cast.length,
    headlineSummary,
  };
}

export interface EntryChapterDiff {
  entryId: string;
  entryName: string;
  kindName: string;
  kindColor: string;
  fromChapter: UnitNumber;
  toChapter: UnitNumber;
  existedBefore: boolean;
  existsAfter: boolean;
  portraitBefore: string | null;
  portraitAfter: string | null;
  statusBefore: string | null;
  statusAfter: string | null;
  descriptionBefore: string;
  descriptionAfter: string;
  fieldDiffs: Array<{ fieldId: string; label: string; before: string; after: string }>;
  listDiffs: Array<{ fieldId: string; label: string; added: string[]; removed: string[] }>;
  addedAliases: string[];
  addedLinks: Array<{ relationName: string; relationColor: string; otherId: string; otherName: string; role?: string }>;
  endedLinks: Array<{ relationName: string; otherId: string; otherName: string; role?: string }>;
  eventsBetween: EventRecord[];
}

/**
 * Computes a complete Before/After evolution card for one entry between `fromChapter` and `toChapter`.
 */
export function buildEntryChapterDiff(
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  relationTypes: RelationType[],
  entryId: string,
  fromChapter: UnitNumber,
  toChapter: UnitNumber,
  opts?: { hideTheories?: boolean },
): EntryChapterDiff | null {
  const startCh = Math.max(0, Math.min(fromChapter, toChapter));
  const endCh = Math.max(startCh, toChapter);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const hideTheories = opts?.hideTheories ?? false;

  const resolvedAfterId = resolveMergedId(index, entryId, endCh);
  const entry = entriesById.get(resolvedAfterId);
  if (!entry || entry.deletedAt !== null) return null;
  const kind = kindsById.get(entry.kindId);
  if (!kind) return null;

  const beforeSnap = getEntrySnapshot(index, entriesById, kindsById, entryId, startCh, {
    hideTheories,
    showFuture: false,
  });
  const afterSnap = getEntrySnapshot(index, entriesById, kindsById, resolvedAfterId, endCh, {
    hideTheories,
    showFuture: true,
  });

  const fieldDiffs: EntryChapterDiff['fieldDiffs'] = [];
  const listDiffs: EntryChapterDiff['listDiffs'] = [];

  for (const f of kind.fields) {
    if (f.archived) continue;
    if (f.type === 'list') {
      const bSet = new Set(beforeSnap?.listFields[f.id] ?? []);
      const aSet = new Set(afterSnap?.listFields[f.id] ?? []);
      const added = [...aSet].filter((v) => !bSet.has(v));
      const removed = [...bSet].filter((v) => !aSet.has(v));
      if (added.length > 0 || removed.length > 0) {
        listDiffs.push({ fieldId: f.id, label: f.label, added, removed });
      }
    } else {
      const bVal = beforeSnap?.fields[f.id]?.value ?? '';
      const aVal = afterSnap?.fields[f.id]?.value ?? '';
      if (bVal !== aVal) {
        fieldDiffs.push({
          fieldId: f.id,
          label: f.label,
          before: bVal || '—',
          after: aVal || '—',
        });
      }
    }
  }

  const beforeAliases = new Set((beforeSnap?.aliases ?? []).map((a) => a.name.toLowerCase()));
  const addedAliases = (afterSnap?.aliases ?? [])
    .filter((a) => !beforeAliases.has(a.name.toLowerCase()))
    .map((a) => a.name);

  const summarizeLinksFor = (ch: UnitNumber, targetId: string) => {
    const resolved = resolveMergedId(index, targetId, ch);
    const active = getActiveLinks(index, ch, { hideTheories });
    const map = new Map<
      string,
      { relationName: string; relationColor: string; otherId: string; otherName: string; role?: string }
    >();
    for (const l of active) {
      if (l.fromId !== resolved && l.toId !== resolved) continue;
      const rel = relsById.get(l.relationTypeId);
      if (!rel) continue;
      const isOutgoing = l.fromId === resolved;
      const otherId = isOutgoing ? l.toId : l.fromId;
      const otherEnt = entriesById.get(otherId);
      if (!otherEnt) continue;
      const label = isOutgoing || !rel.directed ? rel.name : rel.reverseName || rel.name;
      const key = `${rel.id}|${isOutgoing ? 'out' : 'in'}|${otherId}|${l.role ?? ''}`;
      map.set(key, {
        relationName: label,
        relationColor: rel.color,
        otherId,
        otherName: otherEnt.name,
        role: l.role,
      });
    }
    return map;
  };

  const beforeLinks = summarizeLinksFor(startCh, entryId);
  const afterLinks = summarizeLinksFor(endCh, resolvedAfterId);

  const addedLinks: EntryChapterDiff['addedLinks'] = [];
  for (const [k, v] of afterLinks.entries()) {
    if (!beforeLinks.has(k)) addedLinks.push(v);
  }
  const endedLinks: EntryChapterDiff['endedLinks'] = [];
  for (const [k, v] of beforeLinks.entries()) {
    if (!afterLinks.has(k)) {
      endedLinks.push({
        relationName: v.relationName,
        otherId: v.otherId,
        otherName: v.otherName,
        role: v.role,
      });
    }
  }

  const eventsBetween = index.events
    .filter((ev) => {
      if (ev.chapter <= startCh || ev.chapter > endCh) return false;
      const rId = resolveMergedId(index, ev.entryId, endCh);
      return rId === resolvedAfterId;
    })
    .sort((a, b) => a.chapter - b.chapter);

  return {
    entryId: resolvedAfterId,
    entryName: entry.name,
    kindName: kind.name,
    kindColor: kind.color,
    fromChapter: startCh,
    toChapter: endCh,
    existedBefore: Boolean(beforeSnap?.exists),
    existsAfter: Boolean(afterSnap?.exists),
    portraitBefore: beforeSnap?.pictureId ?? null,
    portraitAfter: afterSnap?.pictureId ?? null,
    statusBefore: beforeSnap?.status ?? null,
    statusAfter: afterSnap?.status ?? null,
    descriptionBefore: beforeSnap?.description ?? '',
    descriptionAfter: afterSnap?.description ?? '',
    fieldDiffs,
    listDiffs,
    addedAliases,
    addedLinks,
    endedLinks,
    eventsBetween,
  };
}

export interface SwimlaneColumn {
  key: string;
  label: string;
  from: UnitNumber;
  to: UnitNumber;
  arc?: ArcRecord;
}

export interface SwimlaneCell {
  colKey: string;
  count: number;
  hasEvent: boolean;
  hasMovement: boolean;
  isFirstAppearance: boolean;
  locationName?: string;
  summaryHint: string;
}

export interface SwimlaneRow {
  entryId: string;
  name: string;
  kindId: string;
  kindName: string;
  color: string;
  pictureId: string | null;
  firstSeen: UnitNumber;
  lastSeen: UnitNumber;
  absentGap: number;
  totalAppearances: number;
  cells: Record<string, SwimlaneCell>;
}

export interface SwimlaneMatrix {
  columns: SwimlaneColumn[];
  rows: SwimlaneRow[];
  mode: 'chapters' | 'arcs';
}

/**
 * Builds a horizontal Swimlane Matrix (Entries × Chapters or Arcs) for Timeline analysis.
 */
export function buildSwimlaneMatrix(
  story: Story,
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  relationTypes: RelationType[],
  maxChapter: UnitNumber,
  opts?: {
    mode?: 'chapters' | 'arcs';
    kindIds?: string[];
    searchQuery?: string;
    maxRows?: number;
    maxColumns?: number;
  },
): SwimlaneMatrix {
  const cappedMax = Math.max(1, maxChapter);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const locRelIds = getLocationRelIds(story, kinds, relationTypes);

  const visibleArcs = index.arcs.filter((a) => a.from <= cappedMax);
  const desiredMode =
    opts?.mode === 'arcs' && visibleArcs.length > 0 ? 'arcs' : 'chapters';

  let columns: SwimlaneColumn[] = [];
  if (desiredMode === 'arcs') {
    columns = visibleArcs.map((arc) => ({
      key: `arc_${arc.id}`,
      label: arc.name,
      from: arc.from,
      to: Math.min(arc.to, cappedMax),
      arc,
    }));
  } else {
    // Collect active chapters <= cappedMax, or generate clean chapter buckets if > maxColumns
    const activeChaptersSet = new Set<number>();
    for (const op of index.opsByChapter) {
      if (op.chapter > cappedMax) break;
      activeChaptersSet.add(op.chapter);
    }
    const sortedChs = [...activeChaptersSet].sort((a, b) => a - b);
    const maxCols = opts?.maxColumns ?? 24;
    if (sortedChs.length <= maxCols && sortedChs.length > 0) {
      columns = sortedChs.map((ch) => ({
        key: `ch_${ch}`,
        label: formatUnitLabel(story.vocabulary.unitShort, ch),
        from: ch,
        to: ch,
      }));
    } else {
      const bucketSize = Math.max(1, Math.ceil(cappedMax / maxCols));
      for (let start = 1; start <= cappedMax; start += bucketSize) {
        const end = Math.min(cappedMax, start + bucketSize - 1);
        columns.push({
          key: `b_${start}_${end}`,
          label:
            start === end
              ? formatUnitLabel(story.vocabulary.unitShort, start)
              : `${story.vocabulary.unitShort} ${start}–${end}`,
          from: start,
          to: end,
        });
      }
    }
  }

  const kindFilter = opts?.kindIds && opts.kindIds.length > 0 ? new Set(opts.kindIds) : null;
  const q = (opts?.searchQuery ?? '').trim().toLowerCase();

  // Gather candidate entries visible by cappedMax
  const visibleSnaps = getVisibleEntrySnapshots(index, entries, kinds, cappedMax).filter((s) => {
    if (kindFilter && !kindFilter.has(s.kind.id)) return false;
    if (q && !s.entry.name.toLowerCase().includes(q) && !s.kind.name.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  // Pre-bucket ops by entryId -> column
  const rowCellMap = new Map<string, Record<string, SwimlaneCell>>();
  const findColumn = (ch: UnitNumber): SwimlaneColumn | undefined =>
    columns.find((c) => ch >= c.from && ch <= c.to);

  const ensureCell = (entryId: string, col: SwimlaneColumn): SwimlaneCell => {
    let map = rowCellMap.get(entryId);
    if (!map) {
      map = {};
      rowCellMap.set(entryId, map);
    }
    if (!map[col.key]) {
      map[col.key] = {
        colKey: col.key,
        count: 0,
        hasEvent: false,
        hasMovement: false,
        isFirstAppearance: false,
        summaryHint: '',
      };
    }
    return map[col.key];
  };

  for (const op of index.opsByChapter) {
    if (op.chapter > cappedMax) break;
    const col = findColumn(op.chapter);
    if (!col) continue;

    const touch = (rawId: string | null | undefined, hint: string, flags?: { event?: boolean; move?: boolean; place?: string }) => {
      if (!rawId) return;
      const id = resolveMergedId(index, rawId, cappedMax);
      const cell = ensureCell(id, col);
      cell.count += 1;
      if (flags?.event) cell.hasEvent = true;
      if (flags?.move) cell.hasMovement = true;
      if (flags?.place) cell.locationName = flags.place;
      if (!cell.summaryHint) cell.summaryHint = hint;
    };

    if (op.op === 'SEEN') {
      const ids = op.payload.entryIds ?? (op.entryId ? [op.entryId] : []);
      for (const id of ids) touch(id, 'Appeared');
    } else if (op.op === 'EVENT') {
      const atName = op.payload.atId ? entriesById.get(op.payload.atId)?.name : undefined;
      touch(op.entryId, op.payload.title ?? 'Event', { event: true, place: atName });
    } else if (op.op === 'LINK') {
      const relId = op.payload.relationTypeId;
      const tId = op.targetId ?? op.payload.targetId;
      const isMove = Boolean(relId && locRelIds.has(relId));
      const placeName = isMove && tId ? entriesById.get(tId)?.name : undefined;
      touch(op.entryId, placeName ? `At ${placeName}` : 'Linked', { move: isMove, place: placeName });
      if (!isMove) touch(tId, 'Linked');
    } else if (op.op === 'SET' || op.op === 'DESC' || op.op === 'NEW' || op.op === 'QUOTE') {
      touch(op.entryId, op.op === 'NEW' ? 'Introduced' : 'Updated');
    }
  }

  const rows: SwimlaneRow[] = visibleSnaps.map((snap) => {
    const cells = rowCellMap.get(snap.entry.id) ?? {};
    const firstCol = findColumn(snap.firstSeen);
    if (firstCol && cells[firstCol.key]) {
      cells[firstCol.key].isFirstAppearance = true;
    }
    const totalAppearances = Object.values(cells).reduce((acc, c) => acc + c.count, 0);
    return {
      entryId: snap.entry.id,
      name: snap.entry.name,
      kindId: snap.kind.id,
      kindName: snap.kind.name,
      color: snap.kind.color,
      pictureId: snap.pictureId,
      firstSeen: snap.firstSeen,
      lastSeen: snap.lastSeen,
      absentGap: Math.max(0, Math.round((cappedMax - snap.lastSeen) * 10) / 10),
      totalAppearances,
      cells,
    };
  });

  rows.sort((a, b) => {
    const aPin = entriesById.get(a.entryId)?.pinned ? 1 : 0;
    const bPin = entriesById.get(b.entryId)?.pinned ? 1 : 0;
    if (bPin !== aPin) return bPin - aPin;
    if (b.totalAppearances !== a.totalAppearances) return b.totalAppearances - a.totalAppearances;
    return a.name.localeCompare(b.name);
  });

  const limit = opts?.maxRows ?? 40;
  return {
    columns,
    rows: rows.slice(0, limit),
    mode: desiredMode,
  };
}

export interface AbsentEntryRecord {
  entryId: string;
  name: string;
  kindId: string;
  kindName: string;
  color: string;
  firstSeen: UnitNumber;
  lastSeen: UnitNumber;
  chaptersAbsent: number;
  status: string | null;
}

/**
 * Finds active (non-inactive) entries that haven't been seen for at least `minGapChapters`.
 */
export function findAbsentEntries(
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  currentChapter: UnitNumber,
  minGapChapters = 5,
  opts?: { kindId?: string | null; includeInactive?: boolean },
): AbsentEntryRecord[] {
  const snaps = getVisibleEntrySnapshots(index, entries, kinds, currentChapter);
  const out: AbsentEntryRecord[] = [];
  for (const s of snaps) {
    if (opts?.kindId && s.kind.id !== opts.kindId) continue;
    if (!opts?.includeInactive && s.statusInactive) continue;
    const gap = currentChapter - s.lastSeen;
    if (gap >= minGapChapters) {
      out.push({
        entryId: s.entry.id,
        name: s.entry.name,
        kindId: s.kind.id,
        kindName: s.kind.name,
        color: s.kind.color,
        firstSeen: s.firstSeen,
        lastSeen: s.lastSeen,
        chaptersAbsent: Math.round(gap * 10) / 10,
        status: s.status,
      });
    }
  }
  out.sort((a, b) => b.chaptersAbsent - a.chaptersAbsent || a.name.localeCompare(b.name));
  return out;
}
