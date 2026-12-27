import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, Kind, LogOp, RelationType, Story } from '../types/chronicle';
import { buildStoryIndex } from '../engine/storyIndex';
import {
  buildSwitchAffiliationFormula,
  formatOrdinalStint,
  resolveRelationStints,
} from './stintResolver';

const memberRel: RelationType = {
  id: 'rel_member',
  storyId: 's1',
  code: 'member_of',
  name: 'Member of',
  reverseName: 'Members',
  directed: true,
  color: '#2563EB',
  lineStyle: 'solid',
  allowedSourceKindIds: [],
  allowedTargetKindIds: [],
  phrases: ['member of'],
  cardinality: 'many',
  exclusiveSet: null,
  hierarchy: true,
  identity: false,
  sheetSection: true,
  sheetHeading: 'Affiliations',
  sheetReverseHeading: 'Members',
  showOnMap: true,
  showOnCapture: true,
  captureLabel: 'Joined',
  aiHint: '',
  archived: false,
};

const charKind = { id: 'k_char', name: 'Character', isGroup: false, sigil: '@' } as unknown as Kind;
const orgKind = { id: 'k_org', name: 'Faction', isGroup: true, sigil: '#' } as unknown as Kind;

const entries: Entry[] = [
  { id: 'e_ogata', storyId: 's1', kindId: 'k_char', name: 'Ogata Hyakunosuke', pinned: false, minor: false, createdAt: 1, deletedAt: null },
  { id: 'e_7th', storyId: 's1', kindId: 'k_org', name: '7th Division', pinned: false, minor: false, createdAt: 1, deletedAt: null },
  { id: 'e_hijikata', storyId: 's1', kindId: 'k_org', name: 'Hijikata Faction', pinned: false, minor: false, createdAt: 1, deletedAt: null },
  { id: 'e_sugimoto', storyId: 's1', kindId: 'k_org', name: 'Sugimoto Party', pinned: false, minor: false, createdAt: 1, deletedAt: null },
];

let seq = 1;
function makeOp(
  op: 'LINK' | 'UNLINK',
  chapter: number,
  fromId: string,
  toId: string,
  role?: string,
): LogOp {
  const s = seq++;
  return {
    id: `op_${s}`,
    storyId: 's1',
    chapter,
    seq: s,
    sub: 0,
    batchId: `b_${s}`,
    statementId: `st_${s}`,
    op,
    entryId: fromId,
    targetId: toId,
    payload: { relationTypeId: 'rel_member', targetId: toId, role },
    source: 'text',
    formulaText: '',
    createdAt: s,
    editedAt: null,
    deletedAt: null,
  };
}

