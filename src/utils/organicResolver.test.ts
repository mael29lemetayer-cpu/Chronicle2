import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase, createStoryFromTemplate, duplicateStory } from '../data/seedAndFixtures';
import { BUILTIN_TEMPLATES } from '../templates/builtinTemplates';
import { buildStoryIndex } from '../engine/storyIndex';
import { extractRelationPreset, resolveOrganicRelation } from './organicResolver';

test('Smart resolver detects custom "situated in" and accented French "situé dans" without recommending presets', () => {
  const blank = createStoryFromTemplate(BUILTIN_TEMPLATES[0], { name: 'Resolver Test' });
  const placeKind = {
    id: 'k_place',
    storyId: blank.story.id,
    name: 'Place',
    plural: 'Places',
    icon: 'map-pin',
    color: '#D97706',
    shape: 'hexagon' as const,
    sigil: '%',
    nature: 'physical' as const,
    isGroup: false,
    linkable: true,
    isTimeline: false,
    isLocation: true,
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
  const emptyIdx = buildStoryIndex(blank.story.id, [], []);

  const situatedRel = {
    id: 'r_sit',
    storyId: blank.story.id,
    code: 'situated_in',
    name: 'situated in',
    reverseName: 'encloses',
    phrases: ['situated in'],
    directed: true,
    allowedSourceKindIds: [],
    allowedTargetKindIds: [],
    cardinality: 'many' as const,
    exclusiveSet: null,
    hierarchy: false,
    identity: false,
    color: '#10B981',
    lineStyle: 'solid' as const,
    showOnMap: true,
    sheetSection: true,
    sheetHeading: 'Situated In',
    sheetReverseHeading: 'Encloses',
    showOnCapture: true,
    captureLabel: 'Situated in…',
    aiHint: '',
    archived: false,
  };

  const rEn = resolveOrganicRelation({
    story: blank.story,
    kinds: [placeKind],
    relationTypes: [situatedRel],
    entries: [],
    index: emptyIdx,
    intent: 'location_containment',
    sourceKindId: placeKind.id,
    targetKindId: placeKind.id,
  });
  assert.equal(rEn.mode, 'use_existing');
  assert.equal(rEn.recommendedRelation?.id, 'r_sit');

  const frenchRel = {
    ...situatedRel,
    id: 'r_fr',
    code: 'situe_dans',
    name: 'situé dans',
    reverseName: 'contient',
    phrases: ['situé dans'],
  };
  const rFr = resolveOrganicRelation({
    story: blank.story,
    kinds: [placeKind],
    relationTypes: [frenchRel],
    entries: [],
    index: emptyIdx,
    intent: 'location_containment',
    sourceKindId: placeKind.id,
    targetKindId: placeKind.id,
  });
  assert.equal(rFr.mode, 'use_existing');
  assert.equal(rFr.recommendedRelation?.id, 'r_fr');
});

test('Short phrases like "at" never false-match "classmate" or "related", and containment picks "located in" over "located at"', () => {
  const db = createInitialDatabase();
  const magus = db.stories.find((s) => s.name === 'Magus of the Library')!;
  assert.ok(magus);
  const kinds = db.kinds.filter((k) => k.storyId === magus.id);
  const rels = db.relationTypes.filter((r) => r.storyId === magus.id);
  const entries = db.entries.filter((e) => e.storyId === magus.id);
  const idx = buildStoryIndex(magus.id, db.logs, rels);

  const placeKind = kinds.find((k) => k.isLocation)!;
  const charKind = kinds.find((k) => k.name === 'Character')!;

  const containment = resolveOrganicRelation({
    story: magus,
    kinds,
    relationTypes: rels,
    entries,
    index: idx,
    intent: 'location_containment',
    sourceKindId: placeKind.id,
    targetKindId: placeKind.id,
  });
  assert.equal(containment.mode, 'use_existing');
  assert.equal(containment.recommendedRelation?.name, 'located in');

  const presence = resolveOrganicRelation({
    story: magus,
    kinds,
    relationTypes: rels,
    entries,
    index: idx,
    intent: 'location_presence',
    sourceKindId: charKind.id,
    targetKindId: placeKind.id,
  });
  assert.equal(presence.mode, 'use_existing');
  assert.equal(presence.recommendedRelation?.name, 'located at');

  const social = resolveOrganicRelation({
    story: magus,
    kinds,
    relationTypes: rels,
    entries,
    index: idx,
    intent: 'social',
    sourceKindId: charKind.id,
    targetKindId: charKind.id,
  });
  assert.equal(social.mode, 'use_existing');
  assert.notEqual(social.recommendedRelation?.name, 'located at');
  assert.ok(['peer of', 'mentors', 'rival of'].includes(social.recommendedRelation?.name ?? ''));
});

test('User relation presets take priority over built-in presets and duplicateStory preserves maps & organicSettings', () => {
  const db = createInitialDatabase();
  const magus = db.stories.find((s) => s.name === 'Magus of the Library')!;
  const rels = db.relationTypes.filter((r) => r.storyId === magus.id);
  const locatedIn = rels.find((r) => r.name === 'located in')!;

  // Priority check
  const userPreset = extractRelationPreset(
    { ...locatedIn, name: 'anchored in', phrases: ['anchored in'] },
    { intent: 'location_containment' },
  );
  const blank = createStoryFromTemplate(BUILTIN_TEMPLATES[0], { name: 'Preset Priority' });
  const r = resolveOrganicRelation({
    story: blank.story,
    kinds: [],
    relationTypes: [],
    entries: [],
    index: buildStoryIndex(blank.story.id, [], []),
    intent: 'location_containment',
    userRelationPresets: [userPreset],
  });
  assert.equal(r.mode, 'create_preset');
  assert.equal(r.recommendedPreset.relation.name, 'anchored in');

  // Duplicate story check (maps + linkedMapId + organicSettings)
  const dbWithOrg = {
    ...db,
    stories: db.stories.map((s) =>
      s.id === magus.id
        ? {
            ...s,
            organicSettings: {
              enabled: true,
              atlasContainment: true,
              atlasTerritoryBatch: true,
              atlasPinMove: true,
              atlasBorderAdjacent: true,
              atlasDetailMap: true,
              mindmapConnect: true,
              libraryBulkGroup: true,
              consoleUnknownSyntax: true,
              eventChartLink: true,
              defaultMapLinkChapter: 'zero' as const,
              preferredRelationsByIntent: { location_containment: locatedIn.id },
              dismissedKeys: {},
            },
          }
        : s,
    ),
  };
  const dup = duplicateStory(dbWithOrg, magus.id, { name: 'Magus Copy', scope: 'everything' });
  const dupStory = dup.db.stories.find((s) => s.id === dup.newStoryId)!;
  const dupMaps = (dup.db.storyMaps ?? []).filter((m) => m.storyId === dup.newStoryId);
  assert.equal(dupMaps.length, 2);
  assert.equal(dupStory.organicSettings?.defaultMapLinkChapter, 'zero');
  const remappedRelId = dupStory.organicSettings?.preferredRelationsByIntent?.location_containment;
  assert.ok(remappedRelId && remappedRelId !== locatedIn.id);
  const dupRel = dup.db.relationTypes.find((rt) => rt.id === remappedRelId);
  assert.equal(dupRel?.name, 'located in');
});
