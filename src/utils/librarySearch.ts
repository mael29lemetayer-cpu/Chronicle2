/**
 * Configurable, title-first Library search & ranking engine.
 * Ensures title matches (e.g. "Loen" -> "Loen Kingdom") always surface first by default,
 * while allowing users to persist their preferred search scope, match style, and ordering.
 */
import type { EntrySnapshot, UnitNumber } from '../types/chronicle';
import { normalizeName } from '../engine/normalize';

export type LibrarySearchScope =
  | 'smart'
  | 'title_only'
  | 'title_aliases'
  | 'title_description'
  | 'deep';

export type LibrarySearchMatchStyle = 'contains' | 'starts_with';
export type LibrarySearchOrderMode = 'relevance' | 'active_sort';
export type LibrarySortMode = 'on_stage' | 'recent' | 'az' | 'first_seen';

export interface LibrarySearchPrefs {
  scope: LibrarySearchScope;
  matchStyle: LibrarySearchMatchStyle;
  orderMode: LibrarySearchOrderMode;
}

export const LIBRARY_SEARCH_PREFS_STORAGE_KEY = 'chronicle.library.searchPrefs.v1';

export const DEFAULT_LIBRARY_SEARCH_PREFS: LibrarySearchPrefs = {
  scope: 'smart',
  matchStyle: 'contains',
  orderMode: 'relevance',
};

export type LibraryMatchSource =
  | 'title_exact'
  | 'title_prefix'
  | 'title_word'
  | 'title_contains'
  | 'alias_prefix'
  | 'alias_contains'
  | 'description'
  | 'field'
  | 'note';

export interface LibrarySearchScore {
  matched: boolean;
  /** Lower tier ranks higher (0 = exact title, 1 = title starts with query, ..., 7 = note) */
  tier: number;
  matchSource: LibraryMatchSource | null;
}

function matchesWordPrefix(haystack: string, query: string): boolean {
  if (!haystack || !query) return false;
  const words = haystack.split(/[^a-z0-9]+/);
  return words.some((w) => w.startsWith(query));
}

function matchesByStyle(haystack: string, query: string, style: LibrarySearchMatchStyle): boolean {
  if (!haystack || !query) return false;
  if (style === 'starts_with') {
    return haystack.startsWith(query) || matchesWordPrefix(haystack, query);
  }
  return haystack.includes(query);
}

/**
 * Evaluates whether a snapshot matches a normalized search query under the chosen preferences,
 * assigning a deterministic relevance tier where title matches always lead.
 */
export function scoreLibraryEntryMatch(
  snap: EntrySnapshot,
  rawQuery: string,
  prefs: LibrarySearchPrefs = DEFAULT_LIBRARY_SEARCH_PREFS,
  noteTextsForEntry?: string[],
): LibrarySearchScore {
  const q = normalizeName(rawQuery);
  if (!q) return { matched: true, tier: 0, matchSource: null };

  const title = normalizeName(snap.entry.name);

  // 1. Title checks (always active across all modes; highest priority!)
  if (title === q) {
    return { matched: true, tier: 0, matchSource: 'title_exact' };
  }
  if (title.startsWith(q)) {
    return { matched: true, tier: 1, matchSource: 'title_prefix' };
  }
  if (matchesWordPrefix(title, q)) {
    return { matched: true, tier: 2, matchSource: 'title_word' };
  }
  if (prefs.matchStyle === 'contains' && title.includes(q)) {
    return { matched: true, tier: 3, matchSource: 'title_contains' };
  }

  if (prefs.scope === 'title_only') {
    return { matched: false, tier: 99, matchSource: null };
  }

  // 2. Alias checks
  let aliasPrefix = false;
  let aliasContains = false;
  for (const a of snap.aliases) {
    const na = normalizeName(a.name);
    if (!na) continue;
    if (na === q || na.startsWith(q) || matchesWordPrefix(na, q)) {
      aliasPrefix = true;
      break;
    }
    if (prefs.matchStyle === 'contains' && na.includes(q)) {
      aliasContains = true;
    }
  }
  if (aliasPrefix) {
    return { matched: true, tier: 4, matchSource: 'alias_prefix' };
  }
  if (aliasContains) {
    return { matched: true, tier: 5, matchSource: 'alias_contains' };
  }

  if (prefs.scope === 'title_aliases') {
    return { matched: false, tier: 99, matchSource: null };
  }

  // 3. Description checks (smart, title_description, deep)
  const desc = normalizeName(snap.description);
  if (matchesByStyle(desc, q, prefs.matchStyle)) {
    return { matched: true, tier: 6, matchSource: 'description' };
  }

  if (prefs.scope === 'title_description') {
    return { matched: false, tier: 99, matchSource: null };
  }

  // 4. Structured field values (smart, deep)
  for (const fieldVal of Object.values(snap.fields)) {
    const nv = normalizeName(fieldVal?.value ?? '');
    if (matchesByStyle(nv, q, prefs.matchStyle)) {
      return { matched: true, tier: 7, matchSource: 'field' };
    }
  }

  // 5. Linked notes (deep only)
  if (prefs.scope === 'deep' && noteTextsForEntry && noteTextsForEntry.length > 0) {
    for (const txt of noteTextsForEntry) {
      if (matchesByStyle(normalizeName(txt), q, prefs.matchStyle)) {
        return { matched: true, tier: 8, matchSource: 'note' };
      }
    }
  }

  return { matched: false, tier: 99, matchSource: null };
}

