import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceProgressiveList } from './listWindow';

test('sliceProgressiveList caps rendered items and computes remaining/nextStep accurately', () => {
  const source = Array.from({ length: 145 }, (_, i) => i + 1);
  const first = sliceProgressiveList(source, 60, 60);
  assert.equal(first.items.length, 60);
  assert.equal(first.totalCount, 145);
  assert.equal(first.remainingCount, 85);
  assert.equal(first.hasMore, true);
  assert.equal(first.nextStepCount, 60);

  const second = sliceProgressiveList(source, 120, 60);
  assert.equal(second.items.length, 120);
  assert.equal(second.remainingCount, 25);
  assert.equal(second.nextStepCount, 25);

  const all = sliceProgressiveList(source, 200, 60);
  assert.equal(all.items.length, 145);
  assert.equal(all.hasMore, false);
  assert.equal(all.remainingCount, 0);
});
