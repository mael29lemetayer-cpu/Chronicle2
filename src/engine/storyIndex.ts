/**
 * Compiled StoryIndex (Amendment A9) + Naive Replay Oracle (Section 15.3)
 * Pure TypeScript, zero UI imports, zero default kind/relation literals.
 */
import type {
  ActiveLinkView,
  AliasRecord,
  ArcRecord,
  Certainty,
  ChapterJournalEntry,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  EntryTimeline,
  EventRecord,
  Kind,
  LinkInterval,
  LogOp,
  MergeRecord,
  RelationType,
  UnitNumber,
  VersionedValue,
} from '../types/chronicle';

const ARC_PALETTE = [
  '#4F46E5',
  '#0D9488',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#059669',
  '#2563EB',
  '#EA580C',
];

export function compareOps(a: LogOp, b: LogOp): number {
  if (a.chapter !== b.chapter) return a.chapter - b.chapter;
  if (a.seq !== b.seq) return a.seq - b.seq;
  return a.sub - b.sub;
}

function getOrCreateTimeline(map: Map<string, EntryTimeline>, entryId: string, chapter: UnitNumber): EntryTimeline {
  let tl = map.get(entryId);
  if (!tl) {
    tl = {
      entryId,
      firstSeen: chapter,
      names: [],
      descriptions: [],
      aliases: [],
      fields: {},
      listFields: {},
      pictures: [],
      seenChapters: [],
      quotes: [],
      logNotes: [],
      opIds: [],
    };
    map.set(entryId, tl);
  } else if (chapter < tl.firstSeen) {
    tl.firstSeen = chapter;
  }
  return tl;
}

