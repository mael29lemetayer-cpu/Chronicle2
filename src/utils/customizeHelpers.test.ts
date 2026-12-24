import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPopCustomizeUndo,
  clearCustomizeUndo,
  createCustomizeUndo,
  pickRandomColor,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizeAtlasDisplaySettings,
  randomizeKindAppearance,
  randomizePinAppearance,
  randomizeRelationAppearance,
  randomizeStoryAppearanceCombo,
  upsertUserKindPreset,
} from './customizeHelpers';
import { createUserKindPresetFromKind } from './storyPresets';
import type { Kind, StoryMapPin } from '../types/chronicle';

test('CustomizeUndoStack pushes, pops in LIFO order, clones snapshots, and caps depth', () => {
  let stack = createCustomizeUndo<{ color: string; count: number }>(3);
  assert.equal(canPopCustomizeUndo(stack), false);
  assert.equal(popCustomizeUndo(stack), null);

  const s1 = { color: '#111111', count: 1 };
  stack = pushCustomizeUndo(stack, s1);
  s1.color = '#MUTATED'; // verify snapshot isolation
  stack = pushCustomizeUndo(stack, { color: '#222222', count: 2 });
  stack = pushCustomizeUndo(stack, { color: '#333333', count: 3 });
  stack = pushCustomizeUndo(stack, { color: '#444444', count: 4 }); // drops s1 due to maxDepth=3

  assert.equal(stack.past.length, 3);
  assert.equal(canPopCustomizeUndo(stack), true);

  const p1 = popCustomizeUndo(stack);
  assert.ok(p1);
  assert.deepEqual(p1.value, { color: '#444444', count: 4 });

  const p2 = popCustomizeUndo(p1.stack);
  assert.ok(p2);
  assert.deepEqual(p2.value, { color: '#333333', count: 3 });

  const p3 = popCustomizeUndo(p2.stack);
  assert.ok(p3);
  assert.deepEqual(p3.value, { color: '#222222', count: 2 });
  assert.equal(canPopCustomizeUndo(p3.stack), false);

  const cleared = clearCustomizeUndo(stack);
  assert.equal(cleared.past.length, 0);
});

