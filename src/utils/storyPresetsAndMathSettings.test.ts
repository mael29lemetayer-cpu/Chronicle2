import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_TEMPLATES } from '../templates/builtinTemplates';
import { createInitialDatabase } from '../data/seedAndFixtures';
import {
  createCustomBlankStoryPreset,
  createStoryPresetFromStory,
  createUserKindPresetFromKind,
  orderTemplatesBlankFirst,
} from './storyPresets';
import {
  ensureMathSettings,
  expandConsoleMacro,
  getAuditThresholds,
  importLearnedPhrasesByRelationName,
} from './mathSettings';
import { buildActiveLinkIndex } from './linkIndex';
import { createEmptyMathMemory, teachPhraseToRelation } from './mathLearning';

test('orderTemplatesBlankFirst always puts Blank first, user presets next, built-in starters last', () => {
  const customPreset = createCustomBlankStoryPreset({ name: 'My Noir Detective Preset' });
  const ordered = orderTemplatesBlankFirst(BUILTIN_TEMPLATES, [customPreset]);

  assert.equal(ordered.blankTemplate?.id, 'tpl_blank');
  assert.equal(ordered.allOrdered[0].id, 'tpl_blank');
  assert.equal(ordered.allOrdered[1].id, customPreset.id);
  assert.ok(ordered.builtinStarterTemplates.length > 0);
  assert.ok(ordered.builtinStarterTemplates.every((t) => t.id !== 'tpl_blank'));
});

test('createStoryPresetFromStory and createUserKindPresetFromKind snapshot reusable structure cleanly', () => {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);

  const preset = createStoryPresetFromStory({
    story,
    kinds,
    relationTypes: rels,
    name: 'Mystery World Blueprint',
    description: 'My reusable occult mystery setup',
  });

  assert.equal(preset.builtIn, false);
  assert.equal(preset.name, 'Mystery World Blueprint');
  assert.equal(preset.kinds.length, kinds.length);
  assert.equal(preset.kinds[0]?.name, kinds[0]?.name);

  const kp = createUserKindPresetFromKind(kinds[0], 'Reusable Character');
  assert.equal(kp.label, 'Reusable Character');
  assert.equal(kp.kind.name, kinds[0].name);
});

test('expandConsoleMacro expands exact, positional ($1), and rest ($*) triggers', () => {
  const macros = [
    { id: 'm1', trigger: 'cast', command: 'list Character where Status = Alive' },
    { id: 'm2', trigger: 'squad', command: 'who is in $*' },
    { id: 'm3', trigger: 'linkpath', command: 'path between $1 and $2' },
  ];

  assert.equal(expandConsoleMacro('cast', macros).expanded, 'list Character where Status = Alive');
  assert.equal(expandConsoleMacro('squad Nighthawks', macros).expanded, 'who is in Nighthawks');
  assert.equal(expandConsoleMacro('linkpath Klein Dunn', macros).expanded, 'path between Klein Dunn'.replace('Klein Dunn', 'Klein and Dunn'));
  assert.equal(expandConsoleMacro('orphans', macros).matchedMacro, null);
});

test('getAuditThresholds scales strictly from strict -> balanced -> exploratory and importLearnedPhrasesByRelationName transfers weights', () => {
  const strict = getAuditThresholds('strict');
  const balanced = getAuditThresholds('balanced');
  const exploratory = getAuditThresholds('exploratory');

  assert.ok(strict.duplicateNameSim > balanced.duplicateNameSim);
  assert.ok(balanced.duplicateNameSim > exploratory.duplicateNameSim);
  assert.ok(strict.linkPredMinShared >= balanced.linkPredMinShared);
  assert.equal(ensureMathSettings({ autoAcceptThreshold: 120 }).autoAcceptThreshold, 99);

  const srcMem = teachPhraseToRelation(createEmptyMathMemory(), 'mentored', 'rel_a');
  const { nextMemory, importedCount } = importLearnedPhrasesByRelationName(
    createEmptyMathMemory(),
    srcMem,
    new Map([['rel_a', 'mentor of']]),
    new Map([['mentor of', 'rel_b']]),
  );
  assert.ok(importedCount >= 1);
  assert.ok((nextMemory.tokenRelationWeights['mentored']?.['rel_b'] ?? 0) > 1);
});

test('buildActiveLinkIndex builds neighborsByEntryId symmetrically without self-loops', () => {
  const idx = buildActiveLinkIndex([
    {
      interval: {
        id: 'l1',
        opId: 'op1',
        statementId: 'st1',
        fromId: 'e1',
        toId: 'e2',
        relationTypeId: 'r1',
        start: 1,
        startSeq: 1,
        end: null,
        endSeq: null,
        endOpId: null,
        certaintyTimeline: [{ chapter: 1, seq: 1, certainty: 'confirmed' }],
      },
      fromId: 'e1',
      toId: 'e2',
      relationTypeId: 'r1',
      certainty: 'confirmed',
    },
    {
      interval: {
        id: 'l2',
        opId: 'op2',
        statementId: 'st2',
        fromId: 'e1',
        toId: 'e1',
        relationTypeId: 'r1',
        start: 1,
        startSeq: 2,
        end: null,
        endSeq: null,
        endOpId: null,
        certaintyTimeline: [{ chapter: 1, seq: 2, certainty: 'confirmed' }],
      },
      fromId: 'e1',
      toId: 'e1',
      relationTypeId: 'r1',
      certainty: 'confirmed',
    },
  ]);

  assert.deepEqual(Array.from(idx.neighborsByEntryId.get('e1') ?? []), ['e2']);
  assert.deepEqual(Array.from(idx.neighborsByEntryId.get('e2') ?? []), ['e1']);
});
