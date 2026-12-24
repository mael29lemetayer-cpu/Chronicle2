/**
 * Pure, zero-hardcoding engine for Chronicle's interactive Story Maps (Atlas)
 * and Chapter-Slider Character Journey Tracer.
 */
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  RelationType,
  Story,
  StoryMap,
  StoryMapPin,
  UnitNumber,
} from '../types/chronicle';
import { getActiveLinks } from '../engine/storyIndex';
import { censorEndChapter } from '../engine/normalize';
import { getLocationKindIds } from './kindCapabilities';

export interface JourneyStop {
  id: string;
  locationEntryId: string;
  locationName: string;
  locationKindId: string | null;
  chapter: UnitNumber;
  endChapter: UnitNumber | null;
  source: 'relation' | 'event';
  detail: string;
  pin: StoryMapPin | null;
  onCurrentMap: boolean;
}

export interface EntryJourneyResult {
  entryId: string;
  stops: JourneyStop[];
  onMapStops: JourneyStop[];
  offMapStops: JourneyStop[];
  currentStop: JourneyStop | null;
}

export interface MapPinOccupant {
  entryId: string;
  name: string;
  kindId: string;
  role?: string;
  relationName: string;
  sinceChapter: UnitNumber;
}

/**
 * Resolves which RelationType IDs represent "presence / location / movement" for a story.
 * Honors explicit user choices in story.atlasSettings.locationRelationIds first,
 * and otherwise auto-detects from story.roleMap.location + relations targeting Place/Setting kinds.
 */
export function resolveLocationRelationIds(
  story: Story,
  kinds: Kind[],
  relationTypes: RelationType[],
): string[] {
  const activeRels = relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const activeIds = new Set(activeRels.map((r) => r.id));

  const configured = story.atlasSettings?.locationRelationIds;
  if (configured && configured.length > 0) {
    const valid = configured.filter((id) => activeIds.has(id));
    if (valid.length > 0) return valid;
  }

  const out = new Set<string>();
  if (story.roleMap.location && activeIds.has(story.roleMap.location)) {
    out.add(story.roleMap.location);
  }

  const locKindIds = getLocationKindIds(kinds, story, relationTypes);
  if (locKindIds.size > 0) {
    for (const rel of activeRels) {
      if (rel.identity || rel.hierarchy) continue;
      if (
        rel.allowedTargetKindIds.length > 0 &&
        rel.allowedTargetKindIds.every((kid) => locKindIds.has(kid))
      ) {
        out.add(rel.id);
      }
    }
  }

  return Array.from(out);
}

/**
 * Returns entries eligible to be pinned onto a StoryMap.
 * Defaults to all Kinds with "Place / setting kind" checked, or any Kind if
 * story.atlasSettings.allowAnyKindPins is enabled.
 */
export function getPinnableLocationEntries(
  story: Story,
  kinds: Kind[],
  entries: Entry[],
  relationTypes: RelationType[] = [],
): Entry[] {
  const activeEntries = entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  if (story.atlasSettings?.allowAnyKindPins) {
    return activeEntries;
  }
  const locKindIds = getLocationKindIds(kinds, story, relationTypes);
  if (locKindIds.size === 0) return activeEntries;
  return activeEntries.filter((e) => locKindIds.has(e.kindId));
}

/**
 * Computes which entries are currently located at each pinned place on the given map
 * at `viewChapter`.
 */
export function computePinOccupantsAtChapter(params: {
  map: StoryMap;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  viewChapter: UnitNumber;
  hideTheories?: boolean;
}): Map<string, MapPinOccupant[]> {
  const { map, story, kinds, relationTypes, entries, index, viewChapter, hideTheories } = params;
  const result = new Map<string, MapPinOccupant[]>();
  const pinnedEntryIds = new Set(map.pins.map((p) => p.entryId));
  if (pinnedEntryIds.size === 0) return result;

  const locRelIds = new Set(resolveLocationRelationIds(story, kinds, relationTypes));
  if (locRelIds.size === 0) return result;

  const entriesById = new Map(
    entries.filter((e) => e.storyId === story.id && e.deletedAt === null).map((e) => [e.id, e]),
  );
  const relById = new Map(relationTypes.map((r) => [r.id, r]));

  const activeLinks = getActiveLinks(index, viewChapter, { hideTheories: Boolean(hideTheories) });
  const seenPerPin = new Map<string, Set<string>>();

  for (const lk of activeLinks) {
    if (!locRelIds.has(lk.relationTypeId)) continue;
    if (!pinnedEntryIds.has(lk.toId)) continue;
    const person = entriesById.get(lk.fromId);
    if (!person) continue;

    let seen = seenPerPin.get(lk.toId);
    if (!seen) {
      seen = new Set();
      seenPerPin.set(lk.toId, seen);
    }
    if (seen.has(person.id)) continue;
    seen.add(person.id);

    const rel = relById.get(lk.relationTypeId);
    const list = result.get(lk.toId) ?? [];
    list.push({
      entryId: person.id,
      name: person.name,
      kindId: person.kindId,
      role: lk.role,
      relationName: rel?.name ?? 'At',
      sinceChapter: lk.interval.start,
    });
    result.set(lk.toId, list);
  }

  for (const list of result.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }
  return result;
}

