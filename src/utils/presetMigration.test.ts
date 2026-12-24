import test from 'node:test';
import assert from 'node:assert/strict';
import type { CapturePreset } from '../types/chronicle';
import { mergeLegacyPresets } from './presetMigration';

const p1: CapturePreset = { id: 'p1', name: 'A', color: '#4F46E5', mode: 'formula', formulaTemplate: 'NEW(@{{X}})' };
const p1Updated: CapturePreset = { ...p1, name: 'A (DB)' };
const p2: CapturePreset = { id: 'p2', name: 'B', color: '#0D9488', mode: 'multi_pick', multiAction: 'present' };

test('mergeLegacyPresets preserves DB presets as authoritative and appends unmigrated legacy presets', () => {
  const res = mergeLegacyPresets([p1Updated], [p1, p2]);
  assert.equal(res.hadLegacyAdditions, true);
  assert.equal(res.merged.length, 2);
  assert.equal(res.merged[0].name, 'A (DB)');
  assert.equal(res.merged[1].id, 'p2');

  const res2 = mergeLegacyPresets(res.merged, [p1, p2]);
  assert.equal(res2.hadLegacyAdditions, false);
  assert.equal(res2.merged.length, 2);
});
