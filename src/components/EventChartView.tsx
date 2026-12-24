import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
  GitCommit,
  GitCompareArrows,
  Grid3x3,
  Layers,
  LayoutList,
  List,
  MapPin,
  Pin,
  Plus,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ArcRecord,
  CompiledStoryIndex,
  Entry,
  EventRecord,
  Kind,
  LogOp,
  MediaItem,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatEventSpan, formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import { packLaneEvents } from '../engine/workspaceHelpers';
import { EntryAvatar } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import { MiniRelationEditorModal, type MiniRelationSaveOptions } from './MiniStudioModals';
import { SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';
import { isLocationKind } from '../utils/kindCapabilities';
import {
  buildRelationFromPreset,
  expandRelationAllowedKinds,
  isOrganicTriggerEnabled,
  resolveOrganicRelation,
  type OrganicActions,
} from '../utils/organicResolver';
import { ChapterDiffPanel, SwimlaneMatrixPanel } from './TimelineInsightsPanels';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';

export type TimelineViewMode = 'swimlanes' | 'feed' | 'matrix' | 'diff';

export interface EventChartViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: MediaItem[];
  index: CompiledStoryIndex;
  initialFocusEntryId?: string | null;
  initialKindFilterId?: string | null;
  initialViewMode?: TimelineViewMode;
  initialDiffEntryId?: string | null;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry?: (entryId: string) => void;
  onOpenChapterPage: (chapter: number) => void;
  onOpenCaptureAtChapter?: (chapter: UnitNumber) => void;
  organicActions?: OrganicActions;
}

interface ChangeCluster {
  key: string;
  entryId: string;
  chapter: UnitNumber;
  ops: LogOp[];
}

interface SwimLane {
  id: string;
  label: string;
  sublabel: string;
  color: string;
  entryId?: string;
  isPinned?: boolean;
  events: EventRecord[];
  changeClusters: ChangeCluster[];
}

type InspectedItem =
  | { kind: 'event'; event: EventRecord }
  | { kind: 'changes'; entryId: string; chapter: UnitNumber; ops: LogOp[] }
  | null;

const TRACKED_CHANGE_OPS = new Set(['SET', 'ADD', 'DROP', 'LINK', 'UNLINK', 'DESC', 'ALIAS']);

function describeLogOp(
  op: LogOp,
  entriesById: Map<string, Entry>,
  kindsById: Map<string, Kind>,
  relsById: Map<string, RelationType>,
): string {
  const entry = op.entryId ? entriesById.get(op.entryId) : undefined;
  const kind = entry ? kindsById.get(entry.kindId) : undefined;
  const target = op.targetId ? entriesById.get(op.targetId) : undefined;

  if (op.op === 'SET' && op.payload.fieldId) {
    const field = kind?.fields.find((f) => f.id === op.payload.fieldId);
    const label = field?.label ?? op.payload.fieldId;
    const val = target?.name ?? op.payload.value ?? '';
    return `${label} → ${val}`;
  }
  if (op.op === 'ADD' && op.payload.fieldId) {
    const field = kind?.fields.find((f) => f.id === op.payload.fieldId);
    const label = field?.label ?? op.payload.fieldId;
    return `+ ${label}: ${op.payload.value ?? ''}`;
  }
  if (op.op === 'DROP' && op.payload.fieldId) {
    const field = kind?.fields.find((f) => f.id === op.payload.fieldId);
    const label = field?.label ?? op.payload.fieldId;
    return `− ${label}: ${op.payload.value ?? ''}`;
  }
  if (op.op === 'LINK') {
    const rel = op.payload.relationTypeId ? relsById.get(op.payload.relationTypeId) : undefined;
    const phrase = rel?.phrases[0] ?? rel?.name ?? 'linked to';
    const roleSuffix = op.payload.role ? ` · ${op.payload.role}` : '';
    return `${phrase} ${target?.name ?? 'entry'}${roleSuffix}`;
  }
  if (op.op === 'UNLINK') {
    const rel = op.payload.relationTypeId ? relsById.get(op.payload.relationTypeId) : undefined;
    const phrase = rel?.phrases[0] ?? rel?.name ?? 'link';
    return `ended ${phrase} ${target?.name ?? 'entry'}`;
  }
  if (op.op === 'ALIAS') {
    const aliasText = op.payload.name ?? '';
    return `also known as "${aliasText}"`;
  }
  if (op.op === 'DESC') {
    const text = op.payload.text ?? '';
    return text.length > 72 ? `"${text.slice(0, 72)}…"` : `"${text}"`;
  }
  return op.formulaText;
}

