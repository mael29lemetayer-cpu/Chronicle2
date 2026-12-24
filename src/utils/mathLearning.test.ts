import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calibrateConfidence,
  createEmptyAppMemory,
  createEmptyMathMemory,
  forgetLearnedRelationToken,
  getCategoryPosterior,
  getEntitySalienceBoost,
  recordAppProposalOutcome,
  recordAppRouteVisit,
  recordConsoleInteraction,
  recordProposalFeedback,
  scoreLearnedRelation,
  teachPhraseToRelation,
} from './mathLearning';

test('Beta-Binomial posterior rises on accepts and falls on rejects', () => {
  let mem = createEmptyMathMemory(1000);
  const basePosterior = getCategoryPosterior(mem, 'console_command');
  assert.ok(Math.abs(basePosterior - 2 / 3) < 0.001);

  for (let i = 0; i < 4; i++) {
    mem = recordProposalFeedback(mem, { category: 'console_command' }, 'accept');
  }
  const higher = getCategoryPosterior(mem, 'console_command');
  assert.ok(higher > basePosterior);

  let rejectMem = createEmptyMathMemory(1000);
  for (let i = 0; i < 4; i++) {
    rejectMem = recordProposalFeedback(rejectMem, { category: 'link_prediction' }, 'reject');
  }
  const lower = getCategoryPosterior(rejectMem, 'link_prediction');
  assert.ok(lower < basePosterior);
  assert.ok(
    calibrateConfidence(80, mem, 'console_command') >
      calibrateConfidence(80, rejectMem, 'link_prediction'),
  );
});

test('Perceptron correction shifts token weight from wrong relation to corrected relation', () => {
  let mem = createEmptyMathMemory(1000);
  mem = recordProposalFeedback(
    mem,
    {
      category: 'console_command',
      phraseTokens: ['betrayed'],
      relationTypeId: 'rel_ally',
      entryIds: ['e1', 'e2'],
    },
    'modify',
    { relationTypeId: 'rel_enemy' },
  );

  const enemyScore = scoreLearnedRelation(mem, ['betrayed'], 'rel_enemy');
  const allyScore = scoreLearnedRelation(mem, ['betrayed'], 'rel_ally');
  assert.ok(enemyScore > 0.4, `expected positive enemy score, got ${enemyScore}`);
  assert.ok(allyScore < 0, `expected negative ally score, got ${allyScore}`);
  assert.ok(getEntitySalienceBoost(mem, 'e1') > 0);
});

test('teachPhraseToRelation & forgetLearnedRelationToken work cleanly and track dismissed rules', () => {
  let mem = teachPhraseToRelation(undefined, 'swore fealty', 'rel_member');
  assert.ok(scoreLearnedRelation(mem, ['swore fealty'], 'rel_member') > 0.5);

  mem = forgetLearnedRelationToken(mem, 'swore fealty', 'rel_member');
  assert.equal(mem.tokenRelationWeights['swore fealty'], undefined);

  mem = recordProposalFeedback(
    mem,
    { category: 'library_grouping', ruleKey: 'app:libgroup:rel_x' },
    'reject',
  );
  assert.ok(mem.dismissedRuleKeys['app:libgroup:rel_x'] > 0);

  mem = recordConsoleInteraction(mem, 'rank by centrality', ['e1']);
  assert.equal(mem.commandHistory[0], 'rank by centrality');
  assert.ok(getEntitySalienceBoost(mem, 'e1') > 0);
});

test('App-wide adaptive memory tracks route visits and proposal outcomes', () => {
  let appMem = createEmptyAppMemory(1000);
  appMem = recordAppRouteVisit(appMem, 'console');
  appMem = recordAppRouteVisit(appMem, 'console');
  appMem = recordAppProposalOutcome(appMem, 'accept');
  appMem = recordAppProposalOutcome(appMem, 'modify');
  appMem = recordAppProposalOutcome(appMem, 'reject');

  assert.equal(appMem.routeVisits.console, 2);
  assert.equal(appMem.proposalsAccepted, 1);
  assert.equal(appMem.proposalsModified, 1);
  assert.equal(appMem.proposalsRejected, 1);
});
