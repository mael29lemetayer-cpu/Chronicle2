import type {
  ActiveLinkView,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  EventRecord,
  Kind,
  RelationType,
  UnitNumber,
} from '../types/chronicle';
import { formatReference, normalizeName, quoteString } from './normalize';

export interface FieldRefEdge {
  id: string;
  fromId: string;
  toId: string;
  fieldId: string;
  fieldLabel: string;
  color: string;
}

/**
 * Extracts cross-kind entry-type field links from visible snapshots so Mindmap
 * can display structural links (e.g., *Sequence -> ^Sequence Type, ^Pathway -> #Holder)
 * without hardcoding any genre-specific names.
 */
export function extractFieldRefEdges(
  snapshots: EntrySnapshot[],
  visibleIdSet: Set<string>,
  entries: Entry[],
  storyId: string,
): FieldRefEdge[] {
  const byId = new Map<string, Entry>();
  const byKindAndName = new Map<string, Entry>();
  const byName = new Map<string, Entry>();

  for (const e of entries) {
    if (e.storyId !== storyId || e.deletedAt !== null) continue;
    byId.set(e.id, e);
    const norm = normalizeName(e.name);
    byKindAndName.set(`${e.kindId}::${norm}`, e);
    if (!byName.has(norm)) byName.set(norm, e);
  }

  const out: FieldRefEdge[] = [];
  const seen = new Set<string>();

  for (const snap of snapshots) {
    if (!visibleIdSet.has(snap.entry.id)) continue;
    for (const f of snap.kind.fields) {
      if (f.archived || f.type !== 'entry') continue;
      const val = snap.fields[f.id];
      if (!val || !val.value) continue;

      let target: Entry | undefined;
      if (val.targetId) {
        target = byId.get(val.targetId);
      }
      if (!target) {
        const norm = normalizeName(val.value);
        target = f.entryKindId
          ? byKindAndName.get(`${f.entryKindId}::${norm}`)
          : byName.get(norm);
      }
      if (!target || target.id === snap.entry.id) continue;
      if (!visibleIdSet.has(target.id)) continue;

      const edgeKey = `${snap.entry.id}::${f.id}::${target.id}`;
      if (seen.has(edgeKey)) continue;
      seen.add(edgeKey);

      out.push({
        id: `fref_${edgeKey}`,
        fromId: snap.entry.id,
        toId: target.id,
        fieldId: f.id,
        fieldLabel: f.label,
        color: snap.kind.color,
      });
    }
  }

  return out;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Deterministic radial layout placing rootId at (0, 0) and BFS hop rings outward.
 * Disconnected nodes sit on an outer ring.
 */
export function computeRadialLayout(
  nodeIds: string[],
  edges: Array<{ fromId: string; toId: string }>,
  rootId: string | null,
): Map<string, Point2D> {
  const pos = new Map<string, Point2D>();
  if (nodeIds.length === 0) return pos;

  const nodeSet = new Set(nodeIds);
  const adj = new Map<string, Set<string>>();
  for (const id of nodeIds) adj.set(id, new Set());
  for (const e of edges) {
    if (!nodeSet.has(e.fromId) || !nodeSet.has(e.toId) || e.fromId === e.toId) continue;
    adj.get(e.fromId)!.add(e.toId);
    adj.get(e.toId)!.add(e.fromId);
  }

  // Pick rootId or highest-degree hub node
  let centerId = rootId && nodeSet.has(rootId) ? rootId : nodeIds[0];
  if (!rootId || !nodeSet.has(rootId)) {
    let bestDeg = -1;
    for (const id of nodeIds) {
      const deg = adj.get(id)?.size ?? 0;
      if (deg > bestDeg) {
        bestDeg = deg;
        centerId = id;
      }
    }
  }

  const ringOf = new Map<string, number>([[centerId, 0]]);
  const queue: string[] = [centerId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const depth = ringOf.get(curr)!;
    for (const nxt of adj.get(curr) ?? []) {
      if (!ringOf.has(nxt)) {
        ringOf.set(nxt, depth + 1);
        queue.push(nxt);
      }
    }
  }

  let maxConnectedRing = 0;
  for (const d of ringOf.values()) {
    if (d > maxConnectedRing) maxConnectedRing = d;
  }

  const rings = new Map<number, string[]>();
  for (const id of nodeIds) {
    const r = ringOf.has(id) ? ringOf.get(id)! : maxConnectedRing + 1;
    const arr = rings.get(r) ?? [];
    arr.push(id);
    rings.set(r, arr);
  }

  pos.set(centerId, { x: 0, y: 0 });
  let prevRadius = 0;
  const sortedRings = Array.from(rings.keys()).sort((a, b) => a - b);
  for (const r of sortedRings) {
    if (r === 0) continue;
    const members = rings.get(r)!;
    const minCircRadius = (members.length * 104) / (Math.PI * 2);
    const radius = Math.max(prevRadius + 190, minCircRadius);
    prevRadius = radius;
    const step = (Math.PI * 2) / Math.max(1, members.length);
    members.forEach((id, idx) => {
      const angle = idx * step - Math.PI / 2;
      pos.set(id, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      });
    });
  }

  return pos;
}

/**
 * Deterministic column-by-kind layout so dense multi-kind schemas can be inspected
 * without tangled overlaps.
 */
