import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase, createStoryFromTemplate } from '../data/seedAndFixtures';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { runFormulaScript } from '../engine/formulaEngine';
import { buildStoryIndex } from '../engine/storyIndex';
import {
  buildRefutationNoteFormula,
  collectStoryTheories,
  stripLeadingMaybe,
} from './theoryTracker';

test('stripLeadingMaybe strips MAYBE case-insensitively', () => {
  assert.equal(stripLeadingMaybe('MAYBE LINK(@[A], "Ally", @[B])'), 'LINK(@[A], "Ally", @[B])');
  assert.equal(stripLeadingMaybe('maybe @[A].status = Dead'), '@[A].status = Dead');
  assert.equal(stripLeadingMaybe('@[A].status = Alive'), '@[A].status = Alive');
});

test('collectStoryTheories detects open suspected links/fields/notes and tracks confirmation & refutation', () => {
  const baseDb = createInitialDatabase();
  const created = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, {
    name: 'Theory Test',
    emoji: '📖',
    color: '#4F46E5',
    totalChapters: 20,
  });
  let db = {
    ...baseDb,
    stories: [...baseDb.stories, created.story],
    kinds: [...baseDb.kinds, ...created.kinds],
    relationTypes: [...baseDb.relationTypes, ...created.relationTypes],
  };
  const story = created.story;
  const kinds = created.kinds;
  const rels = created.relationTypes;
  const charKind = kinds[0];
  const rel = rels.find(
    (r) =>
      r.allowedSourceKindIds.length === 0 || r.allowedSourceKindIds.includes(charKind.id),
  ) ?? rels[0];
  const targetKind =
    rel.allowedTargetKindIds.length > 0
      ? kinds.find((k) => rel.allowedTargetKindIds.includes(k.id)) ?? charKind
      : charKind;

  // Chapter 1: create two entries + suspected link + suspected field + suspected note
  const res1 = runFormulaScript(
    db,
    story.id,
    [
      `NEW(${charKind.sigil}[Alice])`,
      `NEW(${targetKind.sigil}[Bob])`,
      `MAYBE LINK(${charKind.sigil}[Alice], "${rel.name}", ${targetKind.sigil}[Bob])`,
      `MAYBE SET(${charKind.sigil}[Alice], ${charKind.fields[0].label}, "Missing")`,
      `MAYBE NOTE(${charKind.sigil}[Alice], "Could be a double agent")`,
    ].join('\n'),
    1,
    'text',
  );
  db = res1.db;

  const idx1 = buildStoryIndex(story.id, db.logs, rels);
  const t1 = collectStoryTheories({
    index: idx1,
    entries: db.entries.filter((e) => e.storyId === story.id),
    kinds,
    relationTypes: rels,
    viewChapter: 1,
  });
  assert.equal(t1.open.length, 3);
  assert.equal(t1.confirmed.length, 0);

  const linkTheory = t1.open.find((t) => t.category === 'link');
  assert.ok(linkTheory);
  assert.ok(linkTheory.refuteUnlinkFormula?.startsWith('UNLINK('));

  // Chapter 5: confirm the suspected link using its confirmFormula
  const res2 = runFormulaScript(db, story.id, linkTheory.confirmFormula, 5, 'tap');
  db = res2.db;

  const idx2 = buildStoryIndex(story.id, db.logs, rels);
  // At Ch. 3 (spoiler-safe before confirmation), link is STILL open!
  const tAt3 = collectStoryTheories({
    index: idx2,
    entries: db.entries.filter((e) => e.storyId === story.id),
    kinds,
    relationTypes: rels,
    viewChapter: 3,
  });
  assert.equal(tAt3.open.some((t) => t.category === 'link'), true);
  assert.equal(tAt3.confirmed.length, 0);

  // At Ch. 5, link moved from open -> confirmed!
  const tAt5 = collectStoryTheories({
    index: idx2,
    entries: db.entries.filter((e) => e.storyId === story.id),
    kinds,
    relationTypes: rels,
    viewChapter: 5,
  });
  assert.equal(tAt5.open.some((t) => t.category === 'link'), false);
  assert.equal(tAt5.confirmed.length, 1);
  assert.equal(tAt5.confirmed[0].confirmedAtChapter, 5);

  // Refutation note helper formats cleanly
  const noteF = buildRefutationNoteFormula('@[Alice]', 'Proven loyal in Ch. 6', 'double agent');
  assert.match(noteF, /^NOTE\(@\[Alice\], "Refuted theory \(double agent\): Proven loyal in Ch\. 6"\)$/);
});
