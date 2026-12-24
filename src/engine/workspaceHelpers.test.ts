import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { buildStoryIndex, getVisibleEntrySnapshots } from './storyIndex';
import { compileFormulas } from './formulaEngine';
import {
  buildBatchDiscoveryFormulas,
  computeClusteredLayout,
  computeKindColumnsLayout,
  computeRadialLayout,
  extractFieldRefEdges,
  formatMergedDescriptions,
  packLaneEvents,
  tokenizeClickableFormula,
} from './workspaceHelpers';
import type { EventRecord } from '../types/chronicle';

test('extractFieldRefEdges surfaces cross-kind entry fields (e.g. Sequence -> Sequence Type) cleanly', () => {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const logs = db.logs.filter((l) => l.storyId === story.id && l.deletedAt === null);

  const index = buildStoryIndex(story.id, logs, rels);
  const snaps = getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter);
  const visibleIds = new Set(snaps.map((s) => s.entry.id));

  const fieldEdges = extractFieldRefEdges(snaps, visibleIds, entries, story.id);
  assert.ok(fieldEdges.length >= 25, `Expected >=25 field-ref edges, got ${fieldEdges.length}`);

  const seq9Seer = entries.find((e) => e.name === 'Seq 9: Seer');
  const seerType = entries.find((e) => e.name === 'Seer');
  assert.ok(seq9Seer && seerType, 'Seed entries should exist');
  assert.ok(
    fieldEdges.some((e) => e.fromId === seq9Seer.id && e.toId === seerType.id),
    'Expected field-ref edge from Seq 9: Seer to Seer Sequence Type',
  );
});

test('computeRadialLayout & computeKindColumnsLayout place all nodes deterministically without NaN', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const edges = [
    { fromId: 'a', toId: 'b' },
    { fromId: 'a', toId: 'c' },
    { fromId: 'b', toId: 'd' },
  ];

  const radial = computeRadialLayout(ids, edges, 'a');
  assert.equal(radial.size, 5);
  assert.deepEqual(radial.get('a'), { x: 0, y: 0 });
  const distB = Math.hypot(radial.get('b')!.x, radial.get('b')!.y);
  const distD = Math.hypot(radial.get('d')!.x, radial.get('d')!.y);
  const distE = Math.hypot(radial.get('e')!.x, radial.get('e')!.y);
  assert.ok(distB > 0 && distD > distB && distE > distD, 'Outer hops and isolated nodes sit further out');

  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const cols = computeKindColumnsLayout(entries, kinds);
  assert.equal(cols.size, entries.length);
  for (const pt of cols.values()) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
  }
});

test('packLaneEvents eliminates horizontal overlap across crowded chapters', () => {
  const crowded: EventRecord[] = [
    { opId: '1', statementId: 's1', entryId: 'e1', title: 'Alpha Clash', chapter: 10 },
    { opId: '2', statementId: 's2', entryId: 'e2', title: 'Beta Ambush', chapter: 11 },
    { opId: '3', statementId: 's3', entryId: 'e3', title: 'Gamma Reveal', chapter: 12 },
    { opId: '4', statementId: 's4', entryId: 'e4', title: 'Delta Finale', chapter: 180 },
  ];

  const packed = packLaneEvents(crowded, 'reading', 1, 213, 800);
  assert.equal(packed.items.length, 4);
  assert.ok(packed.rowCount >= 3, `Crowded Ch 10/11/12 events should stack into >=3 rows, got ${packed.rowCount}`);

  const delta = packed.items.find((i) => i.event.title === 'Delta Finale')!;
  assert.equal(delta.row, 0, 'Distant event at Ch 180 should reuse row 0');
});

