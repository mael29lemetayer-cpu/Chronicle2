import type { ArcRecord, UnitNumber } from '../types/chronicle';
import type { SwimlaneRow } from './temporalAnalytics';

export type TimelineSortDirection = 'asc' | 'desc';
export type TimelineRangePreset = 'all' | 'last1' | 'last5' | 'last10' | 'last25';
export type TimelineMatrixSort = 'active' | 'recent' | 'absent' | 'name';

export interface TimelineChapterWindow {
  min: number;
  max: number;
  isScoped: boolean;
  label: string;
}

/**
 * Resolves the effective inclusive [min, max] chapter bounds for Timeline views,
 * always respecting Spoiler Lock (viewChapter).
 * - If a quick recall preset ('last1' | 'last5' | 'last10' | 'last25') is active,
 *   it narrows to the most recent N chapters ending at viewChapter.
 * - Otherwise if an Arc is selected, it narrows to [arc.from, min(arc.to, viewChapter)].
 * - Otherwise returns [0, viewChapter].
 */
export function resolveTimelineChapterWindow(
  viewChapter: UnitNumber,
  activeArc: ArcRecord | null,
  rangePreset: TimelineRangePreset,
  unitShort = 'Ch',
): TimelineChapterWindow {
  const safeView = Math.max(0, viewChapter);

  if (rangePreset !== 'all') {
    const spanCount =
      rangePreset === 'last1'
        ? 1
        : rangePreset === 'last5'
          ? 5
          : rangePreset === 'last10'
            ? 10
            : 25;
    const min = Math.max(0, safeView - (spanCount - 1));
    return {
      min,
      max: safeView,
      isScoped: true,
      label:
        spanCount === 1
          ? `Latest (${unitShort} ${safeView})`
          : `Last ${spanCount} (${unitShort} ${min}–${safeView})`,
    };
  }

  if (activeArc) {
    const min = Math.max(0, activeArc.from);
    const max = Math.max(min, Math.min(activeArc.to, safeView));
    return {
      min,
      max,
      isScoped: true,
      label: `${activeArc.name} (${unitShort} ${min}–${max})`,
    };
  }

  return {
    min: 0,
    max: safeView,
    isScoped: false,
    label: `Up to ${unitShort} ${safeView}`,
  };
}

/**
 * Projects a numeric chapter or timeKey onto a [0, 100] horizontal axis percentage.
 * - 'asc': min -> 0% (left), max -> 100% (right)
 * - 'desc': max -> 0% (left, newest first!), min -> 100% (right)
 */
export function toAxisPercent(
  value: number,
  axisMin: number,
  axisMax: number,
  direction: TimelineSortDirection = 'asc',
): number {
  const span = Math.max(1, axisMax - axisMin);
  const clamped = Math.max(0, Math.min(1, (value - axisMin) / span));
  return direction === 'desc' ? (1 - clamped) * 100 : clamped * 100;
}

/**
 * Computes evenly spaced horizontal axis ticks in either ascending (oldest->newest)
 * or descending (newest->oldest) reading direction, deduplicating identical rounded values
 * on very tight ranges (e.g., Last 1 or Last 5 chapters).
 */
export function computeTimelineTicks(
  axisMin: number,
  axisMax: number,
  zoom: number,
  direction: TimelineSortDirection = 'asc',
): Array<{ frac: number; val: number }> {
  const span = Math.max(0, axisMax - axisMin);
  if (span === 0) {
    return [{ frac: 0, val: axisMin }];
  }
  const desiredCount = zoom >= 2 ? 9 : zoom >= 1.25 ? 7 : 5;
  const count = Math.min(desiredCount, span + 1);
  const out: Array<{ frac: number; val: number }> = [];
  let prevVal: number | null = null;

  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : i / (count - 1);
    const raw =
      direction === 'desc'
        ? axisMax - frac * (axisMax - axisMin)
        : axisMin + frac * (axisMax - axisMin);
    const val = Math.round(raw);
    if (prevVal === val && i > 0 && i < count - 1) continue;
    prevVal = val;
    out.push({ frac, val });
  }
  return out;
}

/**
 * Sorts chapter/time keys according to the user's chosen chronology direction.
 */
export function sortTimelineNumbers(
  values: Iterable<number>,
  direction: TimelineSortDirection,
): number[] {
  const arr = Array.from(values);
  return arr.sort((a, b) => (direction === 'desc' ? b - a : a - b));
}

/**
 * Computes quick chapter-range presets for the Diff / Recap comparison panel,
 * strictly respecting the spoiler-safe ceiling (maxCh).
 */
export function computeDiffPresetRange(
  preset: 'last1' | 'last5' | 'last10' | 'arc' | 'all',
  viewChapter: UnitNumber,
  maxCh: UnitNumber,
  arcs: ArcRecord[],
): { from: number; to: number } {
  const to = Math.max(0, Math.min(viewChapter, maxCh));
  if (preset === 'last1') {
    return { from: Math.max(0, to - 1), to };
  }
  if (preset === 'last5') {
    return { from: Math.max(0, to - 5), to };
  }
  if (preset === 'last10') {
    return { from: Math.max(0, to - 10), to };
  }
  if (preset === 'arc') {
    const matchingArc = arcs.find((a) => to >= a.from && to <= a.to) ?? arcs[arcs.length - 1];
    if (matchingArc) {
      return { from: Math.max(0, Math.min(matchingArc.from, to)), to };
    }
  }
  return { from: Math.min(1, to), to };
}

/**
 * Sorts Matrix rows deterministically so readers can focus on most active,
 * most recently seen, longest absent, or alphabetical order.
 */
export function sortMatrixRows(rows: SwimlaneRow[], sortBy: TimelineMatrixSort): SwimlaneRow[] {
  const copy = rows.slice();
  copy.sort((a, b) => {
    if (sortBy === 'recent') {
      if (b.lastSeen !== a.lastSeen) return b.lastSeen - a.lastSeen;
      if (b.totalAppearances !== a.totalAppearances) {
        return b.totalAppearances - a.totalAppearances;
      }
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'absent') {
      if (b.absentGap !== a.absentGap) return b.absentGap - a.absentGap;
      if (b.totalAppearances !== a.totalAppearances) {
        return b.totalAppearances - a.totalAppearances;
      }
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    // Default 'active'
    if (b.totalAppearances !== a.totalAppearances) {
      return b.totalAppearances - a.totalAppearances;
    }
    if (b.lastSeen !== a.lastSeen) return b.lastSeen - a.lastSeen;
    return a.name.localeCompare(b.name);
  });
  return copy;
}
