import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { applySeedStoryAppearances, matchBuiltinAppearanceProfile } from './storyAppearanceSeeder';

test('applySeedStoryAppearances assigns distinct tailored identities to all built-in stories', () => {
  const db = createInitialDatabase();
  assert.ok(db.stories.length >= 4, `Expected at least 4 built-in stories, got ${db.stories.length}`);

  const byKey = new Map(
    db.stories.map((s) => [matchBuiltinAppearanceProfile(s)?.key ?? s.name, s]),
  );

  const vol1 = byKey.get('lotm_vol1');
  const book1 = byKey.get('lotm_book1_complete');
  const magus = byKey.get('magus_of_the_library');
  const ashen = byKey.get('ashen_coast');

  assert.ok(vol1 && book1 && magus && ashen, 'All 4 built-in stories should exist');

  // Distinct curated palettes & active per-story accents
  assert.equal(vol1.appearance?.paletteId, 'victorian');
  assert.equal(vol1.appearance?.accentColor, '#881337');
  assert.equal(vol1.appearance?.useStoryAccent, true);

  assert.equal(book1.appearance?.paletteId, 'jewel');
  assert.equal(book1.appearance?.accentColor, '#6D28D9');
  assert.equal(book1.appearance?.useStoryAccent, true);
  assert.equal(book1.atlasSettings?.mapBackdrop, 'muted');

  assert.equal(magus.appearance?.paletteId, 'botanical');
  assert.equal(magus.appearance?.accentColor, '#166534');
  assert.equal(magus.appearance?.useStoryAccent, true);
  assert.equal(magus.atlasSettings?.mapBackdrop, 'parchment');
  assert.equal(magus.atlasSettings?.territoryStyle, 'parchment');

  assert.equal(ashen.appearance?.paletteId, 'archival');
  assert.equal(ashen.appearance?.accentColor, '#0F766E');
  assert.equal(ashen.appearance?.useStoryAccent, true);

  // Semantic relation line styles applied (e.g. enemy of -> dashed, ally of -> solid)
  const vol1Rels = db.relationTypes.filter((r) => r.storyId === vol1.id);
  const enemyRel = vol1Rels.find((r) => r.name === 'enemy of');
  const allyRel = vol1Rels.find((r) => r.name === 'ally of');
  assert.equal(enemyRel?.lineStyle, 'dashed');
  assert.equal(allyRel?.lineStyle, 'solid');

  // LOTM Book 1 map territories have curated jewel colors + exact hatch/dots fill textures
  const book1WorldMap = (db.storyMaps ?? []).find(
    (m) => m.storyId === book1.id && m.name.includes('World Atlas'),
  );
  assert.ok(book1WorldMap, 'Book 1 World Atlas map should exist');
  const forsakenEntry = db.entries.find(
    (e) => e.storyId === book1.id && e.name === 'Forsaken Land of the Gods',
  );
  const southernEntry = db.entries.find(
    (e) => e.storyId === book1.id && e.name === 'Southern Continent',
  );
  const forsakenPin = book1WorldMap.pins.find((p) => p.entryId === forsakenEntry?.id);
  const southernPin = book1WorldMap.pins.find((p) => p.entryId === southernEntry?.id);
  assert.equal(forsakenPin?.fillPattern, 'hatch');
  assert.equal(forsakenPin?.colorOverride, '#6D28D9');
  assert.equal(southernPin?.fillPattern, 'dots');
  assert.equal(southernPin?.colorOverride, '#D97706');
});

test('applySeedStoryAppearances is idempotent and never overwrites user-customized stories', () => {
  const db = createInitialDatabase();
  const secondPass = applySeedStoryAppearances(db);
  assert.equal(secondPass, db, 'Already-styled database should return identical reference');

  const customStoryId = db.stories[0].id;
  const legacyStoryId = db.stories[1].id;
  const simulated = {
    ...db,
    stories: db.stories.map((s) => {
      if (s.id === customStoryId) {
        return {
          ...s,
          color: '#112233',
          appearance: {
            paletteId: 'minimal',
            accentColor: '#112233',
            useStoryAccent: true,
          },
        };
      }
      if (s.id === legacyStoryId) {
        const { appearance: _removed, ...rest } = s;
        return rest;
      }
      return s;
    }),
  };

  const upgraded = applySeedStoryAppearances(simulated);
  assert.notEqual(upgraded, simulated);
  const customAfter = upgraded.stories.find((s) => s.id === customStoryId)!;
  const legacyAfter = upgraded.stories.find((s) => s.id === legacyStoryId)!;

  assert.equal(customAfter.appearance?.paletteId, 'minimal');
  assert.equal(customAfter.appearance?.accentColor, '#112233');
  assert.ok(legacyAfter.appearance?.paletteId, 'Legacy story without appearance should be upgraded');
  assert.equal(legacyAfter.appearance?.useStoryAccent, true);
});
