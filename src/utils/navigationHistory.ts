import type { AppRoute, UnitNumber } from '../types/chronicle';

export interface NavLocation {
  key: string;
  storyId: string;
  route: AppRoute;
  openEntryId?: string | null;
  openChapterNum?: UnitNumber;
  scrollY?: number;
}

export interface NavHistoryState {
  entries: NavLocation[];
  index: number;
}

const MAX_NAV_HISTORY = 60;

let navKeyCounter = 0;

export function createNavKey(): string {
  navKeyCounter += 1;
  return `nav_${Date.now().toString(36)}_${navKeyCounter.toString(36)}`;
}

export function createNavHistory(initial: Omit<NavLocation, 'key'> & { key?: string }): NavHistoryState {
  const entry: NavLocation = {
    key: initial.key ?? createNavKey(),
    storyId: initial.storyId,
    route: initial.route,
    openEntryId: initial.route === 'entry' ? (initial.openEntryId ?? null) : null,
    openChapterNum: initial.route === 'chapter' ? (initial.openChapterNum ?? 1) : undefined,
    scrollY: initial.scrollY ?? 0,
  };
  return {
    entries: [entry],
    index: 0,
  };
}

export function isSameNavLocation(a: NavLocation, b: Omit<NavLocation, 'key'>): boolean {
  if (a.storyId !== b.storyId) return false;
  if (a.route !== b.route) return false;
  if (a.route === 'entry') {
    return (a.openEntryId ?? null) === (b.openEntryId ?? null);
  }
  if (a.route === 'chapter') {
    return (a.openChapterNum ?? 1) === (b.openChapterNum ?? 1);
  }
  return true;
}

export function getCurrentNavLocation(state: NavHistoryState): NavLocation {
  return state.entries[state.index] ?? state.entries[0];
}

export function getPreviousNavLocation(state: NavHistoryState): NavLocation | null {
  if (state.index <= 0) return null;
  return state.entries[state.index - 1] ?? null;
}

export function getNextNavLocation(state: NavHistoryState): NavLocation | null {
  if (state.index >= state.entries.length - 1) return null;
  return state.entries[state.index + 1] ?? null;
}

export function canGoBackNav(state: NavHistoryState): boolean {
  return state.index > 0;
}

export function canGoForwardNav(state: NavHistoryState): boolean {
  return state.index < state.entries.length - 1;
}

/**
 * Push a new page onto the navigation stack, saving the outgoing page's scroll position.
 * If the target location matches the current location, updates scroll/metadata in place without duplicating.
 */
export function pushNavLocation(
  state: NavHistoryState,
  target: Omit<NavLocation, 'key'> & { key?: string },
  currentScrollY = 0,
): { state: NavHistoryState; pushed: boolean; location: NavLocation } {
  const current = getCurrentNavLocation(state);
  const normalizedTarget: NavLocation = {
    key: target.key ?? createNavKey(),
    storyId: target.storyId,
    route: target.route,
    openEntryId: target.route === 'entry' ? (target.openEntryId ?? null) : null,
    openChapterNum: target.route === 'chapter' ? (target.openChapterNum ?? 1) : undefined,
    scrollY: target.scrollY ?? 0,
  };

  if (current && isSameNavLocation(current, normalizedTarget)) {
    const updatedCurrent: NavLocation = {
      ...current,
      scrollY: currentScrollY,
    };
    const nextEntries = state.entries.slice();
    nextEntries[state.index] = updatedCurrent;
    return {
      state: { entries: nextEntries, index: state.index },
      pushed: false,
      location: updatedCurrent,
    };
  }

  // Save current scroll position before leaving, and drop any forward branch
  const kept = state.entries.slice(0, state.index + 1);
  if (kept[state.index]) {
    kept[state.index] = { ...kept[state.index], scrollY: currentScrollY };
  }
  kept.push(normalizedTarget);

  const trimmed =
    kept.length > MAX_NAV_HISTORY ? kept.slice(kept.length - MAX_NAV_HISTORY) : kept;

  return {
    state: {
      entries: trimmed,
      index: trimmed.length - 1,
    },
    pushed: true,
    location: normalizedTarget,
  };
}

