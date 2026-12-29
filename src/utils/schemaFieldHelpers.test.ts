import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ChronicleDatabase, Kind, KindField, RelationType, Story } from '../types/chronicle';
import {
  addFieldToKind,
  addOptionToKindField,
  buildKindFromMiniStudio,
  collectLoggedFieldValues,
  convertKindFieldType,
  countKindUsage,
  countRelationUsage,
  createKindFieldFromQuickInput,
  deleteFieldFromKind,
  deleteRelationPermanently,
  duplicateKindDefinition,
  duplicateKindField,
  ensureUniqueFieldId,
  getFieldQuickKind,
  mergeRelationInto,
  moveActiveFieldOrder,
  parseFieldChoicesText,
  partitionKindFields,
  partitionRelations,
  restoreArchivedRelation,
} from './schemaFieldHelpers';

function makeField(overrides: Partial<KindField> & { id: string; label: string }): KindField {
  return {
    type: 'text',
    choices: [],
    ordered: false,
    direction: 'lowest_first',
    entryKindId: null,
    tracked: true,
    showOnPeek: true,
    showOnCapture: true,
    groupBy: false,
    aiHint: '',
    archived: false,
    ...overrides,
  };
}

function makeKind(fields: KindField[]): Kind {
  return {
    id: 'kind_char',
    storyId: 'story_1',
    name: 'Character',
    plural: 'Characters',
    icon: 'User',
    color: '#4F46E5',
    shape: 'circle',
    sigil: '@',
    nature: 'physical',
    isGroup: false,
    linkable: true,
    isTimeline: false,
    allowPortrait: true,
    showPortraitInLibrary: true,
    showPortraitOnMindmap: true,
    fields,
    statusFieldId: fields[0]?.id ?? null,
    summaryFieldId: fields[1]?.id ?? null,
    librarySubtitleFieldId: fields[0]?.id ?? null,
    inactiveValues: ['Dead'],
    roleOptions: [],
    captureLayout: ['note', ...fields.map((f) => `field:${f.id}`), 'describe'],
    sheetLayout: [],
    peekLayout: [
      { type: 'last_seen' },
      ...fields.map((f) => ({ type: 'field' as const, fieldId: f.id })),
    ],
    aiHint: '',
    sort: 0,
  };
}

function makeRelation(overrides: Partial<RelationType> & { id: string; name: string }): RelationType {
  return {
    storyId: 'story_1',
    code: overrides.name.toLowerCase().replace(/\s+/g, '_'),
    reverseName: overrides.name,
    directed: true,
    color: '#059669',
    lineStyle: 'solid',
    allowedSourceKindIds: [],
    allowedTargetKindIds: [],
    phrases: [overrides.name],
    cardinality: 'many',
    exclusiveSet: null,
    hierarchy: false,
    identity: false,
    sheetSection: true,
    sheetHeading: overrides.name,
    sheetReverseHeading: overrides.name,
    showOnMap: true,
    showOnCapture: true,
    groupInLibrary: false,
    captureLabel: `${overrides.name}...`,
    aiHint: '',
    archived: false,
    ...overrides,
  };
}

