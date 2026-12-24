/**
 * 100% Schema-Agnostic Query, Aggregation, Chart & Ledger Engine for Chronicle Folio.
 * Zero hardcoded Kinds, Fields, Statuses, or Relations: everything inspects the active story's live schema.
 * Strictly respects viewChapter & Spoiler Lock.
 */
import type {
  ActiveLinkView,
  ArcRecord,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  FolioBoard,
  FolioDimensionSpec,
  FolioLedgerColumn,
  FolioMetricSpec,
  FolioWidget,
  Kind,
  KindField,
  LinkInterval,
  RelationType,
  SchemaConnectionRule,
  SchemaFieldRule,
  SchemaQuerySpec,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  getActiveLinks,
  getVisibleEntrySnapshots,
  resolveMergedId,
} from '../engine/storyIndex';
import { clampChapterForSpoilerLock } from './temporalAnalytics';

export interface FolioEngineContext {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
}

export interface FolioCrossFilter {
  sourceWidgetId: string;
  label: string;
  entryIds: string[];
}

export const DEFAULT_SCHEMA_QUERY: SchemaQuerySpec = {
  kindIds: [],
  searchText: '',
  combinator: 'all',
  fieldRules: [],
  connectionRules: [],
  statusFilter: 'all',
  certaintyFilter: 'all',
  pinnedOnly: false,
  excludeMinor: false,
  arcId: null,
};

export const FOLIO_CHART_PALETTE = [
  '#8B1E3F',
  '#2D5A7B',
  '#2E7D5B',
  '#B87333',
  '#6B4C9A',
  '#C2593F',
  '#1F7A8C',
  '#6E7F3B',
  '#9E4770',
  '#4A6FA5',
  '#A66321',
  '#4F6D7A',
];

export function resolveWidgetEffectiveChapter(
  story: Story,
  widgetChapterPin?: UnitNumber | null,
): UnitNumber {
  const target =
    widgetChapterPin !== null && widgetChapterPin !== undefined
      ? widgetChapterPin
      : story.viewChapter;
  return clampChapterForSpoilerLock(story, target);
}

function parseNumericValue(raw: string | undefined | null, field?: KindField): number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  // Direct numeric parse (supports "Sequence 8", "$1,200", "42.5", etc.)
  const direct = Number(trimmed.replace(/,/g, ''));
  if (Number.isFinite(direct)) return direct;
  const numMatch = trimmed.match(/-?\d+(\.\d+)?/);
  if (numMatch) {
    const parsed = Number(numMatch[0]);
    if (Number.isFinite(parsed)) return parsed;
  }
  // Ordered ladder fallback: use choice index as numeric rank
  if (field && field.ordered && field.choices.length > 0) {
    const idx = field.choices.findIndex(
      (c) => normalizeName(c.value) === normalizeName(trimmed) || (c.label && normalizeName(c.label) === normalizeName(trimmed)),
    );
    if (idx >= 0) {
      return field.direction === 'highest_first' ? field.choices.length - idx : idx + 1;
    }
  }
  return null;
}

