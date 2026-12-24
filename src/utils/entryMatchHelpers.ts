import type { EntrySnapshot } from '../types/chronicle';
import { normalizeName } from '../engine/normalize';

export interface SimilarEntryMatch {
  snapshot: EntrySnapshot;
  matchType: 'exact' | 'alias' | 'partial';
  matchedAlias?: string;
}

export interface FindSimilarOptions {
  preferredKindId?: string;
  excludeEntryId?: string;
  limit?: number;
}

/**
 * Finds existing entries whose canonical name or aliases match the user's
 * typed query, ranked by match strength (exact -> alias -> prefix -> substring)
 * to help prevent accidental duplicate entries while typing.
 */
export function findSimilarEntries(
  query: string,
  snapshots: EntrySnapshot[],
  options: FindSimilarOptions = {},
): SimilarEntryMatch[] {
  const q = normalizeName(query);
  if (!q) return [];
  const { preferredKindId, excludeEntryId, limit = 5 } = options;

  const scored: Array<{
    match: SimilarEntryMatch;
    rank: number;
    kindBoost: number;
  }> = [];

  for (const snapshot of snapshots) {
    if (excludeEntryId && snapshot.entry.id === excludeEntryId) continue;

    const normName = normalizeName(snapshot.entry.name);
    let rank = -1;
    let matchType: SimilarEntryMatch['matchType'] = 'partial';
    let matchedAlias: string | undefined;

    if (normName === q) {
      rank = 0;
      matchType = 'exact';
    } else {
      const exactAlias = snapshot.aliases.find((a) => normalizeName(a.name) === q);
      if (exactAlias) {
        rank = 1;
        matchType = 'alias';
        matchedAlias = exactAlias.name;
      } else if (normName.startsWith(q)) {
        rank = 2;
        matchType = 'partial';
      } else {
        const prefixAlias = snapshot.aliases.find((a) => normalizeName(a.name).startsWith(q));
        if (prefixAlias) {
          rank = 3;
          matchType = 'partial';
          matchedAlias = prefixAlias.name;
        } else if (normName.includes(q)) {
          rank = 4;
          matchType = 'partial';
        } else {
          const subAlias = snapshot.aliases.find((a) => normalizeName(a.name).includes(q));
          if (subAlias) {
            rank = 5;
            matchType = 'partial';
            matchedAlias = subAlias.name;
          }
        }
      }
    }

    if (rank >= 0) {
      scored.push({
        match: { snapshot, matchType, matchedAlias },
        rank,
        kindBoost: preferredKindId && snapshot.entry.kindId === preferredKindId ? 0 : 1,
      });
    }
  }

  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.kindBoost - b.kindBoost ||
      a.match.snapshot.entry.name.localeCompare(b.match.snapshot.entry.name),
  );

  return scored.slice(0, limit).map((s) => s.match);
}

/**
 * Extracts the trailing name segment from a comma-separated quick bulk input
 * (e.g., "Old Neil, Klei" -> "Klei") so live duplicate hints track what is
 * currently being typed.
 */
export function extractActiveBulkSegment(rawText: string): string {
  const parts = rawText.split(',');
  return (parts[parts.length - 1] ?? '').trim();
}

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
  color?: string;
  sigil?: string;
  keywords?: string[];
}

/**
 * Filters searchable dropdown options across label, sublabel, group, and
 * extra keywords/aliases, prioritizing prefix matches.
 */
export function filterSearchableOptions(
  options: SearchableSelectOption[],
  query: string,
): SearchableSelectOption[] {
  const q = normalizeName(query);
  if (!q) return options;

  const scored: Array<{ opt: SearchableSelectOption; rank: number; idx: number }> = [];
  for (let idx = 0; idx < options.length; idx++) {
    const opt = options[idx];
    const normLabel = normalizeName(opt.label);
    const normSub = opt.sublabel ? normalizeName(opt.sublabel) : '';
    const normKeys = (opt.keywords ?? []).map(normalizeName);

    let rank = -1;
    if (normLabel === q || normKeys.some((k) => k === q)) {
      rank = 0;
    } else if (normLabel.startsWith(q) || normKeys.some((k) => k.startsWith(q))) {
      rank = 1;
    } else if (normLabel.includes(q) || normKeys.some((k) => k.includes(q))) {
      rank = 2;
    } else if (normSub.includes(q)) {
      rank = 3;
    }

    if (rank >= 0) {
      scored.push({ opt, rank, idx });
    }
  }

  scored.sort((a, b) => a.rank - b.rank || a.idx - b.idx);
  return scored.map((s) => s.opt);
}