describe('schemaFieldHelpers', () => {
  it('parses choices with optional value:Label syntax', () => {
    const parsed = parseFieldChoicesText('Seq 9:Seer, Seq 8:Clown, Seq 7');
    assert.deepEqual(parsed, [
      { value: 'Seq 9', label: 'Seer' },
      { value: 'Seq 8', label: 'Clown' },
      { value: 'Seq 7' },
    ]);
  });

  it('generates collision-free field IDs', () => {
    const existing = [
      makeField({ id: 'rank', label: 'Rank' }),
      makeField({ id: 'rank_2', label: 'Rank' }),
    ];
    assert.equal(ensureUniqueFieldId('Rank', existing), 'rank_3');
    assert.equal(ensureUniqueFieldId('Home Base', existing), 'home_base');
  });

  it('builds ladder and cross-kind fields cleanly from quick input', () => {
    const ladder = createKindFieldFromQuickInput(
      {
        label: 'Sequence',
        quickKind: 'ladder',
        choicesText: 'Seq 9, Seq 8, Seq 7',
        direction: 'highest_first',
      },
      [],
    );
    assert.equal(ladder.type, 'choice');
    assert.equal(ladder.ordered, true);
    assert.equal(ladder.direction, 'highest_first');
    assert.equal(ladder.choices.length, 3);
    assert.equal(ladder.groupBy, true);

    const crossKind = createKindFieldFromQuickInput(
      {
        label: 'Pathway',
        quickKind: 'entry',
        entryKindId: 'kind_pathway',
      },
      [ladder],
    );
    assert.equal(crossKind.type, 'entry');
    assert.equal(crossKind.ordered, false);
    assert.equal(crossKind.entryKindId, 'kind_pathway');
    assert.equal(crossKind.groupBy, true);
  });

  it('partitions active and archived fields so archived fields stay out of the main list', () => {
    const f1 = makeField({ id: 'rank', label: 'Rank', ordered: true, type: 'choice' });
    const f2 = makeField({ id: 'old_stat', label: 'Old Stat', archived: true });
    const f3 = makeField({ id: 'pathway', label: 'Pathway', type: 'entry', entryKindId: 'k_path' });
    const { activeFields, archivedFields } = partitionKindFields([f1, f2, f3]);
    assert.deepEqual(activeFields.map((f) => f.id), ['rank', 'pathway']);
    assert.deepEqual(archivedFields.map((f) => f.id), ['old_stat']);
  });

  it('permanently deletes a field and cleans up status, summary, subtitle, capture, and peek references', () => {
    const f1 = makeField({ id: 'rank', label: 'Rank', ordered: true, type: 'choice' });
    const f2 = makeField({ id: 'pathway', label: 'Pathway', type: 'entry', entryKindId: 'k_path' });
    const kind = makeKind([f1, f2]);

    const updated = deleteFieldFromKind(kind, 'rank');
    assert.deepEqual(updated.fields.map((f) => f.id), ['pathway']);
    assert.equal(updated.statusFieldId, null);
    assert.equal(updated.librarySubtitleFieldId, null);
    assert.equal(updated.summaryFieldId, 'pathway');
    assert.deepEqual(updated.captureLayout, ['note', 'field:pathway', 'describe']);
    assert.deepEqual(updated.peekLayout, [
      { type: 'last_seen' },
      { type: 'field', fieldId: 'pathway' },
    ]);
  });

  it('moves active fields cleanly across hidden archived fields', () => {
    const f1 = makeField({ id: 'a', label: 'A' });
    const f2 = makeField({ id: 'archived_mid', label: 'Mid', archived: true });
    const f3 = makeField({ id: 'b', label: 'B' });

    const movedDown = moveActiveFieldOrder([f1, f2, f3], 'a', 1);
    assert.deepEqual(
      partitionKindFields(movedDown).activeFields.map((f) => f.id),
      ['b', 'a'],
    );
  });

  it('duplicates a ladder field cleanly with unique id and active state', () => {
    const ladder = makeField({
      id: 'sequence',
      label: 'Sequence',
      type: 'choice',
      ordered: true,
      choices: [{ value: 'Seq 9' }, { value: 'Seq 8' }],
    });
    const next = duplicateKindField([ladder], 'sequence');
    assert.equal(next.length, 2);
    assert.equal(next[1].id, 'sequence_copy');
    assert.equal(next[1].label, 'Sequence (copy)');
    assert.equal(next[1].ordered, true);
    assert.equal(next[1].choices.length, 2);
    assert.equal(next[1].archived, false);
  });

  it('partitions, permanently deletes (with optional reassignment), and restores relations', () => {
    const r1 = makeRelation({ id: 'rel_friend', name: 'friends with' });
    const r2 = makeRelation({ id: 'rel_ally', name: 'allied with' });
    const r3 = makeRelation({ id: 'rel_old', name: 'old bond', archived: true });

    const partitioned = partitionRelations([r1, r2, r3]);
    assert.deepEqual(partitioned.activeRelations.map((r) => r.id), ['rel_friend', 'rel_ally']);
    assert.deepEqual(partitioned.archivedRelations.map((r) => r.id), ['rel_old']);

    const story: Story = {
      id: 'story_1',
      name: 'Test Story',
      emoji: '📖',
      color: '#4F46E5',
      readingChapter: 5,
      viewChapter: 5,
      liveFollow: true,
      totalChapters: null,
      vocabulary: {
        unitSingular: 'Chapter',
        unitPlural: 'Chapters',
        unitShort: 'Ch',
        arcSingular: 'Arc',
        arcPlural: 'Arcs',
      },
      features: {
        arcs: true,
        journal: true,
        pictures: true,
        quotes: true,
        theories: true,
        inbox: true,
        map: true,
        chart: true,
      },
      roleMap: {
        membership: 'rel_friend',
        ownership: null,
        location: 'rel_friend',
        participation: null,
      },
      aiNotes: '',
      aiPromptTemplate: null,
      aiPromptHistory: [],
      aiSettings: {} as Story['aiSettings'],
      recapConfig: {} as Story['recapConfig'],
      templateOrigin: 'blank',
      atlasSettings: {
        locationRelationIds: ['rel_friend'],
      },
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
        defaultMapLinkChapter: 'current',
        preferredRelationsByIntent: { membership: 'rel_friend' },
        dismissedKeys: {},
      },
      archived: false,
      createdAt: 1,
      deletedAt: null,
    };

    const db: ChronicleDatabase = {
      version: 1,
      activeStoryId: 'story_1',
      stories: [story],
      kinds: [],
      relationTypes: [r1, r2, r3],
      entries: [],
      logs: [
        {
          id: 'op_1',
          storyId: 'story_1',
          chapter: 1,
          seq: 1,
          sub: 0,
          batchId: 'b1',
          statementId: 's1',
          op: 'LINK',
          entryId: 'e1',
          targetId: 'e2',
          payload: { relationTypeId: 'rel_friend', targetId: 'e2' },
          source: 'tap',
          formulaText: '@A friends with @B',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
      ],
      notes: [],
      media: [],
      layouts: [],
      userTemplates: [],
      recentFormulas: {},
      drafts: {},
      dumpMetrics: [],
      settings: {} as ChronicleDatabase['settings'],
    };

    const afterDelete = deleteRelationPermanently(db, 'story_1', 'rel_friend', 'rel_ally');
    assert.deepEqual(
      afterDelete.relationTypes.map((r) => r.id),
      ['rel_ally', 'rel_old'],
    );
    assert.equal(afterDelete.logs[0].payload.relationTypeId, 'rel_ally');
    assert.equal(afterDelete.stories[0].roleMap.membership, 'rel_ally');
    assert.equal(afterDelete.stories[0].roleMap.location, 'rel_ally');
    assert.deepEqual(afterDelete.stories[0].atlasSettings?.locationRelationIds, ['rel_ally']);
    assert.equal(
      afterDelete.stories[0].organicSettings?.preferredRelationsByIntent?.membership,
      'rel_ally',
    );

    const afterRestore = restoreArchivedRelation(afterDelete, 'story_1', 'rel_old');
    assert.equal(afterRestore.relationTypes.find((r) => r.id === 'rel_old')?.archived, false);
  });

  it('updates an existing Kind from Mini-Studio while preserving advanced Studio properties and syncing fields', () => {
    const f1 = makeField({ id: 'rank', label: 'Rank', ordered: true, type: 'choice' });
    const f2 = makeField({ id: 'pathway', label: 'Pathway', type: 'entry', entryKindId: 'k_path' });
    const existing: Kind = {
      ...makeKind([f1, f2]),
      aiHint: 'Custom AI extraction guidance',
      sort: 4,
      hiddenInLibrary: true,
      shape: 'diamond',
    };

    const f3 = makeField({ id: 'bounty', label: 'Bounty', type: 'number' });
    // Remove f1 (rank), keep f2 (pathway), add f3 (bounty)
    const updated = buildKindFromMiniStudio(existing, {
      storyId: existing.storyId,
      name: 'Beyonder',
      plural: 'Beyonders',
      sigil: existing.sigil,
      color: '#7C3AED',
      icon: 'Sparkles',
      isLocation: false,
      isGroup: false,
      isTimeline: false,
      fields: [f2, f3],
      statusFieldId: existing.statusFieldId, // pointed to deleted 'rank'
      summaryFieldId: existing.summaryFieldId, // pointed to kept 'pathway'
      librarySubtitleFieldId: existing.librarySubtitleFieldId, // pointed to deleted 'rank'
      inactiveValues: existing.inactiveValues,
      roleOptions: existing.roleOptions,
      sortFallback: 99,
      defaultSheetLayout: [],
    });

    assert.equal(updated.id, existing.id);
    assert.equal(updated.name, 'Beyonder');
    assert.equal(updated.aiHint, 'Custom AI extraction guidance');
    assert.equal(updated.sort, 4);
    assert.equal(updated.hiddenInLibrary, true);
    assert.equal(updated.shape, 'diamond');
    assert.equal(updated.statusFieldId, null);
    assert.equal(updated.librarySubtitleFieldId, null);
    assert.equal(updated.summaryFieldId, 'pathway');
    assert.deepEqual(updated.captureLayout, ['note', 'field:pathway', 'describe', 'field:bounty']);
    assert.deepEqual(updated.peekLayout, [
      { type: 'last_seen' },
      { type: 'field', fieldId: 'pathway' },
    ]);
  });

  it('adds options and ladder rungs at end, start, or after a specific tier while deduplicating', () => {
    const ladder = makeField({
      id: 'sequence',
      label: 'Sequence',
      type: 'choice',
      ordered: true,
      choices: [{ value: 'Seq 9' }, { value: 'Seq 8' }, { value: 'Seq 6' }],
    });
    const kind = makeKind([ladder]);

    const r1 = addOptionToKindField(kind, 'sequence', {
      value: 'Seq 7:Magician',
      position: { afterValue: 'Seq 8' },
    });
    assert.equal(r1.added, true);
    assert.equal(r1.normalizedValue, 'Seq 7');
    assert.deepEqual(
      r1.kind.fields[0].choices.map((c) => c.value),
      ['Seq 9', 'Seq 8', 'Seq 7', 'Seq 6'],
    );
    assert.equal(r1.kind.fields[0].choices[2].label, 'Magician');

    const r2 = addOptionToKindField(r1.kind, 'sequence', {
      value: 'Ordinary',
      position: 'start',
    });
    assert.equal(r2.added, true);
    assert.equal(r2.kind.fields[0].choices[0].value, 'Ordinary');

    // Case-insensitive dedup
    const dup = addOptionToKindField(r2.kind, 'sequence', { value: 'seq 8' });
    assert.equal(dup.added, false);
    assert.equal(dup.normalizedValue, 'Seq 8');
  });

  it('adds a new field to a Kind and registers it in captureLayout immediately', () => {
    const kind = makeKind([makeField({ id: 'status', label: 'Status' })]);
    const { kind: updated, field } = addFieldToKind(kind, {
      label: 'Bounty',
      quickKind: 'number',
    });
    assert.equal(field.id, 'bounty');
    assert.equal(updated.fields.length, 2);
    assert.ok(updated.captureLayout?.includes('field:bounty'));
  });

  it('collects distinct logged values chronologically and converts field type in place', () => {
    const dbSlice = {
      entries: [
        {
          id: 'e1',
          storyId: 'story_1',
          kindId: 'kind_char',
          name: 'Klein',
          minor: false,
          pinned: false,
          tags: [],
          createdAt: 1,
          deletedAt: null,
        },
        {
          id: 'e2',
          storyId: 'story_1',
          kindId: 'kind_char',
          name: 'Audrey',
          minor: false,
          pinned: false,
          tags: [],
          createdAt: 1,
          deletedAt: null,
        },
        {
          id: 'e3',
          storyId: 'story_1',
          kindId: 'kind_other',
          name: 'Other',
          minor: false,
          pinned: false,
          tags: [],
          createdAt: 1,
          deletedAt: null,
        },
      ],
      logs: [
        {
          id: 'op1',
          storyId: 'story_1',
          chapter: 10,
          seq: 1,
          sub: 0,
          batchId: 'b1',
          statementId: 's1',
          op: 'SET' as const,
          entryId: 'e1',
          targetId: null,
          payload: { fieldId: 'rank', value: 'Seq 8' },
          source: 'tap' as const,
          formulaText: '',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
        {
          id: 'op2',
          storyId: 'story_1',
          chapter: 2,
          seq: 1,
          sub: 0,
          batchId: 'b2',
          statementId: 's2',
          op: 'SET' as const,
          entryId: 'e1',
          targetId: null,
          payload: { fieldId: 'rank', value: 'Seq 9' },
          source: 'tap' as const,
          formulaText: '',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
        {
          id: 'op3',
          storyId: 'story_1',
          chapter: 5,
          seq: 1,
          sub: 0,
          batchId: 'b3',
          statementId: 's3',
          op: 'SET' as const,
          entryId: 'e2',
          targetId: null,
          payload: { fieldId: 'rank', value: 'seq 9' },
          source: 'tap' as const,
          formulaText: '',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
        {
          id: 'op4',
          storyId: 'story_1',
          chapter: 6,
          seq: 1,
          sub: 0,
          batchId: 'b4',
          statementId: 's4',
          op: 'SET' as const,
          entryId: 'e3',
          targetId: null,
          payload: { fieldId: 'rank', value: 'IgnoredOtherKind' },
          source: 'tap' as const,
          formulaText: '',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
      ],
    };

    const collected = collectLoggedFieldValues(dbSlice, 'story_1', 'kind_char', 'rank');
    assert.deepEqual(collected, ['Seq 9', 'Seq 8']);

    const textField = makeField({ id: 'rank', label: 'Rank', type: 'text' });
    assert.equal(getFieldQuickKind(textField), 'text');

    const upgraded = convertKindFieldType(textField, 'ladder', {
      existingLoggedValues: collected,
      direction: 'highest_first',
    });
    assert.equal(upgraded.id, 'rank');
    assert.equal(upgraded.type, 'choice');
    assert.equal(upgraded.ordered, true);
    assert.equal(upgraded.direction, 'highest_first');
    assert.equal(getFieldQuickKind(upgraded), 'ladder');
    assert.deepEqual(
      upgraded.choices.map((c) => c.value),
      ['Seq 9', 'Seq 8'],
    );

    const asCrossKind = convertKindFieldType(upgraded, 'entry', { entryKindId: 'kind_pathway' });
    assert.equal(asCrossKind.type, 'entry');
    assert.equal(asCrossKind.ordered, false);
    assert.equal(asCrossKind.entryKindId, 'kind_pathway');
    assert.equal(asCrossKind.choices.length, 0);

    assert.deepEqual(countKindUsage(dbSlice, 'story_1', 'kind_char'), { entryCount: 2 });
  });

  it('duplicates a Kind with unique name, non-colliding sigil, and deep-copied fields', () => {
    const f1 = makeField({
      id: 'sequence',
      label: 'Sequence',
      type: 'choice',
      ordered: true,
      choices: [{ value: 'Seq 9' }],
    });
    const source = makeKind([f1]);
    const copy = duplicateKindDefinition(source, [source], ['@', '#', '$']);
    assert.notEqual(copy.id, source.id);
    assert.equal(copy.name, 'Character Copy');
    assert.equal(copy.sigil, '#');
    assert.equal(copy.fields.length, 1);
    assert.notEqual(copy.fields[0].choices, source.fields[0].choices);

    const copy2 = duplicateKindDefinition(source, [source, copy], ['@', '#', '$']);
    assert.equal(copy2.name, 'Character Copy 2');
    assert.equal(copy2.sigil, '$');
  });

  it('merges a duplicate Relation into a target Relation while preserving phrases and widening kind bounds', () => {
    const rSource = makeRelation({
      id: 'rel_ally_dup',
      name: 'ally of',
      reverseName: 'allied to',
      phrases: ['ally of', 'teamed up with'],
      allowedSourceKindIds: ['kind_char'],
      allowedTargetKindIds: ['kind_org'],
      rolePresets: ['Partner'],
    });
    const rTarget = makeRelation({
      id: 'rel_allied',
      name: 'allied with',
      reverseName: 'allied with',
      phrases: ['allied with'],
      allowedSourceKindIds: ['kind_char'],
      allowedTargetKindIds: ['kind_char'],
      rolePresets: ['Ally'],
    });

    const db: ChronicleDatabase = {
      version: 1,
      activeStoryId: 'story_1',
      stories: [
        {
          id: 'story_1',
          name: 'Test',
          emoji: '📖',
          color: '#4F46E5',
          readingChapter: 1,
          viewChapter: 1,
          liveFollow: true,
          totalChapters: null,
          vocabulary: {
            unitSingular: 'Chapter',
            unitPlural: 'Chapters',
            unitShort: 'Ch',
            arcSingular: 'Arc',
            arcPlural: 'Arcs',
          },
          features: {
            arcs: true,
            journal: true,
            pictures: true,
            quotes: true,
            theories: true,
            inbox: true,
            map: true,
            chart: true,
          },
          roleMap: {
            membership: 'rel_ally_dup',
            ownership: null,
            location: null,
            participation: null,
          },
          aiNotes: '',
          aiPromptTemplate: null,
          aiPromptHistory: [],
          aiSettings: {} as Story['aiSettings'],
          recapConfig: {} as Story['recapConfig'],
          templateOrigin: 'blank',
          archived: false,
          createdAt: 1,
          deletedAt: null,
        },
      ],
      kinds: [],
      relationTypes: [rSource, rTarget],
      entries: [],
      logs: [
        {
          id: 'op_m1',
          storyId: 'story_1',
          chapter: 1,
          seq: 1,
          sub: 0,
          batchId: 'b1',
          statementId: 's1',
          op: 'LINK',
          entryId: 'e1',
          targetId: 'e2',
          payload: { relationTypeId: 'rel_ally_dup', targetId: 'e2' },
          source: 'tap',
          formulaText: '@A ally of @B',
          createdAt: 1,
          editedAt: null,
          deletedAt: null,
        },
      ],
      notes: [],
      media: [],
      layouts: [],
      userTemplates: [],
      recentFormulas: {},
      drafts: {},
      dumpMetrics: [],
      settings: {} as ChronicleDatabase['settings'],
    };

    assert.deepEqual(countRelationUsage(db, 'story_1', 'rel_ally_dup'), { opCount: 1 });

    const merged = mergeRelationInto(db, 'story_1', 'rel_ally_dup', 'rel_allied');
    assert.deepEqual(merged.relationTypes.map((r) => r.id), ['rel_allied']);
    const target = merged.relationTypes[0];
    assert.ok(target.phrases.includes('ally of'));
    assert.ok(target.phrases.includes('teamed up with'));
    assert.deepEqual(target.allowedTargetKindIds, ['kind_char', 'kind_org']);
    assert.deepEqual(target.rolePresets, ['Ally', 'Partner']);
    assert.equal(merged.logs[0].payload.relationTypeId, 'rel_allied');
    assert.equal(merged.stories[0].roleMap.membership, 'rel_allied');
  });
});

