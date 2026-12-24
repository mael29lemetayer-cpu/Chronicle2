import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canGoBackNav,
  canGoForwardNav,
  createNavHistory,
  formatNavLocationLabel,
  getCurrentNavLocation,
  getPreviousNavLocation,
  goBackNav,
  goForwardNav,
  jumpToNavKey,
  pushNavLocation,
  replaceCurrentNavLocation,
} from './navigationHistory';
import {
  loadRouteScrollY,
  loadStoryPageMemory,
  saveRouteScrollY,
  saveStoryPageMemoryPatch,
} from './pageMemory';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('Timeline -> Entry -> Back returns to Timeline with preserved scroll position', () => {
  let nav = createNavHistory({ storyId: 'lotm', route: 'chart' });
  const pushRes = pushNavLocation(nav, { storyId: 'lotm', route: 'entry', openEntryId: 'ent_klein' }, 480);
  nav = pushRes.state;
  assert.equal(pushRes.pushed, true);
  assert.equal(getCurrentNavLocation(nav).route, 'entry');
  assert.equal(canGoBackNav(nav), true);
  assert.equal(formatNavLocationLabel(getPreviousNavLocation(nav)), 'Timeline');

  const backRes = goBackNav(nav, 120);
  nav = backRes.state;
  assert.equal(backRes.location?.route, 'chart');
  assert.equal(backRes.location?.scrollY, 480);
  assert.equal(canGoForwardNav(nav), true);

  const fwdRes = goForwardNav(nav, 480);
  assert.equal(fwdRes.location?.route, 'entry');
  assert.equal(fwdRes.location?.openEntryId, 'ent_klein');
  assert.equal(fwdRes.location?.scrollY, 120);
});

test('Nested navigation Timeline -> Entry A -> Entry B -> Chapter -> Back chain preserves every step', () => {
  let nav = createNavHistory({ storyId: 'lotm', route: 'chart' });
  nav = pushNavLocation(nav, { storyId: 'lotm', route: 'entry', openEntryId: 'ent_a' }, 200).state;
  nav = pushNavLocation(nav, { storyId: 'lotm', route: 'entry', openEntryId: 'ent_b' }, 90).state;
  nav = pushNavLocation(nav, { storyId: 'lotm', route: 'chapter', openChapterNum: 210 }, 50).state;

  const entryNames: Record<string, string> = { ent_a: 'Klein Moretti', ent_b: 'Dunn Smith' };
  const lookup = { getEntryName: (id: string) => entryNames[id], unitShort: 'Ch' };

  assert.equal(formatNavLocationLabel(getPreviousNavLocation(nav), lookup), 'Dunn Smith');
  let step = goBackNav(nav);
  nav = step.state;
  assert.equal(step.location?.openEntryId, 'ent_b');

  assert.equal(formatNavLocationLabel(getPreviousNavLocation(nav), lookup), 'Klein Moretti');
  step = goBackNav(nav);
  nav = step.state;
  assert.equal(step.location?.openEntryId, 'ent_a');

  assert.equal(formatNavLocationLabel(getPreviousNavLocation(nav), lookup), 'Timeline');
  step = goBackNav(nav);
  nav = step.state;
  assert.equal(step.location?.route, 'chart');
  assert.equal(step.location?.scrollY, 200);
});

test('Duplicate pushes do not pollute stack and browser popstate jumpToNavKey syncs cleanly', () => {
  let nav = createNavHistory({ storyId: 'lotm', route: 'overview', key: 'k0' });
  const r1 = pushNavLocation(nav, { storyId: 'lotm', route: 'chart', key: 'k1' }, 40);
  nav = r1.state;
  const dup = pushNavLocation(nav, { storyId: 'lotm', route: 'chart', key: 'k_dup' }, 150);
  nav = dup.state;
  assert.equal(dup.pushed, false);
  assert.equal(nav.entries.length, 2);

  nav = pushNavLocation(nav, { storyId: 'lotm', route: 'atlas', key: 'k2' }, 310).state;
  assert.equal(nav.index, 2);

  // Simulate browser Back button triggering popstate with key 'k1'
  const jumped = jumpToNavKey(nav, 'k1', 0);
  assert.equal(jumped.location?.route, 'chart');
  assert.equal(jumped.location?.scrollY, 310);
  assert.equal(jumped.state.index, 1);

  // Pushing a new route after Back truncates the forward branch
  const branched = pushNavLocation(jumped.state, { storyId: 'lotm', route: 'map', key: 'k3' }, 310);
  assert.equal(branched.state.entries.length, 3);
  assert.equal(canGoForwardNav(branched.state), false);
  assert.equal(getCurrentNavLocation(branched.state).route, 'map');

  // Replace current entry cleanly (e.g. deleted entry)
  const replaced = replaceCurrentNavLocation(branched.state, { storyId: 'lotm', route: 'library' });
  assert.equal(getCurrentNavLocation(replaced.state).route, 'library');
  assert.equal(replaced.state.entries.length, 3);
});

test('Per-story page memory isolates stories and preserves Timeline, Atlas, Library, and scroll state', () => {
  const store = createMemoryStorage();
  saveStoryPageMemoryPatch(
    'story_lotm',
    {
      lastRoute: { route: 'chart', openEntryId: null, openChapterNum: 1 },
      timeline: { viewMode: 'swimlanes', selectedArcId: 'arc_vol4', searchQuery: 'Amon', showChanges: false },
      atlas: { activeMapId: 'map_backlund', camera: { x: 42, y: -18, zoom: 2.1 } },
      library: { selectedKindId: 'kind_char', filterText: 'Tarot' },
    },
    store,
  );
  saveRouteScrollY('story_lotm', 'chart', 742, null, undefined, store);

  saveStoryPageMemoryPatch(
    'story_other',
    {
      timeline: { viewMode: 'feed', selectedArcId: '' },
    },
    store,
  );

  const lotm = loadStoryPageMemory('story_lotm', store);
  const other = loadStoryPageMemory('story_other', store);

  assert.equal(lotm.lastRoute?.route, 'chart');
  assert.equal(lotm.timeline?.viewMode, 'swimlanes');
  assert.equal(lotm.timeline?.selectedArcId, 'arc_vol4');
  assert.equal(lotm.timeline?.searchQuery, 'Amon');
  assert.equal(lotm.atlas?.activeMapId, 'map_backlund');
  assert.equal(lotm.atlas?.camera?.zoom, 2.1);
  assert.equal(lotm.library?.selectedKindId, 'kind_char');
  assert.equal(loadRouteScrollY('story_lotm', 'chart', null, undefined, store), 742);

  assert.equal(other.timeline?.viewMode, 'feed');
  assert.equal(other.atlas, undefined);
  assert.equal(loadRouteScrollY('story_other', 'chart', null, undefined, store), 0);
});
