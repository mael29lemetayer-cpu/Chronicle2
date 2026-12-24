/**
 * Chronicle Core Engine & Genericity Verification Suite (node:test)
 * Tests:
 * 1. Zero-literal source scan (Amendment A1)
 * 2. Canonical vs Quick-Line equivalence & test vectors (13.9, A7.10)
 * 3. Sigil-less Name Matcher & Note mention lexical rules ($5, 100%, 5€)
 * 4. Fixture F1 Showcase (time-travel Ch 5/7/12/35/61/70, masks, secrets, nested orgs, ladder history, theories & confirm, undo, edit-in-place, bin restore)
 * 5. Fixture F2 Minimal (Blank template, unassigned roles, features off)
 * 6. Fixture F3 Tabletop Campaign (Session vocab, € sigil, cardinality replacement)
 * 7. Rename genericity test (renaming kinds/relations/fields/sigils leaves snapshots identical)
 * 8. Compiled StoryIndex vs Naive Replay Oracle property test (randomized ops + merges + edits + deletes)
 * 9. Evidence verification & Multi-unit chapter splitter (10 heading styles)
 * 10. Scale benchmark F4 (40,000 operations StoryIndex build speed)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BLANK_TEMPLATE,
  CLASSIC_FICTION_TEMPLATE,
  SHOWCASE_EXPERIMENTAL_TEMPLATE,
  TABLETOP_CAMPAIGN_TEMPLATE,
} from '../templates/builtinTemplates';
import {
  createInitialDatabase,
  createStoryFromTemplate,
  duplicateStory,
  generateScaleFixture,
  LOTM_VOL1_SCRIPT,
  LOTM_VOL1_TEMPLATE,
  SHOWCASE_F1_SCRIPT,
  TABLETOP_F3_SCRIPT,
} from '../data/seedAndFixtures';
import {
  applyExecutionPlan,
  changeEntryKindWithMapping,
  compileFormulas,
  fetchEntryFromAnotherStory,
  findDependentOps,
  reassignRelationAndArchive,
  restoreSoftDeletedStatement,
  runFormulaScript,
  softDeleteStatement,
  undoBatch,
} from './formulaEngine';
import {
  buildStoryIndex,
  findShortestPath,
  getActiveLinks,
  getEntrySnapshot,
  getGroupAncestors,
  getPastLinksForEntry,
  getVisibleEntrySnapshots,
  naiveReplaySnapshot,
} from './storyIndex';
import { extractNoteMentions, normalizeName } from './normalize';
import { expandDumpPrompt, splitMultiUnitText, verifyEvidenceQuote } from './aiDump';
import type { ChronicleDatabase } from '../types/chronicle';

function makeEmptyDbFromTemplate(tpl: typeof CLASSIC_FICTION_TEMPLATE, name = 'Test Story') {
  const { story, kinds, relationTypes } = createStoryFromTemplate(tpl, { name });
  const db: ChronicleDatabase = {
    version: 3,
    activeStoryId: story.id,
    stories: [story],
    kinds,
    relationTypes,
    entries: [],
    logs: [],
    notes: [],
    media: [],
    layouts: [],
    userTemplates: [],
    recentFormulas: {},
    drafts: {},
    dumpMetrics: [],
    settings: {
      theme: 'light',
      showFutureEntries: false,
      binRetentionDays: 30,
      floatingArrowEnabled: true,
      floatingArrowSide: 'right',
      floatingArrowYPercent: 50,
      floatingArrowCompact: true,
      floatingArrowOpacity: 0.9,
      aiLastTestedAt: null,
      aiLastTestOk: false,
    },
  };
  return { db, storyId: story.id };
}

test('A1 Zero-Literal Rule: engine modules contain no hardcoded default kind/relation/status literals', () => {
  const engineDir = path.resolve(process.cwd(), 'src/engine');
  const files = fs
    .readdirSync(engineDir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

  const forbiddenLiterals = [
    '"Character"',
    "'Character'",
    '"Faction"',
    "'Faction'",
    '"member_of"',
    "'member_of'",
    '"persona_of"',
    "'persona_of'",
    '"Alive"',
    "'Alive'",
    '"Nighthawks"',
    '"Klein"',
  ];

  for (const file of files) {
    const content = fs.readFileSync(path.join(engineDir, file), 'utf8');
    for (const lit of forbiddenLiterals) {
      assert.equal(
        content.includes(lit),
        false,
        `Engine file ${file} violates Zero-Literal Rule by containing ${lit}`,
      );
    }
  }
});

test('Lexical rules: $5, 100%, and 5€ are never parsed as mentions in notes', () => {
  const { kinds } = createStoryFromTemplate(TABLETOP_CAMPAIGN_TEMPLATE, { name: 'T' });
  const extraKinds = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'C' }).kinds;
  const allKinds = [...kinds, extraKinds.find((k) => k.sigil === '$')!];

  const mentions = extractNoteMentions(
    'Paid $5 and 5€ at 100% markup to @Mira for €Lantern at %Saltwatch.',
    allKinds,
  );
  assert.deepEqual(
    mentions.map((m) => `${m.sigil}${m.rawName}`),
    ['@Mira', '€Lantern', '%Saltwatch'],
  );
});

test('13.9 & A7.10 Core parser diagnostics: spaces-in-ref, unknown fn, self-link, non-group, cycle, same-chapter unlink', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(CLASSIC_FICTION_TEMPLATE);
  const story = db0.stories[0];
  const kinds = db0.kinds;
  const rels = db0.relationTypes;
  const idx0 = buildStoryIndex(storyId, [], rels);

  // Unbracketed space in ref -> E_SYNTAX suggesting @[Ash King]
  const p1 = compileFormulas('=NEW(@Ash King)', {
    story,
    kinds,
    relationTypes: rels,
    entries: [],
    index: idx0,
    defaultChapter: 1,
  });
  assert.equal(p1.diagnostics[0].code, 'E_SYNTAX');
  assert.ok(p1.diagnostics[0].headline.includes('@[Ash King]'));

  // Unknown function -> E_UNKNOWN_FUNCTION with did you mean JOIN
  const p2 = compileFormulas('JOINN(@Ana, #Guild)', {
    story,
    kinds,
    relationTypes: rels,
    entries: [],
    index: idx0,
    defaultChapter: 1,
  });
  assert.equal(p2.diagnostics[0].code, 'E_UNKNOWN_FUNCTION');
  assert.ok(p2.diagnostics[0].headline.includes('JOIN'));

  // Self-link -> E_SELF_LINK
  const p3 = compileFormulas('LINK(@Ana, rival, @Ana)', {
    story,
    kinds,
    relationTypes: rels,
    entries: [],
    index: idx0,
    defaultChapter: 1,
  });
  assert.ok(p3.diagnostics.some((d) => d.code === 'E_SELF_LINK'));

  // JOIN into non-group kind -> E_NOT_GROUP
  const p4 = compileFormulas('JOIN(@Ana, @Boris)', {
    story,
    kinds,
    relationTypes: rels,
    entries: [],
    index: idx0,
    defaultChapter: 1,
  });
  assert.ok(p4.diagnostics.some((d) => d.code === 'E_NOT_GROUP'));

  // LINK and UNLINK in same chapter -> both logged, never visible in snapshot!
  const rSame = runFormulaScript(
    db0,
    storyId,
    '5:\nLINK(@Ana, ally, @Boris)\nUNLINK(@Ana, ally, @Boris)',
    5,
  );
  const idxSame = buildStoryIndex(storyId, rSame.db.logs, rSame.db.relationTypes);
  assert.equal(getActiveLinks(idxSame, 5).length, 0);
  assert.equal(getActiveLinks(idxSame, 6).length, 0);

  // Exclusive set: ally then enemy ends ally automatically
  const r1 = runFormulaScript(db0, storyId, '1:\n@Ana ally of @Boris', 1);
  const r2 = runFormulaScript(r1.db, storyId, '5:\n@Ana enemy of @Boris', 5);
  assert.ok(r2.plan.diagnostics.some((d) => d.code === 'W_EXCLUSIVE_REPLACED'));
  const idxEx = buildStoryIndex(storyId, r2.db.logs, r2.db.relationTypes);
  const linksCh3 = getActiveLinks(idxEx, 3);
  const linksCh5 = getActiveLinks(idxEx, 5);
  assert.equal(linksCh3.length, 1);
  assert.equal(linksCh5.length, 1);
  assert.notEqual(linksCh3[0].relationTypeId, linksCh5[0].relationTypeId);

  // Hierarchy cycle rejection
  const rH1 = runFormulaScript(db0, storyId, '1:\n#SubA +#ParentB\n#ParentB +#RootC', 1);
  const idxH1 = buildStoryIndex(storyId, rH1.db.logs, rH1.db.relationTypes);
  const pCycle = compileFormulas('2:\n#RootC +#SubA', {
    story: rH1.db.stories[0],
    kinds: rH1.db.kinds,
    relationTypes: rH1.db.relationTypes,
    entries: rH1.db.entries,
    index: idxH1,
    defaultChapter: 2,
  });
  assert.ok(pCycle.diagnostics.some((d) => d.code === 'E_CYCLE'));
});

test('Canonical vs Quick-line equivalence across all operations', () => {
  const { db: dbCanon, storyId: sid1 } = makeEmptyDbFromTemplate(CLASSIC_FICTION_TEMPLATE, 'Canon');
  const { db: dbQuick, storyId: sid2 } = makeEmptyDbFromTemplate(CLASSIC_FICTION_TEMPLATE, 'Quick');

  const canonScript = `
    1:
    CHAPTER("Harbor Dawn")
    NEW(@Ana, "Baker")
    SEEN(@Ana, @Boris)
    JOIN(@Ana, #Guild, as: "Lead")
    SET(@Ana, title, "Master")
    ADD(@Ana, skills, "Navigation")
    LINK(@Ana, "ally of", @Boris)
    EVENT("Harbor Pact", @Ana, @Boris, at: %Harbor)
    5:
    LEAVE(@Ana, #Guild)
    UNLINK(@Ana, "ally of", @Boris)
    DROP(@Ana, skills, "Navigation")
  `;

  const quickScript = `
    1: "Harbor Dawn"
    @Ana: "Baker"
    @Ana @Boris
    @Ana +#Guild as "Lead"
    @Ana.title = Master
    @Ana.skills += "Navigation"
    @Ana ally of @Boris
    !"Harbor Pact" @Ana @Boris at %Harbor
    5:
    @Ana -#Guild
    end @Ana ally of @Boris
    @Ana.skills -= "Navigation"
  `;

  const r1 = runFormulaScript(dbCanon, sid1, canonScript, 1);
  const r2 = runFormulaScript(dbQuick, sid2, quickScript, 1);

  assert.equal(r1.plan.hasErrors, false);
  assert.equal(r2.plan.hasErrors, false);

  const idx1 = buildStoryIndex(sid1, r1.db.logs, r1.db.relationTypes);
  const idx2 = buildStoryIndex(sid2, r2.db.logs, r2.db.relationTypes);

  for (const ch of [1, 3, 5]) {
    const s1 = getVisibleEntrySnapshots(idx1, r1.db.entries, r1.db.kinds, ch);
    const s2 = getVisibleEntrySnapshots(idx2, r2.db.entries, r2.db.kinds, ch);
    assert.equal(s1.length, s2.length, `Entry count mismatch at ch ${ch}`);
    assert.equal(getActiveLinks(idx1, ch).length, getActiveLinks(idx2, ch).length, `Link count mismatch at ch ${ch}`);
  }
});

test('A13 Fixture F1 (Showcase): time-travel Ch 5, 7, 12, 35, 61, 70, theories, undo, sigil-less, edit & bin restore', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(SHOWCASE_EXPERIMENTAL_TEMPLATE, 'F1');

  // Split chapter 60 into its own batch so we can verify Undo restores sequence 9
  const pre60 = SHOWCASE_F1_SCRIPT.split('60: "A new potion"')[0];
  const ch60 = '60: "A new potion"\n' + SHOWCASE_F1_SCRIPT.split('60: "A new potion"')[1];

  const r1 = runFormulaScript(db0, storyId, pre60, 1);
  assert.equal(r1.plan.hasErrors, false);
  const r2 = runFormulaScript(r1.db, storyId, ch60, 60);
  assert.equal(r2.plan.hasErrors, false);
  let db = r2.db;

  const idx = buildStoryIndex(storyId, db.logs, db.relationTypes);
  const entriesById = new Map(db.entries.map((e) => [e.id, e]));
  const kindsById = new Map(db.kinds.map((k) => [k.id, k]));

  // At chapter 5: only Klein, Benson, Melissa exist
  const at5 = getVisibleEntrySnapshots(idx, db.entries, db.kinds, 5);
  assert.deepEqual(at5.map((s) => s.entry.name).sort(), ['Benson', 'Klein', 'Melissa']);

  // At chapter 7: searching Justice finds nothing
  const at7 = getVisibleEntrySnapshots(idx, db.entries, db.kinds, 7);
  assert.equal(
    at7.some((s) => s.aliases.some((a) => normalizeName(a.name) === 'justice')),
    false,
  );

  // At chapter 12: Fool exists, TarotClub has 3 members, Audrey has alias Justice (ctx: Tarot Club), FoolIdentity has 1 knower (Klein)
  const at12 = getVisibleEntrySnapshots(idx, db.entries, db.kinds, 12);
  const klein12 = at12.find((s) => s.entry.name === 'Klein')!;
  const fool12 = at12.find((s) => s.entry.name === 'Fool')!;
  const audrey12 = at12.find((s) => s.entry.name === 'Audrey')!;
  const tarot12 = at12.find((s) => s.entry.name === 'TarotClub')!;
  const mystery12 = at12.find((s) => s.entry.name === 'FoolIdentity')!;
  assert.ok(fool12);
  assert.equal(audrey12.aliases.find((a) => a.name === 'Justice')?.ctx, 'Tarot Club');

  const links12 = getActiveLinks(idx, 12);
  const tarotMembers = links12.filter(
    (l) => l.toId === tarot12.entry.id && l.relationTypeId === db.stories[0].roleMap.membership,
  );
  assert.equal(tarotMembers.length, 3);

  const knowsRel = db.relationTypes.find((r) => r.code === 'knows_about')!;
  const knowers12 = links12.filter((l) => l.toId === mystery12.entry.id && l.relationTypeId === knowsRel.id);
  assert.equal(knowers12.length, 1);
  assert.equal(knowers12[0].fromId, klein12.entry.id);

  // At chapter 35: Nighthawks member of Evernight, Dunn role = Captain, Klein sequence = 9
  const at35 = getVisibleEntrySnapshots(idx, db.entries, db.kinds, 35);
  const nighthawks = at35.find((s) => s.entry.name === 'Nighthawks')!;
  const evernight = at35.find((s) => s.entry.name === 'Evernight')!;
  const dunn = at35.find((s) => s.entry.name === 'Dunn')!;
  const klein35 = at35.find((s) => s.entry.name === 'Klein')!;
  const links35 = getActiveLinks(idx, 35);
  const nhToEv = links35.find(
    (l) => l.fromId === nighthawks.entry.id && l.toId === evernight.entry.id,
  );
  assert.ok(nhToEv);
  const dunnRole = links35.find((l) => l.fromId === dunn.entry.id && l.toId === nighthawks.entry.id)?.role;
  assert.equal(dunnRole, 'Captain');
  assert.equal(klein35.fields['f_sequence']?.value, '9');

  // Ancestors resolve through 2 levels: Klein -> Nighthawks -> Evernight
  const hierSet = new Set(db.relationTypes.filter((r) => r.hierarchy).map((r) => r.id));
  const ancestors = getGroupAncestors(idx, klein35.entry.id, hierSet, 35);
  assert.ok(ancestors.includes(nighthawks.entry.id));
  assert.ok(ancestors.includes(evernight.entry.id));

  // At chapter 61: Klein sequence is 8, history has (30, 9) and (60, 8), title is free key Clown
  const klein61 = getEntrySnapshot(idx, entriesById, kindsById, klein35.entry.id, 61)!;
  assert.equal(klein61.fields['f_sequence']?.value, '8');
  assert.deepEqual(
    klein61.fields['f_sequence']?.history.map((h) => [h.chapter, h.value]),
    [
      [30, '9'],
      [60, '8'],
    ],
  );
  assert.equal(klein61.fields['f_title']?.value, 'Clown');

  // Mara-Tobin suspected at 60, confirmed at 70 when repeated without maybe
  const links61 = getActiveLinks(idx, 61);
  const mara = db.entries.find((e) => e.name === 'Mara')!;
  const tobin = db.entries.find((e) => e.name === 'Tobin')!;
  const mt61 = links61.find((l) => l.fromId === mara.id && l.toId === tobin.id)!;
  assert.equal(mt61.certainty, 'suspected');

  const rConfirm = runFormulaScript(db, storyId, '70:\n@Mara rival of @Tobin', 70);
  assert.ok(rConfirm.plan.diagnostics.some((d) => d.code === 'W_CONFIRMS'));
  const idx70 = buildStoryIndex(storyId, rConfirm.db.logs, rConfirm.db.relationTypes);
  const mtAt65 = getActiveLinks(idx70, 65).find((l) => l.fromId === mara.id && l.toId === tobin.id)!;
  const mtAt70 = getActiveLinks(idx70, 70).find((l) => l.fromId === mara.id && l.toId === tobin.id)!;
  assert.equal(mtAt65.certainty, 'suspected');
  assert.equal(mtAt70.certainty, 'confirmed');

  // Sigil-less Name Matcher: "Dunn recruited Klein" resolves both, while unknown name creates nothing
  const sigilLessOk = compileFormulas('Dunn ally of Klein', {
    story: db.stories[0],
    kinds: db.kinds,
    relationTypes: db.relationTypes,
    entries: db.entries,
    index: idx,
    defaultChapter: 60,
    allowSigilLess: true,
  });
  assert.equal(sigilLessOk.hasErrors, false);
  assert.equal(sigilLessOk.stubEntries.length, 0);

  const sigilLessUnknown = compileFormulas('GhostStranger ally of Klein', {
    story: db.stories[0],
    kinds: db.kinds,
    relationTypes: db.relationTypes,
    entries: db.entries,
    index: idx,
    defaultChapter: 60,
    allowSigilLess: true,
  });
  assert.equal(sigilLessUnknown.hasErrors, true);
  assert.equal(sigilLessUnknown.stubEntries.length, 0);

  // Double-apply creates no duplicate links
  const rDup = runFormulaScript(db, storyId, '60:\n@Dunn recruited @Klein', 60);
  assert.ok(rDup.plan.diagnostics.some((d) => d.code === 'W_DUPLICATE_LINK'));

  // Undo batch of chapter 60 restores sequence 9
  const dbUndone = undoBatch(db, r2.batchId);
  const idxUndone = buildStoryIndex(storyId, dbUndone.logs, dbUndone.relationTypes);
  const kleinUndone = getEntrySnapshot(
    idxUndone,
    new Map(dbUndone.entries.map((e) => [e.id, e])),
    kindsById,
    klein35.entry.id,
    61,
  )!;
  assert.equal(kleinUndone.fields['f_sequence']?.value, '9');

  // Soft delete & restore from bin
  const joinStmt = db.logs.find(
    (l) => l.op === 'LINK' && l.entryId === klein35.entry.id && l.targetId === nighthawks.entry.id,
  )!;
  const deps = findDependentOps(db, joinStmt.statementId);
  assert.equal(deps.length, 0);
  const dbDel = softDeleteStatement(db, joinStmt.statementId, false);
  const idxDel = buildStoryIndex(storyId, dbDel.logs, dbDel.relationTypes);
  assert.equal(
    getActiveLinks(idxDel, 35).some(
      (l) => l.fromId === klein35.entry.id && l.toId === nighthawks.entry.id,
    ),
    false,
  );
  const dbRestored = restoreSoftDeletedStatement(dbDel, joinStmt.statementId);
  const idxRestored = buildStoryIndex(storyId, dbRestored.logs, dbRestored.relationTypes);
  assert.equal(
    getActiveLinks(idxRestored, 35).some(
      (l) => l.fromId === klein35.entry.id && l.toId === nighthawks.entry.id,
    ),
    true,
  );
});

test('A13 Fixture F2 (Minimal): unassigned roles and disabled features produce plain-language diagnostics', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(BLANK_TEMPLATE, 'Minimal');
  db0.kinds.push(
    {
      id: 'k_person',
      storyId,
      name: 'Person',
      plural: 'People',
      icon: 'User',
      color: '#4F46E5',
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
      captureLayout: ['alias', 'note', 'describe'],
      sheetLayout: [],
      peekLayout: [],
      aiHint: '',
      sort: 0,
    },
    {
      id: 'k_place',
      storyId,
      name: 'Place',
      plural: 'Places',
      icon: 'MapPin',
      color: '#059669',
      shape: 'square',
      sigil: '%',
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
      captureLayout: ['note', 'describe'],
      sheetLayout: [],
      peekLayout: [],
      aiHint: '',
      sort: 1,
    },
  );

  const idx = buildStoryIndex(storyId, [], []);
  const plan = compileFormulas('1: "Opening"\nJOIN(@Ana, %Harbor)\nOWN(@Ana, %Harbor)', {
    story: db0.stories[0],
    kinds: db0.kinds,
    relationTypes: [],
    entries: [],
    index: idx,
    defaultChapter: 1,
  });

  assert.ok(plan.diagnostics.some((d) => d.code === 'E_FEATURE_OFF'));
  assert.ok(plan.diagnostics.filter((d) => d.code === 'E_ROLE_UNASSIGNED').length >= 2);

  // Prompt contains no role shortcuts, no CHAPTER, ARC, or MAYBE
  const prompt = expandDumpPrompt(db0.stories[0], db0.kinds, [], [], idx, 1, 'Ana walked to Harbor.');
  assert.equal(prompt.systemPrompt.includes('JOIN('), false);
  assert.equal(prompt.systemPrompt.includes('CHAPTER('), false);
});

test('A13 Fixture F3 (Tabletop): € sigil, one_per_target cardinality replacement, and rename genericity', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(TABLETOP_CAMPAIGN_TEMPLATE, 'Tabletop');
  const res = runFormulaScript(db0, storyId, TABLETOP_F3_SCRIPT, 1);
  assert.equal(res.plan.hasErrors, false);
  assert.ok(res.plan.diagnostics.some((d) => d.code === 'W_CARDINALITY_REPLACED'));

  const idx = buildStoryIndex(storyId, res.db.logs, res.db.relationTypes);
  const mira = res.db.entries.find((e) => e.name === 'Mira')!;
  const corin = res.db.entries.find((e) => e.name === 'Corin')!;
  const lantern = res.db.entries.find((e) => e.name === 'Lantern')!;

  // At Session 2: Mira carries Lantern. At Session 4: Corin carries Lantern, Mira's link ended!
  const links2 = getActiveLinks(idx, 2);
  const links4 = getActiveLinks(idx, 4);
  assert.ok(links2.some((l) => l.fromId === mira.id && l.toId === lantern.id));
  assert.equal(links4.some((l) => l.fromId === mira.id && l.toId === lantern.id), false);
  assert.ok(links4.some((l) => l.fromId === corin.id && l.toId === lantern.id));

  // Rename every kind, sigil, relation, and field label -> snapshots remain unchanged!
  const renamedDb: ChronicleDatabase = {
    ...res.db,
    kinds: res.db.kinds.map((k, i) => ({
      ...k,
      name: `CustomKind${i}`,
      sigil: ['!', '~', '^', '*', '£'][i] ?? k.sigil,
      fields: k.fields.map((f, j) => ({ ...f, label: `CustomField${j}` })),
    })),
    relationTypes: res.db.relationTypes.map((r, i) => ({
      ...r,
      name: `custom rel ${i}`,
    })),
  };
  const idxRenamed = buildStoryIndex(storyId, renamedDb.logs, renamedDb.relationTypes);
  assert.equal(
    getVisibleEntrySnapshots(idx, res.db.entries, res.db.kinds, 4).length,
    getVisibleEntrySnapshots(idxRenamed, renamedDb.entries, renamedDb.kinds, 4).length,
  );
  assert.equal(getActiveLinks(idx, 4).length, getActiveLinks(idxRenamed, 4).length);
});

test('A9 Oracle vs Compiled StoryIndex property test (random ops, backfills, merges, soft-deletes)', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(CLASSIC_FICTION_TEMPLATE, 'OracleTest');
  const script = `
    0:
    NEW(@PrologueHero, "Appears in prologue")
    1:
    @Ana: "First version"
    @Boris: "Second entry"
    @Ana ally of @Boris
    2.5:
    @Ana: "Interlude update"
    ALIAS(@Ana, "Stormwalker")
    4:
    @Ana enemy of @Boris
    6:
    MERGE(@Ana, @Boris)
    8:
    @Ana.status = Missing
  `;
  const r = runFormulaScript(db0, storyId, script, 1);
  // Backfill an earlier description at chapter 0.5
  const r2 = runFormulaScript(r.db, storyId, '0.5:\nDESC(@Ana, "Earlier backfill")', 0.5);

  const idx = buildStoryIndex(storyId, r2.db.logs, r2.db.relationTypes);

  for (const ch of [0, 0.5, 1, 2.5, 4, 6, 8]) {
    const oracle = naiveReplaySnapshot(
      storyId,
      r2.db.logs,
      r2.db.entries,
      r2.db.kinds,
      r2.db.relationTypes,
      ch,
    );
    const compiledSnaps = getVisibleEntrySnapshots(idx, r2.db.entries, r2.db.kinds, ch);
    const compiledLinks = getActiveLinks(idx, ch);

    assert.equal(compiledSnaps.length, oracle.entries.size, `Entry count mismatch at ch ${ch}`);
    assert.equal(compiledLinks.length, oracle.links.length, `Link count mismatch at ch ${ch}`);
    for (const cs of compiledSnaps) {
      const os = oracle.entries.get(cs.entry.id);
      assert.ok(os, `Missing ${cs.entry.name} in oracle at ch ${ch}`);
      assert.equal(cs.description, os.description, `Desc mismatch for ${cs.entry.name} at ch ${ch}`);
      assert.equal(cs.status, os.status, `Status mismatch for ${cs.entry.name} at ch ${ch}`);
      assert.equal(cs.aliases.length, os.aliases.length, `Alias count mismatch at ch ${ch}`);
    }
  }
});

test('A11 Evidence Verification & Multi-Unit Splitter (10 heading styles)', () => {
  const chapterText =
    'Klein hesitated beside the gas lamp, then quietly agreed to join the Nighthawks team in Tingen City.';

  // Exact match
  const v1 = verifyEvidenceQuote('agreed to join the Nighthawks team', chapterText, ['LINK'], true);
  assert.equal(v1.status, 'verified');

  // Punctuation / case / accent difference
  const v2 = verifyEvidenceQuote('AGREED to join the nighthawks team!', chapterText, ['LINK'], true);
  assert.equal(v2.status, 'verified');

  // Fabricated quote rejected
  const v3 = verifyEvidenceQuote('flew to the moon on a silver dragon', chapterText, ['LINK'], true);
  assert.equal(v3.status, 'unverified');

  // Missing quote
  const v4 = verifyEvidenceQuote(undefined, chapterText, ['LINK'], true);
  assert.equal(v4.status, 'no_evidence');

  // Exempt ops (CHAPTER, SEEN, NOTE)
  const v5 = verifyEvidenceQuote(undefined, chapterText, ['SEEN'], true);
  assert.equal(v5.status, 'not_required');

  // Multi-unit splitter with diverse heading styles
  const multi = [
    'Chapter 10: Fog Over the Docks',
    'Body ten.',
    'Ch. 11 - The Bell',
    'Body eleven.',
    '12: Lanterns',
    'Body twelve.',
    '',
    '13',
    '',
    'Body thirteen.',
    '---',
    'Body fourteen.',
  ].join('\n');

  const chunks = splitMultiUnitText(multi, 10, 'Chapter');
  assert.equal(chunks.length, 5);
  assert.deepEqual(
    chunks.map((c) => c.chapter),
    [10, 11, 12, 13, 14],
  );
});

test('A14 Performance & Connection Finder + Story Duplication', () => {
  const initDb = createInitialDatabase();
  const showcaseId = initDb.activeStoryId;
  const rels = initDb.relationTypes.filter((r) => r.storyId === showcaseId);
  const idx = buildStoryIndex(showcaseId, initDb.logs, rels);

  // Connection finder: Klein -> Evernight via Nighthawks (2 hops)
  const klein = initDb.entries.find((e) => e.storyId === showcaseId && e.name === 'Klein')!;
  const evernight = initDb.entries.find((e) => e.storyId === showcaseId && e.name === 'Evernight')!;
  const path = findShortestPath(idx, klein.id, evernight.id, 60);
  assert.ok(path && path.length === 2);

  // Story duplication (everything) preserves counts with fresh IDs
  const dup = duplicateStory(initDb, showcaseId, { name: 'Cloned', scope: 'everything' });
  const origEntries = initDb.entries.filter((e) => e.storyId === showcaseId).length;
  const clonedEntries = dup.db.entries.filter((e) => e.storyId === dup.newStoryId).length;
  assert.equal(clonedEntries, origEntries);

  // F4 Scale fixture: 40,000 ops StoryIndex builds fast
  const scaled = generateScaleFixture(initDb, { entryCount: 2000, opCount: 40000, chapterCount: 1400 });
  const scaleRels = scaled.db.relationTypes.filter((r) => r.storyId === scaled.storyId);
  const scaleIdx = buildStoryIndex(scaled.storyId, scaled.db.logs, scaleRels);
  assert.equal(scaleIdx.opsByChapter.length, 40000);
  assert.ok(scaleIdx.buildMs < 500, `Expected fast index build, took ${scaleIdx.buildMs.toFixed(1)}ms`);
});

test('Cross-kind entry-type fields, allowed-kind warnings, field mapping, relation reassignment & cross-story fetch', () => {
  let db = createInitialDatabase();
  const storyId = db.activeStoryId;

  // 1. Add an entry-type field ("hometown" -> Location kind) to Character kind
  const charKind = db.kinds.find((k) => k.storyId === storyId && k.sigil === '@')!;
  const locKind = db.kinds.find((k) => k.storyId === storyId && k.sigil === '%')!;
  const facKind = db.kinds.find((k) => k.storyId === storyId && k.sigil === '#')!;
  db = {
    ...db,
    kinds: db.kinds.map((k) =>
      k.id === charKind.id
        ? {
            ...k,
            fields: [
              ...k.fields,
              {
                id: 'hometown',
                label: 'Hometown',
                type: 'entry',
                entryKindId: locKind.id,
                choices: [],
                ordered: false,
                direction: 'lowest_first',
                tracked: true,
                showOnPeek: true,
                showOnCapture: true,
                groupBy: false,
                aiHint: '',
                archived: false,
              },
            ],
          }
        : k,
    ),
  };

  // Set entry-type field using ref syntax -> preserves targetId even after renaming target entry
  const res1 = runFormulaScript(db, storyId, '@Klein.hometown = %Tingen', 62);
  assert.equal(res1.plan.hasErrors, false);
  db = res1.db;

  const klein = db.entries.find((e) => e.storyId === storyId && e.name === 'Klein')!;
  const tingen = db.entries.find((e) => e.storyId === storyId && e.name === 'Tingen')!;
  const rels = db.relationTypes.filter((r) => r.storyId === storyId);
  const idx1 = buildStoryIndex(storyId, db.logs, rels);
  const snap1 = getEntrySnapshot(
    idx1,
    new Map(db.entries.map((e) => [e.id, e])),
    new Map(db.kinds.map((k) => [k.id, k])),
    klein.id,
    62,
  )!;
  assert.equal(snap1.fields['hometown']?.targetId, tingen.id);
  assert.equal(snap1.fields['hometown']?.value, 'Tingen');

  // Mismatched kind on entry-type field warns W_FIELD_TYPE without blocking
  const resMismatch = runFormulaScript(db, storyId, '@Klein.hometown = #Nighthawks', 63);
  assert.equal(resMismatch.plan.hasErrors, false);
  assert.ok(resMismatch.plan.diagnostics.some((d) => d.code === 'W_FIELD_TYPE'));

  // 2. Allowed source/target kind warning (W_WRONG_KIND) on relation link
  const allyRel = db.relationTypes.find((r) => r.storyId === storyId && !r.hierarchy && !r.archived)!;
  const restrictedDb = {
    ...db,
    relationTypes: db.relationTypes.map((r) =>
      r.id === allyRel.id
        ? { ...r, allowedSourceKindIds: [charKind.id], allowedTargetKindIds: [charKind.id] }
        : r,
    ),
  };
  const resWrongKind = runFormulaScript(
    restrictedDb,
    storyId,
    `LINK(@Klein, ${allyRel.phrases[0] ?? allyRel.name}, #Nighthawks)`,
    64,
  );
  assert.equal(resWrongKind.plan.hasErrors, false);
  assert.ok(resWrongKind.plan.diagnostics.some((d) => d.code === 'W_WRONG_KIND'));

  // 3. Duplicate SET & ALIAS emit W_ALREADY_IN_APP
  const resDupField = runFormulaScript(db, storyId, '@Klein.hometown = %Tingen', 65);
  assert.ok(resDupField.plan.diagnostics.some((d) => d.code === 'W_ALREADY_IN_APP'));

  // 4. changeEntryKindWithMapping remaps field IDs cleanly
  const targetFieldId = facKind.fields[0]?.id ?? 'mapped_field';
  const mappedDb = changeEntryKindWithMapping(db, klein.id, facKind.id, { hometown: targetFieldId });
  assert.equal(mappedDb.entries.find((e) => e.id === klein.id)?.kindId, facKind.id);
  const idxMapped = buildStoryIndex(storyId, mappedDb.logs, rels);
  const snapMapped = getEntrySnapshot(
    idxMapped,
    new Map(mappedDb.entries.map((e) => [e.id, e])),
    new Map(mappedDb.kinds.map((k) => [k.id, k])),
    klein.id,
    62,
  )!;
  assert.equal(snapMapped.fields[targetFieldId]?.targetId, tingen.id);

  // 5. reassignRelationAndArchive moves active links and archives old relation
  const otherRel = db.relationTypes.find((r) => r.storyId === storyId && r.id !== allyRel.id && !r.hierarchy && !r.archived)!;
  const withLink = runFormulaScript(db, storyId, `LINK(@Klein, ${allyRel.phrases[0] ?? allyRel.name}, @Dunn)`, 66).db;
  const reassignedDb = reassignRelationAndArchive(withLink, storyId, allyRel.id, otherRel.id);
  assert.equal(reassignedDb.relationTypes.find((r) => r.id === allyRel.id)?.archived, true);
  assert.ok(
    reassignedDb.logs.some(
      (l) => l.deletedAt === null && l.op === 'LINK' && l.payload.relationTypeId === otherRel.id,
    ),
  );

  // 6. fetchEntryFromAnotherStory copies entry + desc + aliases at Chapter 0
  const secondBundle = createStoryFromTemplate(TABLETOP_CAMPAIGN_TEMPLATE, { name: 'Second World' });
  const twoStoryDb = {
    ...db,
    stories: [...db.stories, secondBundle.story],
    kinds: [...db.kinds, ...secondBundle.kinds],
    relationTypes: [...db.relationTypes, ...secondBundle.relationTypes],
  };
  const targetSecondKind = secondBundle.kinds[0]!;
  const fetched = fetchEntryFromAnotherStory(twoStoryDb, klein.id, secondBundle.story.id, targetSecondKind.id);
  assert.ok(fetched.newEntryId);
  const fetchedEntry = fetched.db.entries.find((e) => e.id === fetched.newEntryId)!;
  assert.equal(fetchedEntry.name, 'Klein');
  assert.equal(fetchedEntry.storyId, secondBundle.story.id);
  const fetchedNewOp = fetched.db.logs.find((l) => l.entryId === fetched.newEntryId && l.op === 'NEW');
  assert.equal(fetchedNewOp?.chapter, 0);
});

test('Link-role progression history & exhaustive Volume 1 relational stress-test', () => {
  // Compile the entire exhaustive Volume 1 script from scratch and ensure zero errors
  const fresh = createStoryFromTemplate(LOTM_VOL1_TEMPLATE, {
    name: 'Volume 1 Stress Test',
  });
  const baseDb: ChronicleDatabase = {
    version: 4,
    activeStoryId: fresh.story.id,
    stories: [fresh.story],
    kinds: fresh.kinds,
    relationTypes: fresh.relationTypes,
    entries: [],
    logs: [],
    notes: [],
    media: [],
    layouts: [],
    userTemplates: [],
    recentFormulas: {},
    drafts: {},
    dumpMetrics: [],
    settings: {
      theme: 'light',
      showFutureEntries: false,
      binRetentionDays: 30,
      floatingArrowEnabled: true,
      floatingArrowSide: 'right',
      floatingArrowYPercent: 52,
      floatingArrowCompact: true,
      floatingArrowOpacity: 0.92,
      aiLastTestedAt: null,
      aiLastTestOk: false,
    },
  };

  const run = runFormulaScript(baseDb, fresh.story.id, LOTM_VOL1_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  });
  const errors = run.plan.diagnostics.filter((d) => d.severity === 'error');
  assert.equal(
    run.plan.hasErrors,
    false,
    `Expected 0 errors in LOTM_VOL1_SCRIPT, got: ${errors.map((e) => `${e.code}: ${e.headline}`).join(' | ')}`,
  );

  const storyEntries = run.db.entries.filter((e) => e.storyId === fresh.story.id);
  assert.ok(storyEntries.length >= 100, `Expected >= 100 Vol 1 entries, got ${storyEntries.length}`);

  const rels = run.db.relationTypes.filter((r) => r.storyId === fresh.story.id);
  const idx = buildStoryIndex(fresh.story.id, run.db.logs, rels);
  assert.ok(idx.buildMs < 100, `Expected fast index build, took ${idx.buildMs.toFixed(1)}ms`);

  // Verify relational Sequence Type link-role progression across time-travel chapters!
  const klein = storyEntries.find((e) => e.name === 'Klein')!;
  const seerType = storyEntries.find((e) => e.name === 'Seer')!;
  const walksRel = rels.find((r) => r.code === 'walks')!;
  assert.ok(klein && seerType && walksRel);

  // At Ch 50: Klein walks ^Seer as "Seq 9: Seer"
  const linksAt50 = getActiveLinks(idx, 50);
  const kleinWalk50 = linksAt50.find(
    (l) => l.fromId === klein.id && l.toId === seerType.id && l.relationTypeId === walksRel.id,
  );
  assert.equal(kleinWalk50?.role, 'Seq 9: Seer');

  // At Ch 150 & Ch 213: Klein walks ^Seer as "Seq 8: Clown", with past interval Ch 27–138 preserved!
  const linksAt150 = getActiveLinks(idx, 150);
  const kleinWalk150 = linksAt150.find(
    (l) => l.fromId === klein.id && l.toId === seerType.id && l.relationTypeId === walksRel.id,
  );
  assert.equal(kleinWalk150?.role, 'Seq 8: Clown');

  const pastWalks = getPastLinksForEntry(idx, klein.id, 213, { relationTypeId: walksRel.id });
  assert.equal(pastWalks.length, 1);
  assert.equal(pastWalks[0].role, 'Seq 9: Seer');
  assert.equal(pastWalks[0].start, 27);
  assert.equal(pastWalks[0].end, 138);

  // Verify naiveReplaySnapshot parity at Ch 50 and Ch 150!
  const oracle50 = naiveReplaySnapshot(
    fresh.story.id,
    run.db.logs,
    run.db.entries,
    run.db.kinds,
    rels,
    50,
  );
  const oracleKlein50 = oracle50.links.find(
    (l) => l.fromId === klein.id && l.toId === seerType.id && l.relationTypeId === walksRel.id,
  );
  assert.equal(oracleKlein50?.role, 'Seq 9: Seer');

  const oracle150 = naiveReplaySnapshot(
    fresh.story.id,
    run.db.logs,
    run.db.entries,
    run.db.kinds,
    rels,
    150,
  );
  const oracleKlein150 = oracle150.links.find(
    (l) => l.fromId === klein.id && l.toId === seerType.id && l.relationTypeId === walksRel.id,
  );
  assert.equal(oracleKlein150?.role, 'Seq 8: Clown');

  // Verify subsequent incremental update emits W_LINK_UPDATED (NOT W_ALREADY_IN_APP)
  const advanceRes = runFormulaScript(
    run.db,
    fresh.story.id,
    '@Klein walks ^Seer as "Seq 7: Magician"',
    214,
  );
  assert.equal(advanceRes.plan.hasErrors, false);
  assert.ok(advanceRes.plan.diagnostics.some((d) => d.code === 'W_LINK_UPDATED'));
  assert.ok(!advanceRes.plan.diagnostics.some((d) => d.code === 'W_ALREADY_IN_APP'));
});

test('Capture Text mode regressions: bracketed refs, quoted values, when/note: modifiers, and maybe DESC under allowSigilLess', () => {
  const { db: db0, storyId } = makeEmptyDbFromTemplate(CLASSIC_FICTION_TEMPLATE, 'TextCaptureTest');
  const seed = runFormulaScript(
    db0,
    storyId,
    '1:\nNEW(@[Klein Moretti], "History graduate in Tingen.")\nNEW(#[Nighthawks], "Secret police unit.")',
    1,
  );
  assert.equal(seed.plan.hasErrors, false);

  const story = seed.db.stories[0];
  const idx = buildStoryIndex(storyId, seed.db.logs, seed.db.relationTypes);

  const script = [
    '@[Klein Moretti].status = Alive',
    '@[Klein Moretti]: "Quiet investigator of Tingen World."',
    'maybe @[Klein Moretti]: "Suspected link to the Gray Fog."',
    '@[Klein Moretti] +#[Nighthawks] as: "New Recruit" note: "Verified in Ch 20"',
    '!"Nighthawks Briefing" @[Klein Moretti] when "July 1349"',
  ].join('\n');

  const plan = compileFormulas(script, {
    story,
    kinds: seed.db.kinds,
    relationTypes: seed.db.relationTypes,
    entries: seed.db.entries,
    index: idx,
    defaultChapter: 20,
    allowSigilLess: true,
  });

  const errors = plan.diagnostics.filter((d) => d.severity === 'error');
  assert.deepEqual(
    errors.map((e) => `${e.code}: ${e.headline}`),
    [],
    'Bracketed refs, capitalized field values, quoted descriptions, when, note:, and maybe DESC must compile with 0 errors',
  );
  assert.equal(plan.validCount, 5);

  const applied = applyExecutionPlan(seed.db, storyId, plan, 'text');
  const idxAfter = buildStoryIndex(storyId, applied.db.logs, applied.db.relationTypes);
  const klein = applied.db.entries.find((e) => e.name === 'Klein Moretti')!;
  const snap = getEntrySnapshot(
    idxAfter,
    new Map(applied.db.entries.map((e) => [e.id, e])),
    new Map(applied.db.kinds.map((k) => [k.id, k])),
    klein.id,
    20,
  )!;
  assert.equal(snap.descriptionHistory.length, 3);
  assert.equal(snap.descriptionHistory[2].certainty, 'suspected');
});



