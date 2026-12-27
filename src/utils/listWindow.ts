/**
 * Pure progressive list windowing helper for large Library, Log, and Gallery collections.
 * Keeps initial DOM node counts bounded for smooth mobile & desktop rendering while
 * letting users reveal more items or jump to full list cleanly.
 */

export interface ProgressiveSlice<T> {
  items: T[];
  totalCount: number;
  shownCount: number;
  remainingCount: number;
  hasMore: boolean;
  nextStepCount: number;
}

export function sliceProgressiveList<T>(
  allItems: readonly T[],
  visibleLimit: number,
  stepSize = 60,
): ProgressiveSlice<T> {
  const safeLimit = Math.max(1, Math.floor(visibleLimit));
  const safeStep = Math.max(1, Math.floor(stepSize));
  const totalCount = allItems.length;
  const shownCount = Math.min(totalCount, safeLimit);
  const remainingCount = Math.max(0, totalCount - shownCount);
  return {
    items: shownCount === totalCount ? (allItems as T[]) : allItems.slice(0, shownCount),
    totalCount,
    shownCount,
    remainingCount,
    hasMore: remainingCount > 0,
    nextStepCount: Math.min(remainingCount, safeStep),
  };
}
