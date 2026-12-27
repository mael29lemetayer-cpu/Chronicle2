import test from 'node:test';
import assert from 'node:assert/strict';
import { createBootstrapDatabase, createStoryFromTemplate } from './storyFactory';
import { seedGoldenKamuyIntoDb } from './seedAndFixtures';
import { GOLDEN_KAMUY_SCRIPT, GOLDEN_KAMUY_SEED_ORIGIN, GOLDEN_KAMUY_TEMPLATE } from './goldenKamuyStory';
import { compileFormulas } from '../engine/formulaEngine';
import { buildStoryIndex, getEntrySnapshot } from '../engine/storyIndex';
import { computeEntryJourney } from '../utils/atlasJourney';
import { evaluateSchemaQuery } from '../utils/folioEngine';
import { evaluateConsoleInput } from '../utils/mathConsoleEngine';
import { applySeedStoryAppearances } from '../utils/storyAppearanceSeeder';
import { isLikelyImageFile } from '../utils/imageEditorMath';
import { normalizeName } from '../engine/normalize';

test('GOLDEN_KAMUY_SCRIPT compiles cleanly with zero errors and no ghost entries', () => {
  const { story, kinds, relationTypes } = createStoryFromTemplate(GOLDEN_KAMUY_TEMPLATE, {
    name: 'Golden Kamuy',
    emoji: '🐺',
    color: '#B45309',
    totalChapters: 314,
  });
  const emptyIndex = buildStoryIndex(story.id, [], relationTypes);
  const plan = compileFormulas(GOLDEN_KAMUY_SCRIPT, {
    story,
    kinds,
    relationTypes,
    entries: [],
    index: emptyIndex,
    defaultChapter: 1,
  });

  const errorDiags = plan.diagnostics.filter((d) => d.severity === 'error');
  assert.equal(
    errorDiags.length,
    0,
    `Expected 0 formula errors, found: ${errorDiags.map((d) => `${d.code}: ${d.headline}`).join(' | ')}`,
  );
  assert.equal(plan.hasErrors, false);

  const ghost = plan.stubEntries.find(
    (s) => normalizeName(s.name) === normalizeName('Usami Tokushirou'),
  );
  assert.equal(ghost, undefined, 'Should not create stray ghost entry Usami Tokushirou');
});

test('seedGoldenKamuyIntoDb builds rich world, portraits, linked Atlas maps, Folio boards, and is idempotent', () => {
  const baseDb = createBootstrapDatabase();
  const seededOnce = applySeedStoryAppearances(seedGoldenKamuyIntoDb(baseDb));
  const seededTwice = seedGoldenKamuyIntoDb(seededOnce);

  assert.equal(seededTwice.stories.length, seededOnce.stories.length);

  const gkStory = seededOnce.stories.find((s) => s.templateOrigin === GOLDEN_KAMUY_SEED_ORIGIN);
  assert.ok(gkStory, 'Golden Kamuy story should exist');
  assert.equal(gkStory.name, 'Golden Kamuy');
  assert.equal(gkStory.readingChapter, 314);
  assert.equal(gkStory.appearance?.accentColor, '#B45309');
  assert.equal(gkStory.atlasSettings?.mapBackdrop, 'parchment');
  assert.ok(gkStory.workspaceSettings?.storyCoverMediaId, 'Story cover banner should be linked');

  const kinds = seededOnce.kinds.filter((k) => k.storyId === gkStory.id);
  const rels = seededOnce.relationTypes.filter((r) => r.storyId === gkStory.id);
  const entries = seededOnce.entries.filter((e) => e.storyId === gkStory.id && e.deletedAt === null);
  const maps = (seededOnce.storyMaps ?? []).filter((m) => m.storyId === gkStory.id);
  const media = seededOnce.media.filter((m) => m.storyId === gkStory.id && m.deletedAt === null);
  const notes = seededOnce.notes.filter((n) => n.storyId === gkStory.id && n.deletedAt === null);

  assert.equal(kinds.length, 8);
  assert.equal(rels.length, 15);
  assert.ok(entries.length >= 65, `Expected 65+ entries, got ${entries.length}`);
  assert.equal(maps.length, 3, 'Should create 3 linked Atlas maps');
  assert.ok(media.length >= 13, 'Should create Story Cover + 12 character portraits');
  assert.equal(notes.length, 2);
  assert.ok(notes[0].mentionEntryIds.length >= 3, 'Inbox note 1 should resolve @/#/% mentions');

  // Verify Atlas sub-map links
  const hokkaidoMap = maps[0];
  const abashiriPin = hokkaidoMap.pins.find((p) => p.linkedMapId === maps[1].id);
  const goryokakuPin = hokkaidoMap.pins.find((p) => p.linkedMapId === maps[2].id);
  assert.ok(abashiriPin, 'Hokkaido map should link to Abashiri Prison sub-map');
  assert.ok(goryokakuPin, 'Hokkaido map should link to Goryokaku Star Fort sub-map');

  // Verify Folio boards evaluate with real rows
  assert.equal(gkStory.folioBoards?.length, 2);
  const index = buildStoryIndex(gkStory.id, seededOnce.logs, rels);
  assert.equal(index.arcs.length, 12, 'Should compile all 12 Golden Kamuy arcs');

  const folioCtx = {
    story: gkStory,
    kinds,
    relationTypes: rels,
    entries,
    index,
  };
  for (const board of gkStory.folioBoards ?? []) {
    for (const widget of board.widgets) {
      if (widget.type === 'note') continue;
      const evalRes = evaluateSchemaQuery(widget.query, folioCtx, 314);
      assert.ok(
        evalRes.snapshots.length > 0,
        `Folio widget "${widget.title}" should match Golden Kamuy entries`,
      );
    }
  }
});

