/**
 * Initial showcase seed database & seed story migrations.
 * Runtime story creation/duplication/export helpers live in ./storyFactory.ts
 * so production bundles can lazy-load this module only when seeding is needed.
 */
import type { ChronicleDatabase } from '../types/chronicle';
import {
  BUILTIN_TEMPLATES,
  TABLETOP_CAMPAIGN_TEMPLATE,
} from '../templates/builtinTemplates';
import { createId, extractNoteMentions, normalizeName } from '../engine/normalize';
import { runFormulaScript } from '../engine/formulaEngine';
import { LOTM_VOL1_SCRIPT, LOTM_VOL1_TEMPLATE } from './lotmVol1Showcase';
import {
  MAGUS_OF_THE_LIBRARY_SCRIPT,
  MAGUS_OF_THE_LIBRARY_TEMPLATE,
  buildMagusOfTheLibraryMaps,
} from './magusOfTheLibraryStory';
import {
  LOTM_BOOK1_SCRIPT,
  LOTM_BOOK1_TEMPLATE,
  buildLotmBook1Maps,
} from './lotmBook1Complete';
import {
  GOLDEN_KAMUY_SCRIPT,
  GOLDEN_KAMUY_TEMPLATE,
  buildGoldenKamuyMaps,
  buildGoldenKamuyMediaAndLogs,
  buildGoldenKamuyWorkspaceExtras,
} from './goldenKamuyStory';
import { applySeedStoryAppearances } from '../utils/storyAppearanceSeeder';
import { DEFAULT_WORKSPACE_SETTINGS } from '../utils/temporalAnalytics';
import {
  ASHEN_COAST_SEED_ORIGIN,
  CANONICAL_SEED_STORY_IDS,
  isSeedStorySuppressed,
  LOTM_VOL1_SEED_ORIGIN,
} from '../utils/storySyncEngine';
import {
  createBootstrapDatabase,
  createStoryFromTemplate,
  duplicateStory,
  exportStoryMarkdown,
  extractTemplateFromStory,
  generateScaleFixture,
  GOLDEN_KAMUY_SEED_ORIGIN,
  LOTM_BOOK1_SEED_ORIGIN,
  MAGUS_SEED_ORIGIN,
} from './storyFactory';

export const SHOWCASE_F1_SCRIPT = `
ARC("Clown", 1, 213)
ARC("Faceless", 214, 482)
1: "Wakes in a stranger's body"
@Klein: "Young man in Tingen; his body is now inhabited by a transmigrator"
@Benson @Melissa @Klein
@Benson sibling of @Klein
@Melissa sibling of @Klein
8: "Above the gray fog"
%GrayFog: "Strange space above the fog where the tarot club meets"
@Fool: "The mask Klein wears in the club"
@Fool is @Klein
#TarotClub: "Secret club hosted by the Fool"
@Fool +#TarotClub as "Fool"
@Audrey +#TarotClub as "Justice"
ALIAS(@Audrey, "Justice", ctx: "Tarot Club")
@Alger +#TarotClub as "Hanged Man"
?FoolIdentity: "Who is the Fool, outside the club?"
@Klein knows ?FoolIdentity
30: "Joins the Nighthawks"
#Evernight: "Church of the Evernight Goddess"
#Nighthawks: "Church-backed division that handles supernatural incidents"
#Nighthawks +#Evernight
@Dunn +#Nighthawks as "Captain"
@Leonard @Neil @Frye
@Leonard +#Nighthawks
@Dunn recruited @Klein
@Klein +#Nighthawks
!"Klein joins the Nighthawks" @Klein @Dunn at %Tingen
@Klein.pathway = Seer
@Klein.sequence = 9
@Klein.abilities += "Spirit Vision"
60: "A new potion"
@Klein.sequence = 8
@Klein.title = Clown
maybe @Mara rival of @Tobin
`;

export const TABLETOP_F3_SCRIPT = `
ARC("Ashen Coast", 1, 12)
1: "The Lantern in the Fog"
@Mira: "Storm-hardened ranger leading the vanguard"
@Mira.class = Ranger
@Mira.level = 3
@Mira.status = Active
@Corin: "Archivist wizard obsessed with sunken vaults"
@Corin.class = Wizard
@Corin.level = 3
@Corin.status = Active
€Lantern: "Brass storm-lantern that reveals hidden doors"
%Saltwatch: "Cliffside watchtower overlooking the harbor"
@Mira carries €Lantern
@Mira stationed at %Saltwatch
&Harbormaster: "Grumpy dock official who trades rumors for silver"
~"Sunken Vault": "Rumored treasury beneath the reef"
~"Sunken Vault".state = Active
4: "Crossing the Reef"
@Mira.level = 4
@Corin.level = 4
@Corin carries €Lantern
`;