export function compareByLibrarySortMode(
  a: EntrySnapshot,
  b: EntrySnapshot,
  sortMode: LibrarySortMode,
  viewChapter: UnitNumber,
): number {
  if (a.entry.pinned !== b.entry.pinned) return a.entry.pinned ? -1 : 1;
  if (sortMode === 'on_stage') {
    const aOn = viewChapter - a.lastSeen <= 5 ? 0 : 1;
    const bOn = viewChapter - b.lastSeen <= 5 ? 0 : 1;
    if (aOn !== bOn) return aOn - bOn;
    if (b.lastSeen !== a.lastSeen) return b.lastSeen - a.lastSeen;
    return a.entry.name.localeCompare(b.entry.name);
  }
  if (sortMode === 'recent') {
    if (b.lastSeen !== a.lastSeen) return b.lastSeen - a.lastSeen;
    return a.entry.name.localeCompare(b.entry.name);
  }
  if (sortMode === 'first_seen') {
    if (a.firstSeen !== b.firstSeen) return a.firstSeen - b.firstSeen;
    return a.entry.name.localeCompare(b.entry.name);
  }
  return a.entry.name.localeCompare(b.entry.name);
}

/**
 * Filters & ranks snapshots for the Library view.
 * When a search query is active and `orderMode === 'relevance'`, title matches ALWAYS rise above
 * alias/description/field matches regardless of pinned or recency status.
 */
export function filterAndRankLibrarySnapshots(params: {
  snapshots: EntrySnapshot[];
  selectedKindId: string | null;
  hideInactive: boolean;
  hideMinor: boolean;
  pinnedOnly: boolean;
  filterText: string;
  searchPrefs: LibrarySearchPrefs;
  sortMode: LibrarySortMode;
  viewChapter: UnitNumber;
  noteTextsByEntryId?: Map<string, string[]>;
}): EntrySnapshot[] {
  const {
    snapshots,
    selectedKindId,
    hideInactive,
    hideMinor,
    pinnedOnly,
    filterText,
    searchPrefs,
    sortMode,
    viewChapter,
    noteTextsByEntryId,
  } = params;

  const q = normalizeName(filterText);
  const scored: Array<{ snap: EntrySnapshot; score: LibrarySearchScore }> = [];

  for (const s of snapshots) {
    if (selectedKindId && s.kind.id !== selectedKindId) continue;
    if (hideInactive && s.statusInactive) continue;
    if (hideMinor && s.entry.minor) continue;
    if (pinnedOnly && !s.entry.pinned) continue;

    if (q) {
      const score = scoreLibraryEntryMatch(
        s,
        q,
        searchPrefs,
        noteTextsByEntryId?.get(s.entry.id),
      );
      if (!score.matched) continue;
      scored.push({ snap: s, score });
    } else {
      scored.push({ snap: s, score: { matched: true, tier: 0, matchSource: null } });
    }
  }

  scored.sort((a, b) => {
    if (q && searchPrefs.orderMode === 'relevance') {
      if (a.score.tier !== b.score.tier) {
        return a.score.tier - b.score.tier;
      }
      // Within title prefix/contains tiers, shorter closer titles come first
      if (a.score.tier <= 3 && a.snap.entry.name.length !== b.snap.entry.name.length) {
        return a.snap.entry.name.length - b.snap.entry.name.length;
      }
    }
    return compareByLibrarySortMode(a.snap, b.snap, sortMode, viewChapter);
  });

  return scored.map((item) => item.snap);
}