export function computeKindColumnsLayout(
  entries: Entry[],
  kinds: Kind[],
): Map<string, Point2D> {
  const pos = new Map<string, Point2D>();
  const kindOrder = [...kinds].sort((a, b) => a.sort - b.sort);
  const byKind = new Map<string, Entry[]>();
  for (const e of entries) {
    const arr = byKind.get(e.kindId) ?? [];
    arr.push(e);
    byKind.set(e.kindId, arr);
  }

  const activeKinds = kindOrder.filter((k) => (byKind.get(k.id)?.length ?? 0) > 0);
  const colSpacing = 280;
  const rowSpacing = 82;
  const totalWidth = Math.max(0, (activeKinds.length - 1) * colSpacing);

  activeKinds.forEach((k, colIdx) => {
    const items = (byKind.get(k.id) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
    // Split very tall columns into 2 sub-columns for balanced aspect ratio
    const maxPerSubCol = 16;
    const subCols = Math.ceil(items.length / maxPerSubCol);
    const baseX = colIdx * colSpacing - totalWidth / 2;

    items.forEach((entry, idx) => {
      const subCol = Math.floor(idx / maxPerSubCol);
      const row = idx % maxPerSubCol;
      const rowsInThisSub = Math.min(maxPerSubCol, items.length - subCol * maxPerSubCol);
      const subOffsetX = subCols > 1 ? (subCol - (subCols - 1) / 2) * 140 : 0;
      const y = (row - (rowsInThisSub - 1) / 2) * rowSpacing;
      pos.set(entry.id, { x: baseX + subOffsetX, y });
    });
  });

  return pos;
}

/**
 * Packs timeline events inside a single lane into non-overlapping sub-rows
 * based on their horizontal pixel range so event badges never stack on top of each other.
 */
export interface PackedTimelineEvent {
  event: EventRecord;
  row: number;
  leftPct: number;
  widthPct: number | null;
  hasSpan: boolean;
}

export function packLaneEvents(
  events: EventRecord[],
  orderMode: 'reading' | 'chronological',
  axisMin: number,
  axisMax: number,
  trackWidthPx: number,
  direction: 'asc' | 'desc' = 'asc',
): { items: PackedTimelineEvent[]; rowCount: number } {
  const span = Math.max(1, axisMax - axisMin);
  const widthPx = Math.max(320, trackWidthPx);

  const toPct = (v: number) => {
    const norm = Math.max(0, Math.min(1, (v - axisMin) / span));
    return direction === 'desc' ? (1 - norm) * 100 : norm * 100;
  };

  const sorted = [...events].sort((a, b) => {
    const ka = orderMode === 'reading' ? a.chapter : (a.timeKey ?? a.chapter);
    const kb = orderMode === 'reading' ? b.chapter : (b.timeKey ?? b.chapter);
    if (ka !== kb) return direction === 'desc' ? kb - ka : ka - kb;
    return a.title.localeCompare(b.title);
  });

  const rowRightEdgePx: number[] = [];
  const packed: PackedTimelineEvent[] = [];

  for (const ev of sorted) {
    const posVal = orderMode === 'reading' ? ev.chapter : (ev.timeKey ?? ev.chapter);
    const clampedUntil = ev.until !== undefined ? Math.min(ev.until, axisMax) : undefined;
    const hasSpan = orderMode === 'reading' && clampedUntil !== undefined && clampedUntil > ev.chapter;

    const pStart = toPct(posVal);
    const pEnd = hasSpan ? toPct(clampedUntil!) : pStart;
    const rawLeftPct = Math.min(pStart, pEnd);
    const rawRightPct = Math.max(pStart, pEnd);
    const widthPct = hasSpan ? Math.max(4, rawRightPct - rawLeftPct) : null;

    const estLabelPx = Math.min(198, Math.max(82, ev.title.length * 6.9 + 26));
    const rawLeftPx = (rawLeftPct / 100) * widthPx;
    const spanPx = widthPct !== null ? (widthPct / 100) * widthPx : estLabelPx;
    const itemWidthPx = Math.max(estLabelPx, spanPx);
    const startPx = hasSpan
      ? Math.max(4, Math.min(rawLeftPx, Math.max(4, widthPx - itemWidthPx - 8)))
      : Math.max(4, Math.min(rawLeftPx, Math.max(4, widthPx - itemWidthPx - 8)));
    const endPx = startPx + itemWidthPx + 10;
    const leftPct = (startPx / widthPx) * 100;

    let assignedRow = -1;
    for (let r = 0; r < rowRightEdgePx.length; r++) {
      if (rowRightEdgePx[r] <= startPx) {
        assignedRow = r;
        rowRightEdgePx[r] = endPx;
        break;
      }
    }
    if (assignedRow === -1) {
      assignedRow = rowRightEdgePx.length;
      rowRightEdgePx.push(endPx);
    }

    packed.push({
      event: ev,
      row: assignedRow,
      leftPct,
      widthPct,
      hasSpan,
    });
  }

  return {
    items: packed,
    rowCount: Math.max(1, rowRightEdgePx.length),
  };
}

/**
 * Computes active link-role badge text for an entry in Capture / Inspector views.
 */
export function getEntryActiveRelationSummaries(
  index: CompiledStoryIndex,
  entryId: string,
  chapter: UnitNumber,
  entriesById: Map<string, Entry>,
  kindsById: Map<string, Kind>,
  relsById: Map<string, RelationType>,
  links: ActiveLinkView[],
): Array<{
  link: ActiveLinkView;
  direction: 'out' | 'in';
  rel: RelationType;
  other: Entry;
  otherKind: Kind | undefined;
}> {
  const out: Array<{
    link: ActiveLinkView;
    direction: 'out' | 'in';
    rel: RelationType;
    other: Entry;
    otherKind: Kind | undefined;
  }> = [];

  for (const lk of links) {
    if (lk.fromId !== entryId && lk.toId !== entryId) continue;
    const rel = relsById.get(lk.relationTypeId);
    if (!rel) continue;
    const direction: 'out' | 'in' = lk.fromId === entryId ? 'out' : 'in';
    const otherId = direction === 'out' ? lk.toId : lk.fromId;
    const other = entriesById.get(otherId);
    if (!other) continue;
    out.push({
      link: lk,
      direction,
      rel,
      other,
      otherKind: kindsById.get(other.kindId),
    });
  }
  void index;
  void chapter;
  return out;
}

/**
 * Pure formula generator for Kind-Adapted Entry Creation & Multi-Entry Connected Batch Discovery.
 * Produces standard Chronicle formula lines so every item compiles cleanly through compileFormulas().
 */
export interface BatchEntryUnlinkDraft {
  id: string;
  relationTypeId: string;
  targetEntryId: string;
  /** Optional display hint for the target entry */
  targetName?: string;
}

export interface BatchEntryDraft {
  tempId: string;
  isExisting: boolean;
  existingEntryId?: string;
  kindId: string;
  name: string;
  description: string;
  aliases: string[];
  /** Map of fieldId -> string value (for choice/text/number) or target ref/name (for entry) or comma-separated items (for list) */
  fields: Record<string, string>;
  /** Optional map of entry-fieldId -> resolved target ref (e.g. "^Seer") */
  entryFieldRefs?: Record<string, string>;
  /** Optional new name when renaming an existing entry inside Batch */
  renameTo?: string;
  /** Keep previous name as an alias when renaming (defaults to true) */
  renameKeepAlias?: boolean;
  /** Quotes attributed to this entry (`QUOTE(ref, "...")`) */
  quotes?: string[];
  /** Notes attached to this entry (`NOTE(ref, "...")`) */
  notes?: string[];
  /** Active connections to end (`UNLINK(ref, "rel", target)`) for existing entries */
  unlinks?: BatchEntryUnlinkDraft[];
  suspected?: boolean;
}

export interface BatchLinkDraft {
  id: string;
  fromRef: string; // either tempId (prefix "tmp:") or existing entryId (prefix "ent:")
  relationTypeId: string;
  toRef: string; // either "tmp:..." or "ent:..."
  role: string;
  note?: string;
  suspected?: boolean;
  /** Defaults to 'link'; when 'unlink', emits UNLINK(from, rel, to) */
  mode?: 'link' | 'unlink';
}

export interface BatchSceneContext {
  eventTitle?: string;
  eventTimeLabel?: string;
  eventPlaceEntryId?: string | null;
  sharedLinkRelationId?: string | null;
  sharedLinkTargetRef?: string | null; // "tmp:..." or "ent:..."
  sharedLinkRole?: string;
}

export function formatFormulaValueToken(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '""';
  if (/^[A-Za-z0-9_-]+$/.test(trimmed)) return trimmed;
  return quoteString(trimmed);
}

export function buildBatchDiscoveryFormulas(params: {
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  scene?: BatchSceneContext;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
}): Array<{ formula: string; summary: string; suspected: boolean }> {
  const { drafts, links, scene, kinds, relationTypes, entries } = params;
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const draftsByTempId = new Map(drafts.map((d) => [d.tempId, d]));

  const resolveRefToken = (refKey: string): { token: string; displayName: string; kindId: string } | null => {
    if (refKey.startsWith('tmp:')) {
      const d = draftsByTempId.get(refKey.slice(4));
      if (!d || !d.name.trim()) return null;
      const k = kindsById.get(d.kindId);
      if (!k) return null;
      return {
        token: formatReference(k.sigil, d.name.trim()),
        displayName: d.name.trim(),
        kindId: k.id,
      };
    }
    if (refKey.startsWith('ent:')) {
      const e = entriesById.get(refKey.slice(4));
      if (!e) return null;
      const k = kindsById.get(e.kindId);
      if (!k) return null;
      return {
        token: formatReference(k.sigil, e.name),
        displayName: e.name,
        kindId: k.id,
      };
    }
    return null;
  };

  const out: Array<{ formula: string; summary: string; suspected: boolean }> = [];
  const pushLine = (formula: string, summary: string, suspected = false) => {
    const line = suspected ? `maybe ${formula}` : formula;
    out.push({
      formula: line,
      summary: suspected ? `Theory: ${summary}` : summary,
      suspected,
    });
  };

  // 1. Create/describe each draft entry + its kind-adapted fields & aliases
  for (const d of drafts) {
    const name = d.name.trim();
    if (!name) continue;
    const kind = kindsById.get(d.kindId);
    if (!kind) continue;
    const ref = formatReference(kind.sigil, name);
    const sus = Boolean(d.suspected);

    if (!d.isExisting) {
      if (d.description.trim()) {
        pushLine(
          `${ref}: ${quoteString(d.description.trim())}`,
          `New ${kind.name}: ${name}`,
          sus,
        );
      } else {
        pushLine(`NEW(${ref})`, `New ${kind.name}: ${name}`, sus);
      }
    } else if (d.description.trim()) {
      pushLine(`${ref}: ${quoteString(d.description.trim())}`, `Describe ${name}`, sus);
    }

    for (const rawAlias of d.aliases) {
      const al = rawAlias.trim();
      if (!al) continue;
      pushLine(`ALIAS(${ref}, ${quoteString(al)})`, `${name} aka "${al}"`, sus);
    }

    for (const f of kind.fields) {
      if (f.archived) continue;
      const entryRef = d.entryFieldRefs?.[f.id]?.trim();
      const rawVal = (d.fields[f.id] ?? '').trim();

      if (f.type === 'entry') {
        if (entryRef) {
          pushLine(`${ref}.${f.id} = ${entryRef}`, `${name} · ${f.label} → ${entryRef}`, sus);
        } else if (rawVal) {
          const targetKind = f.entryKindId ? kindsById.get(f.entryKindId) : undefined;
          const token = targetKind
            ? formatReference(targetKind.sigil, rawVal)
            : formatFormulaValueToken(rawVal);
          pushLine(`${ref}.${f.id} = ${token}`, `${name} · ${f.label} → ${rawVal}`, sus);
        }
        continue;
      }

      if (!rawVal) continue;

      if (f.type === 'list') {
        const items = rawVal
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const item of items) {
          pushLine(
            `${ref}.${f.id} += ${formatFormulaValueToken(item)}`,
            `${name} + ${f.label}: ${item}`,
            sus,
          );
        }
      } else {
        pushLine(
          `${ref}.${f.id} = ${formatFormulaValueToken(rawVal)}`,
          `${name} · ${f.label} → ${rawVal}`,
          sus,
        );
      }
    }
  }

  // 2. Shared Scene Event linking all entries in batch
  if (scene?.eventTitle && scene.eventTitle.trim()) {
    const timelineKind = kinds.find((k) => k.isTimeline);
    const sigil = timelineKind?.sigil ?? '!';
    const parts = [`${sigil}${quoteString(scene.eventTitle.trim())}`];
    for (const d of drafts) {
      if (!d.name.trim()) continue;
      const k = kindsById.get(d.kindId);
      if (!k || k.isTimeline) continue;
      parts.push(formatReference(k.sigil, d.name.trim()));
    }
    if (scene.eventPlaceEntryId) {
      const place = entriesById.get(scene.eventPlaceEntryId);
      const pk = place ? kindsById.get(place.kindId) : null;
      if (place && pk) {
        parts.push(`at ${formatReference(pk.sigil, place.name)}`);
      }
    }
    if (scene.eventTimeLabel?.trim()) {
      parts.push(`when ${quoteString(scene.eventTimeLabel.trim())}`);
    }
    pushLine(parts.join(' '), `Event "${scene.eventTitle.trim()}"`);
  }

  // 3. Shared Context Relation applied to compatible drafts (e.g., everyone located in %Tingen or member of #Faction)
  if (scene?.sharedLinkRelationId && scene.sharedLinkTargetRef) {
    const rel = relsById.get(scene.sharedLinkRelationId);
    const target = resolveRefToken(scene.sharedLinkTargetRef);
    if (rel && target) {
      const phrase = rel.phrases[0] || rel.name;
      for (const d of drafts) {
        if (!d.name.trim()) continue;
        if (`tmp:${d.tempId}` === scene.sharedLinkTargetRef) continue;
        if (d.existingEntryId && `ent:${d.existingEntryId}` === scene.sharedLinkTargetRef) continue;
        if (
          rel.allowedSourceKindIds.length > 0 &&
          !rel.allowedSourceKindIds.includes(d.kindId)
        ) {
          continue;
        }
        const k = kindsById.get(d.kindId);
        if (!k) continue;
        const srcToken = formatReference(k.sigil, d.name.trim());
        const parts = [`${srcToken} ${phrase} ${target.token}`];
        if (scene.sharedLinkRole?.trim()) {
          parts.push(`as ${quoteString(scene.sharedLinkRole.trim())}`);
        }
        pushLine(
          parts.join(' '),
          `${d.name.trim()} ${phrase} ${target.displayName}${scene.sharedLinkRole?.trim() ? ` (${scene.sharedLinkRole.trim()})` : ''}`,
          Boolean(d.suspected),
        );
      }
    }
  }

  // 4. Explicit Inter-Entry Connections
  for (const lk of links) {
    const rel = relsById.get(lk.relationTypeId);
    const from = resolveRefToken(lk.fromRef);
    const to = resolveRefToken(lk.toRef);
    if (!rel || !from || !to || from.token === to.token) continue;
    const phrase = rel.phrases[0] || rel.name;
    const parts = [`${from.token} ${phrase} ${to.token}`];
    if (lk.role.trim()) parts.push(`as ${quoteString(lk.role.trim())}`);
    if (lk.note?.trim()) parts.push(`note: ${quoteString(lk.note.trim())}`);
    pushLine(
      parts.join(' '),
      `${from.displayName} ${phrase} ${to.displayName}${lk.role.trim() ? ` (${lk.role.trim()})` : ''}`,
      Boolean(lk.suspected),
    );
  }

  return out;
}