export function EventChartView({
  story,
  kinds,
  relationTypes,
  entries,
  media = [],
  index,
  initialFocusEntryId = null,
  initialKindFilterId = null,
  initialViewMode,
  initialDiffEntryId = null,
  onPeekEntry,
  onOpenEntry,
  onOpenChapterPage,
  onOpenCaptureAtChapter,
  organicActions,
}: EventChartViewProps) {
  const savedTimeline = useMemo(() => loadStoryPageMemory(story.id).timeline ?? {}, [story.id]);

  const [viewMode, setViewMode] = useState<TimelineViewMode>(() => {
    if (initialViewMode) return initialViewMode;
    if (savedTimeline.viewMode) return savedTimeline.viewMode;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return 'feed';
    return 'swimlanes';
  });
  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);
  const [orderMode, setOrderMode] = useState<'reading' | 'chronological'>(
    () => savedTimeline.orderMode ?? 'reading',
  );
  const [showChanges, setShowChanges] = useState<boolean>(() =>
    savedTimeline.showChanges !== undefined
      ? savedTimeline.showChanges
      : !(index.events.length >= 10 && index.opsByChapter.length >= 250),
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSwimlaneLayout, setMobileSwimlaneLayout] = useState<'cards' | 'chart'>(
    () => savedTimeline.mobileSwimlaneLayout ?? 'cards',
  );
  const [expandedCardLanes, setExpandedCardLanes] = useState<Set<string>>(new Set());
  const [expandedFeedArcs, setExpandedFeedArcs] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(() =>
    typeof savedTimeline.zoom === 'number' && savedTimeline.zoom >= 0.5 && savedTimeline.zoom <= 6
      ? savedTimeline.zoom
      : 1.25,
  );
  const [laneKindId, setLaneKindId] = useState<string>(() => {
    if (initialKindFilterId !== null && initialKindFilterId !== undefined) return initialKindFilterId;
    if (
      savedTimeline.laneKindId !== undefined &&
      (savedTimeline.laneKindId === '' || kinds.some((k) => k.id === savedTimeline.laneKindId))
    ) {
      return savedTimeline.laneKindId;
    }
    return kinds.find((k) => !k.isTimeline)?.id ?? '';
  });
  const [selectedArcId, setSelectedArcId] = useState<string>(() =>
    savedTimeline.selectedArcId && index.arcs.some((a) => a.id === savedTimeline.selectedArcId)
      ? savedTimeline.selectedArcId
      : '',
  );
  const [searchQuery, setSearchQuery] = useState(() => savedTimeline.searchQuery ?? '');
  const [pinnedEntryIds, setPinnedEntryIds] = useState<string[]>(() => {
    if (initialFocusEntryId) return [initialFocusEntryId];
    if (Array.isArray(savedTimeline.pinnedEntryIds)) {
      const validIds = new Set(entries.filter((e) => e.deletedAt === null).map((e) => e.id));
      return savedTimeline.pinnedEntryIds.filter((id) => validIds.has(id));
    }
    return [];
  });
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [pinQuery, setPinQuery] = useState('');
  const [laneLimit, setLaneLimit] = useState(() =>
    typeof savedTimeline.laneLimit === 'number' && savedTimeline.laneLimit >= 10
      ? savedTimeline.laneLimit
      : 18,
  );
  const [inspected, setInspected] = useState<InspectedItem>(null);
  const [collapsedArcs, setCollapsedArcs] = useState<Set<string>>(
    () => new Set(savedTimeline.collapsedArcIds ?? []),
  );

  // Persist Timeline state per story whenever the user changes view/filters/arc/zoom
  useEffect(() => {
    saveStoryPageMemoryPatch(story.id, {
      timeline: {
        viewMode,
        orderMode,
        showChanges,
        mobileSwimlaneLayout,
        zoom,
        laneKindId,
        selectedArcId,
        searchQuery,
        pinnedEntryIds,
        laneLimit,
        collapsedArcIds: Array.from(collapsedArcs),
      },
    });
  }, [
    story.id,
    viewMode,
    orderMode,
    showChanges,
    mobileSwimlaneLayout,
    zoom,
    laneKindId,
    selectedArcId,
    searchQuery,
    pinnedEntryIds,
    laneLimit,
    collapsedArcs,
  ]);
  const [eventLinkTargetId, setEventLinkTargetId] = useState<string>('');
  const [eventLinkOpen, setEventLinkOpen] = useState<boolean>(false);
  const [eventMiniRel, setEventMiniRel] = useState<{
    eventId: string;
    targetId: string;
    chapter: UnitNumber;
    intent: 'participation' | 'location_presence';
    sourceKindId: string | null;
    targetKindId: string | null;
    initialRel: RelationType | null;
    initialPreset: import('../types/chronicle').RelationPreset | null;
  } | null>(null);

  const entriesById = useMemo(() => {
    const raw = new Map(entries.map((e) => [e.id, e]));
    const resolved = new Map<string, Entry>();
    for (const e of entries) {
      const nameAt = getEntryNameAt(index, raw, e.id, story.viewChapter);
      resolved.set(e.id, nameAt && nameAt !== e.name ? { ...e, name: nameAt } : e);
    }
    return resolved;
  }, [entries, index, story.viewChapter]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);
  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );
  const getEntryMediaAt = (eid: string, ch: UnitNumber): MediaItem | null => {
    const snap = getEntrySnapshot(index, entriesById, kindsById, eid, ch, { showFuture: true });
    return snap?.pictureId ? mediaById.get(snap.pictureId) ?? null : null;
  };

  const activeArc = useMemo<ArcRecord | null>(
    () => index.arcs.find((a) => a.id === selectedArcId) ?? null,
    [index.arcs, selectedArcId],
  );

  const maxCh = Math.max(story.readingChapter, story.viewChapter, index.maxChapter, 10);

  // Event participants map from active participation links
  const eventParticipants = useMemo(() => {
    const map = new Map<string, string[]>();
    const partRelId = story.roleMap.participation;
    if (!partRelId) return map;
    const links = getActiveLinks(index, story.viewChapter);
    for (const lk of links) {
      if (lk.relationTypeId === partRelId) {
        const arr = map.get(lk.toId) ?? [];
        if (!arr.includes(lk.fromId)) arr.push(lk.fromId);
        map.set(lk.toId, arr);
      }
    }
    return map;
  }, [index, story.viewChapter, story.roleMap.participation]);

  const visibleEntries = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter, {
        showFuture: false,
      }),
    [index, entries, kinds, story.viewChapter],
  );

  const normQuery = useMemo(() => normalizeName(searchQuery), [searchQuery]);

  // Events visible up to viewChapter, optionally scoped to activeArc & searchQuery
  const visibleEvents = useMemo(() => {
    return index.events.filter((ev) => {
      if (ev.chapter > story.viewChapter) return false;
      if (activeArc && (ev.chapter < activeArc.from || ev.chapter > activeArc.to)) return false;
      if (normQuery) {
        const inTitle = normalizeName(ev.title).includes(normQuery);
        const inNote = ev.note ? normalizeName(ev.note).includes(normQuery) : false;
        const placeName = ev.atId ? entriesById.get(ev.atId)?.name ?? '' : '';
        const inPlace = placeName ? normalizeName(placeName).includes(normQuery) : false;
        const participants = eventParticipants.get(ev.entryId) ?? [];
        const inParts = participants.some((pid) => {
          const nm = entriesById.get(pid)?.name ?? '';
          return normalizeName(nm).includes(normQuery);
        });
        if (!inTitle && !inNote && !inPlace && !inParts) return false;
      }
      return true;
    });
  }, [index.events, story.viewChapter, activeArc, normQuery, entriesById, eventParticipants]);

  // Pre-group change ops by entryId -> chapter (respecting viewChapter & activeArc)
  const changeClustersByEntry = useMemo(() => {
    const byEntry = new Map<string, ChangeCluster[]>();
    if (!showChanges) return byEntry;

    const temp = new Map<string, Map<number, LogOp[]>>();
    for (const op of index.opsByChapter) {
      if (op.chapter > story.viewChapter) continue;
      if (activeArc && (op.chapter < activeArc.from || op.chapter > activeArc.to)) continue;
      if (!op.entryId || !TRACKED_CHANGE_OPS.has(op.op)) continue;

      let chMap = temp.get(op.entryId);
      if (!chMap) {
        chMap = new Map();
        temp.set(op.entryId, chMap);
      }
      const list = chMap.get(op.chapter) ?? [];
      list.push(op);
      chMap.set(op.chapter, list);
    }

    for (const [entryId, chMap] of temp.entries()) {
      const clusters: ChangeCluster[] = [];
      const sortedChapters = Array.from(chMap.keys()).sort((a, b) => a - b);
      for (const ch of sortedChapters) {
        clusters.push({
          key: `${entryId}_${ch}`,
          entryId,
          chapter: ch,
          ops: chMap.get(ch)!,
        });
      }
      byEntry.set(entryId, clusters);
    }
    return byEntry;
  }, [showChanges, index.opsByChapter, story.viewChapter, activeArc]);

  // Build horizontal swimlanes (All Events + Pinned custom lanes + Filtered kind lanes)
  const { lanes, totalMatchingLanes } = useMemo(() => {
    const pinnedSet = new Set(pinnedEntryIds);

    const buildLaneForSnap = (
      snap: (typeof visibleEntries)[number],
      isPinned: boolean,
    ): SwimLane | null => {
      const myEvents = visibleEvents.filter((ev) => {
        if (ev.atId === snap.entry.id) return true;
        const parts = eventParticipants.get(ev.entryId) ?? [];
        return parts.includes(snap.entry.id);
      });
      const myClusters = changeClustersByEntry.get(snap.entry.id) ?? [];

      if (normQuery) {
        const nameMatch =
          normalizeName(snap.entry.name).includes(normQuery) ||
          snap.aliases.some((a) => normalizeName(a.name).includes(normQuery));
        const changeMatch = myClusters.some((c) =>
          c.ops.some((op) =>
            normalizeName(describeLogOp(op, entriesById, kindsById, relsById)).includes(normQuery),
          ),
        );
        if (!nameMatch && myEvents.length === 0 && !changeMatch && !isPinned) {
          return null;
        }
      }

      if (myEvents.length === 0 && myClusters.length === 0 && !isPinned) {
        return null;
      }

      return {
        id: snap.entry.id,
        label: snap.entry.name,
        sublabel: `${snap.kind.name}${myEvents.length > 0 ? ` · ${myEvents.length} ev` : ''}`,
        color: snap.kind.color,
        entryId: snap.entry.id,
        isPinned,
        events: myEvents,
        changeClusters: myClusters,
      };
    };

    const pinnedLanes: SwimLane[] = [];
    for (const pid of pinnedEntryIds) {
      const snap = visibleEntries.find((s) => s.entry.id === pid);
      if (!snap) continue;
      const lane = buildLaneForSnap(snap, true);
      if (lane) pinnedLanes.push(lane);
    }

    const regularCandidates: SwimLane[] = [];
    for (const snap of visibleEntries) {
      if (pinnedSet.has(snap.entry.id)) continue;
      if (laneKindId && snap.entry.kindId !== laneKindId) continue;
      if (!laneKindId && snap.kind.isTimeline) continue;
      const lane = buildLaneForSnap(snap, false);
      if (lane) regularCandidates.push(lane);
    }

    // Sort regular lanes by event count desc, then change count desc, then name
    regularCandidates.sort((a, b) => {
      if (b.events.length !== a.events.length) return b.events.length - a.events.length;
      if (b.changeClusters.length !== a.changeClusters.length) {
        return b.changeClusters.length - a.changeClusters.length;
      }
      return a.label.localeCompare(b.label);
    });

    const allEventsLane: SwimLane = {
      id: '__all_events__',
      label: 'All Events',
      sublabel: `${visibleEvents.length} logged`,
      color: 'var(--accent)',
      events: visibleEvents,
      changeClusters: [],
    };

    return {
      lanes: [allEventsLane, ...pinnedLanes, ...regularCandidates.slice(0, laneLimit)],
      totalMatchingLanes: pinnedLanes.length + regularCandidates.length,
    };
  }, [
    pinnedEntryIds,
    visibleEntries,
    visibleEvents,
    eventParticipants,
    changeClustersByEntry,
    laneKindId,
    normQuery,
    laneLimit,
    entriesById,
    kindsById,
    relsById,
  ]);

  // Axis bounds respecting activeArc and orderMode
  const axisRange = useMemo(() => {
    if (orderMode === 'reading') {
      if (activeArc) {
        const min = Math.max(0, activeArc.from);
        const max = Math.max(min + 1, Math.min(activeArc.to, story.viewChapter));
        return { min, max };
      }
      return { min: 1, max: Math.max(story.viewChapter, 10) };
    }
    const keys = visibleEvents.map((e) => e.timeKey ?? e.chapter);
    if (keys.length === 0) return { min: 1, max: Math.max(maxCh, 10) };
    const min = Math.min(...keys);
    const max = Math.max(...keys, min + 5);
    return { min, max };
  }, [orderMode, activeArc, story.viewChapter, maxCh, visibleEvents]);

  const toPercent = (value: number): number => {
    const span = Math.max(1, axisRange.max - axisRange.min);
    return Math.max(0, Math.min(100, ((value - axisRange.min) / span) * 100));
  };

  const timelineWidthPx = Math.round(860 * zoom);

  // Pin lane picker matches
  const pinCandidates = useMemo(() => {
    const pinnedSet = new Set(pinnedEntryIds);
    const q = normalizeName(pinQuery);
    return visibleEntries
      .filter((s) => !s.kind.isTimeline && !pinnedSet.has(s.entry.id))
      .filter(
        (s) =>
          !q ||
          normalizeName(s.entry.name).includes(q) ||
          s.aliases.some((a) => normalizeName(a.name).includes(q)),
      )
      .slice(0, 12);
  }, [visibleEntries, pinnedEntryIds, pinQuery]);

  // Chronological Feed grouping: Arc sections -> Chapter blocks
  const feedSections = useMemo(() => {
    if (viewMode !== 'feed') return [];

    // Collect chapters with events, journals, or filtered changes
    const eventsByCh = new Map<number, EventRecord[]>();
    for (const ev of visibleEvents) {
      const key = orderMode === 'reading' ? ev.chapter : (ev.timeKey ?? ev.chapter);
      const list = eventsByCh.get(key) ?? [];
      list.push(ev);
      eventsByCh.set(key, list);
    }

    const changesByCh = new Map<number, Array<{ entry: Entry; kind: Kind | undefined; text: string; op: LogOp }>>();
    if (showChanges && orderMode === 'reading') {
      for (const op of index.opsByChapter) {
        if (op.chapter > story.viewChapter) continue;
        if (activeArc && (op.chapter < activeArc.from || op.chapter > activeArc.to)) continue;
        if (!op.entryId || !TRACKED_CHANGE_OPS.has(op.op)) continue;
        const entry = entriesById.get(op.entryId);
        if (!entry || entry.deletedAt !== null) continue;
        if (laneKindId && entry.kindId !== laneKindId && !pinnedEntryIds.includes(entry.id)) continue;
        const kind = kindsById.get(entry.kindId);
        const text = describeLogOp(op, entriesById, kindsById, relsById);
        if (normQuery) {
          if (
            !normalizeName(entry.name).includes(normQuery) &&
            !normalizeName(text).includes(normQuery)
          ) {
            continue;
          }
        }
        const arr = changesByCh.get(op.chapter) ?? [];
        arr.push({ entry, kind, text, op });
        changesByCh.set(op.chapter, arr);
      }
    }

    const allKeys = new Set<number>([...eventsByCh.keys(), ...changesByCh.keys()]);
    if (orderMode === 'reading' && !normQuery && !laneKindId) {
      for (const ch of index.chapters.keys()) {
        if (ch > story.viewChapter) continue;
        if (activeArc && (ch < activeArc.from || ch > activeArc.to)) continue;
        allKeys.add(ch);
      }
    }

    const sortedKeys = Array.from(allKeys).sort((a, b) => a - b);

    // Group into Arc buckets (or a single bucket in chronological mode / no arcs)
    type ChapterBlock = {
      key: number;
      journalTitle?: string;
      journalSummary?: string;
      events: EventRecord[];
      changes: Array<{ entry: Entry; kind: Kind | undefined; text: string; op: LogOp }>;
    };

    type FeedSection = {
      id: string;
      title: string;
      rangeLabel: string;
      color: string;
      chapters: ChapterBlock[];
    };

    const sections: FeedSection[] = [];
    const findArcForChapter = (ch: number) =>
      orderMode === 'reading' && story.features.arcs
        ? index.arcs.find((a) => ch >= a.from && ch <= a.to) ?? null
        : null;

    for (const key of sortedKeys) {
      const journal = orderMode === 'reading' ? index.chapters.get(key) : undefined;
      const block: ChapterBlock = {
        key,
        journalTitle: journal?.title,
        journalSummary: journal?.summary,
        events: eventsByCh.get(key) ?? [],
        changes: changesByCh.get(key) ?? [],
      };

      const arc = findArcForChapter(key);
      const secId = arc ? arc.id : '__unassigned__';
      let sec = sections.find((s) => s.id === secId);
      if (!sec) {
        sec = {
          id: secId,
          title: arc
            ? arc.name
            : orderMode === 'chronological'
              ? 'In-Story Chronology'
              : 'Story Timeline',
          rangeLabel: arc
            ? `${formatUnitLabel(story.vocabulary.unitShort, arc.from)}–${formatUnitLabel(story.vocabulary.unitShort, arc.to)}`
            : '',
          color: arc?.color ?? 'var(--accent)',
          chapters: [],
        };
        sections.push(sec);
      }
      sec.chapters.push(block);
    }

    return sections;
  }, [
    viewMode,
    visibleEvents,
    orderMode,
    showChanges,
    index.opsByChapter,
    index.chapters,
    index.arcs,
    story.viewChapter,
    story.features.arcs,
    story.vocabulary.unitShort,
    activeArc,
    entriesById,
    kindsById,
    relsById,
    laneKindId,
    pinnedEntryIds,
    normQuery,
  ]);

  const tickValues = useMemo(() => {
    const count = zoom >= 2 ? 9 : zoom >= 1.25 ? 7 : 5;
    const out: Array<{ frac: number; val: number }> = [];
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const val = Math.round(axisRange.min + frac * (axisRange.max - axisRange.min));
      out.push({ frac, val });
    }
    return out;
  }, [axisRange, zoom]);

  const toggleArcCollapse = (id: string) => {
    setCollapsedArcs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const defaultLaneKindId = kinds.find((k) => !k.isTimeline)?.id ?? '';
  const activeMobileFilterCount =
    (laneKindId !== defaultLaneKindId ? 1 : 0) +
    (pinnedEntryIds.length > 0 ? 1 : 0) +
    (orderMode === 'chronological' ? 1 : 0);

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4 min-w-0">
      {/* Header Row */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">Timeline</h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums truncate">
            {visibleEvents.length} {visibleEvents.length === 1 ? 'event' : 'events'} ·{' '}
            {totalMatchingLanes} active {totalMatchingLanes === 1 ? 'lane' : 'lanes'}
            {activeArc
              ? ` · ${activeArc.name} (${formatUnitLabel(story.vocabulary.unitShort, activeArc.from)}–${formatUnitLabel(story.vocabulary.unitShort, activeArc.to)})`
              : ` · Up to ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`}
          </p>
        </div>

        {/* View Mode Switcher: Feed / Swimlanes / Matrix / Diff */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="grid grid-cols-4 sm:inline-flex w-full sm:w-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('feed')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 rounded-lg px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'feed'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <List className="h-3.5 w-3.5 shrink-0" />
              <span>Feed</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('swimlanes')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 rounded-lg px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'swimlanes'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Lanes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 rounded-lg px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Grid3x3 className="h-3.5 w-3.5 shrink-0" />
              <span>Matrix</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('diff')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 rounded-lg px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap transition-colors cursor-pointer ${
                viewMode === 'diff'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
              <span>Diff</span>
            </button>
          </div>

          {(viewMode === 'swimlanes' || viewMode === 'feed') && (
            <div className="hidden md:inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setOrderMode('reading')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap cursor-pointer ${
                  orderMode === 'reading'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                Reading
              </button>
              <button
                type="button"
                onClick={() => setOrderMode('chronological')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap cursor-pointer ${
                  orderMode === 'chronological'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                In-Story
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Arc / Volume Jump Strip (One-tap scoping on mobile & desktop for multi-arc stories) */}
      {(viewMode === 'swimlanes' || viewMode === 'feed') &&
        story.features.arcs &&
        index.arcs.length > 0 &&
        orderMode === 'reading' && (
          <div
            role="tablist"
            aria-label={`Jump to ${story.vocabulary.arcPlural.toLowerCase()}`}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!selectedArcId}
              onClick={() => setSelectedArcId('')}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 min-h-[36px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                !selectedArcId
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-2xs'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              All {story.vocabulary.arcPlural}
            </button>
            {index.arcs.map((arc) => {
              const isSelected = selectedArcId === arc.id;
              return (
                <button
                  key={arc.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedArcId(isSelected ? '' : arc.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 min-h-[36px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: arc.color }}
                  />
                  <span>{arc.name}</span>
                  <span className="text-[10.5px] opacity-70 tabular-nums">
                    {arc.from}–{arc.to}
                  </span>
                </button>
              );
            })}
          </div>
        )}

      {/* Unified Filter & Scale Toolbar (Compact collapsible on mobile, single-row on desktop) */}
      {(viewMode === 'swimlanes' || viewMode === 'feed') && (
        <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
          {/* Top compact row: always visible on mobile & desktop */}
          <div className="flex items-center gap-2 min-w-0">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search events, places, or cast…"
              ariaLabel="Filter timeline"
              size="sm"
              surface="surface-2"
              className="flex-1 min-w-0"
            />

            {/* Quick Changes toggle (1 tap on both mobile & desktop) */}
            <button
              type="button"
              onClick={() => setShowChanges((v) => !v)}
              aria-pressed={showChanges}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 min-h-[38px] md:min-h-0 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                showChanges
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
              title="Toggle state and link change logs on timeline"
            >
              <span>{showChanges ? 'Events + Updates' : 'Events only'}</span>
            </button>

            {/* Mobile Filter Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              aria-label="Toggle timeline filters"
              className={`md:hidden shrink-0 inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 min-h-[38px] text-xs font-medium transition-colors cursor-pointer ${
                mobileFiltersOpen || activeMobileFilterCount > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              {activeMobileFilterCount > 0 && (
                <span className="font-mono-code text-[10px] font-bold tabular-nums">
                  {activeMobileFilterCount}
                </span>
              )}
            </button>

            {/* Desktop inline controls */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <SearchableOptionSelect
                value={laneKindId}
                onChange={(val) => {
                  setLaneKindId(val);
                  setLaneLimit(18);
                }}
                placeholder="All kinds"
                searchPlaceholder="Search kinds…"
                ariaLabel="Filter lanes by kind"
                className="w-36"
                options={kinds
                  .filter((k) => !k.isTimeline)
                  .map((k) => ({
                    value: k.id,
                    label: k.plural,
                    sigil: k.sigil,
                    color: k.color,
                  }))}
              />

              {/* Pin Custom Lane across any Kind */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPinPickerOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    pinPickerOpen || pinnedEntryIds.length > 0
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                  Compare{pinnedEntryIds.length > 0 ? ` (${pinnedEntryIds.length})` : ''}
                </button>

                {pinPickerOpen && (
                  <div className="absolute right-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-xl">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        Pin lanes to compare
                      </span>
                      <button
                        type="button"
                        onClick={() => setPinPickerOpen(false)}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        aria-label="Close pin picker"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <SearchInput
                      value={pinQuery}
                      onChange={setPinQuery}
                      placeholder="Search any kind…"
                      ariaLabel="Search entry to compare"
                      size="sm"
                      surface="surface-2"
                      autoFocus
                      className="mb-2"
                    />
                    <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
                      {pinCandidates.map((snap) => (
                        <button
                          key={snap.entry.id}
                          type="button"
                          onClick={() => {
                            setPinnedEntryIds((prev) => [...prev, snap.entry.id]);
                            setPinQuery('');
                          }}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: snap.kind.color }}
                            />
                            <span className="truncate font-medium text-[var(--ink)]">
                              {snap.entry.name}
                            </span>
                          </span>
                          <span className="shrink-0 text-[10px] text-[var(--ink-muted)]">
                            {snap.kind.name}
                          </span>
                        </button>
                      ))}
                      {pinCandidates.length === 0 && (
                        <div className="py-3 text-center text-xs text-[var(--ink-muted)]">
                          No matching entries
                        </div>
                      )}
                    </div>
                    {pinnedEntryIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPinnedEntryIds([])}
                        className="mt-2 w-full rounded-lg border border-[var(--border)] py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Clear all pinned
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Zoom controls (Swimlanes only) */}
              {viewMode === 'swimlanes' && (
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                    className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label="Zoom out timeline"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1.5 text-[11px] font-medium tabular-nums text-[var(--ink-muted)]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(2))))}
                    className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    aria-label="Zoom in timeline"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile collapsible secondary filters panel */}
          {mobileFiltersOpen && (
            <div className="md:hidden flex flex-col gap-2.5 pt-2 border-t border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setOrderMode('reading')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap cursor-pointer ${
                      orderMode === 'reading'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Reading
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderMode('chronological')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap cursor-pointer ${
                      orderMode === 'chronological'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    In-Story
                  </button>
                </div>

                <SearchableOptionSelect
                  value={laneKindId}
                  onChange={(val) => {
                    setLaneKindId(val);
                    setLaneLimit(18);
                  }}
                  placeholder="All kinds"
                  searchPlaceholder="Search kinds…"
                  ariaLabel="Filter lanes by kind"
                  className="flex-1 min-w-[130px]"
                  options={kinds
                    .filter((k) => !k.isTimeline)
                    .map((k) => ({
                      value: k.id,
                      label: k.plural,
                      sigil: k.sigil,
                      color: k.color,
                    }))}
                />
              </div>

              {/* Pin entries to compare on mobile */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                  <span>Pin entries to compare lanes</span>
                  {pinnedEntryIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPinnedEntryIds([])}
                      className="text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Clear ({pinnedEntryIds.length})
                    </button>
                  )}
                </div>
                <SearchInput
                  value={pinQuery}
                  onChange={setPinQuery}
                  placeholder="Search character, faction, or place to pin…"
                  ariaLabel="Search entry to compare on mobile"
                  size="sm"
                  surface="surface-2"
                />
                {pinQuery.trim().length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {pinCandidates.slice(0, 6).map((snap) => (
                      <button
                        key={snap.entry.id}
                        type="button"
                        onClick={() => {
                          setPinnedEntryIds((prev) => [...prev, snap.entry.id]);
                          setPinQuery('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] cursor-pointer"
                      >
                        <Pin className="h-3 w-3 text-[var(--accent)]" />
                        {snap.entry.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* INLINE INSPECTOR (Docked above Swimlanes so selection is immediately visible) */}
      {viewMode === 'swimlanes' && inspected && (
        <div className="rounded-2xl border border-[var(--accent)] bg-[var(--surface)] p-4 flex flex-col gap-3">
          {inspected.kind === 'event' ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold tabular-nums text-[var(--accent)]">
                    {formatEventSpan(
                      story.vocabulary.unitShort,
                      inspected.event.chapter,
                      inspected.event.until,
                      story.viewChapter,
                    )}
                    {inspected.event.timeLabel ? ` · ${inspected.event.timeLabel}` : ''}
                  </div>
                  <h2 className="font-display text-lg font-semibold text-[var(--ink)] mt-0.5">
                    {inspected.event.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenCaptureAtChapter && (
                    <button
                      type="button"
                      onClick={() => onOpenCaptureAtChapter(inspected.event.chapter)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log here
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenChapterPage(inspected.event.chapter)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    Open {story.vocabulary.unitSingular}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspected(null)}
                    aria-label="Close inspector"
                    className="rounded-lg p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {inspected.event.note && (
                <p className="text-sm text-[var(--ink-muted)]">{inspected.event.note}</p>
              )}

              <div className="flex flex-wrap items-center gap-4 text-xs">
                {inspected.event.atId && entriesById.get(inspected.event.atId) && (
                  <button
                    type="button"
                    onClick={() => onPeekEntry(inspected.event.atId!)}
                    className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    {entriesById.get(inspected.event.atId)!.name}
                  </button>
                )}

                {(eventParticipants.get(inspected.event.entryId) ?? []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <GitCommit className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    {(eventParticipants.get(inspected.event.entryId) ?? []).map((pid, idx) => {
                      const pe = entriesById.get(pid);
                      if (!pe) return null;
                      return (
                        <React.Fragment key={pid}>
                          {idx > 0 && <span className="text-[var(--ink-muted)]">·</span>}
                          <button
                            type="button"
                            onClick={() => onPeekEntry(pid)}
                            className="font-medium text-[var(--accent)] hover:underline"
                          >
                            {pe.name}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                {organicActions && isOrganicTriggerEnabled(story, 'eventChartLink', 'event_chart_link') && (
                  <button
                    type="button"
                    onClick={() => {
                      setEventLinkOpen((v) => !v);
                      setEventLinkTargetId('');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Link Participant / Place
                  </button>
                )}
              </div>

              {eventLinkOpen && organicActions && (() => {
                const evEntry = entriesById.get(inspected.event.entryId);
                const chosenEntry = eventLinkTargetId ? entriesById.get(eventLinkTargetId) : null;
                const chosenKind = chosenEntry ? kinds.find((k) => k.id === chosenEntry.kindId) ?? null : null;
                const isLoc = chosenKind ? isLocationKind(chosenKind, kinds, story, relationTypes) : false;
                const intent: 'participation' | 'location_presence' = isLoc
                  ? 'location_presence'
                  : 'participation';
                const sourceId = isLoc ? inspected.event.entryId : chosenEntry?.id ?? '';
                const targetId = isLoc ? chosenEntry?.id ?? '' : inspected.event.entryId;
                const sourceKindId = isLoc ? evEntry?.kindId ?? null : chosenEntry?.kindId ?? null;
                const targetKindId = isLoc ? chosenEntry?.kindId ?? null : evEntry?.kindId ?? null;
                const res = chosenEntry
                  ? resolveOrganicRelation({
                      story,
                      kinds,
                      relationTypes,
                      entries,
                      index,
                      intent,
                      sourceKindId,
                      targetKindId,
                      userRelationPresets: organicActions.userRelationPresets,
                      chapter: inspected.event.chapter,
                    })
                  : null;

                return (
                  <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--canvas)] p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SearchableOptionSelect
                        value={eventLinkTargetId}
                        onChange={setEventLinkTargetId}
                        ariaLabel="Pick entry to link to event"
                        options={entries
                          .filter((e) => e.deletedAt === null && e.id !== inspected.event.entryId)
                          .map((e) => {
                            const k = kinds.find((kk) => kk.id === e.kindId);
                            return {
                              value: e.id,
                              label: e.name,
                              sigil: k?.sigil,
                              color: k?.color,
                              sublabel: k?.name,
                            };
                          })}
                        placeholder="Pick character, faction, or location…"
                        searchPlaceholder="Search entries…"
                        className="flex-1 min-w-[200px]"
                      />
                      {res && chosenEntry && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (res.mode === 'create_preset' || !res.recommendedRelation) {
                                const built = buildRelationFromPreset(
                                  res.recommendedPreset,
                                  story.id,
                                  relationTypes,
                                  { sourceKindId, targetKindId, scopeToKinds: true },
                                );
                                organicActions.saveRelationAndMaybeLink({
                                  relation: built,
                                  isNew: true,
                                  bindRole: res.recommendedPreset.roleHint ?? null,
                                  addToAtlasLocations: Boolean(res.recommendedPreset.atlasLocationHint),
                                  linksToCreate: [
                                    { sourceId, targetId, chapter: inspected.event.chapter },
                                  ],
                                });
                              } else {
                                const nextRel =
                                  res.mode === 'expand_existing'
                                    ? expandRelationAllowedKinds(
                                        res.recommendedRelation,
                                        sourceKindId,
                                        targetKindId,
                                      )
                                    : res.recommendedRelation;
                                organicActions.saveRelationAndMaybeLink({
                                  relation: nextRel,
                                  isNew: false,
                                  linksToCreate: [
                                    { sourceId, targetId, chapter: inspected.event.chapter },
                                  ],
                                });
                              }
                              setEventLinkTargetId('');
                              setEventLinkOpen(false);
                            }}
                            className="rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            {res.mode === 'create_preset'
                              ? `Create "${res.recommendedPreset.relation.name}" & Link`
                              : res.mode === 'expand_existing' && res.recommendedRelation
                                ? `Expand "${res.recommendedRelation.name}" & Link`
                                : `Link (${res.recommendedRelation?.name})`}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEventMiniRel({
                                eventId: inspected.event.entryId,
                                targetId: chosenEntry.id,
                                chapter: inspected.event.chapter,
                                intent,
                                sourceKindId,
                                targetKindId,
                                initialRel:
                                  res.mode === 'expand_existing' && res.recommendedRelation
                                    ? expandRelationAllowedKinds(
                                        res.recommendedRelation,
                                        sourceKindId,
                                        targetKindId,
                                      )
                                    : null,
                                initialPreset:
                                  res.mode === 'create_preset' ? res.recommendedPreset : null,
                              })
                            }
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            Customize…
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}

              {eventMiniRel && organicActions && (
                <MiniRelationEditorModal
                  open={true}
                  onClose={() => setEventMiniRel(null)}
                  story={story}
                  kinds={kinds}
                  existingRelations={relationTypes}
                  userRelationPresets={organicActions.userRelationPresets}
                  initialRelation={eventMiniRel.initialRel}
                  initialPreset={eventMiniRel.initialPreset}
                  contextSourceKindId={eventMiniRel.sourceKindId}
                  contextTargetKindId={eventMiniRel.targetKindId}
                  contextIntent={eventMiniRel.intent}
                  submitLabel="Save & Link"
                  onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
                    const isLoc = eventMiniRel.intent === 'location_presence';
                    organicActions.saveRelationAndMaybeLink({
                      relation: rel,
                      isNew: opts.isNew,
                      bindRole: opts.bindRole,
                      addToAtlasLocations: opts.addToAtlasLocations,
                      saveAsPreset: opts.saveAsPreset,
                      presetIntent: eventMiniRel.intent,
                      linksToCreate: [
                        {
                          sourceId: isLoc ? eventMiniRel.eventId : eventMiniRel.targetId,
                          targetId: isLoc ? eventMiniRel.targetId : eventMiniRel.eventId,
                          chapter: eventMiniRel.chapter,
                        },
                      ],
                    });
                    setEventMiniRel(null);
                    setEventLinkOpen(false);
                    setEventLinkTargetId('');
                  }}
                />
              )}
            </>
          ) : (
            (() => {
              const entry = entriesById.get(inspected.entryId);
              const kind = entry ? kindsById.get(entry.kindId) : undefined;
              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry && kind && (
                        <EntryAvatar
                          name={entry.name}
                          kind={kind}
                          mediaItem={getEntryMediaAt(entry.id, inspected.chapter)}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold tabular-nums text-[var(--accent)]">
                          {formatUnitLabel(story.vocabulary.unitShort, inspected.chapter)} ·{' '}
                          {inspected.ops.length}{' '}
                          {inspected.ops.length === 1 ? 'update' : 'updates'}
                        </div>
                        <h2 className="font-display text-base font-semibold text-[var(--ink)] truncate">
                          {entry?.name ?? 'Entry'}
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenEntry ? onOpenEntry(entry.id) : onPeekEntry(entry.id)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Sheet
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenChapterPage(inspected.chapter)}
                        className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                      >
                        Open {story.vocabulary.unitSingular}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspected(null)}
                        aria-label="Close inspector"
                        className="rounded-lg p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-2.5">
                    {inspected.ops.map((op) => (
                      <div
                        key={op.id}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="text-[var(--ink)]">
                          {describeLogOp(op, entriesById, kindsById, relsById)}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] truncate max-w-[45%]">
                          <ClickableFormulaText
                            text={op.formulaText}
                            entries={entries}
                            kinds={kinds}
                            onClickEntry={onPeekEntry}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* SWIMLANES VIEW */}
      {viewMode === 'swimlanes' && (
        <div className="flex flex-col gap-3">
          {/* Mobile Swimlane Sub-mode Switcher: Readable Cards (default) vs Horizontal Track */}
          <div className="flex md:hidden items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
              {lanes.length} {lanes.length === 1 ? 'lane' : 'lanes'} ·{' '}
              {formatUnitLabel(story.vocabulary.unitShort, axisRange.min)}–
              {formatUnitLabel(story.vocabulary.unitShort, axisRange.max)}
            </span>
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMobileSwimlaneLayout('cards')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                  mobileSwimlaneLayout === 'cards'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <LayoutList className="h-3 w-3" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setMobileSwimlaneLayout('chart')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                  mobileSwimlaneLayout === 'chart'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3" />
                Chart
              </button>
            </div>
          </div>

          {/* MOBILE READABLE LANE CARDS (Default on narrow mobile screens — full-width, zero squishing!) */}
          {mobileSwimlaneLayout === 'cards' && (
            <div className="flex md:hidden flex-col gap-3">
              {lanes.map((lane) => {
                const isExpanded = expandedCardLanes.has(lane.id);
                const sortedEvents = lane.events
                  .slice()
                  .sort((a, b) =>
                    orderMode === 'reading'
                      ? a.chapter - b.chapter
                      : (a.timeKey ?? a.chapter) - (b.timeKey ?? b.chapter),
                  );
                const shownEvents = isExpanded ? sortedEvents : sortedEvents.slice(0, 4);
                const ek = lane.entryId
                  ? kindsById.get(entriesById.get(lane.entryId)?.kindId ?? '')
                  : undefined;

                return (
                  <article
                    key={lane.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col gap-3"
                  >
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      {lane.entryId ? (
                        <button
                          type="button"
                          onClick={() => onPeekEntry(lane.entryId!)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          {ek && (
                            <EntryAvatar
                              name={lane.label}
                              kind={ek}
                              mediaItem={getEntryMediaAt(lane.entryId, story.viewChapter)}
                              size="sm"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[var(--ink)]">
                              {lane.label}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                              {lane.sublabel}
                              {showChanges && lane.changeClusters.length > 0
                                ? ` · ${lane.changeClusters.length} updates`
                                : ''}
                            </div>
                          </div>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <Layers className="h-4 w-4 text-[var(--accent)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--ink)]">
                              {lane.label}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                              {lane.sublabel}
                            </div>
                          </div>
                        </div>
                      )}

                      {lane.isPinned && lane.entryId && (
                        <button
                          type="button"
                          onClick={() =>
                            setPinnedEntryIds((prev) => prev.filter((id) => id !== lane.entryId))
                          }
                          aria-label={`Unpin ${lane.label}`}
                          className="rounded-lg p-1.5 text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Visual Rhythm Strip across axisRange */}
                    <div className="space-y-1">
                      <div className="relative h-4 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)]/70 overflow-hidden">
                        {/* Subtle event markers */}
                        {sortedEvents.map((ev) => {
                          const posVal =
                            orderMode === 'reading' ? ev.chapter : (ev.timeKey ?? ev.chapter);
                          const leftPct = Math.max(2, Math.min(98, toPercent(posVal)));
                          const isSelected =
                            inspected?.kind === 'event' && inspected.event.opId === ev.opId;
                          return (
                            <button
                              key={ev.opId}
                              type="button"
                              onClick={() =>
                                setInspected(isSelected ? null : { kind: 'event', event: ev })
                              }
                              aria-label={`${ev.title} (${formatUnitLabel(story.vocabulary.unitShort, ev.chapter)})`}
                              style={{
                                left: `${leftPct}%`,
                                backgroundColor: isSelected ? 'var(--accent)' : lane.color,
                              }}
                              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform cursor-pointer ${
                                isSelected ? 'h-3 w-3 ring-2 ring-[var(--accent-soft)] z-10' : 'h-2.5 w-2.5 opacity-90'
                              }`}
                            />
                          );
                        })}
                        {/* Subtle change ticks */}
                        {showChanges &&
                          lane.changeClusters.map((c) => {
                            const leftPct = Math.max(2, Math.min(98, toPercent(c.chapter)));
                            return (
                              <span
                                key={c.key}
                                style={{ left: `${leftPct}%` }}
                                className="pointer-events-none absolute bottom-0.5 h-1 w-1 -translate-x-1/2 rounded-full bg-[var(--ink-muted)]/60"
                              />
                            );
                          })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono-code tabular-nums text-[var(--ink-muted)]">
                        <span>
                          {orderMode === 'reading'
                            ? formatUnitLabel(story.vocabulary.unitShort, axisRange.min)
                            : axisRange.min}
                        </span>
                        <span>
                          {orderMode === 'reading'
                            ? formatUnitLabel(story.vocabulary.unitShort, axisRange.max)
                            : axisRange.max}
                        </span>
                      </div>
                    </div>

                    {/* Readable Event Rows */}
                    {shownEvents.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {shownEvents.map((ev) => {
                          const isSelected =
                            inspected?.kind === 'event' && inspected.event.opId === ev.opId;
                          const place = ev.atId ? entriesById.get(ev.atId) : undefined;
                          return (
                            <button
                              key={ev.opId}
                              type="button"
                              onClick={() =>
                                setInspected(isSelected ? null : { kind: 'event', event: ev })
                              }
                              className={`w-full rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                                  : 'border-[var(--border)] bg-[var(--canvas)]/60 hover:border-[var(--accent)]/60'
                              }`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--ink)] leading-snug">
                                  {ev.title}
                                </span>
                                <span className="shrink-0 font-mono-code text-[11px] font-semibold tabular-nums text-[var(--accent)]">
                                  {formatUnitLabel(story.vocabulary.unitShort, ev.chapter)}
                                </span>
                              </div>
                              {place && (
                                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{place.name}</span>
                                </div>
                              )}
                            </button>
                          );
                        })}

                        {sortedEvents.length > 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCardLanes((prev) => {
                                const next = new Set(prev);
                                if (next.has(lane.id)) next.delete(lane.id);
                                else next.add(lane.id);
                                return next;
                              })
                            }
                            className="self-start text-xs font-semibold text-[var(--accent)] hover:underline py-1 cursor-pointer"
                          >
                            {isExpanded
                              ? 'Show fewer events'
                              : `Show all ${sortedEvents.length} events`}
                          </button>
                        )}
                      </div>
                    ) : (
                      showChanges &&
                      lane.changeClusters.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {lane.changeClusters.slice(0, 6).map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              onClick={() =>
                                setInspected({
                                  kind: 'changes',
                                  entryId: c.entryId,
                                  chapter: c.chapter,
                                  ops: c.ops,
                                })
                              }
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-mono-code tabular-nums text-[var(--ink)] cursor-pointer"
                            >
                              {formatUnitLabel(story.vocabulary.unitShort, c.chapter)} ({c.ops.length})
                            </button>
                          ))}
                        </div>
                      )
                    )}
                  </article>
                );
              })}

              {totalMatchingLanes > lanes.length - 1 && (
                <button
                  type="button"
                  onClick={() => setLaneLimit((n) => n + 15)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                >
                  Show {Math.min(15, totalMatchingLanes - (lanes.length - 1))} more lanes
                </button>
              )}
            </div>
          )}

          {/* HORIZONTAL SWIMLANES CHART (Always visible on desktop md+, toggleable on mobile with slim left column) */}
          <div
            className={`${
              mobileSwimlaneLayout === 'chart' ? 'block' : 'hidden md:block'
            } rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden`}
          >
            {/* Mobile Chart Zoom Strip */}
            <div className="flex md:hidden items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--ink-muted)]">
              <span>Swipe sideways to pan</span>
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="rounded p-1 text-[var(--ink)] cursor-pointer"
                  aria-label="Zoom out chart"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono-code tabular-nums">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(2))))}
                  className="rounded p-1 text-[var(--ink)] cursor-pointer"
                  aria-label="Zoom in chart"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div style={{ width: `${timelineWidthPx + 216}px`, minWidth: '100%' }}>
                {/* Axis Header + Clickable Arc Bands */}
                <div className="flex border-b border-[var(--border)] bg-[var(--surface-subtle)]">
                  <div className="sticky left-0 z-20 w-[124px] sm:w-[172px] md:w-[216px] shrink-0 border-r border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 md:px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
                    <span>Lane</span>
                    {activeArc && (
                      <button
                        type="button"
                        onClick={() => setSelectedArcId('')}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        All
                      </button>
                    )}
                  </div>

                  <div className="relative flex-1 h-12">
                    {/* Arc color bands (click to zoom directly into an Arc) */}
                    {story.features.arcs &&
                      orderMode === 'reading' &&
                      index.arcs.map((arc) => {
                        const clampedStart = Math.max(arc.from, axisRange.min);
                        const clampedEnd = Math.min(arc.to, axisRange.max);
                        if (clampedEnd <= clampedStart) return null;
                        const left = toPercent(clampedStart);
                        const right = toPercent(clampedEnd);
                        const isCurrentArc = selectedArcId === arc.id;
                        return (
                          <button
                            key={arc.id}
                            type="button"
                            onClick={() => setSelectedArcId(isCurrentArc ? '' : arc.id)}
                            style={{
                              left: `${left}%`,
                              width: `${Math.max(2, right - left)}%`,
                              backgroundColor: isCurrentArc ? `${arc.color}36` : `${arc.color}1c`,
                              borderBottomColor: arc.color,
                            }}
                            className="absolute top-0 h-5 border-b-2 px-1.5 text-left text-[10px] font-semibold truncate flex items-center text-[var(--ink)] hover:brightness-95 transition-all cursor-pointer"
                            title={`${arc.name} (${arc.from}–${arc.to}) — click to ${isCurrentArc ? 'show all' : 'zoom into arc'}`}
                          >
                            {arc.name}
                          </button>
                        );
                      })}

                    {/* Tick marks & labels */}
                    {tickValues.map((tk, idx) => {
                      const alignClass =
                        idx === 0
                          ? 'translate-x-0 left-2'
                          : idx === tickValues.length - 1
                            ? '-translate-x-full'
                            : '-translate-x-1/2';
                      return (
                        <span
                          key={idx}
                          style={
                            idx === 0
                              ? undefined
                              : {
                                  left:
                                    idx === tickValues.length - 1
                                      ? 'calc(100% - 8px)'
                                      : `${tk.frac * 100}%`,
                                }
                          }
                          className={`absolute bottom-1 whitespace-nowrap text-[10px] font-medium tabular-nums text-[var(--ink-muted)] ${alignClass}`}
                        >
                          {orderMode === 'reading'
                            ? formatUnitLabel(story.vocabulary.unitShort, tk.val)
                            : tk.val}
                        </span>
                      );
                    })}

                    {/* View Chapter vertical marker */}
                    {orderMode === 'reading' &&
                      story.viewChapter >= axisRange.min &&
                      story.viewChapter <= axisRange.max && (
                        <div
                          style={{ left: `${toPercent(story.viewChapter)}%` }}
                          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[var(--accent)]"
                        />
                      )}
                  </div>
                </div>

                {/* Swimlane Rows */}
                <div className="divide-y divide-[var(--border)]">
                  {lanes.map((lane) => {
                    const packed = packLaneEvents(
                      lane.events,
                      orderMode,
                      axisRange.min,
                      axisRange.max,
                      timelineWidthPx,
                    );
                    const hasChanges = showChanges && lane.changeClusters.length > 0;
                    const trackHeightPx = Math.max(
                      60,
                      packed.rowCount * 30 + (hasChanges ? 28 : 14),
                    );

                    return (
                      <div key={lane.id} className="flex">
                        {/* Sticky Left Lane Header (slim on mobile so track stays visible) */}
                        <div className="sticky left-0 z-10 w-[124px] sm:w-[172px] md:w-[216px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] px-2.5 md:px-3.5 py-2.5 flex items-center justify-between gap-1.5 md:gap-2">
                        {lane.entryId ? (
                          <button
                            type="button"
                            onClick={() => onPeekEntry(lane.entryId!)}
                            className="flex items-center gap-2 min-w-0 text-left group"
                          >
                            {(() => {
                              const ek = kindsById.get(
                                entriesById.get(lane.entryId)?.kindId ?? '',
                              );
                              return ek ? (
                                <EntryAvatar
                                  name={lane.label}
                                  kind={ek}
                                  mediaItem={getEntryMediaAt(lane.entryId, story.viewChapter)}
                                  size="sm"
                                />
                              ) : null;
                            })()}
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[var(--ink)] group-hover:text-[var(--accent)]">
                                {lane.label}
                              </div>
                              <div className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                                {lane.sublabel}
                                {lane.changeClusters.length > 0
                                  ? ` · ${lane.changeClusters.length} chg`
                                  : ''}
                              </div>
                            </div>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <Layers className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[var(--ink)]">
                                {lane.label}
                              </div>
                              <div className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                                {lane.sublabel}
                              </div>
                            </div>
                          </div>
                        )}

                        {lane.isPinned && lane.entryId && (
                          <button
                            type="button"
                            onClick={() =>
                              setPinnedEntryIds((prev) => prev.filter((id) => id !== lane.entryId))
                            }
                            title="Unpin lane"
                            aria-label={`Unpin ${lane.label}`}
                            className="shrink-0 rounded p-1 text-[var(--accent)] hover:bg-[var(--surface-subtle)]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {/* Packed Event & Change Track */}
                      <div
                        className="relative flex-1"
                        style={{ height: `${trackHeightPx}px` }}
                      >
                        {/* Vertical guide ticks */}
                        {tickValues.map((tk, idx) =>
                          idx === 0 || idx === tickValues.length - 1 ? null : (
                            <div
                              key={idx}
                              style={{ left: `${tk.frac * 100}%` }}
                              className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--border)]/50"
                            />
                          ),
                        )}

                        {/* View chapter marker */}
                        {orderMode === 'reading' &&
                          story.viewChapter >= axisRange.min &&
                          story.viewChapter <= axisRange.max && (
                            <div
                              style={{ left: `${toPercent(story.viewChapter)}%` }}
                              className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--accent)]/35"
                            />
                          )}

                        {/* Packed non-overlapping event bars */}
                        {packed.items.map((item) => {
                          const ev = item.event;
                          const isSelected =
                            inspected?.kind === 'event' && inspected.event.opId === ev.opId;
                          const topPx = 8 + item.row * 30;

                          return (
                            <button
                              key={`${lane.id}_${ev.opId}`}
                              type="button"
                              onClick={() =>
                                setInspected(isSelected ? null : { kind: 'event', event: ev })
                              }
                              style={{
                                top: `${topPx}px`,
                                left: `${item.leftPct}%`,
                                width:
                                  item.hasSpan && item.widthPct !== null
                                    ? `${item.widthPct}%`
                                    : undefined,
                                borderColor: isSelected ? 'var(--accent)' : lane.color,
                              }}
                              className={`absolute h-[24px] max-w-[198px] truncate rounded-md border px-2 text-left text-[11px] font-medium transition-colors ${
                                isSelected
                                  ? 'z-10 bg-[var(--accent)] text-white shadow-xs'
                                  : 'bg-[var(--surface-subtle)] text-[var(--ink)] hover:z-10 hover:border-[var(--accent)]'
                              }`}
                              title={`${ev.title} (${formatUnitLabel(story.vocabulary.unitShort, ev.chapter)})`}
                            >
                              {ev.title}
                            </button>
                          );
                        })}

                        {/* Clustered Change Dots along bottom track */}
                        {hasChanges &&
                          lane.changeClusters.map((cluster) => {
                            const left = toPercent(cluster.chapter);
                            const isSelected =
                              inspected?.kind === 'changes' &&
                              inspected.entryId === cluster.entryId &&
                              inspected.chapter === cluster.chapter;
                            return (
                              <button
                                key={cluster.key}
                                type="button"
                                onClick={() =>
                                  setInspected(
                                    isSelected
                                      ? null
                                      : {
                                          kind: 'changes',
                                          entryId: cluster.entryId,
                                          chapter: cluster.chapter,
                                          ops: cluster.ops,
                                        },
                                  )
                                }
                                style={{ left: `${Math.max(1, Math.min(99, left))}%` }}
                                title={`${formatUnitLabel(story.vocabulary.unitShort, cluster.chapter)}: ${cluster.ops.length} ${cluster.ops.length === 1 ? 'change' : 'changes'}`}
                                aria-label={`Inspect ${cluster.ops.length} changes at ${formatUnitLabel(story.vocabulary.unitShort, cluster.chapter)}`}
                                className={`absolute bottom-2 -translate-x-1/2 rounded-full border border-[var(--surface)] transition-transform hover:scale-125 ${
                                  isSelected
                                    ? 'h-3 w-3 bg-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                                    : cluster.ops.length > 1
                                      ? 'h-3 w-3 bg-[var(--ink-muted)] hover:bg-[var(--accent)]'
                                      : 'h-2.5 w-2.5 bg-[var(--ink-muted)]/75 hover:bg-[var(--accent)]'
                                }`}
                              />
                            );
                          })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pagination Footer */}
          {totalMatchingLanes > lanes.length - 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs">
              <span className="text-[var(--ink-muted)] tabular-nums">
                Showing {lanes.length - 1} of {totalMatchingLanes} active lanes
              </span>
              <button
                type="button"
                onClick={() => setLaneLimit((n) => n + 20)}
                className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Show {Math.min(20, totalMatchingLanes - (lanes.length - 1))} more lanes
              </button>
            </div>
          )}
          </div>
        </div>
      )}

      {/* CHRONOLOGICAL FEED VIEW */}
      {viewMode === 'feed' && (
        <div className="flex flex-col gap-4">
          {feedSections.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--ink)]">
                No timeline entries match your current filter.
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Try clearing the search query or switching to All {story.vocabulary.unitPlural.toLowerCase()}.
              </p>
            </div>
          ) : (
            feedSections.map((sec) => {
              const isCollapsed = collapsedArcs.has(sec.id);
              const totalEvents = sec.chapters.reduce((sum, c) => sum + c.events.length, 0);
              const isArcExpanded = expandedFeedArcs.has(sec.id);
              const FEED_ARC_PAGE_SIZE = 24;
              const visibleChapters = isArcExpanded
                ? sec.chapters
                : sec.chapters.slice(0, FEED_ARC_PAGE_SIZE);
              const hiddenChapterCount = Math.max(0, sec.chapters.length - visibleChapters.length);

              return (
                <section
                  key={sec.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleArcCollapse(sec.id)}
                    className="flex w-full items-center justify-between gap-2.5 bg-[var(--surface-subtle)] px-3.5 sm:px-4 py-3 min-h-[48px] text-left hover:brightness-[0.98] transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                      )}
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: sec.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-display text-sm sm:text-base font-semibold text-[var(--ink)] truncate">
                          {sec.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                          {sec.rangeLabel ? `${sec.rangeLabel} · ` : ''}
                          {totalEvents} {totalEvents === 1 ? 'event' : 'events'}
                          {sec.chapters.length > 0
                            ? ` · ${sec.chapters.length} ${sec.chapters.length === 1 ? story.vocabulary.unitSingular.toLowerCase() : story.vocabulary.unitPlural.toLowerCase()}`
                            : ''}
                        </div>
                      </div>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-[var(--border)]">
                      {visibleChapters.map((chBlock) => (
                        <div
                          key={chBlock.key}
                          className="relative pl-6 pr-3.5 sm:px-4 py-3.5 flex flex-col gap-2.5"
                        >
                          {/* Subtle vertical timeline rail on mobile */}
                          <span
                            aria-hidden="true"
                            className="sm:hidden absolute left-[11px] top-0 bottom-0 w-px bg-[var(--border)]"
                          />
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: sec.color }}
                            className="sm:hidden absolute left-[8px] top-[18px] h-[7px] w-[7px] rounded-full ring-2 ring-[var(--surface)]"
                          />
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => onOpenChapterPage(chBlock.key)}
                                className="text-xs font-semibold tabular-nums text-[var(--accent)] hover:underline shrink-0"
                              >
                                {orderMode === 'reading'
                                  ? formatUnitLabel(story.vocabulary.unitShort, chBlock.key)
                                  : `Time ${chBlock.key}`}
                              </button>
                              {chBlock.journalTitle && (
                                <span className="text-sm font-semibold text-[var(--ink)]">
                                  {chBlock.journalTitle}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {onOpenCaptureAtChapter && orderMode === 'reading' && (
                                <button
                                  type="button"
                                  onClick={() => onOpenCaptureAtChapter(chBlock.key)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--accent)]"
                                >
                                  <Plus className="h-3 w-3" />
                                  Log
                                </button>
                              )}
                              {orderMode === 'reading' && (
                                <button
                                  type="button"
                                  onClick={() => onOpenChapterPage(chBlock.key)}
                                  className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                                >
                                  Open
                                </button>
                              )}
                            </div>
                          </div>

                          {chBlock.journalSummary && (
                            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                              {chBlock.journalSummary}
                            </p>
                          )}

                          {/* Events in this chapter */}
                          {chBlock.events.length > 0 && (
                            <div className="flex flex-col gap-2">
                              {chBlock.events.map((ev) => {
                                const place = ev.atId ? entriesById.get(ev.atId) : undefined;
                                const parts = (eventParticipants.get(ev.entryId) ?? [])
                                  .map((pid) => entriesById.get(pid))
                                  .filter((e): e is Entry => Boolean(e));

                                return (
                                  <div
                                    key={ev.opId}
                                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/65 px-3 py-2.5 flex flex-col gap-1.5"
                                  >
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                      <span className="text-sm font-semibold text-[var(--ink)]">
                                        {ev.title}
                                      </span>
                                      <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                                        {ev.until !== undefined && ev.until > ev.chapter
                                          ? formatEventSpan(
                                              story.vocabulary.unitShort,
                                              ev.chapter,
                                              ev.until,
                                              story.viewChapter,
                                            )
                                          : ''}
                                        {ev.timeLabel
                                          ? ev.until !== undefined && ev.until > ev.chapter
                                            ? ` · ${ev.timeLabel}`
                                            : ev.timeLabel
                                          : ''}
                                      </span>
                                    </div>
                                    {ev.note && (
                                      <p className="text-xs text-[var(--ink-muted)]">{ev.note}</p>
                                    )}
                                    {(place || parts.length > 0) && (
                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                        {place && (
                                          <button
                                            type="button"
                                            onClick={() => onPeekEntry(place.id)}
                                            className="inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--accent)]"
                                          >
                                            <MapPin className="h-3 w-3" />
                                            {place.name}
                                          </button>
                                        )}
                                        {parts.length > 0 && (
                                          <div className="flex flex-wrap items-center gap-1.5 text-[var(--ink-muted)]">
                                            <GitCommit className="h-3 w-3 shrink-0" />
                                            {parts.map((pe, pi) => (
                                              <React.Fragment key={pe.id}>
                                                {pi > 0 && <span>·</span>}
                                                <button
                                                  type="button"
                                                  onClick={() => onPeekEntry(pe.id)}
                                                  className="font-medium text-[var(--accent)] hover:underline"
                                                >
                                                  {pe.name}
                                                </button>
                                              </React.Fragment>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* State & link changes in this chapter */}
                          {chBlock.changes.length > 0 && (
                            <div className="flex flex-col gap-1 pl-1">
                              {chBlock.changes.slice(0, 8).map((chg) => (
                                <div
                                  key={chg.op.id}
                                  className="flex items-baseline gap-2 text-xs text-[var(--ink-muted)]"
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full shrink-0 translate-y-[-1px]"
                                    style={{ backgroundColor: chg.kind?.color ?? 'var(--accent)' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onPeekEntry(chg.entry.id)}
                                    className="font-medium text-[var(--ink)] hover:text-[var(--accent)] shrink-0"
                                  >
                                    {chg.entry.name}
                                  </button>
                                  <span className="truncate">{chg.text}</span>
                                </div>
                              ))}
                              {chBlock.changes.length > 8 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenChapterPage(chBlock.key)}
                                  className="self-start text-[11px] font-medium text-[var(--accent)] hover:underline mt-0.5"
                                >
                                  +{chBlock.changes.length - 8} more updates in{' '}
                                  {formatUnitLabel(story.vocabulary.unitShort, chBlock.key)}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                      {hiddenChapterCount > 0 && (
                        <div className="px-4 py-2.5 bg-[var(--surface-subtle)]/50">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFeedArcs((prev) => new Set([...prev, sec.id]))
                            }
                            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Show {hiddenChapterCount} more{' '}
                            {hiddenChapterCount === 1
                              ? story.vocabulary.unitSingular.toLowerCase()
                              : story.vocabulary.unitPlural.toLowerCase()}{' '}
                            in {sec.title}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {viewMode === 'matrix' && (
        <SwimlaneMatrixPanel
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          entries={entries}
          media={media}
          index={index}
          onPeekEntry={onPeekEntry}
          onOpenChapterPage={onOpenChapterPage}
        />
      )}

      {viewMode === 'diff' && (
        <ChapterDiffPanel
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          entries={entries}
          media={media}
          index={index}
          initialEntryId={initialDiffEntryId}
          onPeekEntry={onPeekEntry}
          onOpenEntry={onOpenEntry ?? onPeekEntry}
        />
      )}

    </div>
  );
}
