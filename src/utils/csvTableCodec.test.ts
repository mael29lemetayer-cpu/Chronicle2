import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, Kind } from '../types/chronicle';
import { KIND_PRESETS } from '../templates/builtinTemplates';
import {
  autoMapCsvHeaders,
  buildCsvImportPreview,
  csvPreviewToBatchDrafts,
  csvPreviewToFormulas,
  parseCsv,
  stringifyCsv,
} from './csvTableCodec';

const sampleKind: Kind = {
  ...KIND_PRESETS[0].kind,
  id: 'k_char',
  storyId: 's1',
  name: 'Character',
  plural: 'Characters',
  sigil: '@',
  color: '#4F46E5',
  icon: 'user',
  sort: 0,
  fields: [
    {
      id: 'status',
      label: 'Status',
      type: 'choice',
      choices: [{ value: 'Alive' }, { value: 'Deceased' }],
      ordered: false,
      direction: 'lowest_first',
      entryKindId: null,
      tracked: true,
      showOnPeek: true,
      showOnCapture: true,
      groupBy: true,
      aiHint: '',
      archived: false,
    },
    {
      id: 'tags',
      label: 'Traits',
      type: 'list',
      choices: [],
      ordered: false,
      direction: 'lowest_first',
      entryKindId: null,
      tracked: true,
      showOnPeek: false,
      showOnCapture: true,
      groupBy: false,
      aiHint: '',
      archived: false,
    },
  ],
};

test('stringifyCsv and parseCsv handle quoted commas, escaped quotes, and multiline cells', () => {
  const csv = stringifyCsv(
    ['Name', 'Description', 'Quote'],
    [
      ['Sugimoto, Saichi', 'Veteran "Immortal" soldier', 'Line 1\nLine 2'],
      ['Asirpa', 'Ainu hunter', 'Hinna'],
    ],
  );
  const parsed = parseCsv(csv);
  assert.deepEqual(parsed.headers, ['Name', 'Description', 'Quote']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0][0], 'Sugimoto, Saichi');
  assert.equal(parsed.rows[0][1], 'Veteran "Immortal" soldier');
  assert.equal(parsed.rows[0][2], 'Line 1\nLine 2');
  assert.equal(parsed.rows[1][0], 'Asirpa');
});

test('autoMapCsvHeaders, buildCsvImportPreview, and formula/batch conversion match existing vs new entries', () => {
  const csv = [
    'Name,Aliases,Status,Traits,Description,Note',
    'Sugimoto,"Immortal; Soldier",Alive,"Brave; Stubborn","Main protagonist","Met Asirpa"',
    'Shiraishi,"Escape King",Alive,"Agile","Convict",""',
  ].join('\n');

  const parsed = parseCsv(csv);
  const mapping = autoMapCsvHeaders(parsed.headers, sampleKind);
  assert.equal(mapping[0], 'name');
  assert.equal(mapping[1], 'aliases');
  assert.equal(mapping[2], 'field:status');
  assert.equal(mapping[3], 'field:tags');
  assert.equal(mapping[4], 'description');
  assert.equal(mapping[5], 'note');

  const existingEntries: Entry[] = [
    {
      id: 'e_sugi',
      storyId: 's1',
      kindId: 'k_char',
      name: 'Sugimoto',
      pinned: false,
      minor: false,
      createdAt: 1,
      deletedAt: null,
    },
  ];

  const preview = buildCsvImportPreview({
    rows: parsed.rows,
    mapping,
    kind: sampleKind,
    existingEntries,
  });

  assert.equal(preview.length, 2);
  assert.equal(preview[0].matchedEntry?.id, 'e_sugi');
  assert.equal(preview[1].matchedEntry, null);

  const drafts = csvPreviewToBatchDrafts(preview, sampleKind);
  assert.equal(drafts[0].isExisting, true);
  assert.equal(drafts[0].existingEntryId, 'e_sugi');
  assert.equal(drafts[1].isExisting, false);

  const formulas = csvPreviewToFormulas(preview, sampleKind);
  assert.equal(formulas.includes('DESC(@Sugimoto, "Main protagonist")'), true);
  assert.equal(formulas.includes('NEW(@Shiraishi, "Convict")'), true);
  assert.equal(formulas.includes('@Shiraishi.status = "Alive"'), true);
  assert.equal(formulas.includes('@Sugimoto.tags += "Brave"'), true);
  assert.equal(formulas.includes('NOTE(@Sugimoto, "Met Asirpa")'), true);
});