/**
 * Organic Multi-Description Merger
 * Stitches chronological description entries into flowing narrative prose with natural
 * unit-based temporal connectors (e.g., "After Ch 54, ...", "By Ch 120, ...")
 * while preserving clickable chapter metadata for every segment.
 */
export interface MergedDescriptionSegment {
  opId: string;
  statementId: string;
  chapter: UnitNumber;
  connector: string | null;
  text: string;
  certainty: 'confirmed' | 'suspected';
}

const LOWERCASE_SAFE_STARTERS = new Set([
  'a',
  'an',
  'the',
  'now',
  'later',
  'after',
  'before',
  'by',
  'since',
  'currently',
  'formerly',
  'originally',
  'officially',
  'secretly',
  'publicly',
  'quietly',
  'became',
  'becomes',
  'becoming',
  'joined',
  'joins',
  'left',
  'leaves',
  'discovered',
  'discovers',
  'learned',
  'learns',
  'acquired',
  'acquires',
  'gained',
  'gains',
  'lost',
  'loses',
  'works',
  'worked',
  'serves',
  'served',
  'leads',
  'led',
  'holds',
  'held',
  'has',
  'had',
  'is',
  'was',
  'are',
  'were',
  'appears',
  'appeared',
  'revealed',
  'known',
  'acting',
  'using',
  'wielding',
  'living',
  'residing',
  'carrying',
  'wearing',
  'also',
  'still',
  'no',
  'not',
]);

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?…]["'”’]?$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function adaptClauseAfterConnector(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const firstWordMatch = trimmed.match(/^([A-Za-z]+)(\b[\s\S]*)$/);
  if (!firstWordMatch) return trimmed;
  const firstWord = firstWordMatch[1];
  // Preserve all-caps acronyms (e.g. "HQ") and proper nouns not in safe list
  if (firstWord.length > 1 && firstWord === firstWord.toUpperCase()) return trimmed;
  if (LOWERCASE_SAFE_STARTERS.has(firstWord.toLowerCase())) {
    return firstWord.toLowerCase() + firstWordMatch[2];
  }
  return trimmed;
}

