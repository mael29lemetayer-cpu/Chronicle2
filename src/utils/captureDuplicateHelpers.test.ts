import test from 'node:test';
import assert from 'node:assert/strict';
import type { BatchEntryDraft, BatchLinkDraft } from '../engine/workspaceHelpers';
import {
  cloneBatchEntryRow,
  extractFormulaSubject,
  swapFormulaSubject,
} from './captureDuplicateHelpers';

test('extracts and swaps leading formula subjects across direct and function forms', () => {
  const s1 = extractFormulaSubject('@[Ogata Hyakunosuke] +#[7th Division] as "Sniper"');
  assert.deepEqual(s1, {
    sigil: '@',
    name: 'Ogata Hyakunosuke',
    rawToken: '@[Ogata Hyakunosuke]',
  });

  const swapped1 = swapFormulaSubject(
    '@[Ogata Hyakunosuke] +#[7th Division] as "Sniper"',
    'Tsukishima Hajime',
  );
  assert.equal(swapped1, '@[Tsukishima Hajime] +#[7th Division] as "Sniper"');

  const swappedSingleWord = swapFormulaSubject('@Asirpa.status = Alive', 'Shiraishi');
  assert.equal(swappedSingleWord, '@Shiraishi.status = Alive');

  const swappedFn = swapFormulaSubject(
    'QUOTE(@[Ogata Hyakunosuke], "A sniper never misses")',
    'Vasily',
  );
  assert.equal(swappedFn, 'QUOTE(@Vasily, "A sniper never misses")');

  const swappedMaybe = swapFormulaSubject(
    'maybe @[Ogata Hyakunosuke] +#[Hijikata Faction]',
    'Usami Tokishige',
  );
  assert.equal(swappedMaybe, 'maybe @[Usami Tokishige] +#[Hijikata Faction]');
});

test('clones batch entry row directly below with cleared name and copied fields and outgoing links', () => {
  const drafts: BatchEntryDraft[] = [
    {
      tempId: 'd1',
      isExisting: false,
      kindId: 'k_char',
      name: 'Koito Otonoshin',
      description: '7th Division soldier',
      aliases: ['Lt. Koito'],
      fields: { status: 'Alive', combat_tier: 'Elite' },
      entryFieldRefs: { heritage: 'e_wajin' },
      quotes: ['For the 7th Division!'],
      notes: ['Trained in Kagoshima'],
      renameTo: 'Should Not Copy',
      unlinks: [{ id: 'u1', relationTypeId: 'rel_member', targetEntryId: 'e_old' }],
      suspected: false,
    },
    {
      tempId: 'd2',
      isExisting: false,
      kindId: 'k_char',
      name: 'Other',
      description: '',
      aliases: [],
      fields: {},
      entryFieldRefs: {},
      suspected: false,
    },
  ];
  const links: BatchLinkDraft[] = [
    {
      id: 'l1',
      fromRef: 'tmp:d1',
      relationTypeId: 'rel_member',
      toRef: 'ent:e_7th',
      role: 'Officer',
      suspected: false,
    },
    {
      id: 'l2',
      fromRef: 'tmp:d2',
      relationTypeId: 'rel_member',
      toRef: 'ent:e_other',
      role: 'Scout',
      suspected: false,
    },
  ];

  let nextId = 10;
  const res = cloneBatchEntryRow({
    drafts,
    links,
    sourceTempId: 'd1',
    newTempId: 'd_clone',
    makeLinkId: () => `l_${nextId++}`,
  });

  assert.equal(res.drafts.length, 3);
  assert.equal(res.drafts[1].tempId, 'd_clone');
  assert.equal(res.drafts[1].name, '');
  assert.equal(res.drafts[1].description, '7th Division soldier');
  assert.deepEqual(res.drafts[1].fields, { status: 'Alive', combat_tier: 'Elite' });
  assert.deepEqual(res.drafts[1].entryFieldRefs, { heritage: 'e_wajin' });
  assert.deepEqual(res.drafts[1].quotes, ['For the 7th Division!']);
  assert.deepEqual(res.drafts[1].notes, ['Trained in Kagoshima']);
  assert.equal(res.drafts[1].renameTo, '');
  assert.deepEqual(res.drafts[1].unlinks, []);

  // Outgoing link cloned for d_clone without touching d1 or d2
  assert.equal(res.links.length, 3);
  const clonedLink = res.links.find((l) => l.fromRef === 'tmp:d_clone');
  assert.ok(clonedLink);
  assert.equal(clonedLink!.toRef, 'ent:e_7th');
  assert.equal(clonedLink!.role, 'Officer');
});
