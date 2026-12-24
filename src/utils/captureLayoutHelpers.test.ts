import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createStoryFromTemplate } from '../data/seedAndFixtures';
import {
  filterActiveLinksForCapture,
  filterAndGroupCaptureActions,
  getCompleteCaptureCatalog,
  selectCaptureActiveLinks,
} from './captureLayoutHelpers';

test('getCompleteCaptureCatalog surfaces both curated Quick actions and non-pinned fields/relations', () => {
  const created = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'Capture Catalog Test' });
  const charKind = {
    ...created.kinds[0],
    fields: [
      ...created.kinds[0].fields,
      {
        id: 'f_hidden_origin',
        label: 'Secret Origin',
        type: 'text' as const,
        choices: [],
        ordered: false,
        direction: 'lowest_first' as const,
        entryKindId: null,
        tracked: true,
        showOnPeek: false,
        showOnCapture: false,
        groupBy: false,
        aiHint: '',
        archived: false,
      },
    ],
  };

  const catalog = getCompleteCaptureCatalog(charKind, created.relationTypes, {
    allowQuotes: true,
    allowPortrait: true,
    allowEvents: true,
  });

  const secretOrigin = catalog.find((a) => a.id === 'field:f_hidden_origin');
  assert.ok(secretOrigin, 'non-showOnCapture field must exist in complete catalog');
  assert.equal(secretOrigin.pinned, false);

  const renameAction = catalog.find((a) => a.coreAction === 'rename');
  assert.ok(renameAction, 'Update Name (rename) action must be present in Identity & Media');
  assert.equal(renameAction.group, 'identity');

  // Quick mode hides unpinned Secret Origin, but reports hiddenCount > 0
  const quickView = filterAndGroupCaptureActions(catalog, { showAll: false, query: '' });
  assert.ok(quickView.hiddenCount >= 1);
  assert.equal(
    quickView.groups.some((g) => g.items.some((i) => i.id === 'field:f_hidden_origin')),
    false,
  );

  // Show All reveals Secret Origin cleanly inside Attributes & Fields
  const allView = filterAndGroupCaptureActions(catalog, { showAll: true, query: '' });
  const fieldsGroup = allView.groups.find((g) => g.group === 'fields');
  assert.ok(fieldsGroup?.items.some((i) => i.id === 'field:f_hidden_origin'));

  // Typing in filter searches across unpinned items even when showAll is false
  const searchView = filterAndGroupCaptureActions(catalog, { showAll: false, query: 'secret origin' });
  assert.equal(searchView.visibleCount, 1);
  assert.equal(searchView.groups[0].items[0].id, 'field:f_hidden_origin');
});

test('selectCaptureActiveLinks includes outgoing links and incoming undirected links only', () => {
  const links = [
    {
      direction: 'out' as const,
      rel: { name: 'Located In', reverseName: 'Contains', phrases: ['located in'], directed: true },
      other: { id: 'loc1', name: 'Sonia Sea' },
      link: { role: 'Captain' },
    },
    {
      direction: 'in' as const,
      rel: { name: 'Owns', reverseName: 'Owned By', phrases: ['owns'], directed: true },
      other: { id: 'char1', name: 'Klein Moretti' },
      link: {},
    },
    {
      direction: 'in' as const,
      rel: { name: 'Allied With', reverseName: 'Allied With', phrases: ['allied with'], directed: false },
      other: { id: 'char2', name: 'Audrey Hall' },
      link: { role: 'Tarot Club', note: 'Secret pact' },
    },
  ];

  const selected = selectCaptureActiveLinks(links);
  assert.equal(selected.length, 2);
  assert.deepEqual(
    selected.map((s) => s.other.id),
    ['loc1', 'char2'],
  );
});

test('filterActiveLinksForCapture searches target display names, relations, roles, and notes without capping at 8', () => {
  const many = Array.from({ length: 12 }, (_, idx) => ({
    direction: 'out' as const,
    rel: {
      name: idx === 10 ? 'Member Of' : 'Knows',
      reverseName: 'Known By',
      phrases: [idx === 10 ? 'member of' : 'knows'],
      directed: true,
    },
    other: { id: `e${idx}`, name: idx === 10 ? 'Tarot Club' : `Person ${idx}` },
    link: {
      role: idx === 10 ? 'The Hanged Man' : undefined,
      note: idx === 11 ? 'Met aboard Blue Avenger' : undefined,
    },
  }));

  // Empty query returns all 12 (never truncated to 8)
  assert.equal(filterActiveLinksForCapture(many, '').length, 12);

  // Filter by role
  const byRole = filterActiveLinksForCapture(many, 'hanged man');
  assert.equal(byRole.length, 1);
  assert.equal(byRole[0].other.id, 'e10');

  // Filter by relation phrase
  const byRel = filterActiveLinksForCapture(many, 'member of');
  assert.equal(byRel.length, 1);
  assert.equal(byRel[0].other.id, 'e10');

  // Filter by note
  const byNote = filterActiveLinksForCapture(many, 'blue avenger');
  assert.equal(byNote.length, 1);
  assert.equal(byNote[0].other.id, 'e11');

  // Filter by renamed display name via resolver
  const byRenamed = filterActiveLinksForCapture(many, 'gehrman', (id, fallback) =>
    id === 'e3' ? 'Gehrman Sparrow' : fallback,
  );
  assert.equal(byRenamed.length, 1);
  assert.equal(byRenamed[0].other.id, 'e3');
});