test('buildBatchDiscoveryFormulas generates zero-error scripts for connected new entries & shared context', () => {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const rels = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const logs = db.logs.filter((l) => l.storyId === story.id && l.deletedAt === null);
  const index = buildStoryIndex(story.id, logs, rels);

  const charKind = kinds.find((k) => k.name === 'Character')!;
  const artifactKind = kinds.find((k) => k.name === 'Sealed Artifact')!;
  const seerType = entries.find((e) => e.name === 'Seer')!;
  const tingen = entries.find((e) => e.name === 'Tingen')!;
  const walksRel = rels.find((r) => r.name === 'walks')!;
  const ownsRel = rels.find((r) => r.name === 'owns')!;
  const locatedRel = rels.find((r) => r.id === story.roleMap.location)!;

  const lines = buildBatchDiscoveryFormulas({
    drafts: [
      {
        tempId: 'd1',
        isExisting: false,
        kindId: charKind.id,
        name: 'Ian Wright',
        description: 'Young street detective informant in Backlund.',
        aliases: ['Red Chimney Boy'],
        fields: {
          status: 'Alive',
          occupation: 'Informant',
          abilities: 'Tracking, Street Lore',
        },
      },
      {
        tempId: 'd2',
        isExisting: false,
        kindId: artifactKind.id,
        name: 'Silver Divination Pocketwatch',
        description: 'A charm-engraved silver watch used to detect malice.',
        aliases: [],
        fields: {
          grade: 'Mystical Item',
          sideEffect: 'Slowly drains spirituality if kept open.',
        },
      },
    ],
    links: [
      {
        id: 'l1',
        fromRef: 'tmp:d1',
        relationTypeId: walksRel.id,
        toRef: `ent:${seerType.id}`,
        role: 'Seq 9: Seer',
      },
      {
        id: 'l2',
        fromRef: 'tmp:d1',
        relationTypeId: ownsRel.id,
        toRef: 'tmp:d2',
        role: 'Carries',
      },
    ],
    scene: {
      eventTitle: 'Backlund Detective Briefing',
      eventPlaceEntryId: tingen.id,
      sharedLinkRelationId: locatedRel.id,
      sharedLinkTargetRef: `ent:${tingen.id}`,
      sharedLinkRole: 'Observed',
    },
    kinds,
    relationTypes: rels,
    entries,
  });

  assert.ok(lines.length >= 10, `Expected >=10 formula lines, got ${lines.length}`);
  const script = lines.map((l) => l.formula).join('\n');
  const plan = compileFormulas(script, {
    story,
    kinds,
    relationTypes: rels,
    entries,
    index,
    defaultChapter: 214,
  });

  const errors = plan.statements.flatMap((s) =>
    s.diagnostics.filter((d) => d.severity === 'error').map((d) => `${s.rawText} -> ${d.code}: ${d.headline}`),
  );
  assert.deepEqual(errors, [], `Batch formulas should compile cleanly with 0 errors: ${errors.join('; ')}`);
  assert.equal(plan.validCount, plan.statements.length);
});

test('formatMergedDescriptions stitches multi-chapter logs organically while preserving proper nouns and acronyms', () => {
  const merged = formatMergedDescriptions(
    [
      {
        opId: 'o1',
        statementId: 's1',
        chapter: 1,
        value: 'A quiet history graduate living in Tingen',
        certainty: 'confirmed',
      },
      {
        opId: 'o2',
        statementId: 's2',
        chapter: 1,
        value: 'Fond of divination mysteries.',
        certainty: 'confirmed',
      },
      {
        opId: 'o3',
        statementId: 's3',
        chapter: 54,
        value: 'Officially became a Sequence 9 Seer.',
        certainty: 'confirmed',
      },
      {
        opId: 'o4',
        statementId: 's4',
        chapter: 120,
        value: 'Tingen Nighthawks trusted him with sealed artifacts.',
        certainty: 'confirmed',
      },
      {
        opId: 'o5',
        statementId: 's5',
        chapter: 140,
        value: 'HQ reassigned the investigation.',
        certainty: 'suspected',
      },
    ],
    'Ch',
  );

  assert.equal(merged.segments.length, 5);
  assert.equal(merged.segments[0].connector, null);
  assert.equal(merged.segments[1].connector, null, 'Same-chapter addition flows without repeating chapter connector');
  assert.equal(merged.segments[2].connector, 'After Ch 54');
  assert.ok(merged.segments[2].text.startsWith('officially became'), 'Lowercase-safe starter should adapt naturally');
  assert.equal(merged.segments[3].connector, 'By Ch 120');
  assert.ok(merged.segments[3].text.startsWith('Tingen Nighthawks'), 'Proper noun must remain capitalized');
  assert.equal(merged.segments[4].connector, 'From Ch 140');
  assert.ok(merged.segments[4].text.startsWith('HQ reassigned'), 'All-caps acronym must remain uppercase');
  assert.ok(merged.plainText.includes('After Ch 54, officially became'));
});

