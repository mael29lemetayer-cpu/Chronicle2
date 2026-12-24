import test from 'node:test';
import assert from 'node:assert/strict';
import { getCartographicTerritoryMetrics } from './appearancePalettes';
import { evaluateConsoleInput, type ConsoleContext } from './mathConsoleEngine';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex } from '../engine/storyIndex';

function buildDemoConsoleContext(): ConsoleContext {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId) ?? db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const logs = db.logs.filter((l) => l.storyId === story.id && l.deletedAt === null);
  const index = buildStoryIndex(story.id, logs, relationTypes);
  return { story, kinds, relationTypes, entries, index };
}

test('getCartographicTerritoryMetrics respects 0% and 100% transparency across all presets', () => {
  for (const style of ['classic', 'parchment', 'outline', 'contrast'] as const) {
    const zero = getCartographicTerritoryMetrics(style, 0, 2.5);
    assert.equal(zero.fillOpacity, 0, `${style} must reach 0% when baseFillOpacity is 0`);

    const half = getCartographicTerritoryMetrics(style, 0.5, 2.5);
    assert.ok(half.fillOpacity > 0 && half.fillOpacity <= 1, `${style} should scale at 50%`);

    const full = getCartographicTerritoryMetrics(style, 1, 2.5);
    assert.ok(full.fillOpacity > half.fillOpacity, `${style} should increase from 50% to 100%`);
    assert.ok(full.fillOpacity <= 1, `${style} must never exceed 100%`);
  }
  assert.equal(getCartographicTerritoryMetrics('classic', 1, 2.5).fillOpacity, 1);
  assert.equal(getCartographicTerritoryMetrics('contrast', 1, 2.5).fillOpacity, 1);
  assert.equal(getCartographicTerritoryMetrics('classic', -0.5, 2.5).fillOpacity, 0);
});

test('Math Console creates Folio pie, bar, ledger, note, and board drafts', () => {
  const ctx = buildDemoConsoleContext();
  const firstKind = ctx.kinds[0];
  assert.ok(firstKind, 'demo story should have at least one kind');

  // 1. Pie chart of kind by status
  const pie = evaluateConsoleInput(
    `folio pie of ${firstKind.plural.toLowerCase()} by status in board "Analytics"`,
    ctx,
  );
  assert.equal(pie.kind, 'folio_draft');
  assert.equal(pie.boardName, 'Analytics');
  assert.equal(pie.widget?.type, 'pie');
  assert.deepEqual(pie.widget?.query.kindIds, [firstKind.id]);
  assert.deepEqual(pie.widget?.groupBy, { type: 'status' });

  // 2. Natural language chart creation
  const bar = evaluateConsoleInput(
    'create bar chart by kind named "Story Breakdown"',
    ctx,
  );
  assert.equal(bar.kind, 'folio_draft');
  assert.equal(bar.widget?.type, 'bar');
  assert.equal(bar.widget?.title, 'Story Breakdown');
  assert.deepEqual(bar.widget?.groupBy, { type: 'kind' });

  // 3. Folio Board creation
  const board = evaluateConsoleInput('folio board "Arc 2 Command" - "Key factions and cast"', ctx);
  assert.equal(board.kind, 'folio_draft');
  assert.equal(board.createBoardOnly, true);
  assert.equal(board.boardName, 'Arc 2 Command');
  assert.equal(board.boardDescription, 'Key factions and cast');

  // 4. Folio Note creation
  const note = evaluateConsoleInput(
    'folio note "Mystery Clue" "Track who visited the chapel" in board "Clues"',
    ctx,
  );
  assert.equal(note.kind, 'folio_draft');
  assert.equal(note.boardName, 'Clues');
  assert.equal(note.widget?.type, 'note');
  assert.equal(note.widget?.title, 'Mystery Clue');
  assert.equal(note.widget?.noteText, 'Track who visited the chapel');

  // 5. Ledger creation
  const ledger = evaluateConsoleInput(`folio ledger of ${firstKind.plural.toLowerCase()}`, ctx);
  assert.equal(ledger.kind, 'folio_draft');
  assert.equal(ledger.widget?.type, 'ledger');
  assert.ok((ledger.widget?.ledgerColumns?.length ?? 0) > 0);
});