export function formatMergedDescriptions(
  history: Array<{
    opId: string;
    statementId: string;
    chapter: UnitNumber;
    value: string;
    certainty: 'confirmed' | 'suspected';
  }>,
  unitShort: string,
): { segments: MergedDescriptionSegment[]; plainText: string } {
  const clean = history
    .filter((h) => h.value && h.value.trim().length > 0)
    .slice()
    .sort((a, b) => a.chapter - b.chapter);

  if (clean.length === 0) {
    return { segments: [], plainText: '' };
  }

  const label = unitShort.trim() || 'Ch';
  const chapterTransitions = [
    (ch: UnitNumber) => `After ${label} ${ch}`,
    (ch: UnitNumber) => `By ${label} ${ch}`,
    (ch: UnitNumber) => `From ${label} ${ch}`,
    (ch: UnitNumber) => `Later in ${label} ${ch}`,
  ];

  const segments: MergedDescriptionSegment[] = [];
  let transitionIdx = 0;

  for (let i = 0; i < clean.length; i++) {
    const item = clean[i];
    const prev = i > 0 ? clean[i - 1] : null;
    const isLast = i === clean.length - 1;

    if (i === 0) {
      const body = isLast ? item.value.trim() : ensureSentenceEnding(item.value);
      segments.push({
        opId: item.opId,
        statementId: item.statementId,
        chapter: item.chapter,
        connector: null,
        text: body,
        certainty: item.certainty,
      });
      continue;
    }

    if (prev && item.chapter === prev.chapter) {
      // Same chapter addition: flow seamlessly without repeating the chapter prefix
      const body = isLast ? item.value.trim() : ensureSentenceEnding(item.value);
      segments.push({
        opId: item.opId,
        statementId: item.statementId,
        chapter: item.chapter,
        connector: null,
        text: body,
        certainty: item.certainty,
      });
      continue;
    }

    const connector = chapterTransitions[transitionIdx % chapterTransitions.length](item.chapter);
    transitionIdx++;
    const adapted = adaptClauseAfterConnector(item.value);
    const body = isLast ? adapted : ensureSentenceEnding(adapted);
    segments.push({
      opId: item.opId,
      statementId: item.statementId,
      chapter: item.chapter,
      connector,
      text: body,
      certainty: item.certainty,
    });
  }

  const plainText = segments
    .map((seg) => (seg.connector ? `${seg.connector}, ${seg.text}` : seg.text))
    .join(' ');

  return { segments, plainText };
}

