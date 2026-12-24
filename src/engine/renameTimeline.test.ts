import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, LogOp, RelationType, Story } from '../types/chronicle';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createStoryFromTemplate } from '../data/seedAndFixtures';
import {
  buildStoryIndex,
  getEntryNameAt,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
} from './storyIndex';
import { compileFormulas } from './formulaEngine';
import { buildPreviouslyOnRecap } from '../utils/temporalAnalytics';

const created = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'Golden Kamuy' });
const story: Story = {
  ...created.story,
  id: 'st_gk',
  readingChapter: 45,
  viewChapter: 45,
};

const charKind = {
  ...created.kinds[0],
  id: 'k_char',
  storyId: 'st_gk',
  name: 'Character',
  plural: 'Characters',
  sigil: '@',
};

const entries: Entry[] = [
  {
    id: 'e_wilk',
    storyId: 'st_gk',
    kindId: 'k_char',
    name: 'Faceless Prisoner',
    pinned: false,
    minor: false,
    createdAt: 1,
    deletedAt: null,
  },
];

const relationTypes: RelationType[] = [];

const makeOp = (partial: Partial<LogOp> & Pick<LogOp, 'id' | 'chapter' | 'seq' | 'op' | 'entryId'>): LogOp => ({
  storyId: 'st_gk',
  sub: 0,
  batchId: 'b1',
  statementId: 's1',
  targetId: null,
  payload: {},
  source: 'text',
  formulaText: '',
  createdAt: 1,
  editedAt: null,
  deletedAt: null,
  ...partial,
});

test('RENAME timeline is strictly spoiler-safe across chapters', () => {
  const logs: LogOp[] = [
    makeOp({ id: 'op1', chapter: 1, seq: 1, op: 'NEW', entryId: 'e_wilk' }),
    makeOp({
      id: 'op2',
      chapter: 25,
      seq: 2,
      op: 'RENAME',
      entryId: 'e_wilk',
      payload: { name: 'Nopperabo', note: 'Known moniker in Abashiri', certainty: 'confirmed' },
    }),
    makeOp({
      id: 'op3',
      chapter: 45,
      seq: 3,
      op: 'RENAME',
      entryId: 'e_wilk',
      payload: { name: 'Wilk', note: 'True name revealed', certainty: 'confirmed' },
    }),
  ];

  const index = buildStoryIndex('st_gk', logs, relationTypes);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map([[charKind.id, charKind]]);

  // At Ch 10: still Faceless Prisoner, zero future names leaked
  const snap10 = getEntrySnapshot(index, entriesById, kindsById, 'e_wilk', 10);
  assert.ok(snap10);
  assert.equal(snap10.name, 'Faceless Prisoner');
  assert.equal(snap10.entry.name, 'Faceless Prisoner');
  assert.equal(snap10.nameHistory.length, 0);
  assert.equal(getEntryNameAt(index, entriesById, 'e_wilk', 10), 'Faceless Prisoner');

  // At Ch 25: Nopperabo, Wilk still hidden
  const snap25 = getEntrySnapshot(index, entriesById, kindsById, 'e_wilk', 25);
  assert.ok(snap25);
  assert.equal(snap25.name, 'Nopperabo');
  assert.equal(snap25.entry.name, 'Nopperabo');
  assert.equal(snap25.nameHistory.length, 1);
  assert.equal(getEntryNameAt(index, entriesById, 'e_wilk', 25), 'Nopperabo');

  // At Ch 45: Wilk with full 2-step history
  const snap45 = getEntrySnapshot(index, entriesById, kindsById, 'e_wilk', 45);
  assert.ok(snap45);
  assert.equal(snap45.name, 'Wilk');
  assert.equal(snap45.entry.name, 'Wilk');
  assert.equal(snap45.nameHistory.length, 2);
  assert.equal(snap45.nameHistory[1].value, 'Wilk');

  // getVisibleEntrySnapshots carries chapter-accurate name
  const vis25 = getVisibleEntrySnapshots(index, entries, [charKind], 25);
  assert.equal(vis25[0].entry.name, 'Nopperabo');

  // Previously On recap surfaces the name reveal between Ch 20 and Ch 30
  const recap = buildPreviouslyOnRecap(story, index, entries, [charKind], relationTypes, 20, 30);
  assert.ok(
    recap.fieldChanges.some(
      (fc) => fc.fieldLabel === 'Name' && fc.before === 'Faceless Prisoner' && fc.after === 'Nopperabo',
    ),
  );
});

test('RENAME respects hideTheories for suspected name changes', () => {
  const logs: LogOp[] = [
    makeOp({ id: 'op1', chapter: 1, seq: 1, op: 'NEW', entryId: 'e_wilk' }),
    makeOp({
      id: 'op2',
      chapter: 20,
      seq: 2,
      op: 'RENAME',
      entryId: 'e_wilk',
      payload: { name: 'Wilk', certainty: 'suspected' },
    }),
  ];

  const index = buildStoryIndex('st_gk', logs, relationTypes);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map([[charKind.id, charKind]]);

  const withTheories = getEntrySnapshot(index, entriesById, kindsById, 'e_wilk', 25, { hideTheories: false });
  assert.equal(withTheories?.name, 'Wilk');

  const withoutTheories = getEntrySnapshot(index, entriesById, kindsById, 'e_wilk', 25, { hideTheories: true });
  assert.equal(withoutTheories?.name, 'Faceless Prisoner');
  assert.equal(getEntryNameAt(index, entriesById, 'e_wilk', 25, { hideTheories: true }), 'Faceless Prisoner');
});

test('formulaEngine compiles RENAME canonical & natural shorthand and resolves new names in-batch', () => {
  const logs: LogOp[] = [makeOp({ id: 'op1', chapter: 1, seq: 1, op: 'NEW', entryId: 'e_wilk' })];
  const index = buildStoryIndex('st_gk', logs, relationTypes);

  const plan = compileFormulas(
    [
      'Ch 25: "Abashiri Rumors"',
      '@"Faceless Prisoner" renamed to "Nopperabo" note "Prison legend"',
      '@Nopperabo: "Mastermind behind the tattooed skins."',
      'Ch 45: "Truth Revealed"',
      'RENAME(@Nopperabo, "Wilk", note: "Asirpa father")',
    ].join('\n'),
    {
      story,
      kinds: [charKind],
      relationTypes,
      entries,
      index,
      defaultChapter: 1,
    },
  );

  assert.equal(plan.hasErrors, false);
  const renameOps = plan.statements.flatMap((s) => s.ops).filter((o) => o.op === 'RENAME');
  assert.equal(renameOps.length, 2);
  assert.equal(renameOps[0].entryId, 'e_wilk');
  assert.equal(renameOps[0].chapter, 25);
  assert.equal(renameOps[0].payload.name, 'Nopperabo');
  assert.equal(renameOps[1].entryId, 'e_wilk');
  assert.equal(renameOps[1].chapter, 45);
  assert.equal(renameOps[1].payload.name, 'Wilk');
  // No duplicate stub created when referencing @Nopperabo on line 3!
  assert.equal(plan.stubEntries.length, 0);
});
