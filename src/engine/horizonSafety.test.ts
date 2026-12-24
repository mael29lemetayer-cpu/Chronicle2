import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, LogOp } from '../types/chronicle';
import {
  censorEndChapter,
  formatChapterSpan,
  formatEventSpan,
} from './normalize';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createStoryFromTemplate } from '../data/seedAndFixtures';
import { buildStoryIndex, getActiveLinks, getPastLinksForEntry } from './storyIndex';
import { computeEntryJourney } from '../utils/atlasJourney';
import { tokenizePlainEntryMentions } from './workspaceHelpers';

test('censorEndChapter hides future ends and reveals ends at or before viewChapter', () => {
  assert.equal(censorEndChapter(null, 1), null);
  assert.equal(censorEndChapter(undefined, 1), null);
  assert.equal(censorEndChapter(1349, 1), null);
  assert.equal(censorEndChapter(1349, 1348), null);
  assert.equal(censorEndChapter(1349, 1349), 1349);
  assert.equal(censorEndChapter(1349, 1400), 1349);
});

test('formatChapterSpan formats ongoing/future-ended spans as "since Ch X" and ended spans as "Ch X–Y"', () => {
  assert.equal(formatChapterSpan('Ch', 1, null, 1), 'since Ch 1');
  assert.equal(formatChapterSpan('Ch', 1, 1349, 1), 'since Ch 1');
  assert.equal(formatChapterSpan('Ch', 1, 1349, 1348), 'since Ch 1');
  assert.equal(formatChapterSpan('Ch', 1, 1349, 1349), 'Ch 1–1349');
  assert.equal(formatChapterSpan('Ep', 5, 40, 12), 'since Ep 5');
  assert.equal(formatChapterSpan('Ep', 5, 40, 40), 'Ep 5–40');
});

test('formatEventSpan hides future until endpoints while preserving point and completed multi-chapter events', () => {
  assert.equal(formatEventSpan('Ch', 10, undefined, 10), 'Ch 10');
  assert.equal(formatEventSpan('Ch', 10, 10, 10), 'Ch 10');
  assert.equal(formatEventSpan('Ch', 10, 210, 25), 'since Ch 10');
  assert.equal(formatEventSpan('Ch', 10, 210, 209), 'since Ch 10');
  assert.equal(formatEventSpan('Ch', 10, 210, 210), 'Ch 10–210');
});

test('Alger Sonia Sea location update at Ch 1349 never leaks 1349 when viewing Ch 1', () => {
  const created = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, { name: 'LoM Test' });
  const story = created.story;
  const kinds = created.kinds;
  const rels = created.relationTypes;

  const charKind = kinds[0];
  const locKind = kinds.find((k) => k.name === 'Location' || k.name === 'Place') ?? kinds[1] ?? charKind;
  const locRel = rels.find((r) => r.id === story.roleMap.location)!;

  const alger: Entry = {
    id: 'e_alger',
    storyId: story.id,
    kindId: charKind.id,
    name: 'Alger',
    pinned: false,
    minor: false,
    createdAt: 1,
    deletedAt: null,
  };
  const sonia: Entry = {
    id: 'e_sonia',
    storyId: story.id,
    kindId: locKind.id,
    name: 'Sonia Sea',
    pinned: false,
    minor: false,
    createdAt: 2,
    deletedAt: null,
  };
  const bayam: Entry = {
    id: 'e_bayam',
    storyId: story.id,
    kindId: locKind.id,
    name: 'Bayam',
    pinned: false,
    minor: false,
    createdAt: 3,
    deletedAt: null,
  };
  const entries = [alger, sonia, bayam];

  let seq = 1;
  const makeOp = (partial: Partial<LogOp> & Pick<LogOp, 'chapter' | 'op' | 'entryId'>): LogOp => ({
    id: `op_${seq}`,
    storyId: story.id,
    seq: seq++,
    sub: 0,
    batchId: 'b1',
    statementId: `st_${seq}`,
    targetId: null,
    payload: {},
    source: 'tap',
    formulaText: '',
    createdAt: seq,
    editedAt: null,
    deletedAt: null,
    ...partial,
  });

  const logs: LogOp[] = [
    makeOp({ chapter: 1, op: 'NEW', entryId: alger.id }),
    makeOp({ chapter: 1, op: 'NEW', entryId: sonia.id }),
    makeOp({ chapter: 1, op: 'NEW', entryId: bayam.id }),
    makeOp({
      chapter: 1,
      op: 'LINK',
      entryId: alger.id,
      targetId: sonia.id,
      payload: { relationTypeId: locRel.id },
    }),
    makeOp({
      chapter: 1349,
      op: 'UNLINK',
      entryId: alger.id,
      targetId: sonia.id,
      payload: { relationTypeId: locRel.id },
    }),
    makeOp({
      chapter: 1349,
      op: 'LINK',
      entryId: alger.id,
      targetId: bayam.id,
      payload: { relationTypeId: locRel.id },
    }),
  ];

  const index = buildStoryIndex(story.id, logs, rels);

  // Viewing Chapter 1: Alger is in Sonia Sea, and visible end MUST be null (no 1349 spoiler!)
  const activeAt1 = getActiveLinks(index, 1).filter((l) => l.fromId === alger.id);
  assert.equal(activeAt1.length, 1);
  assert.equal(activeAt1[0].toId, sonia.id);
  assert.equal(censorEndChapter(activeAt1[0].interval.end, 1), null);
  assert.equal(
    formatChapterSpan('Ch', activeAt1[0].interval.start, activeAt1[0].interval.end, 1),
    'since Ch 1',
  );
  assert.equal(getPastLinksForEntry(index, alger.id, 1).length, 0);

  // Atlas Journey at Ch 1 must also hide endChapter 1349
  const journeyAt1 = computeEntryJourney({
    entryId: alger.id,
    map: null,
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    upToChapter: 1,
  });
  assert.equal(journeyAt1.stops.length, 1);
  assert.equal(journeyAt1.stops[0].endChapter, null);

  // Viewing Chapter 1349: Alger is in Bayam ("since Ch 1349") and Sonia Sea moved to Earlier History ("Ch 1–1349")
  const activeAt1349 = getActiveLinks(index, 1349).filter((l) => l.fromId === alger.id);
  assert.equal(activeAt1349.length, 1);
  assert.equal(activeAt1349[0].toId, bayam.id);
  assert.equal(
    formatChapterSpan('Ch', activeAt1349[0].interval.start, activeAt1349[0].interval.end, 1349),
    'since Ch 1349',
  );

  const pastAt1349 = getPastLinksForEntry(index, alger.id, 1349);
  assert.equal(pastAt1349.length, 1);
  assert.equal(pastAt1349[0].toId, sonia.id);
  assert.equal(
    formatChapterSpan('Ch', pastAt1349[0].start, pastAt1349[0].end, 1349),
    'Ch 1–1349',
  );

  // Plain text mention tokenizer turns both Alger and Sonia Sea into clickable entry tokens
  const tokens = tokenizePlainEntryMentions('Alger in Sonia Sea', entries, kinds);
  const entryTokens = tokens.filter((t) => t.type === 'entry');
  assert.equal(entryTokens.length, 2);
  assert.equal(entryTokens[0].entryId, alger.id);
  assert.equal(entryTokens[1].entryId, sonia.id);
});