test('Golden Kamuy spoiler-safe time travel, character journey, and Math Console queries work accurately', () => {
  const db = applySeedStoryAppearances(seedGoldenKamuyIntoDb(createBootstrapDatabase()));
  const story = db.stories.find((s) => s.templateOrigin === GOLDEN_KAMUY_SEED_ORIGIN)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const maps = (db.storyMaps ?? []).filter((m) => m.storyId === story.id);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const findByName = (name: string) =>
    entries.find((e) => normalizeName(e.name) === normalizeName(name))!;

  const sugimoto = findByName('Sugimoto Saichi');
  const hijikata = findByName('Hijikata Toshizou');
  const ogata = findByName('Ogata Hyakunosuke');
  const mysteryGold = findByName('Location of the Ainu Gold');
  const mysteryNoppera = findByName('Identity of Noppera-bou');

  // Ch 10: early story state
  const goldCh10 = getEntrySnapshot(index, entriesById, kindsById, mysteryGold.id, 10);
  const nopperaCh10 = getEntrySnapshot(index, entriesById, kindsById, mysteryNoppera.id, 10);
  const ogataCh10 = getEntrySnapshot(index, entriesById, kindsById, ogata.id, 10);
  assert.equal(goldCh10?.status, 'Open');
  assert.equal(nopperaCh10?.status, 'Open');
  assert.equal(ogataCh10?.status, 'Alive');

  // Ch 125: Noppera-bou identity solved
  const nopperaCh125 = getEntrySnapshot(index, entriesById, kindsById, mysteryNoppera.id, 125);
  assert.equal(nopperaCh125?.status, 'Solved');

  // Ch 314: finale outcomes
  const goldCh314 = getEntrySnapshot(index, entriesById, kindsById, mysteryGold.id, 314);
  const hijikataCh314 = getEntrySnapshot(index, entriesById, kindsById, hijikata.id, 314);
  const ogataCh314 = getEntrySnapshot(index, entriesById, kindsById, ogata.id, 314);
  const sugimotoCh314 = getEntrySnapshot(index, entriesById, kindsById, sugimoto.id, 314);
  assert.equal(goldCh314?.status, 'Solved');
  assert.equal(hijikataCh314?.status, 'Deceased');
  assert.equal(ogataCh314?.status, 'Deceased');
  assert.equal(sugimotoCh314?.status, 'Alive');
  assert.ok(sugimotoCh314?.pictureId, 'Sugimoto should have an active portrait pictureId');

  // Multi-hop Atlas journey for Sugimoto across Hokkaido & Karafuto
  const journey = computeEntryJourney({
    entryId: sugimoto.id,
    story,
    index,
    entries,
    kinds,
    relationTypes: rels,
    upToChapter: 314,
    map: maps[0],
  });
  assert.ok(
    journey.stops.length >= 6,
    `Expected Sugimoto to have 6+ journey stops on Hokkaido & Karafuto map, got ${journey.stops.length}`,
  );

  // Math Console queries on Golden Kamuy
  const consoleCtx = {
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    memory: story.mathMemory,
  };

  const pathRes = evaluateConsoleInput(
    'path from Sugimoto Saichi to Sofia Goldenhand',
    consoleCtx,
  );
  assert.equal(pathRes.kind, 'path');
  if (pathRes.kind === 'path') {
    assert.equal(pathRes.connected, true);
    assert.ok(pathRes.steps.length >= 1, 'Expected at least 1 hop between Sugimoto and Sofia');
  }

  const folioRes = evaluateConsoleInput(
    'folio pie of characters by skin_status',
    consoleCtx,
  );
  assert.equal(folioRes.kind, 'folio_draft');
  if (folioRes.kind === 'folio_draft') {
    assert.equal(folioRes.widget?.type, 'pie');
    assert.equal(folioRes.widget?.groupBy?.fieldId, 'skin_status');
  }
});

