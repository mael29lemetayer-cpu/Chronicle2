import type { Entry, Kind, RelationType } from '../types/chronicle';
import { formatReference, normalizeName, quoteString } from '../engine/normalize';
import {
  formatFormulaValueToken,
  type BatchEntryDraft,
  type BatchLinkDraft,
} from '../engine/workspaceHelpers';

export interface EnhancedBatchSceneContext {
  /** Whether a Shared Scene event is enabled or partially populated */
  eventEnabled?: boolean;
  /** Selected timeline Kind ID (must have `isTimeline === true`) */
  eventKindId?: string | null;
  /** Mandatory title when creating a shared scene event */
  eventTitle?: string;
  /** Optional in-story time label */
  eventTimeLabel?: string;
  /**
   * Location reference: either `"tmp:<tempId>"` (a Place created inside this batch!)
   * or `"ent:<entryId>"` (an existing Place entry in the story).
   */
  eventPlaceRef?: string | null;
  /** Optional shared relation applied to all compatible batch entries */
  sharedLinkRelationId?: string | null;
  /** `"tmp:<tempId>"` or `"ent:<entryId>"` */
  sharedLinkTargetRef?: string | null;
  sharedLinkRole?: string;
  sharedLinkNote?: string;
  sharedLinkMode?: 'link' | 'unlink';
  /** Optional shared note applied to every named entry in the batch */
  sharedNote?: string;
}

export interface BatchBuildResult {
  items: Array<{ formula: string; summary: string; suspected: boolean }>;
  /** True when the user started configuring a shared event (enabled / picked location / time) without filling the mandatory title */
  missingEventTitle: boolean;
}

/**
 * Pure formula builder for Capture → Batch discovery & batch profile updates.
 * Supports:
 * - Full Tap-parity profile fields per row (fields, aliases, description, quotes, notes, rename + keep alias, active unlinks)
 * - Multiple Timeline Event Kinds (emits `EVENT("Title", ..., kind: "<KindName>")`)
 * - Mandatory event title validation when shared scene event is active
 * - Batch-created locations (`tmp:<tempId>`) AND existing locations (`ent:<entryId>`) in `at:`
 * - Shared context links/unlinks, shared notes & explicit inter-entry connections (link or unlink)
 */
