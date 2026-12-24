import test from 'node:test';
import assert from 'node:assert/strict';
import type { EntrySnapshot, Kind } from '../types/chronicle';
import {
  DEFAULT_LIBRARY_SEARCH_PREFS,
  filterAndRankLibrarySnapshots,
  type LibrarySearchPrefs,
} from './librarySearch';

const mockKind: Kind = {
  id: 'k_char',
  storyId: 's1',
  name: 'Character',
  plural: 'Characters',
  sigil: '@',
  color: '#4F46E5',
  icon: 'User',
  shape: 'circle',
  nature: 'physical',
  isGroup: false,
  linkable: true,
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

function makeSnap(opts: {
  id: string;
  name: string;
  description?: string;
  aliases?: string[];
  fields?: Record<string, string>;
  pinned?: boolean;
  lastSeen?: number;
}): EntrySnapshot {
  const fieldsObj: EntrySnapshot['fields'] = {};
  for (const [k, v] of Object.entries(opts.fields ?? {})) {
    fieldsObj[k] = { value: v, certainty: 'confirmed', history: [] };
  }
  return {
    entry: {
      id: opts.id,
      storyId: 's1',
      kindId: mockKind.id,
      name: opts.name,
      pinned: Boolean(opts.pinned),
      minor: false,
      createdAt: 1,
      deletedAt: null,
    },
    kind: mockKind,
    exists: true,
    name: opts.name,
    nameHistory: [],
    firstSeen: 1,
    lastSeen: opts.lastSeen ?? 1,
    description: opts.description ?? '',
    descriptionHistory: [],
    aliases: (opts.aliases ?? []).map((name, i) => ({
      name,
      chapter: 1,
      logId: `al_${i}`,
      seq: i,
      opId: `op_${i}`,
      statementId: `st_${i}`,
      certainty: 'confirmed',
    })),
    fields: fieldsObj,
    listFields: {},
    status: null,
    statusInactive: false,
    summary: '',
    pictureId: null,
    quotes: [],
    logNotes: [],
    mergedFromIds: [],
  };
}

test('typing "Loen" surfaces "Loen Kingdom" first even when another entry is pinned and mentions Loen in description', () => {
  const snapshots = [
    makeSnap({
      id: 'klein',
      name: 'Klein Moretti',
      description: 'Born in Tingen, Loen Kingdom.',
      pinned: true,
      lastSeen: 200,
    }),
    makeSnap({
      id: 'bank',
      name: 'Central Bank of Loen',
      description: 'National bank.',
      lastSeen: 150,
    }),
    makeSnap({
      id: 'loen',
      name: 'Loen Kingdom',
      description: 'Major nation in the Northern Continent.',
      pinned: false,
      lastSeen: 50,
    }),
    makeSnap({
      id: 'alger',
      name: 'Alger Wilson',
      description: 'Sailor.',
      fields: { nation: 'Loen' },
      lastSeen: 190,
    }),
  ];

  const ranked = filterAndRankLibrarySnapshots({
    snapshots,
    selectedKindId: null,
    hideInactive: false,
    hideMinor: false,
    pinnedOnly: false,
    filterText: 'Loen',
    searchPrefs: DEFAULT_LIBRARY_SEARCH_PREFS,
    sortMode: 'on_stage',
    viewChapter: 200,
  });

  assert.deepEqual(
    ranked.map((s) => s.entry.id),
    ['loen', 'bank', 'klein', 'alger'],
  );
});

test('scope "title_only" excludes description and alias matches', () => {
  const snapshots = [
    makeSnap({ id: 'loen', name: 'Loen Kingdom' }),
    makeSnap({ id: 'klein', name: 'Klein', description: 'Lives in Loen Kingdom' }),
    makeSnap({ id: 'alias', name: 'Backlund', aliases: ['Loen Capital'] }),
  ];

  const prefs: LibrarySearchPrefs = {
    scope: 'title_only',
    matchStyle: 'contains',
    orderMode: 'relevance',
  };

  const res = filterAndRankLibrarySnapshots({
    snapshots,
    selectedKindId: null,
    hideInactive: false,
    hideMinor: false,
    pinnedOnly: false,
    filterText: 'Loen',
    searchPrefs: prefs,
    sortMode: 'az',
    viewChapter: 100,
  });

  assert.deepEqual(
    res.map((s) => s.entry.id),
    ['loen'],
  );
});

test('scope "deep" searches linked entry notes while "title_description" ignores fields and notes', () => {
  const snapshots = [
    makeSnap({ id: 'a', name: 'Dunn Smith', description: 'Nighthawk captain' }),
    makeSnap({ id: 'b', name: 'Leonard', fields: { pathway: 'Sleepless' } }),
  ];
  const notesMap = new Map<string, string[]>([
    ['a', ['Investigated the Antigonus notebook in secret']],
  ]);

  const deepRes = filterAndRankLibrarySnapshots({
    snapshots,
    selectedKindId: null,
    hideInactive: false,
    hideMinor: false,
    pinnedOnly: false,
    filterText: 'Antigonus',
    searchPrefs: { scope: 'deep', matchStyle: 'contains', orderMode: 'relevance' },
    sortMode: 'az',
    viewChapter: 100,
    noteTextsByEntryId: notesMap,
  });
  assert.deepEqual(
    deepRes.map((s) => s.entry.id),
    ['a'],
  );

  const descOnlyRes = filterAndRankLibrarySnapshots({
    snapshots,
    selectedKindId: null,
    hideInactive: false,
    hideMinor: false,
    pinnedOnly: false,
    filterText: 'Sleepless',
    searchPrefs: { scope: 'title_description', matchStyle: 'contains', orderMode: 'relevance' },
    sortMode: 'az',
    viewChapter: 100,
    noteTextsByEntryId: notesMap,
  });
  assert.equal(descOnlyRes.length, 0);
});

test('orderMode "active_sort" preserves pinned/sort order while still applying scope filter', () => {
  const snapshots = [
    makeSnap({ id: 'klein', name: 'Klein', description: 'Loen citizen', pinned: true, lastSeen: 200 }),
    makeSnap({ id: 'loen', name: 'Loen Kingdom', pinned: false, lastSeen: 10 }),
  ];

  const res = filterAndRankLibrarySnapshots({
    snapshots,
    selectedKindId: null,
    hideInactive: false,
    hideMinor: false,
    pinnedOnly: false,
    filterText: 'Loen',
    searchPrefs: { scope: 'smart', matchStyle: 'contains', orderMode: 'active_sort' },
    sortMode: 'on_stage',
    viewChapter: 200,
  });

  assert.deepEqual(
    res.map((s) => s.entry.id),
    ['klein', 'loen'],
  );
});