export function createInitialDatabase(): ChronicleDatabase {
  const showcase = createStoryFromTemplate(LOTM_VOL1_TEMPLATE, {
    name: 'Lord of the Mysteries — Vol. 1: Clown',
    emoji: '🎭',
    color: '#4F46E5',
    totalChapters: 213,
    fixedStoryId: CANONICAL_SEED_STORY_IDS.lotmVol1,
  });
  showcase.story.templateOrigin = LOTM_VOL1_SEED_ORIGIN;
  showcase.story.readingChapter = 213;
  showcase.story.viewChapter = 213;

  const tabletop = createStoryFromTemplate(TABLETOP_CAMPAIGN_TEMPLATE, {
    name: 'Ashen Coast Campaign',
    emoji: '⚔️',
    color: '#0D9488',
    totalChapters: 12,
    fixedStoryId: CANONICAL_SEED_STORY_IDS.ashenCoast,
  });
  tabletop.story.templateOrigin = ASHEN_COAST_SEED_ORIGIN;
  tabletop.story.readingChapter = 4;
  tabletop.story.viewChapter = 4;

  let db: ChronicleDatabase = {
    version: 4,
    activeStoryId: showcase.story.id,
    stories: [showcase.story, tabletop.story],
    kinds: [...showcase.kinds, ...tabletop.kinds],
    relationTypes: [...showcase.relationTypes, ...tabletop.relationTypes],
    entries: [],
    logs: [],
    notes: [],
    media: [],
    layouts: [],
    userTemplates: [LOTM_VOL1_TEMPLATE],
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

  // Run exhaustive Volume 1: Clown (Ch 1–213) script
  db = runFormulaScript(db, showcase.story.id, LOTM_VOL1_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  }).db;

  // Run F3 Tabletop script
  db = runFormulaScript(db, tabletop.story.id, TABLETOP_F3_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  }).db;

  // Seed 2 realistic Volume 1 Inbox notes for Triage demo
  const showcaseEntries = db.entries.filter((e) => e.storyId === showcase.story.id);
  const findEntId = (name: string) =>
    showcaseEntries.find((e) => normalizeName(e.name) === normalizeName(name))?.id;

  const note1Text = 'Track how @Klein uses the Acting Method to digest the Clown potion faster once he reaches %Backlund.';
  const note1Mentions = extractNoteMentions(note1Text, showcase.kinds)
    .map((m) => findEntId(m.rawName))
    .filter((id): id is string => Boolean(id));

  db.notes.push(
    {
      id: createId('note'),
      storyId: showcase.story.id,
      chapter: 213,
      text: note1Text,
      source: 'quick',
      sourceApp: 'Reader',
      status: 'inbox',
      mentionEntryIds: note1Mentions,
      createdAt: Date.now() - 3600_000,
      processedAt: null,
      deletedAt: null,
    },
    {
      id: createId('note'),
      storyId: showcase.story.id,
      chapter: 210,
      text: 'Watch for any future mention of 0-08 or Ince Zangwill after he stole Saint Selena’s Ashes from Chanis Gate.',
      source: 'selection',
      sourceApp: 'Reader',
      status: 'inbox',
      mentionEntryIds: [],
      createdAt: Date.now() - 1800_000,
      processedAt: null,
      deletedAt: null,
    },
  );

  db = seedMagusOfTheLibraryIntoDb(db);
  db = seedLotmBook1CompleteIntoDb(db);
  db = seedGoldenKamuyIntoDb(db);
  db = applySeedStoryAppearances(db);

  return db;
}

/**
 * Adds the "Magus of the Library" showcase story (with all arcs, Twelve Offices,
 * Autonomous Regions, 86th Class trainees, and 2 linked Atlas Maps) into a DB if not already present.
 */
export function seedMagusOfTheLibraryIntoDb(db: ChronicleDatabase): ChronicleDatabase {
  if (isSeedStorySuppressed(db, MAGUS_SEED_ORIGIN)) {
    return db;
  }

  const magus = createStoryFromTemplate(MAGUS_OF_THE_LIBRARY_TEMPLATE, {
    name: 'Magus of the Library',
    emoji: '📚',
    color: '#B45309',
    totalChapters: 45,
    fixedStoryId: CANONICAL_SEED_STORY_IDS.magus,
  });
  magus.story.readingChapter = 45;
  magus.story.viewChapter = 45;

  let nextDb: ChronicleDatabase = {
    ...db,
    stories: [...db.stories, magus.story],
    kinds: [...db.kinds, ...magus.kinds],
    relationTypes: [...db.relationTypes, ...magus.relationTypes],
    userTemplates: db.userTemplates.some((t) => t.id === MAGUS_OF_THE_LIBRARY_TEMPLATE.id)
      ? db.userTemplates
      : [...db.userTemplates, MAGUS_OF_THE_LIBRARY_TEMPLATE],
  };

  nextDb = runFormulaScript(nextDb, magus.story.id, MAGUS_OF_THE_LIBRARY_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  }).db;

  const maps = buildMagusOfTheLibraryMaps(magus.story.id, nextDb.entries);
  nextDb = {
    ...nextDb,
    storyMaps: [...(nextDb.storyMaps ?? []), ...maps],
  };

  return nextDb;
}