test('isLikelyImageFile accepts Android blank MIME and image extensions while rejecting non-images', () => {
  assert.equal(isLikelyImageFile({ type: 'image/png', name: 'shot.png' }), true);
  assert.equal(isLikelyImageFile({ type: '', name: 'content_12345' }), true);
  assert.equal(isLikelyImageFile({ type: 'application/octet-stream', name: 'IMG_001.jpg' }), true);
  assert.equal(isLikelyImageFile({ type: 'text/plain', name: 'portrait.webp' }), true);
  assert.equal(isLikelyImageFile({ type: 'application/pdf', name: 'manual.pdf' }), false);
  assert.equal(isLikelyImageFile({ type: 'text/plain', name: 'notes.txt' }), false);
  assert.equal(isLikelyImageFile(null), false);
});

test('Golden Kamuy tracks Ogata multi-stint leave-and-rejoin cleanly and seeds Group role hierarchies', async () => {
  const { resolveRelationStints } = await import('../utils/stintResolver');
  const { getEffectiveRoleHierarchy } = await import('../utils/roleHierarchy');

  const db = applySeedStoryAppearances(seedGoldenKamuyIntoDb(createBootstrapDatabase()));
  const story = db.stories.find((s) => s.templateOrigin === GOLDEN_KAMUY_SEED_ORIGIN)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, rels);

  const memberRel = rels.find((r) => r.id === story.roleMap.membership)!;
  const ogata = entries.find((e) => normalizeName(e.name) === normalizeName('Ogata Hyakunosuke'))!;
  const seventh = entries.find((e) => normalizeName(e.name) === normalizeName('7th Division'))!;
  const factionKind = kinds.find((k) => k.id === seventh.kindId)!;
  const charKind = kinds.find((k) => k.id === ogata.kindId)!;

  // At Ch 295 (mid-Goryokaku), Ogata is actively on his 2nd stint with Hijikata Faction
  const stints295 = resolveRelationStints({
    index,
    subjectIds: new Set([ogata.id]),
    relationType: memberRel,
    direction: 'out',
    viewChapter: 295,
    entriesById: new Map(entries.map((e) => [e.id, e])),
    kindsById: new Map(kinds.map((k) => [k.id, k])),
  });
  assert.equal(stints295.activeStints.length, 1);
  assert.equal(stints295.activeStints[0].otherName, 'Hijikata Faction');
  assert.equal(stints295.activeStints[0].stintNumber, 2);
  assert.equal(stints295.activeStints[0].isRejoin, true);
  assert.equal(stints295.activeStints[0].start, 288);

  // At Ch 314, all 4 stints appear cleanly in chronological order
  const stints314 = resolveRelationStints({
    index,
    subjectIds: new Set([ogata.id]),
    relationType: memberRel,
    direction: 'out',
    viewChapter: 314,
    entriesById: new Map(entries.map((e) => [e.id, e])),
    kindsById: new Map(kinds.map((k) => [k.id, k])),
  });
  assert.deepEqual(
    stints314.chronologicalTimeline.map((s) => `${s.otherName}#${s.stintNumber}:${s.start}-${s.end ?? 'now'}`),
    [
      '7th Division#1:8-52',
      'Hijikata Faction#1:52-68',
      'Sugimoto Party#1:68-138',
      'Hijikata Faction#2:288-305',
    ],
  );

  // Group-only gating verified on Golden Kamuy Kinds
  assert.equal(getEffectiveRoleHierarchy(charKind, ogata).isEnabled, false);
  const seventhHier = getEffectiveRoleHierarchy(factionKind, seventh);
  assert.equal(seventhHier.isEnabled, true);
  assert.equal(seventhHier.isCustomOverride, true);
  assert.ok(seventhHier.tiers.length >= 4);
});

