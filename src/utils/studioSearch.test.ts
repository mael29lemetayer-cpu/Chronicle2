import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStudioRoute, searchStudioSettings, STUDIO_HUB_META } from './studioSearch';

test('maps legacy tabs cleanly into the 5 Story Studio hubs', () => {
  assert.equal(STUDIO_HUB_META.length, 5);
  assert.deepEqual(STUDIO_HUB_META.map((h) => h.id), ['story', 'schema', 'capture', 'interface', 'data']);

  assert.deepEqual(resolveStudioRoute('kinds'), { hub: 'schema', schemaSub: 'kinds' });
  assert.deepEqual(resolveStudioRoute('relations'), { hub: 'schema', schemaSub: 'relations' });
  assert.deepEqual(resolveStudioRoute('presets'), { hub: 'capture' });
  assert.deepEqual(resolveStudioRoute('appearance'), { hub: 'interface' });
  assert.deepEqual(resolveStudioRoute('templates'), { hub: 'data' });
  assert.deepEqual(resolveStudioRoute('bin'), { hub: 'data', sectionKey: 'data:bin' });
});

test('finds settings across all 5 hubs by keyword and description', () => {
  const arrowHits = searchStudioSettings('arrow transparency');
  assert.equal(arrowHits.length, 1);
  assert.equal(arrowHits[0].hub, 'interface');
  assert.equal(arrowHits[0].sectionKey, 'app:arrow');

  const ladderHits = searchStudioSettings('hierarchy ladder');
  assert.equal(ladderHits.length, 1);
  assert.equal(ladderHits[0].hub, 'schema');
  assert.equal(ladderHits[0].schemaSub, 'kinds');

  const mediaHits = searchStudioSettings('media storage');
  assert.equal(mediaHits.length, 1);
  assert.equal(mediaHits[0].hub, 'data');

  const spoilerHits = searchStudioSettings('spoiler');
  assert.equal(spoilerHits.length, 1);
  assert.equal(spoilerHits[0].hub, 'story');
});
