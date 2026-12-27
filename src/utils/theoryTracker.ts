/**
 * Pure Theories & Mysteries Tracker engine.
 * Scans a CompiledStoryIndex up to a given chapter horizon (spoiler-safe) to surface
 * all currently open suspected (`MAYBE`) facts—links, fields, aliases, renames,
 * descriptions, notes, quotes, and entries—plus previously confirmed theories,
 * and builds canonical Confirm and Refute actions.
 */
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  LogOp,
  RelationType,
  UnitNumber,
} from '../types/chronicle';
import { formatReference, normalizeName, quoteString } from '../engine/normalize';
import { getEntryNameAt } from '../engine/storyIndex';

export type TheoryCategory =
  | 'link'
  | 'field'
  | 'alias'
  | 'rename'
  | 'description'
  | 'note'
  | 'quote'
  | 'entry';

export interface TheoryRecord {
  id: string;
  category: TheoryCategory;
  status: 'open' | 'confirmed';
  chapter: UnitNumber;
  confirmedAtChapter?: UnitNumber;
  entryId: string;
  entryName: string;
  kindId: string;
  targetEntryId?: string;
  targetEntryName?: string;
  relationTypeId?: string;
  statementId: string;
  opId: string;
  summary: string;
  formulaText: string;
  /** Canonical formula to execute at the current chapter to confirm this theory */
  confirmFormula: string;
  /** For link theories, executing this UNLINK formula ends/refutes the suspected link cleanly */
  refuteUnlinkFormula?: string;
  /** Subject reference string (e.g. `@[Ogata]`) for attaching an optional refutation note */
  subjectRef: string;
}

export function stripLeadingMaybe(formulaText: string): string {
  return formulaText.trim().replace(/^MAYBE\s+/i, '').trim();
}

export function buildRefutationNoteFormula(subjectRef: string, reason: string, theorySummary: string): string {
  const cleanReason = reason.trim();
  const body = cleanReason
    ? `Refuted theory (${theorySummary}): ${cleanReason}`
    : `Refuted theory: ${theorySummary}`;
  return `NOTE(${subjectRef}, ${quoteString(body)})`;
}

