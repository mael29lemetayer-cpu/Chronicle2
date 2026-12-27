import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearBatchDraft,
  clearTapStaged,
  hasMeaningfulBatchDraft,
  loadBatchDraft,
  loadTapStaged,
  saveBatchDraft,
  saveTapStaged,
  type StorageLike,
} from './captureDraftStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('hasMeaningfulBatchDraft returns false for blank initial row and true when data is entered', () => {
  const blank = {
    drafts: [
      {
        tempId: 'tmp1',
        kindId: 'k_char',
        name: '',
        isExisting: false,
        description: '',
        aliases: [],
        fields: {},
        quotes: [],
        notes: [],
        unlinks: [],
      },
    ],
    links: [],
    eventTitle: '',
    locationRef: '',
    sharedTargetRef: '',
    sharedNote: '',
  };
  assert.equal(hasMeaningfulBatchDraft(blank), false);

  const filled = {
    ...blank,
    drafts: [{ ...blank.drafts[0], name: 'Sugimoto' }],
  };
  assert.equal(hasMeaningfulBatchDraft(filled), true);

  const noteOnly = { ...blank, sharedNote: 'Arrived in Otaru' };
  assert.equal(hasMeaningfulBatchDraft(noteOnly), true);
});

test('saveBatchDraft and loadBatchDraft round-trip full batch state and clear cleanly', () => {
  const storage = createMemoryStorage();
  const saved = saveBatchDraft(
    'story_1',
    {
      chapter: 42,
      drafts: [
        {
          tempId: 'tmp1',
          kindId: 'k_char',
          name: 'Asirpa',
          isExisting: false,
          description: 'Ainu hunter',
          aliases: ['Future'],
          fields: { status: 'Alive' },
          quotes: ['Hinna hinna'],
          notes: ['Met Sugimoto'],
          unlinks: [],
        },
      ],
      links: [
        {
          id: 'lk1',
          fromRef: 'tmp:tmp1',
          relationTypeId: 'rel_ally',
          toRef: 'ent:e1',
          role: 'Partner',
          mode: 'link',
        },
      ],
      eventTitle: 'Bear Hunt',
      locationRef: 'ent:loc1',
      sharedRelId: 'rel_in',
      sharedTargetRef: 'ent:fac1',
      sharedRole: 'Member',
      sharedLinkNote: 'Joined',
      sharedLinkMode: 'link',
      sharedNote: 'Cold winter morning',
    },
    storage,
  );
  assert.equal(saved, true);

  const loaded = loadBatchDraft('story_1', storage);
  assert.ok(loaded);
  assert.equal(loaded.chapter, 42);
  assert.equal(loaded.drafts.length, 1);
  assert.equal(loaded.drafts[0].name, 'Asirpa');
  assert.equal(loaded.drafts[0].quotes?.[0], 'Hinna hinna');
  assert.equal(loaded.links[0].role, 'Partner');
  assert.equal(loaded.sharedNote, 'Cold winter morning');

  clearBatchDraft('story_1', storage);
  assert.equal(loadBatchDraft('story_1', storage), null);
});

test('saveTapStaged and loadTapStaged persist and clear per story', () => {
  const storage = createMemoryStorage();
  assert.equal(
    saveTapStaged(
      'story_1',
      [
        {
          id: 'st1',
          formula: '@[Sugimoto].status = Alive',
          summary: 'Sugimoto status Alive',
          certainty: 'confirmed',
        },
      ],
      storage,
    ),
    true,
  );
  const loaded = loadTapStaged('story_1', storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].formula, '@[Sugimoto].status = Alive');

  clearTapStaged('story_1', storage);
  assert.deepEqual(loadTapStaged('story_1', storage), []);
});
