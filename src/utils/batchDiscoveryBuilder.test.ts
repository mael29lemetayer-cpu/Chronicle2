import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex } from '../engine/storyIndex';
import { compileFormulas } from '../engine/formulaEngine';
import { buildEnhancedBatchFormulas } from './batchDiscoveryBuilder';
import type { Kind } from '../types/chronicle';

test('buildEnhancedBatchFormulas supports batch-created location + custom timeline kind and compiles cleanly', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const baseKinds = db.kinds.filter((k) => k.storyId === story.id);
  const customBattleKind: Kind = {
    ...baseKinds.find((k) => k.isTimeline)!,
    id: 'k_custom_gathering',
    name: 'Gathering',
    plural: 'Gatherings',
    sigil: '£',
    isTimeline: true,
  };
  const kinds = [...baseKinds, customBattleKind];
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const charKind = kinds.find((k) => k.sigil === '@')!;
  const locKind = kinds.find((k) => k.sigil === '%')!;

  const result = buildEnhancedBatchFormulas({
    drafts: [
      {
        tempId: 'd_bar',
        isExisting: false,
        kindId: locKind.id,
        name: 'Bravehearts Bar',
        description: 'Backlund underground bar',
        aliases: [],
        fields: {},
      },
      {
        tempId: 'd_sharron',
        isExisting: false,
        kindId: charKind.id,
        name: 'Sharron',
        description: 'Mysterious bodyguard',
        aliases: [],
        fields: {},
      },
    ],
    links: [],
    scene: {
      eventEnabled: true,
      eventKindId: customBattleKind.id,
      eventTitle: 'First Backlund Beyonder Gathering',
      eventPlaceRef: 'tmp:d_bar',
      eventTimeLabel: 'Late night',
    },
    kinds,
    relationTypes: rels,
    entries,
  });

  assert.equal(result.missingEventTitle, false);
  const eventLine = result.items.find((i) => i.formula.startsWith('EVENT('));
  assert.ok(eventLine, 'Expected EVENT formula');
  assert.ok(eventLine.formula.includes('kind: "Gathering"'));
  assert.ok(eventLine.formula.includes('at: %[Bravehearts Bar]'));
  assert.ok(eventLine.formula.includes('@Sharron'));
  assert.ok(!eventLine.formula.includes(', %[Bravehearts Bar],'), 'Location should not be duplicated as participant');

  const script = result.items.map((i) => i.formula).join('\n');
  const plan = compileFormulas(script, {
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    defaultChapter: 215,
  });
  assert.equal(plan.hasErrors, false, `Unexpected compile errors: ${JSON.stringify(plan.diagnostics)}`);
});

test('buildEnhancedBatchFormulas flags missingEventTitle when location/time is set without title', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id);
  const locKind = kinds.find((k) => k.sigil === '%')!;

  const result = buildEnhancedBatchFormulas({
    drafts: [
      {
        tempId: 'd_bar',
        isExisting: false,
        kindId: locKind.id,
        name: 'Bravehearts Bar',
        description: '',
        aliases: [],
        fields: {},
      },
    ],
    links: [],
    scene: {
      eventEnabled: true,
      eventTitle: '   ',
      eventPlaceRef: 'tmp:d_bar',
    },
    kinds,
    relationTypes: rels,
    entries,
  });

  assert.equal(result.missingEventTitle, true);
  assert.equal(
    result.items.some((i) => i.formula.startsWith('EVENT(')),
    false,
  );
});