test('distinguishes leave-and-rejoin (1st & 2nd stint) from in-place role promotions', () => {
  seq = 1;
  const ops: LogOp[] = [
    // Ch 1: joins 7th Division as Private, promoted to Sniper at ch 10 (same stint!)
    makeOp('LINK', 1, 'e_ogata', 'e_7th', 'Private'),
    makeOp('LINK', 10, 'e_ogata', 'e_7th', 'Sniper'),
    // Ch 52: leaves 7th Division, joins Hijikata Faction (1st stint)
    makeOp('UNLINK', 52, 'e_ogata', 'e_7th'),
    makeOp('LINK', 52, 'e_ogata', 'e_hijikata', 'Sniper'),
    // Ch 68: leaves Hijikata Faction, joins Sugimoto Party
    makeOp('UNLINK', 68, 'e_ogata', 'e_hijikata'),
    makeOp('LINK', 68, 'e_ogata', 'e_sugimoto', 'Sniper'),
    // Ch 138: leaves Sugimoto Party
    makeOp('UNLINK', 138, 'e_ogata', 'e_sugimoto'),
    // Ch 290: rejoins Hijikata Faction (2nd stint!)
    makeOp('LINK', 290, 'e_ogata', 'e_hijikata', 'Sniper'),
  ];

  const index = buildStoryIndex('s1', ops, [memberRel]);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map([
    [charKind.id, charKind],
    [orgKind.id, orgKind],
  ]);

  const res = resolveRelationStints({
    index,
    subjectIds: new Set(['e_ogata']),
    relationType: memberRel,
    direction: 'out',
    viewChapter: 314,
    entriesById,
    kindsById,
  });

  // Active should be only Hijikata Faction 2nd stint (Rejoined at 290)
  assert.equal(res.activeStints.length, 1);
  assert.equal(res.activeStints[0].otherName, 'Hijikata Faction');
  assert.equal(res.activeStints[0].stintNumber, 2);
  assert.equal(res.activeStints[0].isRejoin, true);
  assert.equal(res.activeStints[0].start, 290);
  assert.equal(res.activeStints[0].totalStintsWithTarget, 2);

  // 7th Division promotion at ch 10 must stay ONE single continuous stint with 2 role steps
  const seventhStints = res.chronologicalTimeline.filter((s) => s.otherId === 'e_7th');
  assert.equal(seventhStints.length, 1);
  assert.equal(seventhStints[0].start, 1);
  assert.equal(seventhStints[0].end, 52);
  assert.equal(seventhStints[0].switchedToName, 'Hijikata Faction');
  assert.deepEqual(
    seventhStints[0].roleSteps.map((r) => `${r.role}@${r.chapter}`),
    ['Private@1', 'Sniper@10'],
  );

  // Full chronological timeline has 4 distinct stints
  assert.equal(res.chronologicalTimeline.length, 4);
  assert.deepEqual(
    res.chronologicalTimeline.map((s) => `${s.otherName}#${s.stintNumber}:${s.start}-${s.end ?? 'now'}`),
    [
      '7th Division#1:1-52',
      'Hijikata Faction#1:52-68',
      'Sugimoto Party#1:68-138',
      'Hijikata Faction#2:290-now',
    ],
  );
});

test('detects concurrent affiliations when a character belongs to two orgs simultaneously', () => {
  seq = 1;
  const ops: LogOp[] = [
    makeOp('LINK', 10, 'e_ogata', 'e_7th', 'Double Agent'),
    makeOp('LINK', 20, 'e_ogata', 'e_hijikata', 'Informant'),
  ];
  const index = buildStoryIndex('s1', ops, [memberRel]);
  const res = resolveRelationStints({
    index,
    subjectIds: new Set(['e_ogata']),
    relationType: memberRel,
    direction: 'out',
    viewChapter: 50,
    entriesById: new Map(entries.map((e) => [e.id, e])),
    kindsById: new Map([[charKind.id, charKind], [orgKind.id, orgKind]]),
  });

  assert.equal(res.activeStints.length, 2);
  const seventh = res.activeStints.find((s) => s.otherId === 'e_7th')!;
  assert.deepEqual(seventh.concurrentWithNames, ['Hijikata Faction']);
});

test('formatOrdinalStint and buildSwitchAffiliationFormula produce expected strings', () => {
  assert.equal(formatOrdinalStint(1), '1st stint');
  assert.equal(formatOrdinalStint(2), '2nd stint');
  assert.equal(formatOrdinalStint(3), '3rd stint');
  assert.equal(formatOrdinalStint(11), '11th stint');

  const formula = buildSwitchAffiliationFormula({
    story: { roleMap: { membership: 'rel_member' } } as unknown as Story,
    subjectRef: '@[Ogata Hyakunosuke]',
    oldTargetRef: '#[Hijikata Faction]',
    newTargetRef: '#[Sugimoto Party]',
    relationType: memberRel,
    newRole: 'Sniper',
  });
  assert.equal(
    formula,
    '@[Ogata Hyakunosuke] -#[Hijikata Faction]\n@[Ogata Hyakunosuke] +#[Sugimoto Party] as "Sniper"',
  );
});
