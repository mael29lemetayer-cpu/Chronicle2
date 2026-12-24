/**
 * Pure browser-style Back (Undo) / Forward (Redo) state history stack.
 * Generic over state snapshot T so it can be unit-tested independently of React.
 */
export interface HistorySnapshot<T> {
  state: T;
  label: string;
}

export interface HistoryStack<T> {
  past: HistorySnapshot<T>[];
  future: HistorySnapshot<T>[];
}

export const DEFAULT_MAX_HISTORY = 40;

export function createEmptyHistory<T>(): HistoryStack<T> {
  return { past: [], future: [] };
}

/**
 * Records the state *before* a mutation onto `past` and clears `future`
 * (matching browser history & standard Undo/Redo semantics).
 */
export function pushHistory<T>(
  history: HistoryStack<T>,
  previousState: T,
  label: string,
  maxDepth = DEFAULT_MAX_HISTORY,
): HistoryStack<T> {
  const nextPast = [...history.past, { state: previousState, label }];
  const trimmed = nextPast.length > maxDepth ? nextPast.slice(nextPast.length - maxDepth) : nextPast;
  return {
    past: trimmed,
    future: [],
  };
}

/**
 * Steps backward (Undo): pops the most recent entry from `past`,
 * pushes `currentState` onto `future` with the same label so Forward restores it.
 */
export function stepBackHistory<T>(
  history: HistoryStack<T>,
  currentState: T,
  maxDepth = DEFAULT_MAX_HISTORY,
): { nextState: T; nextHistory: HistoryStack<T>; label: string } | null {
  if (history.past.length === 0) return null;
  const target = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [{ state: currentState, label: target.label }, ...history.future].slice(
    0,
    maxDepth,
  );
  return {
    nextState: target.state,
    nextHistory: { past: nextPast, future: nextFuture },
    label: target.label,
  };
}

/**
 * Steps forward (Redo): pops the next entry from `future`,
 * pushes `currentState` back onto `past`.
 */
export function stepForwardHistory<T>(
  history: HistoryStack<T>,
  currentState: T,
  maxDepth = DEFAULT_MAX_HISTORY,
): { nextState: T; nextHistory: HistoryStack<T>; label: string } | null {
  if (history.future.length === 0) return null;
  const target = history.future[0];
  const nextFuture = history.future.slice(1);
  const nextPast = [...history.past, { state: currentState, label: target.label }];
  const trimmedPast =
    nextPast.length > maxDepth ? nextPast.slice(nextPast.length - maxDepth) : nextPast;
  return {
    nextState: target.state,
    nextHistory: { past: trimmedPast, future: nextFuture },
    label: target.label,
  };
}
