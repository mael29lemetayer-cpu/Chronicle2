import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDiffPresetRange,
  computeTimelineTicks,
  resolveTimelineChapterWindow,
  sortMatrixRows,
  sortTimelineNumbers,
  toAxisPercent,
} from './timelineEngine';
import { packLaneEvents } from '../engine/workspaceHelpers';
import type { ArcRecord, EventRecord } from '../types/chronicle';

const sampleArcs: ArcRecord[] = [
  { id: 'arc1', name: 'Arc I', from: 1, to: 50, color: '#22c55e', opId: 'op_a1', statementId: 'st_a1' },
  { id: 'arc2', name: 'Arc II', from: 51, to: 140, color: '#3b82f6', opId: 'op_a2', statementId: 'st_a2' },
  { id: 'arc3', name: 'Arc III', from: 141, to: 250, color: '#ef4444', opId: 'op_a3', statementId: 'st_a3' },
];

describe('timelineEngine', () => {
  it('resolves chapter windows for all, recent presets, and spoiler-clamped arcs', () => {
    const allWin = resolveTimelineChapterWindow(213, null, 'all', 'Ch');
    assert.equal(allWin.isScoped, false);
    assert.equal(allWin.min, 0);
    assert.equal(allWin.max, 213);

    const last1 = resolveTimelineChapterWindow(213, null, 'last1', 'Ch');
    assert.equal(last1.isScoped, true);
    assert.equal(last1.min, 213);
    assert.equal(last1.max, 213);

    const last5 = resolveTimelineChapterWindow(213, null, 'last5', 'Ch');
    assert.equal(last5.isScoped, true);
    assert.equal(last5.min, 209);
    assert.equal(last5.max, 213);

    // Clamp at 0 when viewChapter is smaller than window size
    const earlyLast10 = resolveTimelineChapterWindow(4, null, 'last10', 'Ch');
    assert.equal(earlyLast10.min, 0);
    assert.equal(earlyLast10.max, 4);

    // Active arc respects spoiler-lock max = viewChapter
    const arcWin = resolveTimelineChapterWindow(180, sampleArcs[2], 'all', 'Ch');
    assert.equal(arcWin.isScoped, true);
    assert.equal(arcWin.min, 141);
    assert.equal(arcWin.max, 180);
    assert.match(arcWin.label, /Arc III/);
  });

  it('maps axis values cleanly in both ascending and descending directions', () => {
    assert.equal(toAxisPercent(0, 0, 100, 'asc'), 0);
    assert.equal(toAxisPercent(25, 0, 100, 'asc'), 25);
    assert.equal(toAxisPercent(100, 0, 100, 'asc'), 100);

    // Reversed chronology puts newest (100) on the left (0%) and oldest (0) on the right (100%)
    assert.equal(toAxisPercent(100, 0, 100, 'desc'), 0);
    assert.equal(toAxisPercent(75, 0, 100, 'desc'), 25);
    assert.equal(toAxisPercent(0, 0, 100, 'desc'), 100);

    // Clamping outside axis bounds
    assert.equal(toAxisPercent(200, 0, 100, 'asc'), 100);
    assert.equal(toAxisPercent(200, 0, 100, 'desc'), 0);
  });

  it('generates monotonic, deduplicated timeline ticks for both directions', () => {
    const ascTicks = computeTimelineTicks(1, 100, 1, 'asc');
    assert.equal(ascTicks[0].val, 1);
    assert.equal(ascTicks[ascTicks.length - 1].val, 100);
    for (let i = 1; i < ascTicks.length; i++) {
      assert.ok(ascTicks[i].val > ascTicks[i - 1].val);
    }

    const descTicks = computeTimelineTicks(1, 100, 1, 'desc');
    assert.equal(descTicks[0].val, 100);
    assert.equal(descTicks[descTicks.length - 1].val, 1);
    for (let i = 1; i < descTicks.length; i++) {
      assert.ok(descTicks[i].val < descTicks[i - 1].val);
    }

    // Tight 2-chapter range does not emit duplicate integer labels
    const tightTicks = computeTimelineTicks(10, 11, 2, 'desc');
    const values = tightTicks.map((t) => t.val);
    assert.deepEqual(values, [11, 10]);
  });

  it('sorts numeric keys without mutating input', () => {
    const input = [12, 3, 213, 45];
    assert.deepEqual(sortTimelineNumbers(input, 'asc'), [3, 12, 45, 213]);
    assert.deepEqual(sortTimelineNumbers(input, 'desc'), [213, 45, 12, 3]);
    assert.deepEqual(input, [12, 3, 213, 45]);
  });

  it('computes quick diff preset spans accurately', () => {
    assert.deepEqual(computeDiffPresetRange('last1', 213, 213, sampleArcs), { from: 212, to: 213 });
    assert.deepEqual(computeDiffPresetRange('last5', 213, 213, sampleArcs), { from: 208, to: 213 });
    assert.deepEqual(computeDiffPresetRange('last10', 213, 213, sampleArcs), { from: 203, to: 213 });
    assert.deepEqual(computeDiffPresetRange('arc', 180, 213, sampleArcs), { from: 141, to: 180 });
    assert.deepEqual(computeDiffPresetRange('all', 180, 213, sampleArcs), { from: 1, to: 180 });
  });

  it('sorts matrix rows by activity, recency, absence, and name', () => {
    const mkRow = (
      entryId: string,
      name: string,
      totalAppearances: number,
      lastSeen: number,
      absentGap: number,
    ) => ({
      entryId,
      name,
      kindId: 'k_char',
      kindName: 'Character',
      color: '#2563eb',
      pictureId: null,
      totalAppearances,
      firstSeen: 1,
      lastSeen,
      absentGap,
      cells: {},
    });

    const rows = [
      mkRow('c', 'Zara', 5, 40, 173),
      mkRow('a', 'Aria', 2, 210, 3),
      mkRow('b', 'Bram', 9, 120, 93),
    ];

    assert.deepEqual(
      sortMatrixRows(rows, 'active').map((r) => r.entryId),
      ['b', 'c', 'a'],
    );
    assert.deepEqual(
      sortMatrixRows(rows, 'recent').map((r) => r.entryId),
      ['a', 'b', 'c'],
    );
    assert.deepEqual(
      sortMatrixRows(rows, 'absent').map((r) => r.entryId),
      ['c', 'b', 'a'],
    );
    assert.deepEqual(
      sortMatrixRows(rows, 'name').map((r) => r.entryId),
      ['a', 'b', 'c'],
    );
  });

  it('packs horizontal swimlane events without collisions in both asc and desc chronology', () => {
    const events: EventRecord[] = [
      { opId: 'e1', statementId: 'st_e1', entryId: 'ev1', chapter: 10, title: 'Opening Gambit' },
      { opId: 'e2', statementId: 'st_e2', entryId: 'ev2', chapter: 12, until: 28, title: 'Siege of the Spire' },
      { opId: 'e3', statementId: 'st_e3', entryId: 'ev3', chapter: 25, title: 'Midnight Treaty' },
      { opId: 'e4', statementId: 'st_e4', entryId: 'ev4', chapter: 95, title: 'Final Convergence' },
    ];

    for (const direction of ['asc', 'desc'] as const) {
      const packed = packLaneEvents(events, 'reading', 1, 100, 900, direction);
      assert.equal(packed.items.length, 4);
      assert.ok(packed.rowCount >= 2, `Expected multi-row packing for overlapping cluster (${direction})`);

      // Verify newest event is leftmost in desc and rightmost in asc
      const firstEv = packed.items.find((i) => i.event.opId === 'e1')!;
      const lastEv = packed.items.find((i) => i.event.opId === 'e4')!;
      if (direction === 'asc') {
        assert.ok(firstEv.leftPct < lastEv.leftPct);
      } else {
        assert.ok(lastEv.leftPct < firstEv.leftPct);
      }

      // Spanning event must have positive widthPct in both directions
      const spanEv = packed.items.find((i) => i.event.opId === 'e2')!;
      assert.equal(spanEv.hasSpan, true);
      assert.ok((spanEv.widthPct ?? 0) > 10);
    }
  });
});
