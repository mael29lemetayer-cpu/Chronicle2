import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import type { LogOp } from '../types/chronicle';
import {
  filterAndSortLogStatements,
  groupLogsByStatement,
} from './logStreamHelpers';

function makeOp(partial: Partial<LogOp> & Pick<LogOp, 'id' | 'statementId' | 'op'>): LogOp {
  return {
    storyId: 's1',
    chapter: 1,
    seq: 1,
    sub: 0,
    batchId: 'b1',
    entryId: null,
    targetId: null,
    payload: {},
    source: 'tap',
    formulaText: 'NEW(@Test)',
    createdAt: 1000,
    editedAt: null,
    deletedAt: null,
    ...partial,
  };
}

test('groupLogsByStatement promotes EVENT over auxiliary LINK and merges involvedEntryIds', () => {
  const ops: LogOp[] = [
    makeOp({
      id: 'op1',
      statementId: 'stmt_ev',
      op: 'LINK',
      entryId: 'e_ev',
      targetId: 'e_klein',
      formulaText: 'EVENT("Meeting", @Klein, at: %[Bar])',
      seq: 10,
    }),
    makeOp({
      id: 'op2',
      statementId: 'stmt_ev',
      op: 'EVENT',
      entryId: 'e_ev',
      targetId: 'e_bar',
      payload: { entryIds: ['e_klein', 'e_audrey'] },
      formulaText: 'EVENT("Meeting", @Klein, at: %[Bar])',
      seq: 10,
    }),
  ];

  const grouped = groupLogsByStatement(ops);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].primaryOp.op, 'EVENT');
  assert.equal(grouped[0].opsCount, 2);
  assert.ok(grouped[0].involvedEntryIds.includes('e_klein'));
  assert.ok(grouped[0].involvedEntryIds.includes('e_audrey'));
  assert.ok(grouped[0].involvedEntryIds.includes('e_bar'));
});

test('filterAndSortLogStatements filters by query, opType, entry, chapter, and deleted bin', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const storyEntries = db.entries.filter((e) => e.storyId === story.id);
  const storyKinds = db.kinds.filter((k) => k.storyId === story.id);
  const entriesById = new Map(storyEntries.map((e) => [e.id, e]));
  const kindsById = new Map(storyKinds.map((k) => [k.id, k]));

  const storyLogs = db.logs.filter((l) => l.storyId === story.id);
  const deletedOp = makeOp({
    id: 'op_del',
    storyId: story.id,
    statementId: 'stmt_del',
    op: 'DESC',
    entryId: storyEntries[0].id,
    chapter: 99,
    seq: 9999,
    formulaText: `DESC(@${storyEntries[0].name}, "Archived line")`,
    deletedAt: Date.now(),
  });

  const grouped = groupLogsByStatement([...storyLogs, deletedOp]);

  const activeOnly = filterAndSortLogStatements(
    grouped,
    {
      query: '',
      opType: 'ALL',
      kindId: '',
      entryId: '',
      chapterFilter: '',
      showDeleted: false,
      sort: 'newest',
    },
    { story, entriesById, kindsById },
  );
  assert.ok(activeOnly.length > 0);
  assert.equal(activeOnly.some((s) => s.statementId === 'stmt_del'), false);
  assert.ok(activeOnly[0].primaryOp.seq >= activeOnly[activeOnly.length - 1].primaryOp.seq);

  const deletedOnly = filterAndSortLogStatements(
    grouped,
    {
      query: 'Archived',
      opType: 'DESC',
      kindId: '',
      entryId: storyEntries[0].id,
      chapterFilter: '99',
      showDeleted: true,
      sort: 'chapter_asc',
    },
    { story, entriesById, kindsById },
  );
  assert.equal(deletedOnly.length, 1);
  assert.equal(deletedOnly[0].statementId, 'stmt_del');
});
