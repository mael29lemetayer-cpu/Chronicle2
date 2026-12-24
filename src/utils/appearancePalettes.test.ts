import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptColorForTheme,
  autoColorTerritories,
  buildPaletteAssignmentsForStory,
  classifyRelationSemantic,
  collectStoryUsedColors,
  getBadgeSurfaceStyle,
  getStoryPaletteById,
  relativeLuminance,
  resolveTerritoryFactionInfo,
  STORY_PALETTES,
} from './appearancePalettes';
import type { ActiveLinkView, Entry, Kind, RelationType, StoryMapPin } from '../types/chronicle';

function makeKind(overrides: Partial<Kind> & Pick<Kind, 'id' | 'name' | 'color'>): Kind {
  return {
    storyId: 's1',
    plural: `${overrides.name}s`,
    icon: 'user',
    shape: 'circle',
    sigil: '@',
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

function makeRel(overrides: Partial<RelationType> & Pick<RelationType, 'id' | 'name' | 'color'>): RelationType {
  return {
    storyId: 's1',
    code: overrides.id.toUpperCase(),
    reverseName: overrides.name,
    directed: true,
    lineStyle: 'solid',
    allowedSourceKindIds: [],
    allowedTargetKindIds: [],
    phrases: [],
    cardinality: 'many',
    exclusiveSet: null,
    hierarchy: false,
    identity: false,
    sheetSection: true,
    showOnMap: true,
    showOnCapture: true,
    captureLabel: overrides.name,
    sheetHeading: overrides.name,
    sheetReverseHeading: overrides.name,
    aiHint: '',
    archived: false,
    ...overrides,
  };
}

test('adaptColorForTheme lifts deep dark colors for Dark & AMOLED readability', () => {
  const deepIndigo = '#3730A3';
  const lightLum = relativeLuminance(deepIndigo);
  const adaptedDark = adaptColorForTheme(deepIndigo, 'dark', 'balanced', true);
  const adaptedAmoled = adaptColorForTheme(deepIndigo, 'amoled', 'balanced', true);
  assert.ok(relativeLuminance(adaptedDark) > lightLum * 2.5, 'Dark adaptation must visibly brighten deep indigo');
  assert.equal(adaptedDark, adaptedAmoled);

  // Disabled auto-contrast preserves original hex
  assert.equal(adaptColorForTheme(deepIndigo, 'dark', 'balanced', false), deepIndigo);
});

test('classifyRelationSemantic categorizes bonds, conflicts, hierarchy, and mystery accurately', () => {
  assert.equal(classifyRelationSemantic({ name: 'Rival', phrases: ['opposes'] }), 'conflict');
  assert.equal(classifyRelationSemantic({ name: 'Mentor', phrases: ['teaches'] }), 'bond');
  assert.equal(classifyRelationSemantic({ name: 'Member of', phrases: ['belongs to'] }), 'hierarchy');
  assert.equal(classifyRelationSemantic({ name: 'Secret identity', phrases: ['disguised as'] }), 'mystery');
  assert.equal(classifyRelationSemantic({ name: 'Traded with', phrases: ['barters'] }), 'neutral');
});

test('buildPaletteAssignmentsForStory harmonizes Kinds and Relations without mutating originals', () => {
  const kinds: Kind[] = [
    makeKind({ id: 'k1', name: 'Character', color: '#000000', sigil: '@', icon: 'user' }),
    makeKind({ id: 'k2', name: 'Location', color: '#000000', sigil: '#', icon: 'map-pin', isLocation: true, shape: 'rounded', sort: 1 }),
  ];
  const rels: RelationType[] = [
    makeRel({ id: 'r1', name: 'Enemy', phrases: ['hates'], color: '#000000', lineStyle: 'solid' }),
    makeRel({ id: 'r2', name: 'Secretly knows', phrases: ['suspects'], color: '#000000', lineStyle: 'solid' }),
  ];

  const out = buildPaletteAssignmentsForStory('victorian', kinds, rels);
  assert.equal(out.palette.id, 'victorian');
  assert.equal(out.kinds[0].color, out.palette.kindByCategory.person);
  assert.equal(out.kinds[1].color, out.palette.kindByCategory.place);
  assert.equal(out.relationTypes[0].lineStyle, 'dashed');
  assert.equal(out.relationTypes[1].lineStyle, 'dotted');
  // Original arrays untouched
  assert.equal(kinds[0].color, '#000000');
  assert.equal(rels[0].lineStyle, 'solid');
});

test('autoColorTerritories gives bordering regions distinct colors and respects locked overrides', () => {
  const terrA: StoryMapPin = {
    id: 'tA',
    entryId: 'eA',
    kind: 'territory',
    x: 20,
    y: 20,
    polygon: [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 30 },
      { x: 10, y: 30 },
    ],
    colorOverride: '#BE123C',
    colorLocked: true,
  };
  const terrB: StoryMapPin = {
    id: 'tB',
    entryId: 'eB',
    kind: 'territory',
    x: 40,
    y: 20,
    polygon: [
      { x: 30, y: 10 },
      { x: 50, y: 10 },
      { x: 50, y: 30 },
      { x: 30, y: 30 },
    ],
  };
  const terrC: StoryMapPin = {
    id: 'tC',
    entryId: 'eC',
    kind: 'territory',
    x: 30,
    y: 40,
    polygon: [
      { x: 20, y: 30 },
      { x: 40, y: 30 },
      { x: 40, y: 50 },
      { x: 20, y: 50 },
    ],
  };

  const palette = getStoryPaletteById('archival').territoryColors;
  const colored = autoColorTerritories([terrA, terrB, terrC], palette, true);

  assert.equal(colored[0].colorOverride, '#BE123C');
  assert.notEqual(colored[1].colorOverride, colored[0].colorOverride);
  assert.notEqual(colored[2].colorOverride, colored[0].colorOverride);
  assert.notEqual(colored[2].colorOverride, colored[1].colorOverride);
});

test('resolveTerritoryFactionInfo resolves controlling faction and deterministic color', () => {
  const kindsById = new Map<string, Kind>([
    ['k_loc', makeKind({ id: 'k_loc', name: 'Location', sigil: '#', icon: 'map-pin', color: '#0F766E', isLocation: true })],
    ['k_grp', makeKind({ id: 'k_grp', name: 'Faction', sigil: '&', icon: 'users', color: '#B45309', isGroup: true, sort: 1 })],
  ]);
  const entriesById = new Map<string, Entry>([
    ['e_city', { id: 'e_city', storyId: 's1', kindId: 'k_loc', name: 'Backlund', pinned: false, minor: false, createdAt: 1, deletedAt: null }],
    ['e_loen', { id: 'e_loen', storyId: 's1', kindId: 'k_grp', name: 'Loen Kingdom', pinned: false, minor: false, createdAt: 1, deletedAt: null }],
  ]);
  const activeLinks: ActiveLinkView[] = [
    {
      interval: {
        id: 'l1',
        opId: 'o1',
        statementId: 'st1',
        fromId: 'e_city',
        toId: 'e_loen',
        relationTypeId: 'r_mem',
        start: 1,
        startSeq: 1,
        end: null,
        endSeq: null,
        endOpId: null,
        certaintyTimeline: [{ chapter: 1, seq: 1, certainty: 'confirmed' }],
      },
      fromId: 'e_city',
      toId: 'e_loen',
      relationTypeId: 'r_mem',
      certainty: 'confirmed',
    },
  ];

  const info = resolveTerritoryFactionInfo(
    'e_city',
    activeLinks,
    entriesById,
    kindsById,
    { roleMap: { membership: 'r_mem', ownership: null, location: null, participation: null } },
    STORY_PALETTES[0].territoryColors,
  );
  assert.ok(info);
  assert.equal(info.factionName, 'Loen Kingdom');
  assert.ok(STORY_PALETTES[0].territoryColors.includes(info.color));
});

test('collectStoryUsedColors deduplicates colors and getBadgeSurfaceStyle respects outline & solid modes', () => {
  const colors = collectStoryUsedColors(
    [
      makeKind({ id: 'k1', name: 'A', color: '#4f46e5' }),
      makeKind({ id: 'k2', name: 'B', color: '#4F46E5', isLocation: true, sort: 1 }),
    ],
    [],
  );
  assert.deepEqual(colors, ['#4F46E5']);

  const outline = getBadgeSurfaceStyle('#3730A3', { badgeStyle: 'outline', theme: 'light' });
  assert.equal(outline.backgroundColor, 'transparent');

  const solid = getBadgeSurfaceStyle('#3730A3', { badgeStyle: 'solid', theme: 'light' });
  assert.equal(solid.color, '#FFFFFF');
});
