import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_LAYER_CYCLE_ORDER,
  getAtlasLayerMeta,
  getNextAtlasLayerMode,
  isPinVisibleInLayerMode,
  normalizeAtlasLayerMode,
  type AtlasLayerMode,
} from './atlasLayerCycle';

test('getNextAtlasLayerMode cycles strictly All -> Territories -> Locations -> None -> All', () => {
  let mode: AtlasLayerMode = 'all';
  const visited: AtlasLayerMode[] = [mode];
  for (let i = 0; i < 4; i += 1) {
    mode = getNextAtlasLayerMode(mode);
    visited.push(mode);
  }
  assert.deepEqual(visited, ['all', 'territory', 'point', 'none', 'all']);
  assert.deepEqual([...ATLAS_LAYER_CYCLE_ORDER], ['all', 'territory', 'point', 'none']);
});

test('isPinVisibleInLayerMode filters territories and location pins accurately in every mode', () => {
  assert.equal(isPinVisibleInLayerMode(true, 'all'), true);
  assert.equal(isPinVisibleInLayerMode(false, 'all'), true);

  assert.equal(isPinVisibleInLayerMode(true, 'territory'), true);
  assert.equal(isPinVisibleInLayerMode(false, 'territory'), false);

  assert.equal(isPinVisibleInLayerMode(true, 'point'), false);
  assert.equal(isPinVisibleInLayerMode(false, 'point'), true);

  assert.equal(isPinVisibleInLayerMode(true, 'none'), false);
  assert.equal(isPinVisibleInLayerMode(false, 'none'), false);
});

test('getAtlasLayerMeta exposes clean labels and disables journeys in none mode', () => {
  assert.equal(getAtlasLayerMeta('all').label, 'All');
  assert.equal(getAtlasLayerMeta('territory').label, 'Territories');
  assert.equal(getAtlasLayerMeta('point').label, 'Locations');
  assert.equal(getAtlasLayerMeta('none').label, 'None');
  assert.equal(getAtlasLayerMeta('none').showJourneys, false);
  assert.equal(getAtlasLayerMeta('all').showJourneys, true);
});

test('normalizeAtlasLayerMode falls back safely to all for unknown values', () => {
  assert.equal(normalizeAtlasLayerMode('territory'), 'territory');
  assert.equal(normalizeAtlasLayerMode('none'), 'none');
  assert.equal(normalizeAtlasLayerMode('invalid'), 'all');
  assert.equal(normalizeAtlasLayerMode(undefined), 'all');
});