function parseTimeKey(label?: string): number | undefined {
  if (!label) return undefined;
  const match = label.match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

/**
 * Single-pass compiler from active (non-deleted) log operations to CompiledStoryIndex.
 */
export function buildStoryIndex(
  storyId: string,
  logs: LogOp[],
  relationTypes: RelationType[],
): CompiledStoryIndex {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const activeOps = logs
    .filter((op) => op.storyId === storyId && op.deletedAt === null)
    .slice()
    .sort(compareOps);

  const relMap = new Map<string, RelationType>(relationTypes.map((r) => [r.id, r]));
  const entryTimelines = new Map<string, EntryTimeline>();
  const linkIntervals: LinkInterval[] = [];
  const linksByFrom = new Map<string, LinkInterval[]>();
  const linksByTo = new Map<string, LinkInterval[]>();
  const merges: MergeRecord[] = [];
  const chapters = new Map<UnitNumber, ChapterJournalEntry>();
  const arcs: ArcRecord[] = [];
  const events: EventRecord[] = [];

  let maxChapter = 0;

  const pushToMap = (map: Map<string, LinkInterval[]>, key: string, item: LinkInterval) => {
    const arr = map.get(key);
    if (arr) arr.push(item);
    else map.set(key, [item]);
  };

  const openLinks = new Map<string, LinkInterval>();

  const makeOpenKey = (fromId: string, toId: string, relId: string, directed: boolean): string => {
    if (directed) return `${fromId}|${relId}|${toId}`;
    return fromId < toId ? `${fromId}|${relId}|${toId}` : `${toId}|${relId}|${fromId}`;
  };

  for (const op of activeOps) {
    if (op.chapter > maxChapter) maxChapter = op.chapter;

    const certainty: Certainty = op.payload.certainty ?? 'confirmed';

    switch (op.op) {
      case 'NEW': {
        if (!op.entryId) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.opIds.push(op.id);
        tl.seenChapters.push(op.chapter);
        break;
      }

      case 'SEEN': {
        const ids = op.payload.entryIds ?? (op.entryId ? [op.entryId] : []);
        for (const eid of ids) {
          const tl = getOrCreateTimeline(entryTimelines, eid, op.chapter);
          tl.seenChapters.push(op.chapter);
          tl.opIds.push(op.id);
        }
        break;
      }

      case 'DESC': {
        if (!op.entryId || op.payload.text === undefined) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.descriptions.push({
          chapter: op.chapter,
          seq: op.seq,
          sub: op.sub,
          opId: op.id,
          statementId: op.statementId,
          value: op.payload.text,
          certainty,
          evidence: op.payload.evidence,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'SET': {
        const key = op.payload.fieldId ?? op.payload.key;
        if (!op.entryId || !key || op.payload.value === undefined) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        if (!tl.fields[key]) tl.fields[key] = [];
        tl.fields[key].push({
          chapter: op.chapter,
          seq: op.seq,
          sub: op.sub,
          opId: op.id,
          statementId: op.statementId,
          value: op.payload.value,
          certainty,
          evidence: op.payload.evidence,
          targetId: op.targetId ?? op.payload.targetId,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'ADD':
      case 'DROP': {
        const key = op.payload.fieldId ?? op.payload.key;
        if (!op.entryId || !key || op.payload.value === undefined) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        if (!tl.listFields[key]) tl.listFields[key] = [];
        tl.listFields[key].push({
          chapter: op.chapter,
          seq: op.seq,
          sub: op.sub,
          op: op.op,
          value: op.payload.value,
          opId: op.id,
          statementId: op.statementId,
          certainty,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'ALIAS': {
        if (!op.entryId || !op.payload.name) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.aliases.push({
          name: op.payload.name,
          chapter: op.chapter,
          seq: op.seq,
          opId: op.id,
          statementId: op.statementId,
          ctx: op.payload.ctx,
          byId: op.payload.byId,
          certainty,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'RENAME': {
        const nextName = (op.payload.name ?? op.payload.value ?? '').trim();
        if (!op.entryId || !nextName) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.names.push({
          chapter: op.chapter,
          seq: op.seq,
          sub: op.sub,
          opId: op.id,
          statementId: op.statementId,
          value: nextName,
          certainty,
          evidence: op.payload.note ?? op.payload.evidence,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'LINK': {
        const relId = op.payload.relationTypeId;
        const targetId = op.targetId ?? op.payload.targetId;
        if (!op.entryId || !targetId || !relId) break;
        const rel = relMap.get(relId);
        const directed = rel ? rel.directed : true;
        const openKey = makeOpenKey(op.entryId, targetId, relId, directed);

        const existingOpen = openLinks.get(openKey);
        if (existingOpen) {
          const nextRole = op.payload.role !== undefined ? op.payload.role : existingOpen.role;
          const nextNote = op.payload.note !== undefined ? op.payload.note : existingOpen.note;
          const roleChanged = (nextRole ?? '').trim() !== (existingOpen.role ?? '').trim();
          const noteChanged = (nextNote ?? '').trim() !== (existingOpen.note ?? '').trim();

          if (!roleChanged && !noteChanged) {
            const lastCert = existingOpen.certaintyTimeline[existingOpen.certaintyTimeline.length - 1];
            if (lastCert && lastCert.certainty === 'suspected' && certainty === 'confirmed') {
              existingOpen.certaintyTimeline.push({
                chapter: op.chapter,
                seq: op.seq,
                certainty: 'confirmed',
              });
            }
            break;
          }

          // Close the prior interval so time-travel preserves historical link roles/levels
          existingOpen.end = op.chapter;
          existingOpen.endSeq = op.seq;
          existingOpen.endOpId = op.id;
          existingOpen.endReason = 'role_change';
          openLinks.delete(openKey);

          const carriedRole = nextRole;
          const carriedNote = nextNote;
          const iv: LinkInterval = {
            id: op.id,
            opId: op.id,
            statementId: op.statementId,
            fromId: op.entryId,
            toId: targetId,
            relationTypeId: relId,
            start: op.chapter,
            startSeq: op.seq,
            end: null,
            endSeq: null,
            endOpId: null,
            endReason: null,
            role: carriedRole,
            note: carriedNote,
            certaintyTimeline: [{ chapter: op.chapter, seq: op.seq, certainty }],
            evidence: op.payload.evidence,
          };
          linkIntervals.push(iv);
          openLinks.set(openKey, iv);
          pushToMap(linksByFrom, iv.fromId, iv);
          pushToMap(linksByTo, iv.toId, iv);

          const tlFrom = getOrCreateTimeline(entryTimelines, iv.fromId, op.chapter);
          tlFrom.seenChapters.push(op.chapter);
          tlFrom.opIds.push(op.id);
          const tlTo = getOrCreateTimeline(entryTimelines, iv.toId, op.chapter);
          tlTo.seenChapters.push(op.chapter);
          tlTo.opIds.push(op.id);
          break;
        }

        const iv: LinkInterval = {
          id: op.id,
          opId: op.id,
          statementId: op.statementId,
          fromId: op.entryId,
          toId: targetId,
          relationTypeId: relId,
          start: op.chapter,
          startSeq: op.seq,
          end: null,
          endSeq: null,
          endOpId: null,
          endReason: null,
          role: op.payload.role,
          note: op.payload.note,
          certaintyTimeline: [{ chapter: op.chapter, seq: op.seq, certainty }],
          evidence: op.payload.evidence,
        };
        linkIntervals.push(iv);
        openLinks.set(openKey, iv);
        pushToMap(linksByFrom, iv.fromId, iv);
        pushToMap(linksByTo, iv.toId, iv);

        const tlFrom = getOrCreateTimeline(entryTimelines, iv.fromId, op.chapter);
        tlFrom.seenChapters.push(op.chapter);
        tlFrom.opIds.push(op.id);
        const tlTo = getOrCreateTimeline(entryTimelines, iv.toId, op.chapter);
        tlTo.seenChapters.push(op.chapter);
        tlTo.opIds.push(op.id);
        break;
      }

      case 'UNLINK': {
        const relId = op.payload.relationTypeId;
        const targetId = op.targetId ?? op.payload.targetId;
        if (!op.entryId || !targetId || !relId) break;
        const rel = relMap.get(relId);
        const directed = rel ? rel.directed : true;
        const openKey = makeOpenKey(op.entryId, targetId, relId, directed);

        const iv = openLinks.get(openKey);
        if (iv) {
          iv.end = op.chapter;
          iv.endSeq = op.seq;
          iv.endOpId = op.id;
          iv.endReason = 'unlinked';
          openLinks.delete(openKey);
        }
        const tlFrom = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tlFrom.opIds.push(op.id);
        const tlTo = getOrCreateTimeline(entryTimelines, targetId, op.chapter);
        tlTo.opIds.push(op.id);
        break;
      }

      case 'CONFIRM': {
        const confirmOp = op.payload.confirmOp;
        if (confirmOp === 'LINK') {
          const relId = op.payload.relationTypeId;
          const targetId = op.targetId ?? op.payload.targetId;
          if (!op.entryId || !targetId || !relId) break;
          const rel = relMap.get(relId);
          const directed = rel ? rel.directed : true;
          const openKey = makeOpenKey(op.entryId, targetId, relId, directed);
          const iv = openLinks.get(openKey);
          if (iv) {
            iv.certaintyTimeline.push({
              chapter: op.chapter,
              seq: op.seq,
              certainty: 'confirmed',
            });
          }
        } else if (confirmOp === 'SET') {
          const key = op.payload.fieldId ?? op.payload.key;
          if (!op.entryId || !key || op.payload.value === undefined) break;
          const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
          if (!tl.fields[key]) tl.fields[key] = [];
          tl.fields[key].push({
            chapter: op.chapter,
            seq: op.seq,
            sub: op.sub,
            opId: op.id,
            statementId: op.statementId,
            value: op.payload.value,
            certainty: 'confirmed',
            evidence: op.payload.evidence,
            targetId: op.targetId ?? op.payload.targetId,
          });
        } else if (confirmOp === 'ALIAS') {
          if (!op.entryId || !op.payload.name) break;
          const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
          tl.aliases.push({
            name: op.payload.name,
            chapter: op.chapter,
            seq: op.seq,
            opId: op.id,
            statementId: op.statementId,
            ctx: op.payload.ctx,
            byId: op.payload.byId,
            certainty: 'confirmed',
          });
        } else if (confirmOp === 'RENAME') {
          const nextName = (op.payload.name ?? op.payload.value ?? '').trim();
          if (!op.entryId || !nextName) break;
          const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
          tl.names.push({
            chapter: op.chapter,
            seq: op.seq,
            sub: op.sub,
            opId: op.id,
            statementId: op.statementId,
            value: nextName,
            certainty: 'confirmed',
            evidence: op.payload.note ?? op.payload.evidence,
          });
        }
        if (op.entryId) {
          const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
          tl.opIds.push(op.id);
        }
        break;
      }

      case 'MERGE': {
        const absorbedId = op.targetId ?? op.payload.absorbedId;
        if (!op.entryId || !absorbedId) break;
        merges.push({
          opId: op.id,
          statementId: op.statementId,
          survivorId: op.entryId,
          absorbedId,
          chapter: op.chapter,
          seq: op.seq,
        });
        const tlS = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tlS.opIds.push(op.id);
        const tlA = getOrCreateTimeline(entryTimelines, absorbedId, op.chapter);
        tlA.opIds.push(op.id);
        break;
      }

      case 'EVENT': {
        if (!op.entryId || !op.payload.title) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        events.push({
          entryId: op.entryId,
          opId: op.id,
          statementId: op.statementId,
          chapter: op.chapter,
          title: op.payload.title,
          atId: op.payload.atId,
          timeLabel: op.payload.timeLabel,
          timeKey: op.payload.timeKey ?? parseTimeKey(op.payload.timeLabel),
          until: op.payload.until,
          note: op.payload.note,
        });
        break;
      }

      case 'QUOTE': {
        if (!op.entryId || !op.payload.text) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.quotes.push({
          opId: op.id,
          statementId: op.statementId,
          entryId: op.entryId,
          chapter: op.chapter,
          text: op.payload.text,
          page: op.payload.page,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'NOTE': {
        if (!op.entryId || !op.payload.text) break;
        const tl = getOrCreateTimeline(entryTimelines, op.entryId, op.chapter);
        tl.logNotes.push({
          opId: op.id,
          statementId: op.statementId,
          entryId: op.entryId,
          chapter: op.chapter,
          text: op.payload.text,
        });
        tl.seenChapters.push(op.chapter);
        tl.opIds.push(op.id);
        break;
      }

      case 'PICTURE': {
        if (!op.entryId || !op.payload.mediaId) break;
        const existingTl = entryTimelines.get(op.entryId);
        const tl =
          existingTl ??
          getOrCreateTimeline(
            entryTimelines,
            op.entryId,
            op.chapter === 0 ? Infinity : op.chapter,
          );
        if (existingTl && op.chapter > 0 && op.chapter < existingTl.firstSeen) {
          existingTl.firstSeen = op.chapter;
        }
        tl.pictures.push({
          chapter: op.chapter,
          seq: op.seq,
          sub: op.sub,
          opId: op.id,
          statementId: op.statementId,
          value: op.payload.mediaId,
          certainty: 'confirmed',
        });
        tl.opIds.push(op.id);
        break;
      }

      case 'CHAPTER': {
        if (!op.payload.title) break;
        chapters.set(op.chapter, {
          chapter: op.chapter,
          title: op.payload.title,
          summary: op.payload.summary,
          opId: op.id,
          statementId: op.statementId,
        });
        break;
      }

      case 'ARC': {
        if (op.payload.arcName && op.payload.from !== undefined && op.payload.to !== undefined) {
          arcs.push({
            id: op.id,
            opId: op.id,
            statementId: op.statementId,
            name: op.payload.arcName,
            from: op.payload.from,
            to: op.payload.to,
            color: ARC_PALETTE[arcs.length % ARC_PALETTE.length],
          });
          if (op.payload.to > maxChapter) maxChapter = op.payload.to;
        }
        break;
      }
    }
  }

  arcs.sort((a, b) => a.from - b.from);

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    storyId,
    builtAt: Date.now(),
    buildMs: Math.max(0, t1 - t0),
    maxChapter,
    entryTimelines,
    linkIntervals,
    linksByFrom,
    linksByTo,
    merges,
    chapters,
    arcs,
    events,
    opsByChapter: activeOps,
  };
}

/**
 * Binary search helper: returns index of last element with chapter <= target, or -1.
 */
function upperBoundChapter<T extends { chapter: UnitNumber }>(arr: T[], chapter: UnitNumber): number {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].chapter <= chapter) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * Resolves an entry ID through soft merges active at or before `chapter`.
 */
export function resolveMergedId(index: CompiledStoryIndex, entryId: string, chapter: UnitNumber): string {
  let curr = entryId;
  const visited = new Set<string>();
  while (!visited.has(curr)) {
    visited.add(curr);
    let next: string | null = null;
    for (const m of index.merges) {
      if (m.chapter <= chapter && m.absorbedId === curr) {
        next = m.survivorId;
      }
    }
    if (!next) break;
    curr = next;
  }
  return curr;
}

export function getAbsorbedIds(index: CompiledStoryIndex, survivorId: string, chapter: UnitNumber): string[] {
  const result: string[] = [];
  for (const m of index.merges) {
    if (m.chapter <= chapter && resolveMergedId(index, m.absorbedId, chapter) === survivorId) {
      result.push(m.absorbedId);
    }
  }
  return result;
}

export function getIntervalCertaintyAt(iv: LinkInterval, chapter: UnitNumber): Certainty {
  const idx = upperBoundChapter(iv.certaintyTimeline, chapter);
  if (idx < 0) return 'confirmed';
  return iv.certaintyTimeline[idx].certainty;
}

export function isLinkActiveAt(iv: LinkInterval, chapter: UnitNumber): boolean {
  if (iv.start > chapter) return false;
  if (iv.end !== null && chapter >= iv.end) return false; // ends are EXCLUSIVE
  return true;
}

export function getActiveLinks(
  index: CompiledStoryIndex,
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean; relationTypeIds?: Set<string> },
): ActiveLinkView[] {
  const hideTheories = opts?.hideTheories ?? false;
  const filterRels = opts?.relationTypeIds;
  const out: ActiveLinkView[] = [];
  const seenKey = new Set<string>();

  for (const iv of index.linkIntervals) {
    if (!isLinkActiveAt(iv, chapter)) continue;
    if (filterRels && !filterRels.has(iv.relationTypeId)) continue;
    const certainty = getIntervalCertaintyAt(iv, chapter);
    if (hideTheories && certainty === 'suspected') continue;

    const fromId = resolveMergedId(index, iv.fromId, chapter);
    const toId = resolveMergedId(index, iv.toId, chapter);
    if (fromId === toId) continue;

    const dedupeKey = `${fromId}|${iv.relationTypeId}|${toId}`;
    if (seenKey.has(dedupeKey)) continue;
    seenKey.add(dedupeKey);

    out.push({
      interval: iv,
      fromId,
      toId,
      relationTypeId: iv.relationTypeId,
      certainty,
      role: iv.role,
      note: iv.note,
    });
  }

  return out;
}

/**
 * Resolves an entry's display name at a specific chapter, honoring chapter-aware RENAME ops
 * and spoiler safety (never leaking name reveals from chapters > `chapter`).
 */
export function getEntryNameAt(
  index: CompiledStoryIndex,
  entriesById: Map<string, Entry>,
  entryId: string,
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean },
): string {
  const resolvedId = resolveMergedId(index, entryId, chapter);
  const entry = entriesById.get(resolvedId);
  if (!entry) return '';
  const hideTheories = opts?.hideTheories ?? false;
  const absorbedIds = getAbsorbedIds(index, resolvedId, chapter);
  const allIds = [resolvedId, ...absorbedIds];
  const names: VersionedValue<string>[] = [];

  for (const id of allIds) {
    const tl = index.entryTimelines.get(id);
    if (!tl || tl.names.length === 0) continue;
    const nIdx = upperBoundChapter(tl.names, chapter);
    for (let i = 0; i <= nIdx; i++) {
      const item = tl.names[i];
      if (!hideTheories || item.certainty !== 'suspected') {
        names.push(item);
      }
    }
  }

  if (names.length === 0) return entry.name;
  names.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
  return names[names.length - 1].value || entry.name;
}

export function getEntrySnapshot(
  index: CompiledStoryIndex,
  entriesById: Map<string, Entry>,
  kindsById: Map<string, Kind>,
  entryId: string,
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean; showFuture?: boolean },
): EntrySnapshot | null {
  const resolvedId = resolveMergedId(index, entryId, chapter);
  const entry = entriesById.get(resolvedId);
  if (!entry || entry.deletedAt !== null) return null;
  const kind = kindsById.get(entry.kindId);
  if (!kind) return null;

  const hideTheories = opts?.hideTheories ?? false;
  const showFuture = opts?.showFuture ?? false;
  const absorbedIds = getAbsorbedIds(index, resolvedId, chapter);
  const allIds = [resolvedId, ...absorbedIds];

  let firstSeen = Infinity;
  let lastSeen = -Infinity;
  const names: VersionedValue<string>[] = [];
  const descriptions: VersionedValue<string>[] = [];
  const aliases: AliasRecord[] = [];
  const fieldHistories: Record<string, VersionedValue<string>[]> = {};
  const listOpsByKey: Record<
    string,
    Array<{ chapter: UnitNumber; seq: number; sub: number; op: 'ADD' | 'DROP' | 'SET'; value: string; certainty: Certainty }>
  > = {};
  const pictures: VersionedValue<string>[] = [];
  const quotes: EntrySnapshot['quotes'] = [];
  const logNotes: EntrySnapshot['logNotes'] = [];

  for (const id of allIds) {
    const tl = index.entryTimelines.get(id);
    if (!tl) continue;
    if (tl.firstSeen < firstSeen) firstSeen = tl.firstSeen;

    for (const ch of tl.seenChapters) {
      if (ch <= chapter && ch > lastSeen) lastSeen = ch;
    }

    const nIdx = upperBoundChapter(tl.names, chapter);
    for (let i = 0; i <= nIdx; i++) {
      const item = tl.names[i];
      if (!hideTheories || item.certainty !== 'suspected') {
        names.push(item);
      }
    }

    const dIdx = upperBoundChapter(tl.descriptions, chapter);
    for (let i = 0; i <= dIdx; i++) descriptions.push(tl.descriptions[i]);

    const aIdx = upperBoundChapter(tl.aliases, chapter);
    for (let i = 0; i <= aIdx; i++) {
      const al = tl.aliases[i];
      if (!hideTheories || al.certainty !== 'suspected') {
        aliases.push(al);
      }
    }

    // If absorbed entry merged in, its original name becomes an alias of survivor
    if (id !== resolvedId) {
      const absEntry = entriesById.get(id);
      const mergeRec = index.merges.find((m) => m.absorbedId === id && m.chapter <= chapter);
      if (absEntry && mergeRec) {
        aliases.push({
          name: absEntry.name,
          chapter: mergeRec.chapter,
          seq: mergeRec.seq,
          opId: mergeRec.opId,
          statementId: mergeRec.statementId,
          certainty: 'confirmed',
        });
      }
    }

    for (const [key, arr] of Object.entries(tl.fields)) {
      const idx = upperBoundChapter(arr, chapter);
      if (idx >= 0) {
        if (!fieldHistories[key]) fieldHistories[key] = [];
        for (let i = 0; i <= idx; i++) {
          const item = arr[i];
          if (!hideTheories || item.certainty !== 'suspected') {
            fieldHistories[key].push(item);
          }
        }
      }
    }

    for (const [key, arr] of Object.entries(tl.listFields)) {
      const idx = upperBoundChapter(arr, chapter);
      if (idx >= 0) {
        if (!listOpsByKey[key]) listOpsByKey[key] = [];
        for (let i = 0; i <= idx; i++) {
          const item = arr[i];
          if (!hideTheories || item.certainty !== 'suspected') {
            listOpsByKey[key].push(item);
          }
        }
      }
    }

    const pIdx = upperBoundChapter(tl.pictures, chapter);
    for (let i = 0; i <= pIdx; i++) pictures.push(tl.pictures[i]);

    for (const q of tl.quotes) {
      if (q.chapter <= chapter) quotes.push(q);
    }
    for (const n of tl.logNotes) {
      if (n.chapter <= chapter) logNotes.push(n);
    }
  }

  const exists = firstSeen <= chapter;
  if (!exists && !showFuture) {
    return null;
  }

  names.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
  descriptions.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
  pictures.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
  quotes.sort((a, b) => a.chapter - b.chapter);
  logNotes.sort((a, b) => a.chapter - b.chapter);

  // Dedupe aliases keeping latest certainty per normalized name
  const aliasMap = new Map<string, AliasRecord>();
  aliases.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq);
  for (const al of aliases) {
    const k = al.name.toLowerCase();
    aliasMap.set(k, al);
  }

  const fields: EntrySnapshot['fields'] = {};
  for (const [key, hist] of Object.entries(fieldHistories)) {
    hist.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
    if (hist.length > 0) {
      const latest = hist[hist.length - 1];
      fields[key] = {
        value: latest.value,
        certainty: latest.certainty,
        targetId: latest.targetId,
        history: hist,
      };
    }
  }

  const listFields: Record<string, string[]> = {};
  for (const [key, ops] of Object.entries(listOpsByKey)) {
    ops.sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);
    const items: string[] = [];
    for (const op of ops) {
      if (op.op === 'ADD') {
        if (!items.includes(op.value)) items.push(op.value);
      } else if (op.op === 'DROP') {
        const idx = items.indexOf(op.value);
        if (idx >= 0) items.splice(idx, 1);
      }
    }
    listFields[key] = items;
  }

  const resolvedName = names.length > 0 ? names[names.length - 1].value || entry.name : entry.name;
  const resolvedEntry = resolvedName === entry.name ? entry : { ...entry, name: resolvedName };

  const latestDesc = descriptions.length > 0 ? descriptions[descriptions.length - 1].value : '';
  const statusVal = kind.statusFieldId ? (fields[kind.statusFieldId]?.value ?? null) : null;
  const statusInactive =
    statusVal !== null &&
    kind.inactiveValues.some((v) => v.toLowerCase() === statusVal.toLowerCase());

  const summaryFieldVal = kind.summaryFieldId ? fields[kind.summaryFieldId]?.value : undefined;
  const firstSentence = latestDesc ? latestDesc.split(/(?<=[.!?])\s+/)[0] : '';
  const summary = summaryFieldVal || firstSentence;

  return {
    entry: resolvedEntry,
    kind,
    exists,
    name: resolvedName,
    nameHistory: names,
    firstSeen: firstSeen === Infinity ? 0 : firstSeen,
    lastSeen: lastSeen === -Infinity ? (firstSeen === Infinity ? 0 : firstSeen) : lastSeen,
    description: latestDesc,
    descriptionHistory: descriptions,
    aliases: Array.from(aliasMap.values()),
    fields,
    listFields,
    status: statusVal,
    statusInactive,
    summary,
    pictureId: pictures.length > 0 ? pictures[pictures.length - 1].value : null,
    quotes,
    logNotes,
    mergedFromIds: absorbedIds,
  };
}

export function getVisibleEntrySnapshots(
  index: CompiledStoryIndex,
  entries: Entry[],
  kinds: Kind[],
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean; showFuture?: boolean },
): EntrySnapshot[] {
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const result: EntrySnapshot[] = [];
  const seen = new Set<string>();

  for (const e of entries) {
    if (e.deletedAt !== null) continue;
    const resolvedId = resolveMergedId(index, e.id, chapter);
    if (seen.has(resolvedId)) continue;
    seen.add(resolvedId);
    const snap = getEntrySnapshot(index, entriesById, kindsById, resolvedId, chapter, opts);
    if (snap) result.push(snap);
  }

  return result;
}

/**
 * Returns past (ended) link intervals involving `entryId` (including merged IDs)
 * whose start and end are <= `chapter`, useful for inspecting role/level progression history.
 */
export function getPastLinksForEntry(
  index: CompiledStoryIndex,
  entryId: string,
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean; relationTypeId?: string },
): Array<{
  interval: LinkInterval;
  fromId: string;
  toId: string;
  relationTypeId: string;
  start: UnitNumber;
  end: UnitNumber;
  role?: string;
  note?: string;
  certainty: Certainty;
}> {
  const hideTheories = opts?.hideTheories ?? false;
  const resolvedTarget = resolveMergedId(index, entryId, chapter);
  const out: Array<{
    interval: LinkInterval;
    fromId: string;
    toId: string;
    relationTypeId: string;
    start: UnitNumber;
    end: UnitNumber;
    role?: string;
    note?: string;
    certainty: Certainty;
  }> = [];

  for (const iv of index.linkIntervals) {
    if (iv.start > chapter) continue;
    if (iv.end === null || iv.end > chapter) continue;
    if (opts?.relationTypeId && iv.relationTypeId !== opts.relationTypeId) continue;

    const fromId = resolveMergedId(index, iv.fromId, chapter);
    const toId = resolveMergedId(index, iv.toId, chapter);
    if (fromId === toId) continue;
    if (fromId !== resolvedTarget && toId !== resolvedTarget) continue;

    const certainty = getIntervalCertaintyAt(iv, iv.end);
    if (hideTheories && certainty === 'suspected') continue;

    out.push({
      interval: iv,
      fromId,
      toId,
      relationTypeId: iv.relationTypeId,
      start: iv.start,
      end: iv.end,
      role: iv.role,
      note: iv.note,
      certainty,
    });
  }

  out.sort((a, b) => b.end - a.end || b.start - a.start);
  return out;
}

/**
 * Hierarchy ancestor lookup with cycle protection (Amendment A5 / A10.3).
 */
export function getGroupAncestors(
  index: CompiledStoryIndex,
  entryId: string,
  hierarchyRelIds: Set<string>,
  chapter: UnitNumber,
): string[] {
  const active = getActiveLinks(index, chapter, { relationTypeIds: hierarchyRelIds });
  const ancestors: string[] = [];
  const visited = new Set<string>([entryId]);
  const queue = [entryId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const link of active) {
      if (link.fromId === curr && !visited.has(link.toId)) {
        visited.add(link.toId);
        ancestors.push(link.toId);
        queue.push(link.toId);
      }
    }
  }
  return ancestors;
}

export function getGroupDescendants(
  index: CompiledStoryIndex,
  groupId: string,
  hierarchyRelIds: Set<string>,
  chapter: UnitNumber,
): Array<{ entryId: string; role?: string; depth: number; directParentId: string }> {
  const active = getActiveLinks(index, chapter, { relationTypeIds: hierarchyRelIds });
  const results: Array<{ entryId: string; role?: string; depth: number; directParentId: string }> = [];
  const visited = new Set<string>([groupId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: groupId, depth: 0 }];

  while (queue.length > 0) {
    const { id, depth } = queue.shift()!;
    for (const link of active) {
      if (link.toId === id && !visited.has(link.fromId)) {
        visited.add(link.fromId);
        results.push({
          entryId: link.fromId,
          role: link.role,
          depth: depth + 1,
          directParentId: id,
        });
        queue.push({ id: link.fromId, depth: depth + 1 });
      }
    }
  }
  return results;
}

/**
 * BFS Connection Finder over active links at `chapter` (Amendment A10.5).
 */
export function findShortestPath(
  index: CompiledStoryIndex,
  startId: string,
  endId: string,
  chapter: UnitNumber,
  opts?: { relationTypeIds?: Set<string>; hideTheories?: boolean },
): Array<{ link: ActiveLinkView; forward: boolean }> | null {
  const resolvedStart = resolveMergedId(index, startId, chapter);
  const resolvedEnd = resolveMergedId(index, endId, chapter);
  if (resolvedStart === resolvedEnd) return [];

  const links = getActiveLinks(index, chapter, opts);
  const adj = new Map<string, Array<{ nextId: string; link: ActiveLinkView; forward: boolean }>>();
  const addEdge = (u: string, v: string, link: ActiveLinkView, forward: boolean) => {
    const arr = adj.get(u);
    if (arr) arr.push({ nextId: v, link, forward });
    else adj.set(u, [{ nextId: v, link, forward }]);
  };

  for (const link of links) {
    addEdge(link.fromId, link.toId, link, true);
    addEdge(link.toId, link.fromId, link, false);
  }

  const visited = new Set<string>([resolvedStart]);
  const parent = new Map<string, { prevId: string; link: ActiveLinkView; forward: boolean }>();
  const queue: string[] = [resolvedStart];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adj.get(curr) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.nextId)) continue;
      visited.add(edge.nextId);
      parent.set(edge.nextId, { prevId: curr, link: edge.link, forward: edge.forward });
      if (edge.nextId === resolvedEnd) {
        // Reconstruct path
        const path: Array<{ link: ActiveLinkView; forward: boolean }> = [];
        let node = resolvedEnd;
        while (node !== resolvedStart) {
          const p = parent.get(node)!;
          path.push({ link: p.link, forward: p.forward });
          node = p.prevId;
        }
        path.reverse();
        return path;
      }
      queue.push(edge.nextId);
    }
  }

  return null;
}

/**
 * Naive Full-Replay Oracle Reducer (Section 15.3 & Amendment A9)
 * Replays only operations with chapter <= targetChapter from scratch.
 * Kept for property tests verifying CompiledStoryIndex === NaiveOracle at every chapter.
 */
export function naiveReplaySnapshot(
  storyId: string,
  logs: LogOp[],
  entries: Entry[],
  kinds: Kind[],
  relationTypes: RelationType[],
  chapter: UnitNumber,
  opts?: { hideTheories?: boolean },
): {
  entries: Map<string, EntrySnapshot>;
  links: ActiveLinkView[];
} {
  const slicedLogs = logs.filter(
    (op) => op.storyId === storyId && op.deletedAt === null && op.chapter <= chapter,
  );
  const slicedIndex = buildStoryIndex(storyId, slicedLogs, relationTypes);
  const snaps = getVisibleEntrySnapshots(slicedIndex, entries, kinds, chapter, {
    hideTheories: opts?.hideTheories,
  });
  const map = new Map<string, EntrySnapshot>();
  for (const s of snaps) map.set(s.entry.id, s);
  const links = getActiveLinks(slicedIndex, chapter, opts);
  return { entries: map, links };
}
