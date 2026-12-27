/**
 * Pure helpers for one-click Duplication across all Capture workflows:
 * - New Entry form draft reset (preserving fields/connections, clearing name)
 * - Staged Queue formula subject swapping
 * - Batch Capture row + outgoing connections cloning
 */
import type { BatchEntryDraft, BatchLinkDraft } from '../engine/workspaceHelpers';
import { formatReference } from '../engine/normalize';

const MAYBE_PREFIX_RE = /^(maybe\s+)/i;
const LEADING_REF_RE = /^([@#$%^&~!*€£¥§])(\[[^\]]+\]|[A-Za-z0-9_'\u00C0-\u024F-]+)/;
const FUNC_FIRST_ARG_RE = /^([A-Z_]+\(\s*)([@#$%^&~!*€£¥§])(\[[^\]]+\]|[A-Za-z0-9_'\u00C0-\u024F-]+)/;

/**
 * Extracts the leading subject sigil and clean name from a staged Chronicle formula.
 */
export function extractFormulaSubject(
  formula: string,
): { sigil: string; name: string; rawToken: string } | null {
  const trimmed = formula.trim().replace(MAYBE_PREFIX_RE, '');
  const direct = trimmed.match(LEADING_REF_RE);
  if (direct) {
    const sigil = direct[1];
    const body = direct[2];
    const name = body.startsWith('[') && body.endsWith(']') ? body.slice(1, -1) : body;
    return { sigil, name, rawToken: `${sigil}${body}` };
  }
  const fnMatch = trimmed.match(FUNC_FIRST_ARG_RE);
  if (fnMatch) {
    const sigil = fnMatch[2];
    const body = fnMatch[3];
    const name = body.startsWith('[') && body.endsWith(']') ? body.slice(1, -1) : body;
    return { sigil, name, rawToken: `${sigil}${body}` };
  }
  return null;
}

/**
 * Replaces the subject reference in a staged formula with a new entry name
 * (preserving sigil and any leading `maybe ` modifier unless a custom newSigil is passed).
 * Handles multi-line formulas cleanly by updating each matching line.
 */
export function swapFormulaSubject(
  formula: string,
  newName: string,
  newSigil?: string,
): string {
  const cleanName = newName.trim();
  if (!cleanName) return formula;

  return formula
    .split('\n')
    .map((line) => {
      const trimmed = line.trimStart();
      const leadingWs = line.slice(0, line.length - trimmed.length);
      const maybeMatch = trimmed.match(MAYBE_PREFIX_RE);
      const maybePrefix = maybeMatch ? maybeMatch[1] : '';
      const rest = maybePrefix ? trimmed.slice(maybePrefix.length) : trimmed;

      const direct = rest.match(LEADING_REF_RE);
      if (direct) {
        const sigil = newSigil || direct[1];
        const nextToken = formatReference(sigil, cleanName);
        return `${leadingWs}${maybePrefix}${nextToken}${rest.slice(direct[0].length)}`;
      }

      const fnMatch = rest.match(FUNC_FIRST_ARG_RE);
      if (fnMatch) {
        const sigil = newSigil || fnMatch[2];
        const nextToken = formatReference(sigil, cleanName);
        return `${leadingWs}${maybePrefix}${fnMatch[1]}${nextToken}${rest.slice(fnMatch[0].length)}`;
      }

      return line;
    })
    .join('\n');
}

/**
 * Clones a BatchEntryDraft directly underneath the source row with its Name cleared,
 * along with deep-cloned copies of all outgoing BatchLinkDrafts.
 */
export function cloneBatchEntryRow(params: {
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  sourceTempId: string;
  newTempId: string;
  makeLinkId: () => string;
}): {
  drafts: BatchEntryDraft[];
  links: BatchLinkDraft[];
  clonedDraft: BatchEntryDraft | null;
} {
  const { drafts, links, sourceTempId, newTempId, makeLinkId } = params;
  const idx = drafts.findIndex((d) => d.tempId === sourceTempId);
  if (idx < 0) return { drafts, links, clonedDraft: null };

  const source = drafts[idx];
  const clonedDraft: BatchEntryDraft = {
    ...source,
    tempId: newTempId,
    isExisting: false,
    existingEntryId: undefined,
    name: '',
    renameTo: '',
    renameKeepAlias: true,
    aliases: [...source.aliases],
    fields: { ...source.fields },
    entryFieldRefs: { ...(source.entryFieldRefs ?? {}) },
    quotes: [...(source.quotes ?? [])],
    notes: [...(source.notes ?? [])],
    unlinks: [],
  };

  const nextDrafts = [...drafts];
  nextDrafts.splice(idx + 1, 0, clonedDraft);

  const sourceRefs = new Set<string>([`tmp:${sourceTempId}`]);
  if (source.isExisting && source.existingEntryId) {
    sourceRefs.add(`ent:${source.existingEntryId}`);
  }

  const clonedLinks: BatchLinkDraft[] = links
    .filter((l) => sourceRefs.has(l.fromRef))
    .map((l) => ({
      ...l,
      id: makeLinkId(),
      fromRef: `tmp:${newTempId}`,
    }));

  return {
    drafts: nextDrafts,
    links: [...links, ...clonedLinks],
    clonedDraft,
  };
}