/**
 * True Spatial Cluster Layout for Mindmap:
 * - Exclusive group members sit cleanly inside their cluster bubble.
 * - Multi-group ("bridge") members sit in a shared bridge zone between their groups
 *   so they NEVER stretch a single bubble across the canvas.
 * - Non-members ("unassigned") are strictly placed OUTSIDE every cluster bubble's
 *   exclusion radius so no unrelated person ever sits inside a group's zone.
 */
export interface ClusterLayoutInput {
  groupId: string;
  memberIds: string[];
}

export interface ClusterBubbleLayout {
  groupId: string;
  cx: number;
  cy: number;
  radius: number;
  exclusiveMemberIds: string[];
  allMemberIds: string[];
}

export interface ClusteredLayoutResult {
  positions: Map<string, Point2D>;
  bubbles: ClusterBubbleLayout[];
  bridgeNodes: Array<{ nodeId: string; groupIds: string[] }>;
  unassignedNodeIds: string[];
}

export function computeClusteredLayout(
  nodeIds: string[],
  clusters: ClusterLayoutInput[],
  edges: Array<{ fromId: string; toId: string }>,
): ClusteredLayoutResult {
  const positions = new Map<string, Point2D>();
  const nodeSet = new Set(nodeIds);
  const validClusters = clusters
    .map((c) => ({
      groupId: c.groupId,
      memberIds: Array.from(new Set(c.memberIds.filter((id) => nodeSet.has(id)))),
    }))
    .filter((c) => c.memberIds.length > 0);

  if (validClusters.length === 0) {
    return {
      positions: computeRadialLayout(nodeIds, edges, null),
      bubbles: [],
      bridgeNodes: [],
      unassignedNodeIds: [...nodeIds],
    };
  }

  // Track which clusters each node belongs to
  const nodeToGroups = new Map<string, string[]>();
  for (const c of validClusters) {
    for (const mid of c.memberIds) {
      const list = nodeToGroups.get(mid) ?? [];
      if (!list.includes(c.groupId)) list.push(c.groupId);
      nodeToGroups.set(mid, list);
    }
  }

  const exclusiveByGroup = new Map<string, string[]>();
  for (const c of validClusters) exclusiveByGroup.set(c.groupId, []);

  const bridgeNodes: Array<{ nodeId: string; groupIds: string[] }> = [];
  const unassignedNodeIds: string[] = [];

  for (const id of nodeIds) {
    const groups = nodeToGroups.get(id) ?? [];
    if (groups.length === 0) {
      unassignedNodeIds.push(id);
    } else if (groups.length === 1) {
      exclusiveByGroup.get(groups[0])!.push(id);
    } else {
      // If the node IS one of the cluster group entries itself, anchor it inside its own bubble
      if (groups.includes(id) && exclusiveByGroup.has(id)) {
        exclusiveByGroup.get(id)!.push(id);
      } else {
        bridgeNodes.push({ nodeId: id, groupIds: groups });
      }
    }
  }

  // Compute each cluster's tight bubble radius from its exclusive members
  const bubbleRadii = new Map<string, number>();
  for (const c of validClusters) {
    const excl = exclusiveByGroup.get(c.groupId) ?? [];
    const othersCount = excl.filter((id) => id !== c.groupId).length;
    if (othersCount === 0) {
      bubbleRadii.set(c.groupId, 76);
    } else if (othersCount <= 6) {
      bubbleRadii.set(c.groupId, Math.max(96, 68 + othersCount * 11));
    } else {
      const innerRing = 6;
      const outerCount = othersCount - innerRing;
      const outerRingR = Math.max(132, (outerCount * 68) / (Math.PI * 2));
      bubbleRadii.set(c.groupId, Math.round(outerRingR + 54));
    }
  }

  // Place cluster centers in a well-spaced ring/grid so bubbles never overlap
  const sortedClusters = [...validClusters].sort((a, b) => {
    const ra = bubbleRadii.get(a.groupId) ?? 80;
    const rb = bubbleRadii.get(b.groupId) ?? 80;
    return rb - ra;
  });

  const maxR = Math.max(...sortedClusters.map((c) => bubbleRadii.get(c.groupId) ?? 80));
  const clusterCount = sortedClusters.length;
  const bubbleCenters = new Map<string, Point2D>();

  if (clusterCount === 1) {
    bubbleCenters.set(sortedClusters[0].groupId, { x: 0, y: 0 });
  } else if (clusterCount <= 7) {
    const minChord = maxR * 2 + 175;
    const ringR = Math.max(
      minChord / (2 * Math.sin(Math.PI / clusterCount)),
      maxR + 145,
    );
    sortedClusters.forEach((c, idx) => {
      const angle = (idx / clusterCount) * Math.PI * 2 - Math.PI / 2;
      bubbleCenters.set(c.groupId, {
        x: Math.cos(angle) * ringR,
        y: Math.sin(angle) * ringR,
      });
    });
  } else {
    const cols = Math.ceil(Math.sqrt(clusterCount));
    const rows = Math.ceil(clusterCount / cols);
    const cellX = maxR * 2 + 190;
    const cellY = maxR * 2 + 190;
    sortedClusters.forEach((c, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      bubbleCenters.set(c.groupId, {
        x: (col - (cols - 1) / 2) * cellX,
        y: (row - (rows - 1) / 2) * cellY,
      });
    });
  }

  // Place exclusive members tightly inside their cluster bubble
  const bubbles: ClusterBubbleLayout[] = [];
  for (const c of sortedClusters) {
    const center = bubbleCenters.get(c.groupId)!;
    const radius = bubbleRadii.get(c.groupId)!;
    const excl = exclusiveByGroup.get(c.groupId) ?? [];
    const hasGroupNode = excl.includes(c.groupId);
    const others = excl.filter((id) => id !== c.groupId);

    if (hasGroupNode) {
      positions.set(c.groupId, { x: center.x, y: center.y });
    }

    if (others.length === 1 && !hasGroupNode) {
      positions.set(others[0], { x: center.x, y: center.y });
    } else if (others.length <= 6) {
      const r = hasGroupNode ? Math.max(46, radius - 42) : Math.max(38, radius - 44);
      others.forEach((id, idx) => {
        const a = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
        positions.set(id, {
          x: center.x + Math.cos(a) * r,
          y: center.y + Math.sin(a) * r,
        });
      });
    } else {
      const inner = others.slice(0, 6);
      const outer = others.slice(6);
      const rInner = Math.max(54, radius * 0.44);
      const rOuter = Math.max(106, radius - 42);
      inner.forEach((id, idx) => {
        const a = (idx / inner.length) * Math.PI * 2 - Math.PI / 2;
        positions.set(id, {
          x: center.x + Math.cos(a) * rInner,
          y: center.y + Math.sin(a) * rInner,
        });
      });
      outer.forEach((id, idx) => {
        const a = (idx / outer.length) * Math.PI * 2 - Math.PI / 2 + 0.25;
        positions.set(id, {
          x: center.x + Math.cos(a) * rOuter,
          y: center.y + Math.sin(a) * rOuter,
        });
      });
    }

    bubbles.push({
      groupId: c.groupId,
      cx: center.x,
      cy: center.y,
      radius,
      exclusiveMemberIds: excl,
      allMemberIds: c.memberIds,
    });
  }

  // Helper: push a point strictly outside EVERY cluster bubble
  const pushOutsideAllBubbles = (pt: Point2D, margin: number): Point2D => {
    let x = pt.x;
    let y = pt.y;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const b of bubbles) {
        const dx = x - b.cx;
        const dy = y - b.cy;
        const dist = Math.hypot(dx, dy);
        const minAllowed = b.radius + margin;
        if (dist < minAllowed) {
          const angle = dist > 0.001 ? Math.atan2(dy, dx) : Math.atan2(b.cy || 1, b.cx || 1);
          x = b.cx + Math.cos(angle) * (minAllowed + 4);
          y = b.cy + Math.sin(angle) * (minAllowed + 4);
          moved = true;
        }
      }
      if (!moved) break;
    }
    return { x, y };
  };

  // Place multi-group bridge nodes near the weighted midpoint of their groups, outside all bubbles
  const bridgeBuckets = new Map<string, Array<{ nodeId: string; groupIds: string[] }>>();
  for (const bn of bridgeNodes) {
    const key = [...bn.groupIds].sort().join('|');
    const arr = bridgeBuckets.get(key) ?? [];
    arr.push(bn);
    bridgeBuckets.set(key, arr);
  }

  for (const bucket of bridgeBuckets.values()) {
    const sampleGroups = bucket[0].groupIds;
    const pts = sampleGroups
      .map((gid) => bubbleCenters.get(gid))
      .filter((p): p is Point2D => Boolean(p));
    const avgX = pts.reduce((s, p) => s + p.x, 0) / Math.max(1, pts.length);
    const avgY = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);

    // Spread multiple nodes sharing the exact same group combination along a perpendicular line
    let perpAngle = 0;
    if (pts.length >= 2) {
      perpAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) + Math.PI / 2;
    }

    bucket.forEach((bn, idx) => {
      const offset = (idx - (bucket.length - 1) / 2) * 76;
      const rawPt = {
        x: avgX + Math.cos(perpAngle) * offset,
        y: avgY + Math.sin(perpAngle) * offset,
      };
      positions.set(bn.nodeId, pushOutsideAllBubbles(rawPt, 46));
    });
  }

  // Place unassigned / non-member nodes on clean outer rings strictly outside ALL cluster bubbles
  if (unassignedNodeIds.length > 0) {
    let maxClusterExtent = 0;
    for (const b of bubbles) {
      const extent = Math.hypot(b.cx, b.cy) + b.radius;
      if (extent > maxClusterExtent) maxClusterExtent = extent;
    }

    // Build adjacency so unassigned nodes prefer sitting near the angle of a connected member
    const adj = new Map<string, string[]>();
    for (const e of edges) {
      if (!nodeSet.has(e.fromId) || !nodeSet.has(e.toId)) continue;
      if (!adj.has(e.fromId)) adj.set(e.fromId, []);
      if (!adj.has(e.toId)) adj.set(e.toId, []);
      adj.get(e.fromId)!.push(e.toId);
      adj.get(e.toId)!.push(e.fromId);
    }

    // Sort unassigned nodes by preferred angle to reduce edge crossings
    const withAngle = unassignedNodeIds.map((id, idx) => {
      const neighbors = adj.get(id) ?? [];
      let sx = 0;
      let sy = 0;
      let count = 0;
      for (const nid of neighbors) {
        const np = positions.get(nid);
        if (np) {
          sx += np.x;
          sy += np.y;
          count++;
        }
      }
      const prefAngle =
        count > 0
          ? Math.atan2(sy / count, sx / count)
          : (idx / Math.max(1, unassignedNodeIds.length)) * Math.PI * 2 - Math.PI / 2;
      return { id, prefAngle };
    });
    withAngle.sort((a, b) => a.prefAngle - b.prefAngle);

    const perRing = 28;
    const baseOuterR = Math.max(
      maxClusterExtent + 120,
      (Math.min(perRing, withAngle.length) * 86) / (Math.PI * 2),
    );

    withAngle.forEach((item, idx) => {
      const ringIdx = Math.floor(idx / perRing);
      const posInRing = idx % perRing;
      const countInThisRing = Math.min(perRing, withAngle.length - ringIdx * perRing);
      const r = baseOuterR + ringIdx * 105;
      const angle = (posInRing / Math.max(1, countInThisRing)) * Math.PI * 2 - Math.PI / 2;
      const rawPt = { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
      positions.set(item.id, pushOutsideAllBubbles(rawPt, 72));
    });
  }

  return {
    positions,
    bubbles,
    bridgeNodes,
    unassignedNodeIds,
  };
}

