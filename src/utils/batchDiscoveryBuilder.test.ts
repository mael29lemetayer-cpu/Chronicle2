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

test('buildEnhancedBatchFormulas emits Tap-parity profile ops (quotes, notes, rename+alias, unlinks, shared note) and compiles cleanly', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const charKind = kinds.find((k) => k.sigil === '@')!;
  const existingChar = entries.find((e) => e.kindId === charKind.id)!;
  const memberRel = rels.find((r) => r.id === story.roleMap.membership) ?? rels[0];
  const groupKind = kinds.find((k) => k.isGroup) ?? kinds[0];
  const existingGroup = entries.find((e) => e.kindId === groupKind.id)!;

  const result = buildEnhancedBatchFormulas({
    drafts: [
      {
        tempId: 'd_new',
        isExisting: false,
        kindId: charKind.id,
        name: 'Aurelius Vance',
        description: 'Archivist of the northern spire',
        aliases: ['The Quiet Quill'],
        fields: {},
        quotes: ['Records outlive kings.'],
        notes: ['First spotted at the grand library.'],
      },
      {
        tempId: 'd_exist',
        isExisting: true,
        existingEntryId: existingChar.id,
        kindId: existingChar.kindId,
        name: existingChar.name,
        description: 'Updated profile summary',
        aliases: ['New Epithet'],
        fields: {},
        quotes: ['We move at dawn.'],
        notes: ['Confirmed ally in this chapter.'],
        renameTo: `${existingChar.name} Reborn`,
        renameKeepAlias: true,
        unlinks: [
          {
            id: 'ul_1',
            relationTypeId: memberRel.id,
            targetEntryId: existingGroup.id,
          },
        ],
      },
    ],
    links: [
      {
        id: 'lk_1',
        fromRef: 'tmp:d_new',
        relationTypeId: memberRel.id,
        toRef: `ent:${existingGroup.id}`,
        role: 'Scribe',
        note: 'Recruited silently',
      },
      {
        id: 'lk_2',
        fromRef: 'tmp:d_new',
        relationTypeId: memberRel.id,
        toRef: `ent:${existingGroup.id}`,
        role: '',
        mode: 'unlink',
      },
    ],
    scene: {
      sharedNote: 'Present during the midnight council',
    },
    kinds,
    relationTypes: rels,
    entries,
  });

  const formulas = result.items.map((i) => i.formula);
  assert.ok(formulas.some((f) => f.includes('QUOTE(@[Aurelius Vance], "Records outlive kings.")')));
  assert.ok(formulas.some((f) => f.includes('NOTE(@[Aurelius Vance], "First spotted at the grand library.")')));
  assert.ok(formulas.some((f) => f.includes('NOTE(@[Aurelius Vance], "Present during the midnight council")')));
  assert.ok(formulas.some((f) => f.includes(`RENAME(`) && f.includes(`${existingChar.name} Reborn`)));
  assert.ok(formulas.some((f) => f.includes(`ALIAS(`) && f.includes(existingChar.name)));
  assert.ok(formulas.filter((f) => f.startsWith('UNLINK(')).length >= 2);

  // Verify the rename formula comes AFTER links/notes so references resolve cleanly
  const renameIdx = formulas.findIndex((f) => f.startsWith('RENAME('));
  const lastNoteIdx = formulas.reduce((acc, f, idx) => (f.startsWith('NOTE(') ? idx : acc), -1);
  assert.ok(renameIdx > lastNoteIdx, 'RENAME should emit after notes/links');

  const plan = compileFormulas(formulas.join('\n'), {
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    defaultChapter: Math.max(1, index.maxChapter + 1),
  });
  assert.equal(plan.hasErrors, false, `Unexpected compile errors: ${JSON.stringify(plan.diagnostics)}`);
});