/**
 * Adds the exhaustive "Lord of the Mysteries — Book 1 (Complete)" story
 * (Volumes 1–8, Chapters 1–1394, all 22 Pathways & 220 Sequences, 130+ Characters,
 * 42 Factions, 64 Locations, 65+ Artifacts/Sefirot, 60+ Events, and 3 linked Atlas Maps)
 * into a DB if not already present. Zero Book 2 (Circle of Inevitability) content.
 */
export function seedLotmBook1CompleteIntoDb(db: ChronicleDatabase): ChronicleDatabase {
  if (isSeedStorySuppressed(db, LOTM_BOOK1_SEED_ORIGIN)) {
    return db;
  }

  const lotm = createStoryFromTemplate(LOTM_BOOK1_TEMPLATE, {
    name: 'Lord of the Mysteries — Book 1 (Complete)',
    emoji: '🃏',
    color: '#4338CA',
    totalChapters: 1394,
    fixedStoryId: CANONICAL_SEED_STORY_IDS.lotmBook1,
  });
  lotm.story.readingChapter = 1394;
  lotm.story.viewChapter = 1394;

  let nextDb: ChronicleDatabase = {
    ...db,
    stories: [...db.stories, lotm.story],
    kinds: [...db.kinds, ...lotm.kinds],
    relationTypes: [...db.relationTypes, ...lotm.relationTypes],
    userTemplates: db.userTemplates.some((t) => t.id === LOTM_BOOK1_TEMPLATE.id)
      ? db.userTemplates
      : [...db.userTemplates, LOTM_BOOK1_TEMPLATE],
  };

  nextDb = runFormulaScript(nextDb, lotm.story.id, LOTM_BOOK1_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  }).db;

  const maps = buildLotmBook1Maps(lotm.story.id, nextDb.entries);
  const lotmEntries = nextDb.entries.filter((e) => e.storyId === lotm.story.id);
  const findEntId = (name: string) =>
    lotmEntries.find((e) => normalizeName(e.name) === normalizeName(name))?.id;

  const noteText =
    'Compare @[Klein Moretti] progression from Vol. 1 (%Tingen) to Vol. 8 (%[Sefirah Castle]) and verify all Tarot Club members remain strictly at their Ch 1394 Book 1 Sequences.';
  const noteMentions = extractNoteMentions(noteText, lotm.kinds)
    .map((m) => findEntId(m.rawName))
    .filter((id): id is string => Boolean(id));

  nextDb = {
    ...nextDb,
    storyMaps: [...(nextDb.storyMaps ?? []), ...maps],
    notes: [
      ...nextDb.notes,
      {
        id: createId('note'),
        storyId: lotm.story.id,
        chapter: 1394,
        text: noteText,
        source: 'quick',
        sourceApp: 'Reader',
        status: 'inbox',
        mentionEntryIds: noteMentions,
        createdAt: Date.now() - 1200_000,
        processedAt: null,
        deletedAt: null,
      },
    ],
  };

  return nextDb;
}

/**
 * Adds the complete "Golden Kamuy" (Ch 1–314) showcase story exercising every Chronicle feature:
 * 8 Kinds, 15 Relations, 12 Arcs, 3 linked Atlas maps, generated Meiji portraits + woodblock
 * emblems + Story Cover Banner, 2 Folio Boards, Capture Presets, Saved Console Queries, and Notes.
 */
