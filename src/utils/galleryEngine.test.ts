import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, LogOp, MediaItem, Story, StoryMap } from '../types/chronicle';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createStoryFromTemplate } from '../data/seedAndFixtures';
import { buildStoryIndex } from '../engine/storyIndex';
import { buildStoryGallery, filterAndSortGalleryItems } from './galleryEngine';

const created = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'Golden Kamuy' });
const story: Story = {
  ...created.story,
  id: 'st_gk',
  readingChapter: 45,
  viewChapter: 45,
  workspaceSettings: {
    ...created.story.workspaceSettings!,
    storyCoverMediaId: 'm_cover',
  },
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
  { id: 'e_sug', storyId: 'st_gk', kindId: 'k_char', name: 'Saichi Sugimoto', pinned: false, minor: false, createdAt: 1, deletedAt: null },
  { id: 'e_wilk', storyId: 'st_gk', kindId: 'k_char', name: 'Faceless Prisoner', pinned: false, minor: false, createdAt: 2, deletedAt: null },
];

const logs: LogOp[] = [
  { id: 'o1', storyId: 'st_gk', chapter: 1, seq: 1, sub: 0, batchId: 'b', statementId: 's', op: 'NEW', entryId: 'e_sug', targetId: null, payload: {}, source: 'text', formulaText: '', createdAt: 1, editedAt: null, deletedAt: null },
  { id: 'o2', storyId: 'st_gk', chapter: 1, seq: 2, sub: 0, batchId: 'b', statementId: 's', op: 'NEW', entryId: 'e_wilk', targetId: null, payload: {}, source: 'text', formulaText: '', createdAt: 2, editedAt: null, deletedAt: null },
  { id: 'o3', storyId: 'st_gk', chapter: 25, seq: 3, sub: 0, batchId: 'b', statementId: 's', op: 'RENAME', entryId: 'e_wilk', targetId: null, payload: { name: 'Nopperabo' }, source: 'text', formulaText: '', createdAt: 3, editedAt: null, deletedAt: null },
  { id: 'o4', storyId: 'st_gk', chapter: 1, seq: 4, sub: 0, batchId: 'b', statementId: 's', op: 'PICTURE', entryId: 'e_sug', targetId: null, payload: { mediaId: 'm_sug_1' }, source: 'tap', formulaText: '', createdAt: 4, editedAt: null, deletedAt: null },
  { id: 'o5', storyId: 'st_gk', chapter: 35, seq: 5, sub: 0, batchId: 'b', statementId: 's', op: 'PICTURE', entryId: 'e_sug', targetId: null, payload: { mediaId: 'm_sug_35' }, source: 'tap', formulaText: '', createdAt: 5, editedAt: null, deletedAt: null },
];

const media: MediaItem[] = [
  { id: 'm_cover', storyId: 'st_gk', entryId: '__story_cover__', chapter: 0, dataUrl: 'data:image/jpeg;base64,a', caption: 'Hokkaido Dusk', createdAt: 10, deletedAt: null },
  { id: 'm_sug_1', storyId: 'st_gk', entryId: 'e_sug', chapter: 1, dataUrl: 'data:image/jpeg;base64,b', caption: 'Gold Panning', createdAt: 20, deletedAt: null },
  { id: 'm_sug_35', storyId: 'st_gk', entryId: 'e_sug', chapter: 35, dataUrl: 'data:image/jpeg;base64,c', caption: 'Abashiri Raid', createdAt: 30, deletedAt: null },
  { id: 'm_wilk_1', storyId: 'st_gk', entryId: 'e_wilk', chapter: 1, dataUrl: 'data:image/jpeg;base64,d', caption: 'Silhouette', createdAt: 25, deletedAt: null },
];

const maps: StoryMap[] = [
  {
    id: 'map_1',
    storyId: 'st_gk',
    name: 'Hokkaido Frontier',
    description: '1907 Frontier',
    imageDataUrl: 'data:image/jpeg;base64,e',
    pins: [],
    sort: 0,
    createdAt: 40,
    updatedAt: 40,
    deletedAt: null,
  },
];

test('buildStoryGallery enforces strict chapter spoiler safety and chapter-aware names', () => {
  const index = buildStoryIndex('st_gk', logs, []);

  // At Ch 10: Sugimoto Ch 35 portrait is hidden, Faceless Prisoner keeps Ch 10 name
  const ch10 = buildStoryGallery({
    story,
    index,
    entries,
    kinds: [charKind],
    media,
    maps,
    viewChapter: 10,
  });
  assert.equal(ch10.hiddenFutureCount, 1);
  assert.equal(ch10.countsByCategory.portrait, 2);
  assert.equal(ch10.countsByCategory.cover, 1);
  assert.equal(ch10.countsByCategory.map, 1);
  assert.equal(ch10.visible.some((i) => i.mediaId === 'm_sug_35'), false);
  const wilkAt10 = ch10.visible.find((i) => i.entryId === 'e_wilk');
  assert.equal(wilkAt10?.title, 'Faceless Prisoner');

  // At Ch 45: all 5 images visible, Faceless Prisoner displays as Nopperabo
  const ch45 = buildStoryGallery({
    story,
    index,
    entries,
    kinds: [charKind],
    media,
    maps,
    viewChapter: 45,
  });
  assert.equal(ch45.hiddenFutureCount, 0);
  assert.equal(ch45.countsByCategory.all, 5);
  const wilkAt45 = ch45.visible.find((i) => i.entryId === 'e_wilk');
  assert.equal(wilkAt45?.title, 'Nopperabo');
});

test('filterAndSortGalleryItems filters by category, entry, search and sorts cleanly', () => {
  const index = buildStoryIndex('st_gk', logs, []);
  const { visible } = buildStoryGallery({
    story,
    index,
    entries,
    kinds: [charKind],
    media,
    maps,
    viewChapter: 45,
  });

  const onlyMaps = filterAndSortGalleryItems(visible, {
    category: 'map',
    kindId: 'all',
    entryId: null,
    search: '',
    sort: 'newest',
  });
  assert.equal(onlyMaps.length, 1);
  assert.equal(onlyMaps[0].title, 'Hokkaido Frontier');

  const sugOnly = filterAndSortGalleryItems(visible, {
    category: 'all',
    kindId: 'all',
    entryId: 'e_sug',
    search: '',
    sort: 'chapter_asc',
  });
  assert.equal(sugOnly.length, 2);
  assert.equal(sugOnly[0].chapter, 1);
  assert.equal(sugOnly[1].chapter, 35);
});
