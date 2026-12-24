import type { Entry, Kind, LogOp, OpType, Story } from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';

export type LogSortMode = 'newest' | 'oldest' | 'chapter_desc' | 'chapter_asc';

export interface GroupedLogStatement {
  statementId: string;
  primaryOp: LogOp;
  opTypes: OpType[];
  involvedEntryIds: string[];
  opsCount: number;
  deleted: boolean;
}

export interface LogFilterOptions {
  query: string;
  opType: OpType | 'ALL';
  kindId: string;
  entryId: string;
  chapterFilter: string;
  showDeleted: boolean;
  sort: LogSortMode;
}

const PRIMARY_OP_PRIORITY: Partial<Record<OpType, number>> = {
  EVENT: 5,
  MERGE: 5,
  NEW: 4,
  ARC: 4,
  CHAPTER: 4,
  DESC: 3,
  SET: 3,
  QUOTE: 3,
  NOTE: 3,
  ALIAS: 3,
  PICTURE: 3,
  LINK: 2,
  UNLINK: 2,
};

/**
 * Groups raw LogOp rows by `statementId` while preserving all involved entry IDs
 * and op types emitted by that statement (e.g., an EVENT + its auxiliary LINKs).
 */
export function groupLogsByStatement(ops: LogOp[]): GroupedLogStatement[] {
  const byStmt = new Map<
    string,
    {
      primaryOp: LogOp;
      opTypes: Set<OpType>;
      involvedEntryIds: Set<string>;
      opsCount: number;
      deleted: boolean;
    }
  >();

  for (const op of ops) {
    let bucket = byStmt.get(op.statementId);
    if (!bucket) {
      bucket = {
        primaryOp: op,
        opTypes: new Set<OpType>([op.op]),
        involvedEntryIds: new Set<string>(),
        opsCount: 0,
        deleted: op.deletedAt !== null,
      };
      byStmt.set(op.statementId, bucket);
    } else {
      const currentPrio = PRIMARY_OP_PRIORITY[bucket.primaryOp.op] ?? 1;
      const candidatePrio = PRIMARY_OP_PRIORITY[op.op] ?? 1;
      if (candidatePrio > currentPrio) {
        bucket.primaryOp = op;
      }
      bucket.opTypes.add(op.op);
      if (op.deletedAt === null) {
        bucket.deleted = false;
      }
    }

    bucket.opsCount += 1;
    if (op.entryId) bucket.involvedEntryIds.add(op.entryId);
    if (op.targetId) bucket.involvedEntryIds.add(op.targetId);
    if (op.payload.entryIds) {
      for (const id of op.payload.entryIds) {
        if (id) bucket.involvedEntryIds.add(id);
      }
    }
  }

  return Array.from(byStmt.entries()).map(([statementId, b]) => ({
    statementId,
    primaryOp: b.primaryOp,
    opTypes: Array.from(b.opTypes),
    involvedEntryIds: Array.from(b.involvedEntryIds),
    opsCount: b.opsCount,
    deleted: b.deleted,
  }));
}

/**
 * Filters and sorts grouped log statements uniformly across Full Log and Entry Sheet views.
 */
export function filterAndSortLogStatements(
  statements: GroupedLogStatement[],
  options: LogFilterOptions,
  context: {
    story: Story;
    entriesById: Map<string, Entry>;
    kindsById: Map<string, Kind>;
  },
): GroupedLogStatement[] {
  const normQ = normalizeName(options.query);
  const parsedChapter =
    options.chapterFilter.trim() !== '' && !Number.isNaN(Number(options.chapterFilter))
      ? Number(options.chapterFilter)
      : null;

  const filtered = statements.filter((stmt) => {
    if (options.showDeleted) {
      if (!stmt.deleted) return false;
    } else {
      if (stmt.deleted) return false;
    }

    if (options.opType !== 'ALL' && !stmt.opTypes.includes(options.opType)) {
      return false;
    }

    if (parsedChapter !== null && stmt.primaryOp.chapter !== parsedChapter) {
      return false;
    }

    if (options.entryId) {
      if (!stmt.involvedEntryIds.includes(options.entryId)) return false;
    }

    if (options.kindId) {
      const matchesKind = stmt.involvedEntryIds.some((id) => {
        const entry = context.entriesById.get(id);
        return entry?.kindId === options.kindId;
      });
      if (!matchesKind) return false;
    }

    if (normQ) {
      const op = stmt.primaryOp;
      const chapterLabel = formatUnitLabel(context.story.vocabulary.unitShort, op.chapter);
      const textHit =
        normalizeName(op.formulaText).includes(normQ) ||
        normalizeName(chapterLabel).includes(normQ) ||
        normalizeName(op.op).includes(normQ) ||
        normalizeName(op.source).includes(normQ) ||
        (op.payload.evidence ? normalizeName(op.payload.evidence).includes(normQ) : false);
      if (textHit) return true;

      const entryHit = stmt.involvedEntryIds.some((id) => {
        const entry = context.entriesById.get(id);
        if (!entry) return false;
        if (normalizeName(entry.name).includes(normQ)) return true;
        const kind = context.kindsById.get(entry.kindId);
        return kind ? normalizeName(kind.name).includes(normQ) : false;
      });
      if (!entryHit) return false;
    }

    return true;
  });

  return filtered.slice().sort((a, b) => {
    const oa = a.primaryOp;
    const ob = b.primaryOp;
    if (options.sort === 'newest') {
      return ob.seq - oa.seq || ob.createdAt - oa.createdAt;
    }
    if (options.sort === 'oldest') {
      return oa.seq - ob.seq || oa.createdAt - ob.createdAt;
    }
    if (options.sort === 'chapter_desc') {
      return ob.chapter - oa.chapter || ob.seq - oa.seq;
    }
    return oa.chapter - ob.chapter || oa.seq - ob.seq;
  });
}
