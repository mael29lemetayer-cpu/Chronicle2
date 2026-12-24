import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialDatabase,
  createStoryFromTemplate,
  duplicateStory,
  exportStoryMarkdown,
} from './seedAndFixtures';
import {
  LOTM_BOOK1_SCRIPT,
  LOTM_BOOK1_TEMPLATE,
  buildLotmBook1Maps,
} from './lotmBook1Complete';
import { runFormulaScript } from '../engine/formulaEngine';
import {
  buildStoryIndex,
  getActiveLinks,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import { normalizeName } from '../engine/normalize';
import {
  buildEntryChapterDiff,
  buildPreviouslyOnRecap,
  buildSwimlaneMatrix,
  findAbsentEntries,
  isEntryDiscoveredAt,
} from '../utils/temporalAnalytics';
import {
  computeGraphCentrality,
  evaluateConsoleInput,
} from '../utils/mathConsoleEngine';
import { runMathematicalAudit } from '../utils/mathAdvisor';
import {
  computeEntryJourney,
  computePinOccupantsAtChapter,
  resolveLocationRelationIds,
} from '../utils/atlasJourney';

// Strict Book 2 (Circle of Inevitability) blocklist — MUST have ZERO matches anywhere!
const FORBIDDEN_COI_TERMS = [
  'circle of inevitability',
  'lumian',
  'aurore',
  'franca',
  'jenna',
  'termiboros',
  'cordu',
  'anthony reid',
  'ludwig',
  'albus medici',
  'dancer pathway',
  'boon',
  'morora',
  'fourth epoch trier',
  'samaritan women',
  'vortex incident',
  'celestial master',
  'omabella',
  'higdon',
];

test('LOTM Book 1 Complete script has ZERO Book 2 (Circle of Inevitability) contamination', () => {
  const lower = LOTM_BOOK1_SCRIPT.toLowerCase();
  for (const term of FORBIDDEN_COI_TERMS) {
    assert.equal(
      lower.includes(term),
      false,
      `Forbidden Book 2 (COI) term detected in LOTM_BOOK1_SCRIPT: "${term}"`,
    );
  }
});

test('LOTM Book 1 Complete compiles with ZERO formula errors and meets exhaustive scale across all entity kinds', () => {
  const created = createStoryFromTemplate(LOTM_BOOK1_TEMPLATE, {
    name: 'Lord of the Mysteries — Book 1 (Complete)',
    emoji: '🃏',
    color: '#4338CA',
    totalChapters: 1394,
  });
  created.story.readingChapter = 1394;
  created.story.viewChapter = 1394;

  const baseDb = {
    version: 4 as const,
    activeStoryId: created.story.id,
    stories: [created.story],
    kinds: created.kinds,
    relationTypes: created.relationTypes,
    entries: [],
    logs: [],
    notes: [],
    media: [],
    layouts: [],
    storyMaps: [],
    userTemplates: [],
    recentFormulas: {},
    drafts: {},
    dumpMetrics: [],
    settings: {
      theme: 'light' as const,
      showFutureEntries: false,
      binRetentionDays: 30,
      floatingArrowEnabled: true,
      floatingArrowSide: 'right' as const,
      floatingArrowYPercent: 52,
      floatingArrowCompact: true,
      floatingArrowOpacity: 0.92,
      aiLastTestedAt: null,
      aiLastTestOk: false,
    },
  };

  const t0 = performance.now();
  const res = runFormulaScript(baseDb, created.story.id, LOTM_BOOK1_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  });
  const compileMs = performance.now() - t0;

  const planErrors = res.plan.diagnostics.filter((d) => d.severity === 'error');
  assert.equal(
    planErrors.length,
    0,
    `Expected 0 formula errors, got ${planErrors.length}: ${planErrors
      .slice(0, 8)
      .map((e) => `#${e.statementIndex}: ${e.headline}`)
      .join(' | ')}`,
  );
  assert.ok(compileMs < 5000, `Expected compilation under 5s, took ${compileMs.toFixed(1)}ms`);

  const entries = res.db.entries.filter((e) => e.storyId === created.story.id && e.deletedAt === null);
  const kindsByName = new Map(created.kinds.map((k) => [k.name, k.id]));
  const countByKind = (name: string) =>
    entries.filter((e) => e.kindId === kindsByName.get(name)).length;

  const charCount = countByKind('Character');
  const pathwayCount = countByKind('Sequence Type');
  const seqCount = countByKind('Sequence');
  const factionCount = countByKind('Faction');
  const locCount = countByKind('Location');
  const artifactCount = countByKind('Sealed Artifact');
  const eventCount = countByKind('Event');
  const mysteryCount = countByKind('Mystery');
  const conceptCount = countByKind('Concept');

  assert.ok(charCount >= 120, `Expected >= 120 Characters, got ${charCount}`);
  assert.equal(pathwayCount, 22, `Expected all 22 Pathways, got ${pathwayCount}`);
  assert.equal(seqCount, 220, `Expected all 220 Sequences (22x10), got ${seqCount}`);
  assert.ok(factionCount >= 40, `Expected >= 40 Factions, got ${factionCount}`);
  assert.ok(locCount >= 60, `Expected >= 60 Locations, got ${locCount}`);
  assert.ok(artifactCount >= 55, `Expected >= 55 Sealed Artifacts/Sefirot, got ${artifactCount}`);
  assert.ok(eventCount >= 50, `Expected >= 50 Events, got ${eventCount}`);
  assert.ok(mysteryCount >= 10, `Expected >= 10 Mysteries, got ${mysteryCount}`);
  assert.ok(conceptCount >= 16, `Expected >= 16 Concepts, got ${conceptCount}`);

  // Verify all 8 Book 1 Volumes as Arcs
  const index = buildStoryIndex(created.story.id, res.db.logs, created.relationTypes);
  assert.equal(index.arcs.length, 8, `Expected 8 Book 1 Volumes, got ${index.arcs.length}`);
  assert.equal(index.arcs[0].name, 'Vol. 1: Clown');
  assert.equal(index.arcs[7].name, 'Vol. 8: Fool');
  assert.equal(index.maxChapter, 1394);

  // Verify 3 interconnected Atlas Maps
  const maps = buildLotmBook1Maps(created.story.id, entries);
  assert.equal(maps.length, 3, 'Expected 3 linked Atlas Maps (World, Backlund, Tingen)');
  const entryIdSet = new Set(entries.map((e) => e.id));
  for (const m of maps) {
    assert.ok(m.pins.length >= 7, `Map "${m.name}" has too few pins: ${m.pins.length}`);
    assert.ok(
      (m.imageDataUrl ?? '').startsWith('data:image/svg+xml'),
      `Map "${m.name}" must use inline SVG`,
    );
    for (const pin of m.pins) {
      assert.ok(entryIdSet.has(pin.entryId), `Invalid pin entryId on map "${m.name}"`);
    }
  }
  const linkedPinCount = maps[0].pins.filter((p) => Boolean(p.linkedMapId)).length;
  assert.equal(linkedPinCount, 2, 'World map must link to both Backlund and Tingen maps');
});

test('LOTM Book 1 Complete temporal progression, Tarot Club Ch 1394 canonical ranks, and all Chronicle engines stress test', () => {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.templateOrigin === LOTM_BOOK1_TEMPLATE.name);
  assert.ok(story, 'LOTM Book 1 Complete must be seeded by createInitialDatabase()');

  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id && !r.archived);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const maps = (db.storyMaps ?? []).filter((m) => m.storyId === story.id && m.deletedAt === null);
  assert.equal(maps.length, 3);

  const index = buildStoryIndex(story.id, db.logs, rels);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const walksRel = rels.find((r) => r.code === 'walks')!;
  const locatedRel = rels.find((r) => r.code === 'located_in')!;

  const findEntry = (name: string) => {
    const e = entries.find((x) => normalizeName(x.name) === normalizeName(name));
    assert.ok(e, `Missing expected Book 1 entry: ${name}`);
    return e;
  };

  const getRoleAt = (entryId: string, relId: string, ch: number) =>
    getActiveLinks(index, ch).find((l) => l.fromId === entryId && l.relationTypeId === relId)?.role ?? null;

  const getTargetNameAt = (entryId: string, relId: string, ch: number) => {
    const tid = getActiveLinks(index, ch).find((l) => l.fromId === entryId && l.relationTypeId === relId)?.toId;
    return tid ? entries.find((e) => e.id === tid)?.name ?? null : null;
  };

  // 1. Verify Klein Moretti's full Seq 9 -> Seq 0 -> Half-ATS progression across all 8 Volumes!
  const klein = findEntry('Klein Moretti');
  assert.equal(getRoleAt(klein.id, walksRel.id, 30), 'Seq 9: Seer');
  assert.equal(getRoleAt(klein.id, walksRel.id, 162), 'Seq 8: Clown');
  assert.equal(getRoleAt(klein.id, walksRel.id, 299), 'Seq 7: Magician');
  assert.equal(getRoleAt(klein.id, walksRel.id, 386), 'Seq 6: Faceless');
  assert.equal(getRoleAt(klein.id, walksRel.id, 688), 'Seq 5: Marionettist');
  assert.equal(getRoleAt(klein.id, walksRel.id, 940), 'Seq 4: Bizarro Sorcerer');
  assert.equal(getRoleAt(klein.id, walksRel.id, 1138), 'Seq 3: Scholar of Yore');
  assert.equal(getRoleAt(klein.id, walksRel.id, 1264), 'Seq 2: Miracle Invoker');
  assert.equal(getRoleAt(klein.id, walksRel.id, 1335), 'Seq 1: Attendant of Mysteries');
  assert.equal(getRoleAt(klein.id, walksRel.id, 1372), 'Seq 0: Fool');
  assert.equal(getRoleAt(klein.id, walksRel.id, 1394), 'Half-ATS');

  // Verify Klein's location time-travel across continents and realms
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 1), 'Iron Cross Street');
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 235), '15 Minsk Street');
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 483), 'Bayam');
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 734), '160 Böklund Street');
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 1168), 'Chernobyl');
  assert.equal(getTargetNameAt(klein.id, locatedRel.id, 1394), 'Sefirah Castle');

  // 2. Verify STRICT Book 1 Ch 1394 final Tarot Club Sequences (zero COI promotions!)
  const expectedBook1EndRanks: Array<[string, string]> = [
    ['Audrey Hall', 'Seq 3: Dream Weaver'],
    ['Alger Wilson', 'Seq 4: Cataclysmic Interrer'],
    ['Derrick Berg', 'Seq 4: Unshadowed'],
    ['Fors Wall', 'Seq 4: Secrets Sorcerer'],
    ['Emlyn White', 'Seq 4: Shaman King'],
    ['Cattleya', 'Seq 4: Mysticologist'],
    ['Leonard Mitchell', 'Seq 4: Nightwatcher'],
    ['Xio Derecha', 'Seq 4: Imperative Mage'],
  ];
  for (const [memberName, expectedSeq] of expectedBook1EndRanks) {
    const member = findEntry(memberName);
    assert.equal(
      getRoleAt(member.id, walksRel.id, 1394),
      expectedSeq,
      `${memberName} must be strictly at Book 1 Ch 1394 rank (${expectedSeq})`,
    );
  }

  // 3. Verify Spoiler-Proof Fog of War & Mystery Resolution Timeline
  const transmigration = findEntry('Transmigration Mystery');
  assert.equal(
    getEntrySnapshot(index, entriesById, kindsById, transmigration.id, 213)?.fields.state?.value,
    'Open',
    'Transmigration Mystery must still be Open at end of Vol 1 (Ch 213)',
  );
  assert.equal(
    getEntrySnapshot(index, entriesById, kindsById, transmigration.id, 1168)?.fields.state?.value,
    'Solved',
    'Transmigration Mystery must become Solved at Chernobyl (Ch 1168)',
  );
  const adam = findEntry('Adam');
  assert.equal(isEntryDiscoveredAt(index, adam.id, 213), false, 'Adam must remain hidden at Ch 213');
  assert.equal(isEntryDiscoveredAt(index, adam.id, 1394), true, 'Adam must be visible by Ch 1394');

  // 4. Stress-test Atlas Journey & Map Occupants
  const locRelIds = resolveLocationRelationIds(story, kinds, rels);
  assert.ok(locRelIds.length > 0);
  const kleinJourney = computeEntryJourney({
    entryId: klein.id,
    map: maps[0],
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    upToChapter: 1394,
  });
  assert.ok(
    kleinJourney.stops.length >= 6,
    `Expected multi-chapter Atlas journey for Klein, got ${kleinJourney.stops.length}`,
  );
  assert.ok(
    kleinJourney.onMapStops.length >= 4,
    `Expected >= 4 on-map stops on World Atlas for Klein, got ${kleinJourney.onMapStops.length}`,
  );

  const worldOccupants = computePinOccupantsAtChapter({
    map: maps[0],
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    viewChapter: 1394,
  });
  assert.ok(worldOccupants.size > 0, 'World map must compute live occupants at Ch 1394');

  // 5. Stress-test Analytics, Math Console, Advisor, Duplication & Markdown Export
  const visible1394 = getVisibleEntrySnapshots(index, entries, kinds, 1394);
  assert.ok(visible1394.length >= 580, `Expected >= 580 visible entries at Ch 1394, got ${visible1394.length}`);

  const activeLinks1394 = getActiveLinks(index, 1394);
  const charKind = kinds.find((k) => k.name === 'Character')!;
  const centrality = computeGraphCentrality(visible1394, activeLinks1394, charKind.id);
  assert.ok(centrality.length > 0);
  assert.equal(centrality[0].entryId, klein.id, 'Klein Moretti should rank #1 in character graph centrality');

  const consoleCtx = {
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
  };
  const rankRes = evaluateConsoleInput('rank by centrality', consoleCtx);
  assert.equal(rankRes.kind, 'centrality', 'Console rank by centrality should return centrality ranking');
  const recapRes = evaluateConsoleInput('recap 1150 to 1394', consoleCtx);
  assert.ok(recapRes.title.length > 0, 'Console recap should return a valid title');

  const recap = buildPreviouslyOnRecap(story, index, entries, kinds, rels, 1150, 1394);
  assert.ok(recap.events.length >= 8, `Expected >= 8 recap events in Vols 6–8, got ${recap.events.length}`);

  const diff = buildEntryChapterDiff(index, entries, kinds, rels, klein.id, 213, 1394);
  assert.ok(diff, 'Klein diff from Ch 213 to 1394 must exist');
  assert.ok(
    diff.addedLinks.length + diff.fieldDiffs.length > 0,
    'Klein diff from Ch 213 to 1394 must show pathway/location/item/field changes',
  );

  const swimlanes = buildSwimlaneMatrix(story, index, entries, kinds, rels, 1394, { mode: 'arcs' });
  assert.equal(swimlanes.columns.length, 8, 'Swimlane arc matrix must cover all 8 Book 1 Volumes');
  assert.ok(swimlanes.rows.length > 0, 'Swimlane matrix must contain tracked entity rows');

  const absent = findAbsentEntries(index, entries, kinds, 1394, 400);
  assert.ok(absent.length > 0, 'Should detect early Tingen/Backlund characters absent for >400 chapters');

  const audit = runMathematicalAudit({
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
  });
  assert.ok(audit.scannedEntries >= 580, `Audit should scan >= 580 entries, got ${audit.scannedEntries}`);

  // Verify Deep Duplication & Obsidian Markdown Export on massive Book 1 story
  const dup = duplicateStory(db, story.id, { name: 'LOTM Book 1 Copy', scope: 'everything' });
  const copiedMaps = (dup.db.storyMaps ?? []).filter((m) => m.storyId === dup.newStoryId);
  assert.equal(copiedMaps.length, 3, 'duplicateStory must preserve all 3 linked Atlas Maps');

  const md = exportStoryMarkdown(db, story.id, 1394);
  assert.ok(md.includes('Klein Moretti') && md.includes('Sefirah Castle'), 'Markdown export must render Book 1 entries');
});