export type FormulaTextToken =
  | { type: 'text'; text: string }
  | { type: 'entry'; text: string; entryId: string; color: string };

/**
 * Splits a formula/log string into plain text and live clickable entry tokens
 * using only the story's configured Kind sigils and active Entry names.
 * Supports bracketed (`@[Multi Word]`), quoted (`@"Multi Word"`), and bare (`@Word` / `@Multi Word`) forms.
 */
export function tokenizeClickableFormula(
  formulaText: string,
  entries: Entry[],
  kinds: Kind[],
): FormulaTextToken[] {
  if (!formulaText) return [];
  const activeKinds = kinds.filter((k) => k.sigil.length > 0);
  if (activeKinds.length === 0) return [{ type: 'text', text: formulaText }];

  const kindsById = new Map(activeKinds.map((k) => [k.id, k]));
  const sigilsSorted = Array.from(new Set(activeKinds.map((k) => k.sigil))).sort(
    (a, b) => b.length - a.length,
  );

  // Map sigil -> normalized name -> entry info + sorted name candidates for greedy bare matching
  const exactLookup = new Map<string, { entryId: string; color: string }>();
  const bySigilCandidates = new Map<
    string,
    Array<{ nameLower: string; len: number; entryId: string; color: string }>
  >();

  for (const e of entries) {
    if (e.deletedAt !== null) continue;
    const k = kindsById.get(e.kindId);
    if (!k) continue;
    const norm = normalizeName(e.name);
    if (!norm) continue;
    const info = { entryId: e.id, color: k.color };
    const key = `${k.sigil}::${norm}`;
    if (!exactLookup.has(key)) exactLookup.set(key, info);

    const list = bySigilCandidates.get(k.sigil) ?? [];
    list.push({
      nameLower: e.name.toLowerCase(),
      len: e.name.length,
      entryId: e.id,
      color: k.color,
    });
    bySigilCandidates.set(k.sigil, list);
  }

  for (const list of bySigilCandidates.values()) {
    list.sort((a, b) => b.len - a.len);
  }

  const tokens: FormulaTextToken[] = [];
  let plainStart = 0;
  let i = 0;
  const n = formulaText.length;
  let insidePlainQuote = false;

  const flushPlain = (endIdx: number) => {
    if (endIdx > plainStart) {
      tokens.push({ type: 'text', text: formulaText.slice(plainStart, endIdx) });
    }
  };

  const isBoundaryAfter = (pos: number): boolean => {
    if (pos >= n) return true;
    const ch = formulaText[pos];
    return !/[A-Za-z0-9_]/.test(ch);
  };

  const isBoundaryBefore = (pos: number): boolean => {
    if (pos <= 0) return true;
    const prev = formulaText[pos - 1];
    return !/[A-Za-z0-9_]/.test(prev);
  };

  while (i < n) {
    const ch = formulaText[i];

    // Toggle plain quote tracking (ignoring escaped quotes)
    if (ch === '"' && (i === 0 || formulaText[i - 1] !== '\\')) {
      insidePlainQuote = !insidePlainQuote;
      i++;
      continue;
    }

    if (!insidePlainQuote && isBoundaryBefore(i)) {
      let matchedSigil: string | null = null;
      for (const sig of sigilsSorted) {
        if (formulaText.startsWith(sig, i)) {
          matchedSigil = sig;
          break;
        }
      }

      if (matchedSigil) {
        const afterSig = i + matchedSigil.length;

        // Case 1: Bracketed form <sigil>[Name]
        if (afterSig < n && formulaText[afterSig] === '[') {
          const closeIdx = formulaText.indexOf(']', afterSig + 1);
          if (closeIdx > afterSig + 1) {
            const inner = formulaText.slice(afterSig + 1, closeIdx);
            const hit = exactLookup.get(`${matchedSigil}::${normalizeName(inner)}`);
            if (hit) {
              flushPlain(i);
              tokens.push({
                type: 'entry',
                text: formulaText.slice(i, closeIdx + 1),
                entryId: hit.entryId,
                color: hit.color,
              });
              i = closeIdx + 1;
              plainStart = i;
              continue;
            }
          }
        }

        // Case 2: Quoted form <sigil>"Name"
        if (afterSig < n && formulaText[afterSig] === '"') {
          let closeIdx = afterSig + 1;
          while (closeIdx < n) {
            if (formulaText[closeIdx] === '"' && formulaText[closeIdx - 1] !== '\\') break;
            closeIdx++;
          }
          if (closeIdx < n && closeIdx > afterSig + 1) {
            const inner = formulaText.slice(afterSig + 1, closeIdx).replace(/\\"/g, '"');
            const hit = exactLookup.get(`${matchedSigil}::${normalizeName(inner)}`);
            if (hit) {
              flushPlain(i);
              tokens.push({
                type: 'entry',
                text: formulaText.slice(i, closeIdx + 1),
                entryId: hit.entryId,
                color: hit.color,
              });
              i = closeIdx + 1;
              plainStart = i;
              continue;
            }
          }
        }

        // Case 3: Bare form matching any known entry name for this sigil (longest first)
        const candidates = bySigilCandidates.get(matchedSigil);
        if (candidates && afterSig < n) {
          const remainingLower = formulaText.slice(afterSig).toLowerCase();
          let bareHit: { len: number; entryId: string; color: string } | null = null;
          for (const cand of candidates) {
            if (
              remainingLower.startsWith(cand.nameLower) &&
              isBoundaryAfter(afterSig + cand.len)
            ) {
              bareHit = cand;
              break;
            }
          }
          if (bareHit) {
            flushPlain(i);
            const endIdx = afterSig + bareHit.len;
            tokens.push({
              type: 'entry',
              text: formulaText.slice(i, endIdx),
              entryId: bareHit.entryId,
              color: bareHit.color,
            });
            i = endIdx;
            plainStart = i;
            continue;
          }
        }
      }
    }

    i++;
  }

  flushPlain(n);
  return tokens;
}

/**
 * Tokenizes plain-language text (such as Capture staging summaries or live formula previews)
 * by matching sigil-prefixed refs first and then whole-word entry names (longest first).
 */
export function tokenizePlainEntryMentions(
  text: string,
  entries: Entry[],
  kinds: Kind[],
): FormulaTextToken[] {
  if (!text) return [];
  const baseTokens = tokenizeClickableFormula(text, entries, kinds);
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const candidates = entries
    .filter((e) => e.deletedAt === null && e.name.trim().length >= 2)
    .map((e) => ({
      entryId: e.id,
      nameLower: e.name.trim().toLowerCase(),
      len: e.name.trim().length,
      color: kindsById.get(e.kindId)?.color ?? 'var(--accent)',
    }))
    .sort((a, b) => b.len - a.len);

  if (candidates.length === 0) return baseTokens;

  const isWordChar = (ch: string | undefined) => Boolean(ch && /[A-Za-z0-9_]/.test(ch));
  const out: FormulaTextToken[] = [];

  for (const tok of baseTokens) {
    if (tok.type === 'entry') {
      out.push(tok);
      continue;
    }
    const seg = tok.text;
    const lower = seg.toLowerCase();
    const n = seg.length;
    let plainStart = 0;
    let i = 0;

    while (i < n) {
      if (!isWordChar(seg[i - 1])) {
        let hit: { entryId: string; len: number; color: string } | null = null;
        for (const cand of candidates) {
          if (
            i + cand.len <= n &&
            lower.startsWith(cand.nameLower, i) &&
            !isWordChar(seg[i + cand.len])
          ) {
            hit = cand;
            break;
          }
        }
        if (hit) {
          if (i > plainStart) {
            out.push({ type: 'text', text: seg.slice(plainStart, i) });
          }
          out.push({
            type: 'entry',
            text: seg.slice(i, i + hit.len),
            entryId: hit.entryId,
            color: hit.color,
          });
          i += hit.len;
          plainStart = i;
          continue;
        }
      }
      i++;
    }
    if (n > plainStart) {
      out.push({ type: 'text', text: seg.slice(plainStart, n) });
    }
  }

  return out;
}
