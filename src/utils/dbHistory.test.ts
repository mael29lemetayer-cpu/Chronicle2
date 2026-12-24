import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyHistory,
  pushHistory,
  stepBackHistory,
  stepForwardHistory,
} from './dbHistory';

test('pushHistory, stepBackHistory, and stepForwardHistory round-trip identically like browser arrows', () => {
  let state = { count: 0 };
  let history = createEmptyHistory<typeof state>();

  // First mutation: 0 -> 1
  history = pushHistory(history, state, 'Add entry');
  state = { count: 1 };

  // Second mutation: 1 -> 2
  history = pushHistory(history, state, 'Add link');
  state = { count: 2 };

  // Step Back (Undo): 2 -> 1
  const back1 = stepBackHistory(history, state);
  assert.ok(back1);
  assert.equal(back1.nextState.count, 1);
  assert.equal(back1.label, 'Add link');
  state = back1.nextState;
  history = back1.nextHistory;

  // Step Back again: 1 -> 0
  const back2 = stepBackHistory(history, state);
  assert.ok(back2);
  assert.equal(back2.nextState.count, 0);
  assert.equal(back2.label, 'Add entry');
  state = back2.nextState;
  history = back2.nextHistory;

  // No more Back
  assert.equal(stepBackHistory(history, state), null);

  // Step Forward (Redo): 0 -> 1 -> 2 (as if never touched)
  const fwd1 = stepForwardHistory(history, state);
  assert.ok(fwd1);
  assert.equal(fwd1.nextState.count, 1);
  state = fwd1.nextState;
  history = fwd1.nextHistory;

  const fwd2 = stepForwardHistory(history, state);
  assert.ok(fwd2);
  assert.equal(fwd2.nextState.count, 2);
  state = fwd2.nextState;
  history = fwd2.nextHistory;

  assert.equal(stepForwardHistory(history, state), null);
});

test('new mutation after Back clears Forward stack and respects maxDepth', () => {
  let state = 'A';
  let history = createEmptyHistory<string>();

  history = pushHistory(history, state, 'A->B', 2);
  state = 'B';
  history = pushHistory(history, state, 'B->C', 2);
  state = 'C';
  history = pushHistory(history, state, 'C->D', 2);
  state = 'D';

  // Max depth 2 keeps B and C (drops A)
  assert.equal(history.past.length, 2);

  const back = stepBackHistory(history, state, 2)!;
  state = back.nextState; // C
  history = back.nextHistory;
  assert.equal(history.future.length, 1);

  // New mutation clears future
  history = pushHistory(history, state, 'C->E', 2);
  state = 'E';
  assert.equal(history.future.length, 0);
});
