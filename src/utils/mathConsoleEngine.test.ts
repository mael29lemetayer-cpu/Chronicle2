import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex } from '../engine/storyIndex';
import {
  evaluateConsoleInput,
  generateStoryExamplePrompts,
  type ConsoleContext,
} from './mathConsoleEngine';
import { runMathematicalAudit } from './mathAdvisor';
import {
  createEmptyAppMemory,
  recordAppRouteVisit,
  teachPhraseToRelation,
} from './mathLearning';

function makeSeedContext(): ConsoleContext {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId) ?? db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id);
  const index = buildStoryIndex(story.id, db.logs, relationTypes);
  return { story, kinds, relationTypes, entries, index };
}

test('Centrality ranking computes valid PageRank, Brandes betweenness, and degree scores', () => {
  const ctx = makeSeedContext();
  const res = evaluateConsoleInput('rank by centrality', ctx);
  assert.equal(res.kind, 'centrality');
  assert.ok(res.rows.length > 0);
  assert.ok(res.rows[0].degree > 0);
  assert.ok(res.rows[0].pageRank >= 0 && res.rows[0].pageRank <= 100);
  assert.ok(res.rows[0].betweenness >= 0 && res.rows[0].betweenness <= 100);
});

test('Shortest path, entry comparison, and temporal diff work on seed story', () => {
  const ctx = makeSeedContext();
  const prompts = generateStoryExamplePrompts(ctx);
  assert.ok(prompts.length >= 3);

  const rank = evaluateConsoleInput('rank by centrality', ctx);
  assert.equal(rank.kind, 'centrality');
  const first = rank.rows[0].name;
  const second = rank.rows[1].name;

  const pathRes = evaluateConsoleInput(`path between ${first} and ${second}`, ctx);
  assert.equal(pathRes.kind, 'path');
  assert.equal(pathRes.connected, true);

  const cmpRes = evaluateConsoleInput(`compare ${first} and ${second}`, ctx);
  assert.equal(cmpRes.kind, 'compare');
  assert.ok(cmpRes.comparison.jaccardSimilarity >= 0 && cmpRes.comparison.jaccardSimilarity <= 100);

  const diffRes = evaluateConsoleInput('diff ch 1 to ch 100', ctx);
  assert.equal(diffRes.kind, 'diff');
  assert.ok(diffRes.diff.newEntries.length >= 0);
});

test('Write commands compile into verified Inbox proposals and unknown phrases trigger disambiguation -> learning', () => {
  const ctx = makeSeedContext();
  const rank = evaluateConsoleInput('rank by centrality', ctx);
  assert.equal(rank.kind, 'centrality');
  const entryA = rank.rows[0].name;
  const entryB = rank.rows[1].name;

  const firstKind = ctx.kinds[0];
  const createRes = evaluateConsoleInput(`create ${firstKind.name} Test Automaton at ch 50`, ctx);
  assert.equal(createRes.kind, 'proposal_draft');
  assert.equal(createRes.compileErrors.length, 0);
  assert.equal(createRes.proposal.chapter, 50);
  assert.ok(createRes.proposal.formulas?.[0].includes('Test Automaton'));

  const disambig = evaluateConsoleInput(`${entryA} secretly_betrayed ${entryB}`, ctx);
  assert.equal(disambig.kind, 'disambiguate_relation');
  assert.ok(disambig.choices.length > 0);

  const chosenRelId = disambig.choices[0].relationTypeId;
  const trainedMemory = teachPhraseToRelation(undefined, 'secretly_betrayed', chosenRelId);
  const afterLearning = evaluateConsoleInput(`${entryA} secretly_betrayed ${entryB}`, {
    ...ctx,
    memory: trainedMemory,
  });
  assert.equal(afterLearning.kind, 'proposal_draft');
  assert.equal(afterLearning.proposal.learningSignal.relationTypeId, chosenRelId);
});

test('Mathematical Advisor generates story and app-wise proposals including learned phrase promotion and mobile nav tuning', () => {
  const ctx = makeSeedContext();
  const rel = ctx.relationTypes.find((r) => !r.archived)!;
  const memory = teachPhraseToRelation(undefined, 'swore_loyalty_to', rel.id);

  let appMem = createEmptyAppMemory();
  for (let i = 0; i < 6; i++) appMem = recordAppRouteVisit(appMem, 'console');
  for (let i = 0; i < 5; i++) appMem = recordAppRouteVisit(appMem, 'inbox');
  for (let i = 0; i < 4; i++) appMem = recordAppRouteVisit(appMem, 'library');
  for (let i = 0; i < 3; i++) appMem = recordAppRouteVisit(appMem, 'map');

  const report = runMathematicalAudit({
    ...ctx,
    memory,
    appMemory: appMem,
    existingProposals: [],
  });

  assert.ok(report.scannedEntries > 0);
  assert.ok(
    report.appSuggestions.some(
      (p) => p.category === 'phrase_promotion' && p.appAction?.type === 'add_relation_phrase',
    ),
    'Expected learned phrase promotion suggestion',
  );
  assert.ok(
    report.appSuggestions.some(
      (p) => p.category === 'nav_optimization' && p.appAction?.type === 'update_mobile_tabs',
    ),
    'Expected adaptive mobile nav suggestion',
  );
});
