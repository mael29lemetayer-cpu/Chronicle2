/**
 * Normalization, fuzzy matching, reference formatting, and mention extraction utilities.
 * Zero default literals.
 */
import type { Kind } from '../types/chronicle';

export function normalizeSmartQuotes(input: string): string {
  return input
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'");
}

export function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeName(input: string): string {
  const cleaned = stripAccents(input)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.replace(/^the\s+/i, '');
}

export function normalizePhrase(input: string): string {
  return stripAccents(input)
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripPhrasePreposition(phrase: string): string {
  return phrase.replace(/\s+(of|to|with|by)$/i, '').trim();
}

export function normalizeForEvidence(input: string): string {
  return stripAccents(normalizeSmartQuotes(input))
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function isFuzzyNameMatch(queryNorm: string, candidateNorm: string): boolean {
  if (!queryNorm || !candidateNorm) return false;
  if (queryNorm === candidateNorm) return true;
  const maxLen = Math.max(queryNorm.length, candidateNorm.length);
  const dist = levenshtein(queryNorm, candidateNorm);
  if (dist <= 2 || dist / maxLen <= 0.2) return true;

  // Whole word containment
  const qWords = queryNorm.split(' ').filter((w) => w.length >= 2);
  const cWords = candidateNorm.split(' ').filter((w) => w.length >= 2);
  if (qWords.length === 1 && cWords.includes(qWords[0])) return true;
  if (cWords.length === 1 && qWords.includes(cWords[0])) return true;
  return false;
}

export function isLetter(ch: string): boolean {
  return /\p{L}/u.test(ch);
}

export function isBareNameChar(ch: string): boolean {
  return /[\p{L}\p{N}_'-]/u.test(ch);
}

export function formatReference(sigil: string, name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return sigil;
  const isBare =
    isLetter(trimmed[0]) &&
    Array.from(trimmed).every((ch) => isBareNameChar(ch));
  return isBare ? `${sigil}${trimmed}` : `${sigil}[${trimmed}]`;
}

export function quoteString(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function formatUnitLabel(unitShort: string, chapter: number): string {
  const numStr = Number.isInteger(chapter) ? String(chapter) : String(Number(chapter.toFixed(2)));
  return `${unitShort} ${numStr}`;
}

/**
 * Spoiler-safe temporal horizon guard:
 * Any end chapter strictly after `viewChapter` has not happened yet and MUST be treated as ongoing (null).
 */
export function censorEndChapter(
  end: number | null | undefined,
  viewChapter: number,
): number | null {
  if (end === null || end === undefined) return null;
  return end <= viewChapter ? end : null;
}

/**
 * Formats a link/membership chapter span without leaking future end chapters.
 * - Ongoing (or ending strictly after `viewChapter`): "since Ch 1"
 * - Ended at or before `viewChapter`: "Ch 1–1349"
 */
export function formatChapterSpan(
  unitShort: string,
  start: number,
  end: number | null | undefined,
  viewChapter: number,
): string {
  const startLabel = formatUnitLabel(unitShort, start);
  const visibleEnd = censorEndChapter(end, viewChapter);
  if (visibleEnd === null) {
    return `since ${startLabel}`;
  }
  const endNum = Number.isInteger(visibleEnd)
    ? String(visibleEnd)
    : String(Number(visibleEnd.toFixed(2)));
  return `${startLabel}–${endNum}`;
}

/**
 * Formats a point or multi-chapter event span without leaking future `until` endpoints.
 * - Point event (`until` absent or <= `start`): "Ch 10"
 * - Ongoing multi-chapter event (`until > viewChapter`): "since Ch 10"
 * - Completed multi-chapter event (`until <= viewChapter`): "Ch 10–210"
 */
export function formatEventSpan(
  unitShort: string,
  start: number,
  until: number | null | undefined,
  viewChapter: number,
): string {
  const startLabel = formatUnitLabel(unitShort, start);
  if (until === null || until === undefined || until <= start) {
    return startLabel;
  }
  const visibleUntil = censorEndChapter(until, viewChapter);
  if (visibleUntil === null) {
    return `since ${startLabel}`;
  }
  const endNum = Number.isInteger(visibleUntil)
    ? String(visibleUntil)
    : String(Number(visibleUntil.toFixed(2)));
  return `${startLabel}–${endNum}`;
}

export function extractNoteMentions(
  text: string,
  kinds: Kind[],
): Array<{ sigil: string; kindId: string; rawName: string; start: number; end: number }> {
  const sigilMap = new Map<string, Kind>();
  for (const k of kinds) {
    if (k.sigil) sigilMap.set(k.sigil, k);
  }

  const results: Array<{ sigil: string; kindId: string; rawName: string; start: number; end: number }> = [];
  const chars = Array.from(text);
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    const kind = sigilMap.get(ch);
    const prev = i === 0 ? '' : chars[i - 1];
    const atTokenStart =
      i === 0 || /[\s([\{"',;:]/.test(prev);

    if (kind && atTokenStart && i + 1 < chars.length) {
      const next = chars[i + 1];
      if (next === '[') {
        let j = i + 2;
        while (j < chars.length && chars[j] !== ']') j++;
        if (j < chars.length && chars[j] === ']') {
          const rawName = chars.slice(i + 2, j).join('').trim();
          if (rawName) {
            results.push({ sigil: ch, kindId: kind.id, rawName, start: i, end: j + 1 });
          }
          i = j + 1;
          continue;
        }
      } else if (isLetter(next)) {
        let j = i + 1;
        while (j < chars.length && isBareNameChar(chars[j])) j++;
        const rawName = chars.slice(i + 1, j).join('');
        results.push({ sigil: ch, kindId: kind.id, rawName, start: i, end: j });
        i = j;
        continue;
      }
    }
    i++;
  }

  return results;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