export function buildEnhancedBatchFormulas(params: {
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  scene?: EnhancedBatchSceneContext;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
}): BatchBuildResult {
  const { drafts, links, scene, kinds, relationTypes, entries } = params;
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const draftsByTempId = new Map(drafts.map((d) => [d.tempId, d]));

  const resolveRefToken = (
    refKey: string | null | undefined,
  ): { token: string; displayName: string; kindId: string; tempId?: string; entryId?: string } | null => {
    if (!refKey) return null;
    if (refKey.startsWith('tmp:')) {
      const tempId = refKey.slice(4);
      const d = draftsByTempId.get(tempId);
      if (!d || !d.name.trim()) return null;
      const k = kindsById.get(d.kindId);
      if (!k) return null;
      return {
        token: formatReference(k.sigil, d.name.trim()),
        displayName: d.name.trim(),
        kindId: k.id,
        tempId,
        entryId: d.existingEntryId,
      };
    }
    if (refKey.startsWith('ent:')) {
      const entryId = refKey.slice(4);
      const e = entriesById.get(entryId);
      if (!e) return null;
      const k = kindsById.get(e.kindId);
      if (!k) return null;
      return {
        token: formatReference(k.sigil, e.name),
        displayName: e.name,
        kindId: k.id,
        entryId,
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

  // 1. Create / describe each draft entry + its kind-adapted fields, aliases, quotes, notes & row unlinks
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

    for (const rawQuote of d.quotes ?? []) {
      const q = rawQuote.trim();
      if (!q) continue;
      pushLine(`QUOTE(${ref}, ${quoteString(q)})`, `Quote from ${name}`, false);
    }

    for (const rawNote of d.notes ?? []) {
      const n = rawNote.trim();
      if (!n) continue;
      pushLine(`NOTE(${ref}, ${quoteString(n)})`, `Note on ${name}`, false);
    }

    for (const ul of d.unlinks ?? []) {
      const rel = relsById.get(ul.relationTypeId);
      const target = resolveRefToken(`ent:${ul.targetEntryId}`);
      if (!rel || !target) continue;
      pushLine(
        `UNLINK(${ref}, ${quoteString(rel.name)}, ${target.token})`,
        `End ${name} ${rel.phrases[0] || rel.name} ${target.displayName}`,
        false,
      );
    }
  }

  // 2. Shared Scene Event (canonical EVENT(...) so custom timeline kind + batch-created at: location both work cleanly)
  const trimmedEventTitle = (scene?.eventTitle ?? '').trim();
  const wantsSharedEvent = Boolean(
    scene?.eventEnabled ||
      trimmedEventTitle ||
      scene?.eventPlaceRef ||
      (scene?.eventTimeLabel ?? '').trim(),
  );
  const missingEventTitle = wantsSharedEvent && !trimmedEventTitle;

  if (trimmedEventTitle) {
    const timelineKinds = kinds.filter((k) => k.isTimeline);
    const chosenTimelineKind =
      (scene?.eventKindId ? timelineKinds.find((k) => k.id === scene.eventKindId) : undefined) ??
      timelineKinds[0];

    const resolvedPlace = resolveRefToken(scene?.eventPlaceRef);
    const eventArgs: string[] = [quoteString(trimmedEventTitle)];

    for (const d of drafts) {
      if (!d.name.trim()) continue;
      const k = kindsById.get(d.kindId);
      if (!k || k.isTimeline) continue;
      if (resolvedPlace?.tempId && d.tempId === resolvedPlace.tempId) continue;
      if (resolvedPlace?.entryId && d.existingEntryId === resolvedPlace.entryId) continue;
      eventArgs.push(formatReference(k.sigil, d.name.trim()));
    }

    if (chosenTimelineKind) {
      eventArgs.push(`kind: ${quoteString(chosenTimelineKind.name)}`);
    }
    if (resolvedPlace) {
      eventArgs.push(`at: ${resolvedPlace.token}`);
    }
    if (scene?.eventTimeLabel?.trim()) {
      eventArgs.push(`time: ${quoteString(scene.eventTimeLabel.trim())}`);
    }

    const kindLabel = chosenTimelineKind?.name ?? 'Event';
    pushLine(
      `EVENT(${eventArgs.join(', ')})`,
      `${kindLabel} "${trimmedEventTitle}"${resolvedPlace ? ` at ${resolvedPlace.displayName}` : ''}`,
    );
  }

  // 3. Shared Context Relation applied to compatible drafts (link or unlink)
  if (scene?.sharedLinkRelationId && scene.sharedLinkTargetRef) {
    const rel = relsById.get(scene.sharedLinkRelationId);
    const target = resolveRefToken(scene.sharedLinkTargetRef);
    if (rel && target) {
      const phrase = rel.phrases[0] || rel.name;
      const isUnlink = scene.sharedLinkMode === 'unlink';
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
        if (isUnlink) {
          pushLine(
            `UNLINK(${srcToken}, ${quoteString(rel.name)}, ${target.token})`,
            `End ${d.name.trim()} ${phrase} ${target.displayName}`,
            false,
          );
        } else {
          const parts = [`${srcToken} ${phrase} ${target.token}`];
          if (scene.sharedLinkRole?.trim()) {
            parts.push(`as ${quoteString(scene.sharedLinkRole.trim())}`);
          }
          if (scene.sharedLinkNote?.trim()) {
            parts.push(`note: ${quoteString(scene.sharedLinkNote.trim())}`);
          }
          pushLine(
            parts.join(' '),
            `${d.name.trim()} ${phrase} ${target.displayName}${scene.sharedLinkRole?.trim() ? ` (${scene.sharedLinkRole.trim()})` : ''}`,
            Boolean(d.suspected),
          );
        }
      }
    }
  }

  // 3b. Shared Note applied to every named entry in batch
  const trimmedSharedNote = (scene?.sharedNote ?? '').trim();
  if (trimmedSharedNote) {
    for (const d of drafts) {
      const name = d.name.trim();
      if (!name) continue;
      const k = kindsById.get(d.kindId);
      if (!k) continue;
      const ref = formatReference(k.sigil, name);
      pushLine(`NOTE(${ref}, ${quoteString(trimmedSharedNote)})`, `Note on ${name}`, false);
    }
  }

  // 4. Explicit Inter-Entry Connections (link or unlink)
  for (const lk of links) {
    const rel = relsById.get(lk.relationTypeId);
    const from = resolveRefToken(lk.fromRef);
    const to = resolveRefToken(lk.toRef);
    if (!rel || !from || !to || from.token === to.token) continue;
    const phrase = rel.phrases[0] || rel.name;
    if (lk.mode === 'unlink') {
      pushLine(
        `UNLINK(${from.token}, ${quoteString(rel.name)}, ${to.token})`,
        `End ${from.displayName} ${phrase} ${to.displayName}`,
        false,
      );
      continue;
    }
    const parts = [`${from.token} ${phrase} ${to.token}`];
    if (lk.role.trim()) parts.push(`as ${quoteString(lk.role.trim())}`);
    if (lk.note?.trim()) parts.push(`note: ${quoteString(lk.note.trim())}`);
    pushLine(
      parts.join(' '),
      `${from.displayName} ${phrase} ${to.displayName}${lk.role.trim() ? ` (${lk.role.trim()})` : ''}`,
      Boolean(lk.suspected),
    );
  }

  // 5. Renames on existing entries emitted LAST so all preceding fields/links resolve by current name cleanly
  for (const d of drafts) {
    if (!d.isExisting) continue;
    const oldName = d.name.trim();
    const nextName = (d.renameTo ?? '').trim();
    if (!oldName || !nextName || normalizeName(oldName) === normalizeName(nextName)) continue;
    const kind = kindsById.get(d.kindId);
    if (!kind) continue;
    const ref = formatReference(kind.sigil, oldName);
    const sus = Boolean(d.suspected);
    pushLine(`RENAME(${ref}, ${quoteString(nextName)})`, `Rename ${oldName} → ${nextName}`, sus);
    if (d.renameKeepAlias !== false) {
      const nextRef = formatReference(kind.sigil, nextName);
      pushLine(`ALIAS(${nextRef}, ${quoteString(oldName)})`, `Keep "${oldName}" as alias`, false);
    }
  }

  return { items: out, missingEventTitle };
}