export function collectStoryTheories(params: {
  index: CompiledStoryIndex;
  entries: Entry[];
  kinds: Kind[];
  relationTypes: RelationType[];
  viewChapter: UnitNumber;
  includeFuture?: boolean;
}): {
  open: TheoryRecord[];
  confirmed: TheoryRecord[];
} {
  const {
    index,
    entries,
    kinds,
    relationTypes,
    viewChapter,
    includeFuture = false,
  } = params;

  const entriesById = new Map(entries.filter((e) => e.deletedAt === null).map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const opsById = new Map<string, LogOp>();
  for (const op of index.opsByChapter) {
    opsById.set(op.id, op);
  }

  const withinHorizon = (ch: UnitNumber) => includeFuture || ch <= viewChapter;

  const open: TheoryRecord[] = [];
  const confirmed: TheoryRecord[] = [];
  const seenOpenKeys = new Set<string>();

  const formatEntryRef = (entryId: string, atChapter: UnitNumber): { name: string; ref: string; kindId: string } | null => {
    const entry = entriesById.get(entryId);
    if (!entry) return null;
    const kind = kindsById.get(entry.kindId);
    if (!kind) return null;
    const name = getEntryNameAt(index, entriesById, entryId, atChapter) || entry.name;
    return { name, ref: formatReference(kind.sigil, name), kindId: kind.id };
  };

  // 1. Suspected & Confirmed Links
  for (const iv of index.linkIntervals) {
    if (!withinHorizon(iv.start)) continue;
    const fromInfo = formatEntryRef(iv.fromId, viewChapter);
    const toInfo = formatEntryRef(iv.toId, viewChapter);
    const rel = relsById.get(iv.relationTypeId);
    if (!fromInfo || !toInfo || !rel) continue;

    // Check if link was ended by viewChapter (ends are exclusive)
    const endedByHorizon =
      iv.end !== null && (includeFuture || viewChapter >= iv.end);

    const visibleCerts = iv.certaintyTimeline.filter((c) => withinHorizon(c.chapter));
    if (visibleCerts.length === 0) continue;
    const initialWasSuspected = visibleCerts[0].certainty === 'suspected';
    if (!initialWasSuspected) continue;

    const latestCert = visibleCerts[visibleCerts.length - 1];
    const sourceOp = opsById.get(iv.opId);
    const baseFormula = sourceOp
      ? stripLeadingMaybe(sourceOp.formulaText)
      : `LINK(${fromInfo.ref}, ${quoteString(rel.name)}, ${toInfo.ref}${iv.role ? `, as: ${quoteString(iv.role)}` : ''})`;
    const summary = `${fromInfo.name} — ${rel.name}${iv.role ? ` (${iv.role})` : ''} → ${toInfo.name}`;

    if (latestCert.certainty === 'suspected' && !endedByHorizon) {
      const key = `link:${iv.id}`;
      if (!seenOpenKeys.has(key)) {
        seenOpenKeys.add(key);
        open.push({
          id: `theory_${key}`,
          category: 'link',
          status: 'open',
          chapter: iv.start,
          entryId: iv.fromId,
          entryName: fromInfo.name,
          kindId: fromInfo.kindId,
          targetEntryId: iv.toId,
          targetEntryName: toInfo.name,
          relationTypeId: iv.relationTypeId,
          statementId: iv.statementId,
          opId: iv.opId,
          summary,
          formulaText: sourceOp?.formulaText ?? `MAYBE ${baseFormula}`,
          confirmFormula: baseFormula,
          refuteUnlinkFormula: `UNLINK(${fromInfo.ref}, ${quoteString(rel.name)}, ${toInfo.ref})`,
          subjectRef: fromInfo.ref,
        });
      }
    } else if (latestCert.certainty === 'confirmed') {
      confirmed.push({
        id: `theory_conf_link:${iv.id}`,
        category: 'link',
        status: 'confirmed',
        chapter: iv.start,
        confirmedAtChapter: latestCert.chapter,
        entryId: iv.fromId,
        entryName: fromInfo.name,
        kindId: fromInfo.kindId,
        targetEntryId: iv.toId,
        targetEntryName: toInfo.name,
        relationTypeId: iv.relationTypeId,
        statementId: iv.statementId,
        opId: iv.opId,
        summary,
        formulaText: sourceOp?.formulaText ?? `MAYBE ${baseFormula}`,
        confirmFormula: baseFormula,
        subjectRef: fromInfo.ref,
      });
    }
  }

  // 2. Entry Timelines: Fields, Aliases, Renames, Descriptions, Notes, Quotes, Suspected New Entries
  for (const [entryId, tl] of index.entryTimelines.entries()) {
    const info = formatEntryRef(entryId, viewChapter);
    if (!info) continue;
    const kind = kindsById.get(info.kindId);
    if (!kind) continue;

    // 2a. Fields
    for (const [fieldId, changes] of Object.entries(tl.fields)) {
      const visible = changes.filter((c) => withinHorizon(c.chapter));
      if (visible.length === 0) continue;
      const latest = visible[visible.length - 1];
      const field = kind.fields.find((f) => f.id === fieldId);
      const fieldLabel = field?.label ?? fieldId;
      const sourceOp = opsById.get(latest.opId);

      if (latest.certainty === 'suspected') {
        const confirmFormula = sourceOp
          ? stripLeadingMaybe(sourceOp.formulaText)
          : `${info.ref}.${fieldId} = ${quoteString(latest.value)}`;
        open.push({
          id: `theory_field:${entryId}:${fieldId}:${latest.opId}`,
          category: 'field',
          status: 'open',
          chapter: latest.chapter,
          entryId,
          entryName: info.name,
          kindId: info.kindId,
          statementId: latest.statementId,
          opId: latest.opId,
          summary: `${info.name} · ${fieldLabel} = ${latest.value}`,
          formulaText: sourceOp?.formulaText ?? `MAYBE ${confirmFormula}`,
          confirmFormula,
          subjectRef: info.ref,
        });
      } else {
        // Check if an earlier suspected change with same value was confirmed
        const priorSuspected = visible.find(
          (c) =>
            c.certainty === 'suspected' &&
            normalizeName(c.value) === normalizeName(latest.value),
        );
        if (priorSuspected) {
          const priorOp = opsById.get(priorSuspected.opId);
          confirmed.push({
            id: `theory_conf_field:${entryId}:${fieldId}:${priorSuspected.opId}`,
            category: 'field',
            status: 'confirmed',
            chapter: priorSuspected.chapter,
            confirmedAtChapter: latest.chapter,
            entryId,
            entryName: info.name,
            kindId: info.kindId,
            statementId: priorSuspected.statementId,
            opId: priorSuspected.opId,
            summary: `${info.name} · ${fieldLabel} = ${priorSuspected.value}`,
            formulaText: priorOp?.formulaText ?? `MAYBE ${info.ref}.${fieldId} = ${quoteString(priorSuspected.value)}`,
            confirmFormula: `${info.ref}.${fieldId} = ${quoteString(priorSuspected.value)}`,
            subjectRef: info.ref,
          });
        }
      }
    }

    // 2b. Aliases
    const visibleAliases = tl.aliases.filter((a) => withinHorizon(a.chapter));
    const confirmedAliasKeys = new Map<string, UnitNumber>();
    for (const al of visibleAliases) {
      if (al.certainty === 'confirmed') {
        const k = normalizeName(al.name);
        if (!confirmedAliasKeys.has(k)) confirmedAliasKeys.set(k, al.chapter);
      }
    }
    for (const al of visibleAliases) {
      if (al.certainty !== 'suspected') continue;
      const k = normalizeName(al.name);
      const sourceOp = opsById.get(al.opId);
      const confirmFormula = sourceOp
        ? stripLeadingMaybe(sourceOp.formulaText)
        : `ALIAS(${info.ref}, ${quoteString(al.name)}${al.ctx ? `, ctx: ${quoteString(al.ctx)}` : ''})`;
      const confCh = confirmedAliasKeys.get(k);
      if (confCh !== undefined) {
        confirmed.push({
          id: `theory_conf_alias:${entryId}:${al.opId}`,
          category: 'alias',
          status: 'confirmed',
          chapter: al.chapter,
          confirmedAtChapter: confCh,
          entryId,
          entryName: info.name,
          kindId: info.kindId,
          statementId: al.statementId,
          opId: al.opId,
          summary: `${info.name} also known as "${al.name}"`,
          formulaText: sourceOp?.formulaText ?? `MAYBE ${confirmFormula}`,
          confirmFormula,
          subjectRef: info.ref,
        });
      } else {
        open.push({
          id: `theory_alias:${entryId}:${al.opId}`,
          category: 'alias',
          status: 'open',
          chapter: al.chapter,
          entryId,
          entryName: info.name,
          kindId: info.kindId,
          statementId: al.statementId,
          opId: al.opId,
          summary: `${info.name} also known as "${al.name}"`,
          formulaText: sourceOp?.formulaText ?? `MAYBE ${confirmFormula}`,
          confirmFormula,
          subjectRef: info.ref,
        });
      }
    }

    // 2c. Renames
    const visibleNames = tl.names.filter((n) => withinHorizon(n.chapter));
    if (visibleNames.length > 0) {
      const latestName = visibleNames[visibleNames.length - 1];
      if (latestName.certainty === 'suspected') {
        const sourceOp = opsById.get(latestName.opId);
        const confirmFormula = sourceOp
          ? stripLeadingMaybe(sourceOp.formulaText)
          : `RENAME(${info.ref}, ${quoteString(latestName.value)})`;
        open.push({
          id: `theory_rename:${entryId}:${latestName.opId}`,
          category: 'rename',
          status: 'open',
          chapter: latestName.chapter,
          entryId,
          entryName: info.name,
          kindId: info.kindId,
          statementId: latestName.statementId,
          opId: latestName.opId,
          summary: `Identity reveal: ${info.name} → "${latestName.value}"`,
          formulaText: sourceOp?.formulaText ?? `MAYBE ${confirmFormula}`,
          confirmFormula,
          subjectRef: info.ref,
        });
      }
    }

    // 2d. Descriptions, Notes, Quotes, Suspected NEW ops
    const confirmedOpTexts = new Map<string, UnitNumber>();
    for (const opId of tl.opIds) {
      const op = opsById.get(opId);
      if (!op || !withinHorizon(op.chapter)) continue;
      if (op.payload.certainty === 'suspected') continue;
      if (op.op === 'DESC' || op.op === 'NOTE' || op.op === 'QUOTE' || op.op === 'NEW') {
        const textVal = normalizeName(
          (op.payload.text ?? op.payload.value ?? op.payload.name ?? '').trim(),
        );
        const matchKey = op.op === 'NEW' ? `NEW:${entryId}` : `${op.op}:${textVal}`;
        if (!confirmedOpTexts.has(matchKey)) confirmedOpTexts.set(matchKey, op.chapter);
      }
    }

    for (const opId of tl.opIds) {
      const op = opsById.get(opId);
      if (!op || !withinHorizon(op.chapter)) continue;
      if (op.payload.certainty !== 'suspected') continue;
      if (op.op === 'DESC' || op.op === 'NOTE' || op.op === 'QUOTE' || op.op === 'NEW') {
        const key = `${op.op}:${op.statementId}`;
        if (seenOpenKeys.has(key)) continue;
        seenOpenKeys.add(key);

        const category: TheoryCategory =
          op.op === 'DESC'
            ? 'description'
            : op.op === 'NOTE'
              ? 'note'
              : op.op === 'QUOTE'
                ? 'quote'
                : 'entry';
        const textVal = (op.payload.text ?? op.payload.value ?? op.payload.name ?? '').trim();
        const confirmFormula = stripLeadingMaybe(op.formulaText);
        const summary =
          op.op === 'NEW'
            ? `Suspected ${kind.name}: ${info.name}`
            : op.op === 'QUOTE'
              ? `${info.name} quote: "${textVal.slice(0, 90)}"`
              : `${info.name}: ${textVal.slice(0, 100) || op.formulaText}`;

        const matchKey = op.op === 'NEW' ? `NEW:${entryId}` : `${op.op}:${normalizeName(textVal)}`;
        const confCh = confirmedOpTexts.get(matchKey);
        if (confCh !== undefined && confCh >= op.chapter) {
          confirmed.push({
            id: `theory_conf_op:${op.id}`,
            category,
            status: 'confirmed',
            chapter: op.chapter,
            confirmedAtChapter: confCh,
            entryId,
            entryName: info.name,
            kindId: info.kindId,
            statementId: op.statementId,
            opId: op.id,
            summary,
            formulaText: op.formulaText,
            confirmFormula,
            subjectRef: info.ref,
          });
        } else {
          open.push({
            id: `theory_op:${op.id}`,
            category,
            status: 'open',
            chapter: op.chapter,
            entryId,
            entryName: info.name,
            kindId: info.kindId,
            statementId: op.statementId,
            opId: op.id,
            summary,
            formulaText: op.formulaText,
            confirmFormula,
            subjectRef: info.ref,
          });
        }
      }
    }
  }

  open.sort((a, b) => b.chapter - a.chapter || a.entryName.localeCompare(b.entryName));
  confirmed.sort(
    (a, b) =>
      (b.confirmedAtChapter ?? b.chapter) - (a.confirmedAtChapter ?? a.chapter) ||
      a.entryName.localeCompare(b.entryName),
  );

  return { open, confirmed };
}
