import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex } from '../engine/storyIndex';
import { createEmptyMathMemory } from './mathLearning';
import {
  analyzeConsoleDraft,
  buildConsoleWritingGuide,
  type ConsoleAssistContext,
} from './consoleAssist';

function buildTestContext(): ConsoleAssistContext {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId) ?? db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id);
  const index = buildStoryIndex(story.id, db.logs, relationTypes);
  const memory = createEmptyMathMemory();
  return {
    story,
    kinds,
    relationTypes,
    entries,
    index,
    memory,
    macros: [
      {
        id: 'm1',
        trigger: 'hub',
        command: 'rank by centrality',
        description: 'Top hubs',
      },
    ],
  };
}

test('analyzeConsoleDraft classifies read-only queries, Inbox commands, bulk edits, formulas, and macros', () => {
  const ctx = buildTestContext();

  const readOnly = analyzeConsoleDraft('path between Kael and Mira', ctx);
  assert.equal(readOnly.intent?.kind, 'query');

  const editCmd = analyzeConsoleDraft('create Character Lyra', ctx);
  assert.equal(editCmd.intent?.kind, 'command');

  const bulkCmd = analyzeConsoleDraft('move everyone in Guard to Keep', ctx);
  assert.equal(bulkCmd.intent?.kind, 'bulk');

  const formulaCmd = analyzeConsoleDraft('@A +ally @B', ctx);
  assert.equal(formulaCmd.intent?.kind, 'formula');

  const macroCmd = analyzeConsoleDraft('hub', ctx);
  assert.equal(macroCmd.intent?.kind, 'macro');
});

test('analyzeConsoleDraft suggests Kinds after "create " and Relation phrases after an entry name', () => {
  const ctx = buildTestContext();

  const kindSuggestions = analyzeConsoleDraft('create ', ctx).suggestions;
  assert.ok(kindSuggestions.length > 0, 'should suggest story Kinds after "create "');
  assert.ok(
    kindSuggestions.every((s) => s.insertValue.startsWith('create ')),
    'all create suggestions should insert a Kind name',
  );

  const firstEntry = ctx.entries.find((e) => e.deletedAt === null);
  assert.ok(firstEntry, 'seed story should have at least one entry');

  const relSuggestions = analyzeConsoleDraft(`${firstEntry.name} `, ctx).suggestions;
  assert.ok(relSuggestions.length > 0, 'should suggest relations/actions after a known entry name');
  assert.ok(
    relSuggestions.some((s) => s.insertValue.startsWith(`${firstEntry.name} `)),
    'suggestions after an entry name should continue from that entry name',
  );
});

test('buildConsoleWritingGuide returns story-grounded examples covering all 4 categories', () => {
  const ctx = buildTestContext();
  const guide = buildConsoleWritingGuide(ctx);

  assert.ok(guide.length >= 18, `expected at least 18 guide entries, got ${guide.length}`);
  const categories = new Set(guide.map((g) => g.category));
  assert.deepEqual(
    Array.from(categories).sort(),
    ['bulk', 'edit', 'inspect', 'query'],
  );

  const editItems = guide.filter((g) => g.category === 'edit' || g.category === 'bulk');
  assert.ok(
    editItems.every((g) => g.sendsToInbox),
    'all edit and bulk guide items should indicate they route to Inbox',
  );

  const readItems = guide.filter((g) => g.category === 'query' || g.category === 'inspect');
  assert.ok(
    readItems.every((g) => !g.sendsToInbox),
    'all query and inspect guide items should be read-only',
  );
});