test('computeClusteredLayout keeps exclusive members inside bubbles, bridges multi-group nodes, and excludes non-members strictly outside all bubbles', () => {
  const nodeIds = ['g1', 'g2', 'm1a', 'm1b', 'm2a', 'm2b', 'bridge1', 'bridge2', 'outsider1', 'outsider2', 'outsider3'];
  const clusters = [
    { groupId: 'g1', memberIds: ['g1', 'm1a', 'm1b', 'bridge1', 'bridge2'] },
    { groupId: 'g2', memberIds: ['g2', 'm2a', 'm2b', 'bridge1', 'bridge2'] },
  ];
  const edges = [
    { fromId: 'm1a', toId: 'g1' },
    { fromId: 'm2a', toId: 'g2' },
    { fromId: 'bridge1', toId: 'g1' },
    { fromId: 'bridge1', toId: 'g2' },
    { fromId: 'outsider1', toId: 'm1a' },
  ];

  const result = computeClusteredLayout(nodeIds, clusters, edges);
  assert.equal(result.bubbles.length, 2);
  assert.deepEqual(
    result.bridgeNodes.map((b) => b.nodeId).sort(),
    ['bridge1', 'bridge2'],
  );
  assert.deepEqual(result.unassignedNodeIds.sort(), ['outsider1', 'outsider2', 'outsider3']);

  // Exclusive members must sit inside their own bubble
  for (const b of result.bubbles) {
    for (const mid of b.exclusiveMemberIds) {
      const pt = result.positions.get(mid)!;
      const dist = Math.hypot(pt.x - b.cx, pt.y - b.cy);
      assert.ok(
        dist <= b.radius,
        `Exclusive member ${mid} must sit inside bubble ${b.groupId} (dist=${dist.toFixed(1)}, r=${b.radius})`,
      );
    }
  }

  // Non-members (outsiders) must sit strictly OUTSIDE every bubble with >= 50px clearance
  for (const oid of result.unassignedNodeIds) {
    const pt = result.positions.get(oid)!;
    for (const b of result.bubbles) {
      const dist = Math.hypot(pt.x - b.cx, pt.y - b.cy);
      assert.ok(
        dist >= b.radius + 50,
        `Non-member ${oid} leaked into bubble ${b.groupId} (dist=${dist.toFixed(1)}, r=${b.radius})`,
      );
    }
  }

  // Bridge nodes must sit outside every bubble so they don't distort single-group zones
  for (const bn of result.bridgeNodes) {
    const pt = result.positions.get(bn.nodeId)!;
    for (const b of result.bubbles) {
      const dist = Math.hypot(pt.x - b.cx, pt.y - b.cy);
      assert.ok(
        dist >= b.radius + 30,
        `Bridge node ${bn.nodeId} should sit outside bubble ${b.groupId} (dist=${dist.toFixed(1)}, r=${b.radius})`,
      );
    }
  }
});

test('tokenizeClickableFormula resolves bracketed, quoted, and bare sigil references accurately', () => {
  const db = createInitialDatabase();
  const story = db.stories.find((s) => s.id === db.activeStoryId)!;
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);

  const multiWord = entries.find((e) => e.name.includes(' ') && !kinds.find((k) => k.id === e.kindId)?.isTimeline)!;
  const singleWord = entries.find((e) => !e.name.includes(' ') && e.id !== multiWord.id && !kinds.find((k) => k.id === e.kindId)?.isTimeline)!;
  const thirdEntry = entries.find((e) => e.id !== multiWord.id && e.id !== singleWord.id && !kinds.find((k) => k.id === e.kindId)?.isTimeline)!;
  assert.ok(multiWord && singleWord && thirdEntry, 'Expected 3 non-timeline seed entries');
  const k1 = kinds.find((k) => k.id === multiWord.kindId)!;
  const k2 = kinds.find((k) => k.id === singleWord.kindId)!;
  const k3 = kinds.find((k) => k.id === thirdEntry.kindId)!;

  const sample = `${k1.sigil}[${multiWord.name}] joined ${k2.sigil}${singleWord.name} at ${k3.sigil}"${thirdEntry.name}"`;
  const tokens = tokenizeClickableFormula(sample, entries, kinds);
  const entryTokens = tokens.filter((t) => t.type === 'entry');

  assert.equal(entryTokens.length, 3);
  assert.equal(entryTokens[0].entryId, multiWord.id);
  assert.equal(entryTokens[1].entryId, singleWord.id);
  assert.equal(entryTokens[2].entryId, thirdEntry.id);

  // Bare sigil reference + unknown sigil names should stay plain text
  const unknownTokens = tokenizeClickableFormula(
    `${k1.sigil}[Nonexistent Person] met ${k1.sigil}${multiWord.name} in ${k2.sigil}${singleWord.name}`,
    entries,
    kinds,
  );
  const resolved = unknownTokens.filter((t) => t.type === 'entry');
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].entryId, multiWord.id);
  assert.equal(resolved[1].entryId, singleWord.id);
});