export function getStoryAllActiveFields(kinds: Kind[], kindIds: string[]): Array<{ kind: Kind; field: KindField }> {
  const allowed = kindIds.length > 0 ? new Set(kindIds) : null;
  const out: Array<{ kind: Kind; field: KindField }> = [];
  const seen = new Set<string>();
  for (const k of kinds) {
    if (allowed && !allowed.has(k.id)) continue;
    for (const f of k.fields) {
      if (f.archived) continue;
      const key = `${k.id}:${f.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ kind: k, field: f });
      }
    }
  }
  return out;
}

interface LinkLookupTables {
  activeLinks: ActiveLinkView[];
  pastIntervals: LinkInterval[];
  activeByEntry: Map<string, ActiveLinkView[]>;
  pastByEntry: Map<string, LinkInterval[]>;
  relById: Map<string, RelationType>;
  entriesById: Map<string, Entry>;
  kindsById: Map<string, Kind>;
}

function buildLinkLookupTables(ctx: FolioEngineContext, chapter: UnitNumber): LinkLookupTables {
  const activeLinks = getActiveLinks(ctx.index, chapter);
  const relById = new Map(ctx.relationTypes.map((r) => [r.id, r]));
  const entriesById = new Map(ctx.entries.map((e) => [e.id, e]));
  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));

  const activeByEntry = new Map<string, ActiveLinkView[]>();
  for (const l of activeLinks) {
    const a = activeByEntry.get(l.fromId) ?? [];
    a.push(l);
    activeByEntry.set(l.fromId, a);
    const b = activeByEntry.get(l.toId) ?? [];
    b.push(l);
    activeByEntry.set(l.toId, b);
  }

  // Strictly spoiler-safe past intervals: ended at or before `chapter`
  const pastIntervals = ctx.index.linkIntervals.filter(
    (iv) => iv.start <= chapter && iv.end !== null && iv.end <= chapter,
  );
  const pastByEntry = new Map<string, LinkInterval[]>();
  for (const iv of pastIntervals) {
    const a = pastByEntry.get(iv.fromId) ?? [];
    a.push(iv);
    pastByEntry.set(iv.fromId, a);
    const b = pastByEntry.get(iv.toId) ?? [];
    b.push(iv);
    pastByEntry.set(iv.toId, b);
  }

  return { activeLinks, pastIntervals, activeByEntry, pastByEntry, relById, entriesById, kindsById };
}

function matchesFieldRule(
  snap: EntrySnapshot,
  rule: SchemaFieldRule,
  index: CompiledStoryIndex,
  chapter: UnitNumber,
): boolean {
  const fieldDef = snap.kind.fields.find((f) => f.id === rule.fieldId && !f.archived);
  const scalar = snap.fields[rule.fieldId];
  const listVals = snap.listFields[rule.fieldId] ?? [];
  const rawVal = scalar?.value ?? (listVals.length > 0 ? listVals.join(', ') : '');
  const normVal = normalizeName(rawVal);

  switch (rule.operator) {
    case 'is_set':
      return Boolean(rawVal.trim() || listVals.length > 0);
    case 'is_empty':
      return !rawVal.trim() && listVals.length === 0;
    case 'equals': {
      if (rule.targetEntryId && scalar?.targetId) {
        return resolveMergedId(index, scalar.targetId, chapter) === resolveMergedId(index, rule.targetEntryId, chapter);
      }
      const target = normalizeName(rule.value ?? '');
      if (!target) return true;
      if (listVals.length > 0) return listVals.some((v) => normalizeName(v) === target);
      return normVal === target;
    }
    case 'not_equals': {
      if (rule.targetEntryId && scalar?.targetId) {
        return resolveMergedId(index, scalar.targetId, chapter) !== resolveMergedId(index, rule.targetEntryId, chapter);
      }
      const target = normalizeName(rule.value ?? '');
      if (!target) return true;
      if (listVals.length > 0) return !listVals.some((v) => normalizeName(v) === target);
      return normVal !== target;
    }
    case 'contains': {
      const target = normalizeName(rule.value ?? '');
      if (!target) return true;
      if (listVals.length > 0) return listVals.some((v) => normalizeName(v).includes(target));
      return normVal.includes(target);
    }
    case 'in': {
      const targets = (rule.values ?? []).map((v) => normalizeName(v)).filter(Boolean);
      if (targets.length === 0) return true;
      if (listVals.length > 0) return listVals.some((v) => targets.includes(normalizeName(v)));
      return targets.includes(normVal);
    }
    case 'gte': {
      const a = parseNumericValue(rawVal, fieldDef);
      const b = parseNumericValue(rule.value, fieldDef);
      if (a === null || b === null) return false;
      return a >= b;
    }
    case 'lte': {
      const a = parseNumericValue(rawVal, fieldDef);
      const b = parseNumericValue(rule.value, fieldDef);
      if (a === null || b === null) return false;
      return a <= b;
    }
    default:
      return true;
  }
}

function getNeighborsForEntry(
  entryId: string,
  rule: SchemaConnectionRule,
  tables: LinkLookupTables,
  chapter: UnitNumber,
  index: CompiledStoryIndex,
): Array<{ otherId: string; relationTypeId: string; role?: string; certainty: 'confirmed' | 'suspected' }> {
  const results: Array<{ otherId: string; relationTypeId: string; role?: string; certainty: 'confirmed' | 'suspected' }> = [];

  const processEdge = (
    fromId: string,
    toId: string,
    relationTypeId: string,
    role: string | undefined,
    certainty: 'confirmed' | 'suspected',
  ) => {
    if (rule.relationTypeId && relationTypeId !== rule.relationTypeId) return;
    if (rule.certainty !== 'any' && certainty !== rule.certainty) return;
    if (rule.role && !normalizeName(role ?? '').includes(normalizeName(rule.role))) return;

    const rel = tables.relById.get(relationTypeId);
    const directed = rel ? rel.directed : true;
    const isFrom = fromId === entryId;
    const isTo = toId === entryId;
    if (!isFrom && !isTo) return;

    if (directed) {
      if (rule.direction === 'out' && !isFrom) return;
      if (rule.direction === 'in' && !isTo) return;
    }
    const otherId = isFrom ? toId : fromId;
    if (otherId === entryId) return;
    results.push({ otherId, relationTypeId, role, certainty });
  };

  if (rule.state === 'active' || rule.state === 'any') {
    for (const l of tables.activeByEntry.get(entryId) ?? []) {
      processEdge(l.fromId, l.toId, l.relationTypeId, l.role, l.certainty);
    }
  }
  if (rule.state === 'past' || rule.state === 'any') {
    for (const iv of tables.pastByEntry.get(entryId) ?? []) {
      const fromId = resolveMergedId(index, iv.fromId, chapter);
      const toId = resolveMergedId(index, iv.toId, chapter);
      const cert = iv.certaintyTimeline[iv.certaintyTimeline.length - 1]?.certainty ?? 'confirmed';
      processEdge(fromId, toId, iv.relationTypeId, iv.role, cert);
    }
  }
  return results;
}

function matchesConnectionRule(
  entryId: string,
  rule: SchemaConnectionRule,
  tables: LinkLookupTables,
  chapter: UnitNumber,
  index: CompiledStoryIndex,
): boolean {
  const targetEntrySet = new Set(
    rule.targetEntryIds.map((id) => resolveMergedId(index, id, chapter)),
  );
  const targetKindSet = new Set(rule.targetKindIds);

  const checkNeighbor = (otherId: string): boolean => {
    const resolvedOther = resolveMergedId(index, otherId, chapter);
    if (targetEntrySet.size > 0 && !targetEntrySet.has(resolvedOther)) return false;
    if (targetKindSet.size > 0) {
      const otherEntry = tables.entriesById.get(resolvedOther);
      if (!otherEntry || !targetKindSet.has(otherEntry.kindId)) return false;
    }
    return true;
  };

  const hop1 = getNeighborsForEntry(entryId, rule, tables, chapter, index);
  let matched = hop1.some((n) => checkNeighbor(n.otherId));

  if (!matched && rule.hops === 2) {
    const visited = new Set<string>([entryId]);
    for (const n1 of hop1) {
      if (visited.has(n1.otherId)) continue;
      visited.add(n1.otherId);
      const hop2 = getNeighborsForEntry(
        n1.otherId,
        { ...rule, relationTypeId: null, role: undefined },
        tables,
        chapter,
        index,
      );
      if (hop2.some((n2) => n2.otherId !== entryId && checkNeighbor(n2.otherId))) {
        matched = true;
        break;
      }
    }
  }

  return rule.negate ? !matched : matched;
}

export function evaluateSchemaQuery(
  spec: SchemaQuerySpec,
  ctx: FolioEngineContext,
  rawChapter?: UnitNumber,
  crossFilter?: FolioCrossFilter | null,
): { snapshots: EntrySnapshot[]; effectiveChapter: UnitNumber; tables: LinkLookupTables } {
  const effectiveChapter = resolveWidgetEffectiveChapter(ctx.story, rawChapter);
  const tables = buildLinkLookupTables(ctx, effectiveChapter);
  const allVisible = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, effectiveChapter, {
    showFuture: false,
  });

  const kindSet = spec.kindIds.length > 0 ? new Set(spec.kindIds) : null;
  const explicitSet =
    spec.explicitEntryIds && spec.explicitEntryIds.length > 0
      ? new Set(spec.explicitEntryIds)
      : null;
  const crossSet =
    crossFilter && crossFilter.entryIds.length > 0 ? new Set(crossFilter.entryIds) : null;
  const arc: ArcRecord | null = spec.arcId
    ? ctx.index.arcs.find((a) => a.id === spec.arcId) ?? null
    : null;
  const normSearch = normalizeName(spec.searchText ?? '');

  const snapshots = allVisible.filter((snap) => {
    if (explicitSet && !explicitSet.has(snap.entry.id)) return false;
    if (crossSet && !crossSet.has(snap.entry.id)) return false;
    if (kindSet && !kindSet.has(snap.kind.id)) return false;
    if (spec.pinnedOnly && !snap.entry.pinned) return false;
    if (spec.excludeMinor && snap.entry.minor) return false;
    if (spec.statusFilter === 'active' && snap.statusInactive) return false;
    if (spec.statusFilter === 'inactive' && !snap.statusInactive) return false;
    if (spec.certaintyFilter === 'suspected') {
      const hasSuspected =
        Object.values(snap.fields).some((f) => f.certainty === 'suspected') ||
        (tables.activeByEntry.get(snap.entry.id) ?? []).some((l) => l.certainty === 'suspected');
      if (!hasSuspected) return false;
    } else if (spec.certaintyFilter === 'confirmed') {
      const allFieldsConfirmed = !Object.values(snap.fields).some((f) => f.certainty === 'suspected');
      if (!allFieldsConfirmed) return false;
    }
    if (arc && (snap.firstSeen < arc.from || snap.firstSeen > arc.to)) {
      return false;
    }
    if (normSearch) {
      const hay = normalizeName(
        `${snap.name} ${snap.aliases.map((a) => a.name).join(' ')} ${snap.description} ${Object.values(snap.fields)
          .map((f) => f.value)
          .join(' ')}`,
      );
      if (!hay.includes(normSearch)) return false;
    }

    const totalRules = spec.fieldRules.length + spec.connectionRules.length;
    if (totalRules === 0) return true;

    const ruleOutcomes: boolean[] = [
      ...spec.fieldRules.map((r) => matchesFieldRule(snap, r, ctx.index, effectiveChapter)),
      ...spec.connectionRules.map((r) =>
        matchesConnectionRule(snap.entry.id, r, tables, effectiveChapter, ctx.index),
      ),
    ];

    return spec.combinator === 'any'
      ? ruleOutcomes.some(Boolean)
      : ruleOutcomes.every(Boolean);
  });

  return { snapshots, effectiveChapter, tables };
}

export interface DimensionBucket {
  key: string;
  label: string;
  color: string;
  entryIds: string[];
  snapshots: EntrySnapshot[];
}

function getBucketKeysForSnapshot(
  snap: EntrySnapshot,
  dim: FolioDimensionSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
): Array<{ key: string; label: string; color?: string }> {
  if (dim.type === 'kind') {
    return [{ key: snap.kind.id, label: snap.kind.name, color: snap.kind.color }];
  }
  if (dim.type === 'status') {
    if (snap.status) {
      return [
        {
          key: normalizeName(snap.status),
          label: snap.status,
          color: snap.statusInactive ? '#9A3412' : '#2E7D5B',
        },
      ];
    }
    return [{ key: '__unset__', label: 'Unspecified', color: '#78716C' }];
  }
  if (dim.type === 'first_seen_arc') {
    const arc = ctx.index.arcs.find((a) => snap.firstSeen >= a.from && snap.firstSeen <= a.to);
    if (arc) return [{ key: arc.id, label: arc.name, color: arc.color }];
    return [{ key: '__unassigned_arc__', label: 'Outside Arcs', color: '#78716C' }];
  }
  if (dim.type === 'field' && dim.fieldId) {
    const listVals = snap.listFields[dim.fieldId] ?? [];
    if (listVals.length > 0) {
      return listVals.map((v) => ({ key: normalizeName(v), label: v }));
    }
    const fv = snap.fields[dim.fieldId];
    if (fv && fv.value.trim()) {
      const targetEntry = fv.targetId ? tables.entriesById.get(fv.targetId) : undefined;
      const targetKind = targetEntry ? tables.kindsById.get(targetEntry.kindId) : undefined;
      return [{ key: fv.targetId || normalizeName(fv.value), label: fv.value, color: targetKind?.color }];
    }
    return [{ key: '__unset__', label: 'Unset', color: '#78716C' }];
  }
  if (dim.type === 'relation') {
    const links = tables.activeByEntry.get(snap.entry.id) ?? [];
    const rels: Array<{ key: string; label: string; color?: string }> = [];
    const seen = new Set<string>();
    for (const l of links) {
      if (dim.relationTypeId && l.relationTypeId !== dim.relationTypeId) continue;
      const rel = tables.relById.get(l.relationTypeId);
      const directed = rel ? rel.directed : true;
      const isFrom = l.fromId === snap.entry.id;
      const isTo = l.toId === snap.entry.id;
      if (directed) {
        if (dim.direction === 'out' && !isFrom) continue;
        if (dim.direction === 'in' && !isTo) continue;
      }
      const otherId = isFrom ? l.toId : l.fromId;
      if (otherId === snap.entry.id || seen.has(otherId)) continue;
      seen.add(otherId);
      const other = tables.entriesById.get(otherId);
      const otherKind = other ? tables.kindsById.get(other.kindId) : undefined;
      rels.push({
        key: otherId,
        label: other?.name ?? otherId,
        color: otherKind?.color ?? rel?.color,
      });
    }
    if (rels.length === 0) {
      return [{ key: '__unlinked__', label: 'None / Unlinked', color: '#78716C' }];
    }
    return rels;
  }
  return [{ key: snap.kind.id, label: snap.kind.name, color: snap.kind.color }];
}

export function computeDimensionGrouping(
  snapshots: EntrySnapshot[],
  dim: FolioDimensionSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
  limit = 12,
): DimensionBucket[] {
  const map = new Map<string, { label: string; color?: string; snapshots: EntrySnapshot[]; entryIds: Set<string> }>();
  for (const snap of snapshots) {
    const keys = getBucketKeysForSnapshot(snap, dim, ctx, tables);
    for (const k of keys) {
      const existing = map.get(k.key) ?? {
        label: k.label,
        color: k.color,
        snapshots: [],
        entryIds: new Set<string>(),
      };
      if (!existing.entryIds.has(snap.entry.id)) {
        existing.entryIds.add(snap.entry.id);
        existing.snapshots.push(snap);
      }
      map.set(k.key, existing);
    }
  }

  const sorted = Array.from(map.entries())
    .map(([key, val], idx) => ({
      key,
      label: val.label,
      color: val.color || FOLIO_CHART_PALETTE[idx % FOLIO_CHART_PALETTE.length],
      entryIds: Array.from(val.entryIds),
      snapshots: val.snapshots,
    }))
    .sort((a, b) => b.entryIds.length - a.entryIds.length || a.label.localeCompare(b.label));

  // Re-assign clean distinct colors when many buckets share the same kind color
  const colorCounts = new Map<string, number>();
  for (const b of sorted) colorCounts.set(b.color, (colorCounts.get(b.color) ?? 0) + 1);
  const needsPaletteSpread = sorted.length > 2 && Array.from(colorCounts.values()).some((c) => c > 2);
  if (needsPaletteSpread) {
    sorted.forEach((b, idx) => {
      if (b.key !== '__unset__' && b.key !== '__unlinked__' && b.key !== '__unassigned_arc__') {
        b.color = FOLIO_CHART_PALETTE[idx % FOLIO_CHART_PALETTE.length];
      }
    });
  }

  if (sorted.length <= limit) return sorted;
  const top = sorted.slice(0, Math.max(1, limit - 1));
  const rest = sorted.slice(Math.max(1, limit - 1));
  const otherSnapMap = new Map<string, EntrySnapshot>();
  for (const r of rest) {
    for (const s of r.snapshots) otherSnapMap.set(s.entry.id, s);
  }
  top.push({
    key: '__other__',
    label: `Other (${rest.length})`,
    color: '#94A3B8',
    entryIds: Array.from(otherSnapMap.keys()),
    snapshots: Array.from(otherSnapMap.values()),
  });
  return top;
}

export function computeMetricForSnapshots(
  snapshots: EntrySnapshot[],
  metric: FolioMetricSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
): number {
  if (snapshots.length === 0) return 0;
  if (metric.type === 'count') return snapshots.length;

  if (metric.type === 'degree') {
    let total = 0;
    for (const s of snapshots) {
      total += (tables.activeByEntry.get(s.entry.id) ?? []).length;
    }
    return total;
  }

  if (metric.type === 'relation_count') {
    let total = 0;
    for (const s of snapshots) {
      const links = tables.activeByEntry.get(s.entry.id) ?? [];
      total += metric.relationTypeId
        ? links.filter((l) => l.relationTypeId === metric.relationTypeId).length
        : links.length;
    }
    return total;
  }

  if (metric.type === 'appearances') {
    let total = 0;
    for (const s of snapshots) {
      const tl = ctx.index.entryTimelines.get(s.entry.id);
      total += tl ? tl.seenChapters.length : 1;
    }
    return total;
  }

  // Field numeric aggregations
  const nums: number[] = [];
  if (metric.fieldId) {
    for (const s of snapshots) {
      const fieldDef = s.kind.fields.find((f) => f.id === metric.fieldId);
      const parsed = parseNumericValue(s.fields[metric.fieldId]?.value, fieldDef);
      if (parsed !== null) nums.push(parsed);
    }
  }
  if (nums.length === 0) return 0;
  if (metric.type === 'field_sum') return nums.reduce((a, b) => a + b, 0);
  if (metric.type === 'field_avg') return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
  if (metric.type === 'field_max') return Math.max(...nums);
  if (metric.type === 'field_min') return Math.min(...nums);
  return snapshots.length;
}

export interface BarChartDatum {
  key: string;
  label: string;
  color: string;
  value: number;
  entryIds: string[];
  segments?: Array<{ key: string; label: string; color: string; value: number; entryIds: string[] }>;
}

export function computeBarChartData(
  snapshots: EntrySnapshot[],
  groupDim: FolioDimensionSpec,
  secondaryDim: FolioDimensionSpec | undefined,
  metric: FolioMetricSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
  limit = 12,
): { bars: BarChartDatum[]; stackLegend: Array<{ key: string; label: string; color: string }> } {
  const buckets = computeDimensionGrouping(snapshots, groupDim, ctx, tables, limit);
  const stackLegendMap = new Map<string, { key: string; label: string; color: string }>();

  const bars: BarChartDatum[] = buckets.map((bucket) => {
    const value = computeMetricForSnapshots(bucket.snapshots, metric, ctx, tables);
    if (!secondaryDim) {
      return {
        key: bucket.key,
        label: bucket.label,
        color: bucket.color,
        value,
        entryIds: bucket.entryIds,
      };
    }
    const subBuckets = computeDimensionGrouping(bucket.snapshots, secondaryDim, ctx, tables, 8);
    const segments = subBuckets.map((sb) => {
      if (!stackLegendMap.has(sb.key)) {
        stackLegendMap.set(sb.key, { key: sb.key, label: sb.label, color: sb.color });
      }
      return {
        key: sb.key,
        label: sb.label,
        color: sb.color,
        value: computeMetricForSnapshots(sb.snapshots, metric, ctx, tables),
        entryIds: sb.entryIds,
      };
    });
    return {
      key: bucket.key,
      label: bucket.label,
      color: bucket.color,
      value: segments.reduce((a, b) => a + b.value, 0),
      entryIds: bucket.entryIds,
      segments,
    };
  });

  bars.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  return { bars, stackLegend: Array.from(stackLegendMap.values()) };
}

export interface MatrixResult {
  rows: Array<{ key: string; label: string; color: string; total: number }>;
  cols: Array<{ key: string; label: string; color: string; total: number }>;
  cells: Record<string, { count: number; entryIds: string[] }>;
  maxCell: number;
}

export function computeCrossTabMatrix(
  snapshots: EntrySnapshot[],
  rowDim: FolioDimensionSpec,
  colDim: FolioDimensionSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
  limit = 10,
): MatrixResult {
  const rowBuckets = computeDimensionGrouping(snapshots, rowDim, ctx, tables, limit);
  const colBuckets = computeDimensionGrouping(snapshots, colDim, ctx, tables, limit);
  const cells: Record<string, { count: number; entryIds: string[] }> = {};
  let maxCell = 0;

  for (const rb of rowBuckets) {
    const rSet = new Set(rb.entryIds);
    for (const cb of colBuckets) {
      const intersection = cb.entryIds.filter((id) => rSet.has(id));
      const key = `${rb.key}::${cb.key}`;
      cells[key] = { count: intersection.length, entryIds: intersection };
      if (intersection.length > maxCell) maxCell = intersection.length;
    }
  }

  return {
    rows: rowBuckets.map((r) => ({ key: r.key, label: r.label, color: r.color, total: r.entryIds.length })),
    cols: colBuckets.map((c) => ({ key: c.key, label: c.label, color: c.color, total: c.entryIds.length })),
    cells,
    maxCell,
  };
}

export interface EvolutionSeries {
  id: string;
  label: string;
  color: string;
  points: Array<{ chapter: UnitNumber; value: number }>;
}

export function computeChapterEvolution(
  widget: FolioWidget,
  ctx: FolioEngineContext,
  effectiveChapter: UnitNumber,
): { chapters: UnitNumber[]; series: EvolutionSeries[]; arcs: ArcRecord[] } {
  const maxCh = Math.max(1, effectiveChapter);
  const stepCount = Math.min(24, Math.max(6, Math.ceil(maxCh)));
  const chapters: UnitNumber[] = [];
  if (maxCh <= 24) {
    for (let ch = 1; ch <= maxCh; ch++) chapters.push(ch);
  } else {
    for (let i = 0; i < stepCount; i++) {
      const ch = Math.max(1, Math.round(1 + (i / (stepCount - 1)) * (maxCh - 1)));
      if (chapters[chapters.length - 1] !== ch) chapters.push(ch);
    }
    if (chapters[chapters.length - 1] !== maxCh) chapters.push(maxCh);
  }

  const visibleArcs = ctx.index.arcs
    .filter((a) => a.from <= maxCh)
    .map((a) => ({ ...a, to: Math.min(a.to, maxCh) }));

  const mode = widget.evolutionMode ?? 'cumulative_entries';
  const series: EvolutionSeries[] = [];

  if (mode === 'links_to_targets' && (widget.evolutionTargetIds?.length ?? 0) > 0) {
    const entriesById = new Map(ctx.entries.map((e) => [e.id, e]));
    const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
    widget.evolutionTargetIds!.slice(0, 6).forEach((targetId, idx) => {
      const entry = entriesById.get(targetId);
      const kind = entry ? kindsById.get(entry.kindId) : undefined;
      const points = chapters.map((ch) => {
        const links = getActiveLinks(ctx.index, ch);
        const count = links.filter((l) => l.fromId === targetId || l.toId === targetId).length;
        return { chapter: ch, value: count };
      });
      series.push({
        id: targetId,
        label: entry?.name ?? targetId,
        color: kind?.color || FOLIO_CHART_PALETTE[idx % FOLIO_CHART_PALETTE.length],
        points,
      });
    });
  } else if (mode === 'field_trajectory' && widget.evolutionFieldId) {
    const { snapshots } = evaluateSchemaQuery(widget.query, ctx, effectiveChapter);
    const chosen =
      (widget.evolutionTargetIds?.length ?? 0) > 0
        ? snapshots.filter((s) => widget.evolutionTargetIds!.includes(s.entry.id))
        : snapshots.slice(0, 5);
    chosen.slice(0, 6).forEach((snap, idx) => {
      const fieldDef = snap.kind.fields.find((f) => f.id === widget.evolutionFieldId);
      const tl = ctx.index.entryTimelines.get(snap.entry.id);
      const history = tl?.fields[widget.evolutionFieldId!] ?? [];
      const points = chapters.map((ch) => {
        let latestVal: string | null = null;
        for (const h of history) {
          if (h.chapter <= ch) latestVal = h.value;
        }
        const parsed = parseNumericValue(latestVal, fieldDef);
        return { chapter: ch, value: parsed ?? 0 };
      });
      series.push({
        id: snap.entry.id,
        label: snap.name,
        color: FOLIO_CHART_PALETTE[idx % FOLIO_CHART_PALETTE.length],
        points,
      });
    });
  } else if (mode === 'active_entries') {
    const { snapshots: baseSnaps } = evaluateSchemaQuery(widget.query, ctx, effectiveChapter);
    const baseIds = new Set(baseSnaps.map((s) => s.entry.id));
    const points = chapters.map((ch) => {
      const activeSnaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, ch, {
        showFuture: false,
      }).filter((s) => baseIds.has(s.entry.id) && !s.statusInactive);
      return { chapter: ch, value: activeSnaps.length };
    });
    series.push({
      id: 'active',
      label: 'Active entries',
      color: '#2E7D5B',
      points,
    });
  } else {
    // Cumulative discovered entries split by up to 4 selected/top Kinds
    const { snapshots: matched } = evaluateSchemaQuery(widget.query, ctx, effectiveChapter);
    const matchedIds = new Set(matched.map((s) => s.entry.id));
    const kindCounts = new Map<string, number>();
    for (const s of matched) kindCounts.set(s.kind.id, (kindCounts.get(s.kind.id) ?? 0) + 1);
    const topKinds = ctx.kinds
      .filter((k) => (kindCounts.get(k.id) ?? 0) > 0)
      .sort((a, b) => (kindCounts.get(b.id) ?? 0) - (kindCounts.get(a.id) ?? 0))
      .slice(0, 4);

    if (topKinds.length <= 1) {
      const k = topKinds[0];
      series.push({
        id: k?.id ?? 'total',
        label: k?.plural ?? 'Discovered entries',
        color: k?.color ?? FOLIO_CHART_PALETTE[0],
        points: chapters.map((ch) => ({
          chapter: ch,
          value: matched.filter((s) => s.firstSeen <= ch).length,
        })),
      });
    } else {
      topKinds.forEach((k, idx) => {
        const subset = matched.filter((s) => s.kind.id === k.id && matchedIds.has(s.entry.id));
        series.push({
          id: k.id,
          label: k.plural,
          color: k.color || FOLIO_CHART_PALETTE[idx % FOLIO_CHART_PALETTE.length],
          points: chapters.map((ch) => ({
            chapter: ch,
            value: subset.filter((s) => s.firstSeen <= ch).length,
          })),
        });
      });
    }
  }

  return { chapters, series, arcs: visibleArcs };
}

export interface LeaderboardRow {
  entryId: string;
  name: string;
  kind: Kind;
  kindName: string;
  kindColor: string;
  pictureId: string | null;
  value: number;
  displayValue: string;
}

export function computeLeaderboard(
  snapshots: EntrySnapshot[],
  metric: FolioMetricSpec,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
  limit = 10,
): LeaderboardRow[] {
  const rows: LeaderboardRow[] = snapshots.map((snap) => {
    const val = computeMetricForSnapshots([snap], metric, ctx, tables);
    let displayValue = String(val);
    if (metric.type.startsWith('field_') && metric.fieldId) {
      const raw = snap.fields[metric.fieldId]?.value;
      if (raw) displayValue = raw;
    }
    return {
      entryId: snap.entry.id,
      name: snap.name,
      kind: snap.kind,
      kindName: snap.kind.name,
      kindColor: snap.kind.color,
      pictureId: snap.pictureId,
      value: val,
      displayValue,
    };
  });
  rows.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return rows.slice(0, limit);
}

/**
 * Generates schema-aware default Ledger columns from the active story's actual Kinds & Relations.
 */
export function buildDefaultLedgerColumns(
  kinds: Kind[],
  relationTypes: RelationType[],
  selectedKindIds: string[],
): FolioLedgerColumn[] {
  const cols: FolioLedgerColumn[] = [
    { id: 'col_entry', kind: 'entry', label: 'Entry' },
    { id: 'col_kind', kind: 'kind', label: 'Kind' },
  ];
  const relevantKinds =
    selectedKindIds.length > 0 ? kinds.filter((k) => selectedKindIds.includes(k.id)) : kinds.slice(0, 2);
  const primaryKind = relevantKinds[0];
  if (primaryKind?.statusFieldId) {
    cols.push({ id: 'col_status', kind: 'status', label: 'Status' });
  }
  if (primaryKind) {
    const extraFields = primaryKind.fields
      .filter((f) => !f.archived && f.id !== primaryKind.statusFieldId)
      .slice(0, 2);
    for (const f of extraFields) {
      cols.push({ id: `col_f_${f.id}`, kind: 'field', fieldId: f.id, label: f.label });
    }
  }
  const activeRels = relationTypes.filter((r) => !r.archived).slice(0, 2);
  for (const r of activeRels) {
    cols.push({
      id: `col_r_${r.id}`,
      kind: 'relation',
      relationTypeId: r.id,
      direction: 'any',
      label: r.sheetHeading || r.name,
    });
  }
  cols.push({ id: 'col_degree', kind: 'degree', label: 'Links' });
  cols.push({ id: 'col_last', kind: 'last_seen', label: 'Last seen' });
  return cols;
}

/**
 * Inspects ANY story's actual Kinds, Fields, and Relations to auto-generate smart starter Boards
 * with zero hardcoded genre names.
 */
export function buildSmartStarterBoards(ctx: FolioEngineContext): FolioBoard[] {
  const now = Date.now();
  const visible = getVisibleEntrySnapshots(
    ctx.index,
    ctx.entries,
    ctx.kinds,
    clampChapterForSpoilerLock(ctx.story, ctx.story.viewChapter),
    { showFuture: false },
  );
  const countByKind = new Map<string, number>();
  for (const s of visible) countByKind.set(s.kind.id, (countByKind.get(s.kind.id) ?? 0) + 1);

  const sortedKinds = ctx.kinds
    .slice()
    .sort((a, b) => (countByKind.get(b.id) ?? 0) - (countByKind.get(a.id) ?? 0) || a.sort - b.sort);
  const primaryKind = sortedKinds[0] ?? null;
  const activeRels = ctx.relationTypes.filter((r) => !r.archived);
  const primaryRel =
    activeRels.find((r) => r.id === ctx.story.roleMap.membership) ??
    activeRels.find((r) => r.id === ctx.story.roleMap.location) ??
    activeRels[0] ??
    null;
  const secondaryRel =
    activeRels.find((r) => r.id !== primaryRel?.id && (r.id === ctx.story.roleMap.location || r.id === ctx.story.roleMap.ownership)) ??
    activeRels.find((r) => r.id !== primaryRel?.id) ??
    null;

  const choiceField = primaryKind?.fields.find(
    (f) => !f.archived && (f.type === 'choice' || f.type === 'entry') && f.id !== primaryKind.statusFieldId,
  );

  const overviewWidgets: FolioWidget[] = [
    {
      id: createId('fw'),
      type: 'kpi',
      title: 'Database Snapshot',
      subtitle: 'Live totals up to current chapter',
      width: 'full',
      query: { ...DEFAULT_SCHEMA_QUERY },
      metric: { type: 'count' },
    },
    {
      id: createId('fw'),
      type: 'donut',
      title: 'Distribution by Kind',
      subtitle: 'Click any slice to filter the ledger below',
      width: 'half',
      query: { ...DEFAULT_SCHEMA_QUERY },
      groupBy: { type: 'kind' },
      metric: { type: 'count' },
      limit: 10,
    },
    {
      id: createId('fw'),
      type: 'hbar',
      title: primaryRel
        ? `${primaryKind ? primaryKind.plural : 'Entries'} by ${primaryRel.sheetHeading || primaryRel.name}`
        : 'Most Connected Entries',
      subtitle: primaryRel ? 'Top connected targets across the story' : 'Ranked by active links',
      width: 'half',
      query: {
        ...DEFAULT_SCHEMA_QUERY,
        kindIds: primaryKind ? [primaryKind.id] : [],
      },
      groupBy: primaryRel
        ? { type: 'relation', relationTypeId: primaryRel.id, direction: 'any' }
        : { type: 'kind' },
      metric: { type: 'count' },
      limit: 8,
    },
    {
      id: createId('fw'),
      type: 'evolution',
      title: `World Growth Across ${ctx.story.vocabulary.unitPlural}`,
      subtitle: 'Discovered entries over time (spoiler-safe)',
      width: 'half',
      query: { ...DEFAULT_SCHEMA_QUERY },
      evolutionMode: 'cumulative_entries',
    },
    {
      id: createId('fw'),
      type: 'leaderboard',
      title: 'Top Connected Hubs',
      subtitle: 'Entries with the most active connections',
      width: 'half',
      query: { ...DEFAULT_SCHEMA_QUERY },
      metric: { type: 'degree' },
      limit: 8,
    },
    {
      id: createId('fw'),
      type: 'ledger',
      title: primaryKind ? `${primaryKind.plural} Master Ledger` : 'Story Master Ledger',
      subtitle: 'Customize columns, filter, sort, or export to CSV/Markdown',
      width: 'full',
      query: {
        ...DEFAULT_SCHEMA_QUERY,
        kindIds: primaryKind ? [primaryKind.id] : [],
      },
      ledgerColumns: buildDefaultLedgerColumns(
        ctx.kinds,
        ctx.relationTypes,
        primaryKind ? [primaryKind.id] : [],
      ),
      ledgerSortBy: 'col_degree',
      ledgerSortDir: 'desc',
    },
  ];

  const board1: FolioBoard = {
    id: createId('fb'),
    storyId: ctx.story.id,
    folderId: null,
    name: `${ctx.story.name} — World Overview`,
    description: 'Auto-tailored to your story schema. Click slices to cross-filter or customize any widget.',
    pinned: true,
    crossFilterEnabled: true,
    widgets: overviewWidgets,
    createdAt: now,
    updatedAt: now,
  };

  const boards: FolioBoard[] = [board1];

  // Second smart board: Cross-Relation Matrix & Field Explorer (if story has relations or fields)
  if (primaryKind && (primaryRel || choiceField)) {
    const matrixWidgets: FolioWidget[] = [
      {
        id: createId('fw'),
        type: 'matrix',
        title:
          primaryRel && secondaryRel
            ? `${primaryRel.name} × ${secondaryRel.name} Matrix`
            : `${primaryKind.plural} Cross-Tab Matrix`,
        subtitle: 'Click any cell to inspect the entries at that intersection',
        width: 'full',
        query: { ...DEFAULT_SCHEMA_QUERY, kindIds: [primaryKind.id] },
        groupBy: primaryRel
          ? { type: 'relation', relationTypeId: primaryRel.id, direction: 'any' }
          : { type: 'status' },
        secondaryGroupBy: secondaryRel
          ? { type: 'relation', relationTypeId: secondaryRel.id, direction: 'any' }
          : choiceField
            ? { type: 'field', fieldId: choiceField.id }
            : { type: 'status' },
        limit: 8,
      },
      {
        id: createId('fw'),
        type: 'pie',
        title: choiceField
          ? `${primaryKind.plural} by ${choiceField.label}`
          : `${primaryKind.plural} by Status`,
        width: 'half',
        query: { ...DEFAULT_SCHEMA_QUERY, kindIds: [primaryKind.id] },
        groupBy: choiceField ? { type: 'field', fieldId: choiceField.id } : { type: 'status' },
        metric: { type: 'count' },
        limit: 10,
      },
      {
        id: createId('fw'),
        type: 'note',
        title: 'Research Notes',
        width: 'half',
        query: { ...DEFAULT_SCHEMA_QUERY },
        noteText: `Use this board to cross-check ${primaryKind.plural.toLowerCase()} across ${primaryRel ? primaryRel.name.toLowerCase() : 'fields'} and export snapshots anytime.`,
      },
    ];
    boards.push({
      id: createId('fb'),
      storyId: ctx.story.id,
      folderId: null,
      name: `${primaryKind.plural} Matrix & Breakdown`,
      description: 'Cross-tab intersection explorer built from your custom relations and fields.',
      pinned: false,
      crossFilterEnabled: true,
      widgets: matrixWidgets,
      createdAt: now,
      updatedAt: now,
    });
  }

  return boards;
}

// ============================================================================
// Pure Serialization & Export Utilities (CSV, Markdown, SVG, PNG, JSON)
// ============================================================================

export function formatLedgerCellPlain(
  snap: EntrySnapshot,
  col: FolioLedgerColumn,
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
): string {
  switch (col.kind) {
    case 'entry':
      return snap.name;
    case 'kind':
      return snap.kind.name;
    case 'status':
      return snap.status || '—';
    case 'field': {
      if (!col.fieldId) return '—';
      const listVals = snap.listFields[col.fieldId];
      if (listVals && listVals.length > 0) return listVals.join(', ');
      return snap.fields[col.fieldId]?.value || '—';
    }
    case 'relation': {
      const links = (tables.activeByEntry.get(snap.entry.id) ?? []).filter((l) => {
        if (col.relationTypeId && l.relationTypeId !== col.relationTypeId) return false;
        const rel = tables.relById.get(l.relationTypeId);
        if (rel?.directed) {
          if (col.direction === 'out' && l.fromId !== snap.entry.id) return false;
          if (col.direction === 'in' && l.toId !== snap.entry.id) return false;
        }
        return true;
      });
      if (links.length === 0) return '—';
      return links
        .map((l) => {
          const otherId = l.fromId === snap.entry.id ? l.toId : l.fromId;
          const otherName = tables.entriesById.get(otherId)?.name ?? otherId;
          return l.role ? `${otherName} (${l.role})` : otherName;
        })
        .join('; ');
    }
    case 'degree':
      return String((tables.activeByEntry.get(snap.entry.id) ?? []).length);
    case 'first_seen':
      return formatUnitLabel(ctx.story.vocabulary.unitShort, snap.firstSeen);
    case 'last_seen':
      return formatUnitLabel(ctx.story.vocabulary.unitShort, snap.lastSeen);
    case 'appearances': {
      const tl = ctx.index.entryTimelines.get(snap.entry.id);
      return String(tl ? tl.seenChapters.length : 1);
    }
    default:
      return '—';
  }
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function serializeLedgerToCsv(
  snapshots: EntrySnapshot[],
  columns: FolioLedgerColumn[],
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
): string {
  const header = columns.map((c) => escapeCsvCell(c.label || c.kind)).join(',');
  const rows = snapshots.map((snap) =>
    columns.map((c) => escapeCsvCell(formatLedgerCellPlain(snap, c, ctx, tables))).join(','),
  );
  return [header, ...rows].join('\n');
}

export function serializeLedgerToMarkdown(
  snapshots: EntrySnapshot[],
  columns: FolioLedgerColumn[],
  ctx: FolioEngineContext,
  tables: LinkLookupTables,
): string {
  const header = `| ${columns.map((c) => (c.label || c.kind).replace(/\|/g, '\\|')).join(' | ')} |`;
  const sep = `| ${columns.map(() => '---').join(' | ')} |`;
  const rows = snapshots.map(
    (snap) =>
      `| ${columns
        .map((c) => formatLedgerCellPlain(snap, c, ctx, tables).replace(/\|/g, '\\|'))
        .join(' | ')} |`,
  );
  return [header, sep, ...rows].join('\n');
}

export function slugifyExportName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'chronicle-export'
  );
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSvgElementToSvgFile(svgEl: SVGSVGElement, filename: string, title?: string) {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const rect = svgEl.getBoundingClientRect();
  const w = Math.max(400, Math.round(rect.width || 640));
  const h = Math.max(260, Math.round(rect.height || 360));
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  if (title) {
    const titleEl = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    titleEl.textContent = title;
    clone.prepend(titleEl);
  }
  const xml = new XMLSerializer().serializeToString(clone);
  downloadTextFile(filename, xml, 'image/svg+xml;charset=utf-8');
}

export async function exportSvgElementToPngFile(
  svgEl: SVGSVGElement,
  filename: string,
  opts?: { title?: string; subtitle?: string; bgColor?: string; textColor?: string },
): Promise<void> {
  const rect = svgEl.getBoundingClientRect();
  const w = Math.max(520, Math.round(rect.width || 640));
  const h = Math.max(300, Math.round(rect.height || 360));
  const pad = 28;
  const headerH = opts?.title ? 46 : 0;
  const scale = 2;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = (w + pad * 2) * scale;
    canvas.height = (h + pad * 2 + headerH) * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.fillStyle = opts?.bgColor || '#FAF8F5';
    ctx.fillRect(0, 0, w + pad * 2, h + pad * 2 + headerH);
    if (opts?.title) {
      ctx.fillStyle = opts?.textColor || '#1C1917';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(opts.title, pad, pad + 18);
      if (opts?.subtitle) {
        ctx.fillStyle = '#78716C';
        ctx.font = '400 12px system-ui, -apple-system, sans-serif';
        ctx.fillText(opts.subtitle, pad, pad + 36);
      }
    }
    ctx.drawImage(img, pad, pad + headerH, w, h);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
