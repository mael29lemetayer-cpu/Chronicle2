import test from 'node:test';
import assert from 'node:assert/strict';
import type { Kind, RelationType, Story } from '../types/chronicle';
import { getLocationKindIds, getTimelineKinds, isLocationKind } from './kindCapabilities';

function makeKind(overrides: Partial<Kind> & { id: string; name: string; sigil: string }): Kind {
  return {
    storyId: 's1',
    plural: `${overrides.name}s`,
    icon: 'Star',
    color: '#4F46E5',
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
    ...overrides,
  };
}

const dummyStory = {
  id: 's1',
  roleMap: {
    membership: null,
    ownership: null,
    location: 'r_loc',
    participation: null,
  },
} as unknown as Story;

const dummyRels = [
  {
    id: 'r_loc',
    allowedTargetKindIds: ['k_loc'],
  },
] as unknown as RelationType[];

test('getTimelineKinds returns all timeline-enabled kinds without hardcoding', () => {
  const kinds = [
    makeKind({ id: 'k_char', name: 'Character', sigil: '@' }),
    makeKind({ id: 'k_ev', name: 'Event', sigil: '!', isTimeline: true }),
    makeKind({ id: 'k_battle', name: 'Battle', sigil: '*', isTimeline: true }),
  ];
  const tl = getTimelineKinds(kinds);
  assert.deepEqual(
    tl.map((k) => k.id),
    ['k_ev', 'k_battle'],
  );
});

test('getLocationKindIds supports multiple explicit isLocation kinds and ignores legacy fallback once explicit flags exist', () => {
  const kinds = [
    makeKind({ id: 'k_loc', name: 'Location', sigil: '%', isLocation: true }),
    makeKind({ id: 'k_realm', name: 'Realm', sigil: '&', isLocation: true }),
    makeKind({ id: 'k_char', name: 'Character', sigil: '@', isLocation: false }),
  ];
  const ids = getLocationKindIds(kinds, dummyStory, dummyRels);
  assert.deepEqual(Array.from(ids).sort(), ['k_loc', 'k_realm']);
  assert.equal(isLocationKind(kinds[1], kinds, dummyStory, dummyRels), true);
  assert.equal(isLocationKind(kinds[2], kinds, dummyStory, dummyRels), false);
});

test('getLocationKindIds falls back to roleMap.location for legacy stories without isLocation property', () => {
  const legacyKinds = [
    makeKind({ id: 'k_loc', name: 'Location', sigil: '%' }),
    makeKind({ id: 'k_char', name: 'Character', sigil: '@' }),
  ];
  const ids = getLocationKindIds(legacyKinds, dummyStory, dummyRels);
  assert.deepEqual(Array.from(ids), ['k_loc']);
});