/**
 * Replace the current history entry in-place (e.g., after deleting the currently open entry).
 */
export function replaceCurrentNavLocation(
  state: NavHistoryState,
  target: Omit<NavLocation, 'key'> & { key?: string },
): { state: NavHistoryState; location: NavLocation } {
  const current = getCurrentNavLocation(state);
  const nextLoc: NavLocation = {
    key: target.key ?? current?.key ?? createNavKey(),
    storyId: target.storyId,
    route: target.route,
    openEntryId: target.route === 'entry' ? (target.openEntryId ?? null) : null,
    openChapterNum: target.route === 'chapter' ? (target.openChapterNum ?? 1) : undefined,
    scrollY: target.scrollY ?? 0,
  };
  const nextEntries = state.entries.slice();
  nextEntries[state.index] = nextLoc;
  return {
    state: { entries: nextEntries, index: state.index },
    location: nextLoc,
  };
}

export function goBackNav(
  state: NavHistoryState,
  currentScrollY = 0,
): { state: NavHistoryState; location: NavLocation | null } {
  if (!canGoBackNav(state)) {
    return { state, location: null };
  }
  const nextEntries = state.entries.slice();
  if (nextEntries[state.index]) {
    nextEntries[state.index] = { ...nextEntries[state.index], scrollY: currentScrollY };
  }
  const nextIndex = state.index - 1;
  return {
    state: { entries: nextEntries, index: nextIndex },
    location: nextEntries[nextIndex],
  };
}

export function goForwardNav(
  state: NavHistoryState,
  currentScrollY = 0,
): { state: NavHistoryState; location: NavLocation | null } {
  if (!canGoForwardNav(state)) {
    return { state, location: null };
  }
  const nextEntries = state.entries.slice();
  if (nextEntries[state.index]) {
    nextEntries[state.index] = { ...nextEntries[state.index], scrollY: currentScrollY };
  }
  const nextIndex = state.index + 1;
  return {
    state: { entries: nextEntries, index: nextIndex },
    location: nextEntries[nextIndex],
  };
}

/**
 * Syncs with browser `popstate` by jumping to the matching history key if present.
 */
export function jumpToNavKey(
  state: NavHistoryState,
  key: string,
  currentScrollY = 0,
): { state: NavHistoryState; location: NavLocation | null } {
  const targetIdx = state.entries.findIndex((e) => e.key === key);
  if (targetIdx < 0) {
    return { state, location: null };
  }
  const nextEntries = state.entries.slice();
  if (nextEntries[state.index]) {
    nextEntries[state.index] = { ...nextEntries[state.index], scrollY: currentScrollY };
  }
  return {
    state: { entries: nextEntries, index: targetIdx },
    location: nextEntries[targetIdx],
  };
}

const ROUTE_DISPLAY_NAMES: Record<AppRoute, string> = {
  overview: 'Overview',
  library: 'Library',
  entry: 'Entry',
  chapter: 'Chapter',
  capture: 'Capture',
  logs: 'Log',
  inbox: 'Inbox',
  console: 'Console',
  map: 'Mindmap',
  atlas: 'Maps',
  gallery: 'Gallery',
  folio: 'Folio',
  chart: 'Timeline',
  dump: 'Console',
  settings: 'Studio',
};

export function formatNavLocationLabel(
  loc: NavLocation | null,
  lookup?: {
    getEntryName?: (entryId: string) => string | undefined;
    unitShort?: string;
  },
): string {
  if (!loc) return 'Library';
  if (loc.route === 'entry' && loc.openEntryId) {
    const name = lookup?.getEntryName?.(loc.openEntryId);
    if (name) return name;
  }
  if (loc.route === 'chapter' && loc.openChapterNum !== undefined) {
    return `${lookup?.unitShort ?? 'Ch'} ${loc.openChapterNum}`;
  }
  return ROUTE_DISPLAY_NAMES[loc.route] ?? 'Back';
}