/**
 * Traces the chronological journey of an entry up to `upToChapter` (driven by the bottom Chapter Slider),
 * combining active/historical location relations and (optionally) timeline events with a location.
 */
export function computeEntryJourney(params: {
  entryId: string;
  map: StoryMap | null;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  upToChapter: UnitNumber;
  hideTheories?: boolean;
}): EntryJourneyResult {
  const {
    entryId,
    map,
    story,
    kinds,
    relationTypes,
    entries,
    index,
    upToChapter,
    hideTheories,
  } = params;

  const locRelIds = new Set(resolveLocationRelationIds(story, kinds, relationTypes));
  const includeEvents = story.atlasSettings?.includeEventsInJourney !== false;
  const entriesById = new Map(
    entries.filter((e) => e.storyId === story.id && e.deletedAt === null).map((e) => [e.id, e]),
  );
  const relById = new Map(relationTypes.map((r) => [r.id, r]));
  const pinByEntryId = new Map<string, StoryMapPin>((map?.pins ?? []).map((p) => [p.entryId, p]));

  interface RawVisit {
    id: string;
    locationEntryId: string;
    chapter: UnitNumber;
    seq: number;
    endChapter: UnitNumber | null;
    source: 'relation' | 'event';
    detail: string;
  }

  const rawVisits: RawVisit[] = [];

  // 1. Direct location relations from entryId -> location
  const outgoing = index.linksByFrom.get(entryId) ?? [];
  for (const iv of outgoing) {
    if (!locRelIds.has(iv.relationTypeId)) continue;
    if (iv.start > upToChapter) continue;
    if (hideTheories) {
      const latestCert = iv.certaintyTimeline
        .filter((c) => c.chapter <= upToChapter)
        .sort((a, b) => a.chapter - b.chapter || a.seq - b.seq)
        .pop();
      if (latestCert?.certainty === 'suspected') continue;
    }
    const loc = entriesById.get(iv.toId);
    if (!loc) continue;
    const rel = relById.get(iv.relationTypeId);
    rawVisits.push({
      id: `rel:${iv.id}`,
      locationEntryId: loc.id,
      chapter: iv.start,
      seq: iv.startSeq,
      endChapter: iv.end !== null && iv.end <= upToChapter ? iv.end : null,
      source: 'relation',
      detail: iv.role ? `${rel?.name ?? 'At'} (${iv.role})` : rel?.name ?? 'At',
    });
  }

  // 2. Timeline events that took place at a location where entryId participated
  if (includeEvents) {
    const eventLinksByEventId = new Map<string, Set<string>>();
    for (const iv of index.linkIntervals) {
      if (iv.start > upToChapter) continue;
      if (iv.fromId === entryId) {
        let s = eventLinksByEventId.get(iv.toId);
        if (!s) {
          s = new Set();
          eventLinksByEventId.set(iv.toId, s);
        }
        s.add(iv.fromId);
      } else if (iv.toId === entryId) {
        let s = eventLinksByEventId.get(iv.fromId);
        if (!s) {
          s = new Set();
          eventLinksByEventId.set(iv.fromId, s);
        }
        s.add(iv.toId);
      }
    }

    for (const ev of index.events) {
      if (!ev.atId || ev.chapter > upToChapter) continue;
      if (!eventLinksByEventId.has(ev.entryId)) continue;
      const loc = entriesById.get(ev.atId);
      if (!loc) continue;
      rawVisits.push({
        id: `ev:${ev.opId}`,
        locationEntryId: loc.id,
        chapter: ev.chapter,
        seq: Number.MAX_SAFE_INTEGER - 1,
        endChapter: censorEndChapter(ev.until, upToChapter),
        source: 'event',
        detail: ev.title,
      });
    }
  }

  rawVisits.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq);

  // Deduplicate back-to-back stops at the exact same location
  const stops: JourneyStop[] = [];
  for (const v of rawVisits) {
    const prev = stops[stops.length - 1];
    if (prev && prev.locationEntryId === v.locationEntryId) {
      if (v.source === 'event' && prev.source === 'relation') {
        prev.detail = `${prev.detail} · ${v.detail}`;
      }
      if (v.endChapter !== null) {
        prev.endChapter = v.endChapter;
      }
      continue;
    }
    const loc = entriesById.get(v.locationEntryId);
    const pin = pinByEntryId.get(v.locationEntryId) ?? null;
    stops.push({
      id: v.id,
      locationEntryId: v.locationEntryId,
      locationName: loc?.name ?? 'Unknown place',
      locationKindId: loc?.kindId ?? null,
      chapter: v.chapter,
      endChapter: v.endChapter,
      source: v.source,
      detail: v.detail,
      pin,
      onCurrentMap: Boolean(pin),
    });
  }

  const onMapStops = stops.filter((s) => s.onCurrentMap);
  const offMapStops = stops.filter((s) => !s.onCurrentMap);
  const currentStop = stops.length > 0 ? stops[stops.length - 1] : null;

  return {
    entryId,
    stops,
    onMapStops,
    offMapStops,
    currentStop,
  };
}