export function seedGoldenKamuyIntoDb(db: ChronicleDatabase): ChronicleDatabase {
  if (isSeedStorySuppressed(db, GOLDEN_KAMUY_SEED_ORIGIN)) {
    return db;
  }

  const gk = createStoryFromTemplate(GOLDEN_KAMUY_TEMPLATE, {
    name: 'Golden Kamuy',
    emoji: '🐺',
    color: '#B45309',
    totalChapters: 314,
    fixedStoryId: CANONICAL_SEED_STORY_IDS.goldenKamuy,
  });
  gk.story.readingChapter = 314;
  gk.story.viewChapter = 314;

  let nextDb: ChronicleDatabase = {
    ...db,
    stories: [...db.stories, gk.story],
    kinds: [...db.kinds, ...gk.kinds],
    relationTypes: [...db.relationTypes, ...gk.relationTypes],
    userTemplates: db.userTemplates.some((t) => t.id === GOLDEN_KAMUY_TEMPLATE.id)
      ? db.userTemplates
      : [...db.userTemplates, GOLDEN_KAMUY_TEMPLATE],
  };

  nextDb = runFormulaScript(nextDb, gk.story.id, GOLDEN_KAMUY_SCRIPT, 1, 'text', {
    autoAcknowledgeRelations: true,
  }).db;

  // Pin the 4 flagship leads and seed custom per-organization role hierarchies
  const pinnedNames = new Set([
    normalizeName('Sugimoto Saichi'),
    normalizeName('Asirpa'),
    normalizeName('Tsurumi Tokushirou'),
    normalizeName('Hijikata Toshizou'),
  ]);
  const customOrgHierarchies: Record<string, import('../types/chronicle').RoleHierarchyTier[]> = {
    [normalizeName('7th Division')]: [
      { id: 'gk_7th_t1', label: 'High Command', roles: ['Leader', 'Commander'] },
      { id: 'gk_7th_t2', label: 'Officers & NCOs', roles: ['Officer', 'Sergeant', 'Lieutenant'] },
      { id: 'gk_7th_t3', label: 'Assault & Snipers', roles: ['Vanguard', 'Sniper'] },
      { id: 'gk_7th_t4', label: 'Intelligence', roles: ['Scout', 'Informant'] },
    ],
    [normalizeName('Sugimoto Party')]: [
      { id: 'gk_sug_t1', label: 'Co-Leads', roles: ['Leader', 'Guide'] },
      { id: 'gk_sug_t2', label: 'Frontline & Tracking', roles: ['Vanguard', 'Tracker'] },
      { id: 'gk_sug_t3', label: 'Recon & Support', roles: ['Scout', 'Sniper'] },
    ],
  };
  const updatedEntries = nextDb.entries.map((entry) => {
    if (entry.storyId !== gk.story.id) return entry;
    const norm = normalizeName(entry.name);
    const customLadder = customOrgHierarchies[norm];
    const shouldPin = pinnedNames.has(norm);
    if (!shouldPin && !customLadder) return entry;
    return {
      ...entry,
      ...(shouldPin ? { pinned: true } : {}),
      ...(customLadder ? { roleHierarchy: customLadder } : {}),
    };
  });

  const storyLogs = nextDb.logs.filter((l) => l.storyId === gk.story.id);
  const maxSeq = storyLogs.reduce((acc, l) => Math.max(acc, l.seq), 0);

  const maps = buildGoldenKamuyMaps(gk.story.id, updatedEntries);
  const { media: gkMedia, logs: pictureLogs, storyCoverMediaId } = buildGoldenKamuyMediaAndLogs(
    gk.story.id,
    updatedEntries,
    gk.kinds,
    maxSeq,
  );
  const extras = buildGoldenKamuyWorkspaceExtras(
    gk.story.id,
    gk.kinds,
    gk.relationTypes,
    updatedEntries,
  );

  const updatedStories = nextDb.stories.map((s) =>
    s.id === gk.story.id
      ? {
          ...s,
          folioFolders: extras.folioFolders,
          folioBoards: extras.folioBoards,
          capturePresets: extras.capturePresets,
          savedConsoleQueries: extras.savedConsoleQueries,
          workspaceSettings: {
            ...DEFAULT_WORKSPACE_SETTINGS,
            ...(s.workspaceSettings ?? {}),
            storyCoverMediaId,
          },
        }
      : s,
  );

  return {
    ...nextDb,
    stories: updatedStories,
    entries: updatedEntries,
    logs: [...nextDb.logs, ...pictureLogs],
    media: [...nextDb.media, ...gkMedia],
    storyMaps: [...(nextDb.storyMaps ?? []), ...maps],
    notes: [...nextDb.notes, ...extras.notes],
  };
}

export {
  BUILTIN_TEMPLATES,
  createBootstrapDatabase,
  createStoryFromTemplate,
  duplicateStory,
  exportStoryMarkdown,
  extractTemplateFromStory,
  generateScaleFixture,
  GOLDEN_KAMUY_SCRIPT,
  GOLDEN_KAMUY_SEED_ORIGIN,
  GOLDEN_KAMUY_TEMPLATE,
  LOTM_BOOK1_SCRIPT,
  LOTM_BOOK1_SEED_ORIGIN,
  LOTM_BOOK1_TEMPLATE,
  LOTM_VOL1_SCRIPT,
  LOTM_VOL1_TEMPLATE,
  MAGUS_OF_THE_LIBRARY_SCRIPT,
  MAGUS_OF_THE_LIBRARY_TEMPLATE,
  MAGUS_SEED_ORIGIN,
};