test('pickRandomColor always returns a valid distinct hex color', () => {
  const current = '#3730A3';
  for (let i = 0; i < 20; i++) {
    const next = pickRandomColor(current, ['#0F766E'], () => (i * 0.13) % 1);
    assert.match(next, /^#[0-9A-F]{6}$/);
    assert.notEqual(next, current);
  }
});

test('randomizeKindAppearance and randomizeRelationAppearance produce distinct valid styles', () => {
  const kindNext = randomizeKindAppearance(
    { color: '#2563EB', shape: 'circle', icon: 'user' },
    { includeIcon: true },
    () => 0.35,
  );
  assert.match(kindNext.color, /^#[0-9A-F]{6}$/);
  assert.notEqual(kindNext.color, '#2563EB');
  assert.notEqual(kindNext.shape, 'circle');
  assert.notEqual(kindNext.icon, 'user');

  const relNext = randomizeRelationAppearance(
    { color: '#B45309', lineStyle: 'solid' },
    [],
    () => 0.5,
  );
  assert.match(relNext.color, /^#[0-9A-F]{6}$/);
  assert.notEqual(relNext.color, '#B45309');
  assert.notEqual(relNext.lineStyle, 'solid');
});

test('randomizePinAppearance handles both point pins and territories cleanly', () => {
  const pointPin: StoryMapPin = {
    id: 'pin_1',
    entryId: 'e_1',
    x: 0.4,
    y: 0.5,
    size: 'md',
    colorOverride: '#2563EB',
  };
  const pointPatch = randomizePinAppearance(pointPin, false, [], () => 0.25);
  assert.ok(pointPatch.colorOverride);
  assert.notEqual(pointPatch.colorOverride, '#2563EB');
  assert.ok(pointPatch.size === 'sm' || pointPatch.size === 'lg');

  const territoryPin: StoryMapPin = {
    id: 'pin_2',
    entryId: 'e_2',
    x: 0.5,
    y: 0.5,
    kind: 'territory',
    polygon: [
      { x: 0.1, y: 0.1 },
      { x: 0.3, y: 0.1 },
      { x: 0.2, y: 0.3 },
    ],
    colorOverride: '#0F766E',
    borderStyle: 'solid',
    fillPattern: 'solid',
    fillOpacity: 0.22,
  };
  const terrPatch = randomizePinAppearance(territoryPin, true, [], () => 0.4);
  assert.ok(terrPatch.colorOverride);
  assert.notEqual(terrPatch.colorOverride, '#0F766E');
  assert.equal(terrPatch.colorLocked, true);
  assert.notEqual(terrPatch.borderStyle, 'solid');
  assert.notEqual(terrPatch.fillPattern, 'solid');
  assert.notEqual(terrPatch.fillOpacity, 0.22);
});

test('randomizeAtlasDisplaySettings and randomizeStoryAppearanceCombo produce distinct values', () => {
  const atlasPatch = randomizeAtlasDisplaySettings(
    { mapBackdrop: 'original', territoryStyle: 'classic', pinStyle: 'icon', territoryColorMode: 'custom' },
    () => 0.42,
  );
  assert.notEqual(atlasPatch.mapBackdrop, 'original');
  assert.notEqual(atlasPatch.territoryStyle, 'classic');
  assert.equal(atlasPatch.pinStyle, 'dot');
  assert.notEqual(atlasPatch.territoryColorMode, 'custom');

  const combo = randomizeStoryAppearanceCombo(
    { paletteId: 'archival', colorVibrancy: 'balanced', badgeStyle: 'tint' },
    () => 0.6,
  );
  assert.notEqual(combo.paletteId, 'archival');
  assert.notEqual(combo.colorVibrancy, 'balanced');
  assert.notEqual(combo.badgeStyle, 'tint');
});

test('Save Kind as Preset round-trip creates and updates cleanly without duplicates', () => {
  const sampleKind: Kind = {
    id: 'k_char',
    storyId: 's_1',
    name: 'Beyonder',
    plural: 'Beyonders',
    icon: 'sparkles',
    color: '#6D28D9',
    shape: 'diamond',
    sigil: '@',
    nature: 'physical',
    isGroup: false,
    linkable: true,
    isTimeline: false,
    isLocation: false,
    fields: [
      {
        id: 'f_seq',
        label: 'Sequence',
        type: 'text',
        choices: undefined as unknown as [],
        ordered: false,
        direction: 'lowest_first',
        entryKindId: null,
        tracked: true,
        showOnPeek: true,
        showOnCapture: true,
        groupBy: false,
        aiHint: '',
        archived: false,
      },
    ],
    statusFieldId: null,
    summaryFieldId: null,
    librarySubtitleFieldId: null,
    inactiveValues: [],
    roleOptions: [],
    captureLayout: [],
    sheetLayout: [],
    peekLayout: [],
    aiHint: '',
    sort: 0,
  };

  const preset1 = createUserKindPresetFromKind(sampleKind, 'Beyonder');
  assert.equal(preset1.label, 'Beyonder');
  assert.equal(preset1.kind.fields.length, 1);
  assert.equal(preset1.kind.color, '#6D28D9');

  const first = upsertUserKindPreset([], preset1);
  assert.equal(first.updated, false);
  assert.equal(first.presets.length, 1);

  // Modify kind color & re-save with same label (different case) -> updates existing instead of duplicating
  const preset2 = createUserKindPresetFromKind({ ...sampleKind, color: '#0F766E' }, 'beyonder');
  const second = upsertUserKindPreset(first.presets, preset2);
  assert.equal(second.updated, true);
  assert.equal(second.presets.length, 1);
  assert.equal(second.presets[0].id, first.presets[0].id);
  assert.equal(second.presets[0].kind.color, '#0F766E');
});
