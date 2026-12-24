import test from 'node:test';
import assert from 'node:assert/strict';
import type { EntrySnapshot, Kind } from '../types/chronicle';
import {
  extractActiveBulkSegment,
  filterSearchableOptions,
  findSimilarEntries,
  type SearchableSelectOption,
} from './entryMatchHelpers';

function makeKind(id: string, name: string, sigil: string): Kind {
  return {
    id,
    storyId: 's1',
    name,
    plural: `${name}s`,
    sigil,
    color: '#4F46E5',
    icon: 'user',
    shape: 'circle',
    nature: 'physical',
    linkable: true,
    isGroup: false,
    isTimeline: false,
    fields: [],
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
}

function makeSnapshot(
  id: string,
  name: string,
  kind: Kind,
  aliases: string[] = [],
): EntrySnapshot {
  return {
    entry: {
      id,
      storyId: 's1',
      kindId: kind.id,
      name,
      minor: false,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
    },
    kind,
    visible: true,
    firstSeen: 1,
    lastSeen: 1,
    status: 'Alive',
    statusColor: '#16A34A',
    statusInactive: false,
    description: '',
    descriptionHistory: [],
    fields: {},
    aliases: aliases.map((a) => ({ name: a, firstSeen: 1 })),
    outgoingLinks: [],
    incomingLinks: [],
    quotes: [],
    notes: [],
    appearances: [1],
  } as unknown as EntrySnapshot;
}

test('findSimilarEntries ranks exact name, exact alias, prefix, and substring matches accurately', () => {
  const charKind = makeKind('k_char', 'Character', '@');
  const locKind = makeKind('k_loc', 'Location', '%');
  const snaps = [
    makeSnapshot('e1', 'Klein', charKind, ['Klein Moretti', 'Zhou Mingrui', 'The Fool']),
    makeSnapshot('e2', 'Klein Street', locKind),
    makeSnapshot('e3', 'Old Neil', charKind),
    makeSnapshot('e4', 'Leonard Mitchell', charKind, ['Poet']),
  ];

  // Exact match wins over prefix match
  const exact = findSimilarEntries('klein', snaps, { preferredKindId: 'k_char' });
  assert.equal(exact[0]?.snapshot.entry.id, 'e1');
  assert.equal(exact[0]?.matchType, 'exact');
  assert.equal(exact[1]?.snapshot.entry.id, 'e2');
  assert.equal(exact[1]?.matchType, 'partial');

  // Alias match finds Klein via "The Fool"
  const byAlias = findSimilarEntries('The Fool', snaps);
  assert.equal(byAlias.length, 1);
  assert.equal(byAlias[0].snapshot.entry.id, 'e1');
  assert.equal(byAlias[0].matchType, 'alias');
  assert.equal(byAlias[0].matchedAlias, 'The Fool');

  // Exclude entry ID works
  const excluded = findSimilarEntries('klein', snaps, { excludeEntryId: 'e1' });
  assert.equal(excluded.length, 1);
  assert.equal(excluded[0].snapshot.entry.id, 'e2');
});

test('extractActiveBulkSegment returns trailing name after comma', () => {
  assert.equal(extractActiveBulkSegment('Old Neil, Klei'), 'Klei');
  assert.equal(extractActiveBulkSegment('Dunn, '), '');
  assert.equal(extractActiveBulkSegment('  Audrey '), 'Audrey');
});

test('filterSearchableOptions searches label, sublabel, and aliases with prefix priority', () => {
  const opts: SearchableSelectOption[] = [
    { value: '1', label: 'Backlund', sublabel: 'Location', keywords: ['Capital'] },
    { value: '2', label: 'Blackthorn Security', sublabel: 'Location', keywords: ['Nighthawks HQ'] },
    { value: '3', label: 'Klein', sublabel: 'Character', keywords: ['Zhou Mingrui', 'The Fool'] },
  ];

  const fool = filterSearchableOptions(opts, 'fool');
  assert.equal(fool.length, 1);
  assert.equal(fool[0].value, '3');

  const loc = filterSearchableOptions(opts, 'location');
  assert.equal(loc.length, 2);

  const b = filterSearchableOptions(opts, 'bl');
  assert.equal(b[0].value, '2');
});
