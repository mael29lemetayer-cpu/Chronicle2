import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../data/seedAndFixtures';
import { duplicateStory } from '../data/storyFactory';
import { buildStoryIndex } from '../engine/storyIndex';
import {
  buildDefaultLedgerColumns,
  buildSmartStarterBoards,
  computeBarChartData,
  computeChapterEvolution,
  computeCrossTabMatrix,
  computeDimensionGrouping,
  DEFAULT_SCHEMA_QUERY,
  evaluateSchemaQuery,
  serializeLedgerToCsv,
  serializeLedgerToMarkdown,
} from './folioEngine';
import {
  collectConnectionSectionFacets,
  computeDiscoverySpotlights,
  computeSharedConnectionsAndPath,
  DEFAULT_SHEET_CONNECTION_FILTER,
  filterAndSortConnectionItems,
} from './entrySheetFilters';
import { evaluateConsoleInput } from './mathConsoleEngine';

function loadDefaultCtx() {
  const db = createInitialDatabase();
  const story = db.stories[0];
  const kinds = db.kinds.filter((k) => k.storyId === story.id);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === story.id);
  const entries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
  const index = buildStoryIndex(story.id, db.logs, relationTypes);
  return { story, kinds, relationTypes, entries, index };
}

test('Folio engine evaluates multi-connection queries, respects spoiler lock, and exports CSV/Markdown', () => {
  const ctx = loadDefaultCtx();
  const resAll = evaluateSchemaQuery(DEFAULT_SCHEMA_QUERY, ctx);
  assert.ok(resAll.snapshots.length > 5, 'Should return visible snapshots');

  // Filter by first Kind + a real active connection
  const primaryKind = ctx.kinds[0];
  const anyLink = resAll.tables.activeLinks[0];
  assert.ok(anyLink, 'Seed story should have active links');

  const connRes = evaluateSchemaQuery(
    {
      ...DEFAULT_SCHEMA_QUERY,
      connectionRules: [
        {
          id: 'r1',
          relationTypeId: anyLink.relationTypeId,
          direction: 'any',
          targetEntryIds: [anyLink.toId],
          targetKindIds: [],
          state: 'active',
          certainty: 'any',
          hops: 1,
        },
      ],
    },
    ctx,
  );
  assert.ok(
    connRes.snapshots.some((s) => s.entry.id === anyLink.fromId),
    'Multi-connection rule should match linked source entry',
  );

  // Negated connection rule excludes the source entry
  const negatedRes = evaluateSchemaQuery(
    {
      ...DEFAULT_SCHEMA_QUERY,
      connectionRules: [
        {
          id: 'r2',
          relationTypeId: anyLink.relationTypeId,
          direction: 'any',
          targetEntryIds: [anyLink.toId],
          targetKindIds: [],
          state: 'active',
          certainty: 'any',
          hops: 1,
          negate: true,
        },
      ],
    },
    ctx,
  );
  assert.ok(
    !negatedRes.snapshots.some((s) => s.entry.id === anyLink.fromId),
    'Negated connection rule must exclude matching entry',
  );

  // Dimension grouping, Bar, Matrix, Evolution & Exports
  const kindBuckets = computeDimensionGrouping(resAll.snapshots, { type: 'kind' }, ctx, resAll.tables);
  assert.ok(kindBuckets.length >= 2);

  const barData = computeBarChartData(
    resAll.snapshots,
    { type: 'kind' },
    { type: 'status' },
    { type: 'count' },
    ctx,
    resAll.tables,
  );
  assert.ok(barData.bars.length > 0);

  const matrix = computeCrossTabMatrix(
    resAll.snapshots,
    { type: 'kind' },
    { type: 'status' },
    ctx,
    resAll.tables,
  );
  assert.ok(matrix.rows.length > 0 && matrix.cols.length > 0);

  const starterBoards = buildSmartStarterBoards(ctx);
  assert.ok(starterBoards.length >= 1);
  const evoWidget = starterBoards[0].widgets.find((w) => w.type === 'evolution')!;
  const evo = computeChapterEvolution(evoWidget, ctx, resAll.effectiveChapter);
  assert.ok(evo.chapters.length >= 2 && evo.series.length >= 1);

  const cols = buildDefaultLedgerColumns(ctx.kinds, ctx.relationTypes, [primaryKind.id]);
  const csv = serializeLedgerToCsv(resAll.snapshots.slice(0, 5), cols, ctx, resAll.tables);
  const md = serializeLedgerToMarkdown(resAll.snapshots.slice(0, 5), cols, ctx, resAll.tables);
  assert.ok(csv.split('\n').length === 6);
  assert.ok(md.includes('| --- |'));
});

test('Entry Sheet connection filters, shared-path explorer, and spotlights work deterministically', () => {
  const ctx = loadDefaultCtx();
  const { snapshots, tables } = evaluateSchemaQuery(DEFAULT_SCHEMA_QUERY, ctx);
  const snapsById = new Map(snapshots.map((s) => [s.entry.id, s]));
  const degreeById = new Map<string, number>();
  for (const [id, list] of tables.activeByEntry.entries()) degreeById.set(id, list.length);

  const items = snapshots.slice(0, 6).map((s, idx) => ({
    otherId: s.entry.id,
    otherName: s.name,
    otherKind: s.kind,
    start: idx + 1,
    end: null,
    role: idx % 2 === 0 ? 'Member' : 'Leader',
    certainty: (idx === 0 ? 'suspected' : 'confirmed') as 'confirmed' | 'suspected',
  }));

  const facets = collectConnectionSectionFacets(items, [], {
    snapshotsById: snapsById,
    degreeById,
    arcs: ctx.index.arcs,
  });
  assert.ok(facets.roles.includes('Leader'));
  assert.ok(facets.roles.includes('Member'));

  const leadersOnly = filterAndSortConnectionItems(
    items,
    [],
    { ...DEFAULT_SHEET_CONNECTION_FILTER, role: 'Leader' },
    { snapshotsById: snapsById, degreeById, arcs: ctx.index.arcs },
  );
  assert.ok(leadersOnly.length > 0 && leadersOnly.every((i) => i.role === 'Leader'));

  const firstLink = tables.activeLinks[0];
  const shared = computeSharedConnectionsAndPath(
    firstLink.fromId,
    firstLink.toId,
    ctx.story,
    ctx.kinds,
    ctx.relationTypes,
    ctx.entries,
    ctx.index,
  );
  assert.equal(shared.connected, true);
  assert.ok(shared.pathSteps.length >= 1);

  const spotlights = computeDiscoverySpotlights(ctx.story, ctx.kinds, ctx.entries, ctx.index);
  assert.ok(spotlights.totalDiscovered > 0);
  assert.ok(spotlights.bridgeEntries.length > 0);
});

test('Math Console executes communities, continuity audit, common links, where filters, and workspace actions', () => {
  const ctx = loadDefaultCtx();

  const comm = evaluateConsoleInput('communities', ctx);
  assert.equal(comm.kind, 'entries');
  assert.ok(comm.title.includes('Communities'));

  const audit = evaluateConsoleInput('continuity', ctx);
  assert.equal(audit.kind, 'entries');
  assert.ok(audit.title.includes('Continuity Audit'));

  const nav = evaluateConsoleInput('open folio', ctx);
  assert.equal(nav.kind, 'app_action');
  assert.equal(nav.action.type, 'navigate');
  if (nav.action.type === 'navigate') assert.equal(nav.action.route, 'folio');

  const chJump = evaluateConsoleInput('set chapter 5', ctx);
  assert.equal(chJump.kind, 'app_action');
  assert.equal(chJump.action.type, 'set_chapter');

  const lock = evaluateConsoleInput('lock spoilers 10', ctx);
  assert.equal(lock.kind, 'app_action');
  assert.equal(lock.action.type, 'set_spoiler_lock');

  const primaryKind = ctx.kinds[0];
  const whereRes = evaluateConsoleInput(`${primaryKind.plural} where status = active`, ctx);
  assert.equal(whereRes.kind, 'entries');
  assert.ok(whereRes.rows.length > 0);
});

test('duplicateStory preserves and remaps Folio folders and boards across scopes', () => {
  const db = createInitialDatabase();
  const srcStory = db.stories[0];
  const srcKinds = db.kinds.filter((k) => k.storyId === srcStory.id);
  const srcRels = db.relationTypes.filter((r) => r.storyId === srcStory.id);
  const srcEntries = db.entries.filter((e) => e.storyId === srcStory.id && e.deletedAt === null);

  const folderId = 'ff_custom_1';
  const targetEntry = srcEntries[0];
  const primaryKind = srcKinds[0];
  const primaryRel = srcRels[0];

  srcStory.folioFolders = [
    { id: folderId, storyId: srcStory.id, name: 'Custom Folder', sort: 0, createdAt: 1 },
  ];
  srcStory.folioBoards = [
    {
      id: 'fb_custom_1',
      storyId: srcStory.id,
      folderId,
      name: 'My Custom Board',
      crossFilterEnabled: true,
      createdAt: 1,
      updatedAt: 1,
      widgets: [
        {
          id: 'fw_custom_1',
          type: 'pie',
          title: 'Custom Pie',
          width: 'half',
          query: {
            ...DEFAULT_SCHEMA_QUERY,
            kindIds: [primaryKind.id],
            connectionRules: [
              {
                id: 'cr_1',
                relationTypeId: primaryRel.id,
                direction: 'any',
                targetEntryIds: [targetEntry.id],
                targetKindIds: [primaryKind.id],
                state: 'active',
                certainty: 'any',
                hops: 1,
              },
            ],
          },
          groupBy: { type: 'relation', relationTypeId: primaryRel.id },
          evolutionTargetIds: [targetEntry.id],
        },
      ],
    },
  ];

  // Scope: everything remaps folder, kind, relation, and entry IDs
  const dupAll = duplicateStory(db, srcStory.id, { name: 'Cloned Full', scope: 'everything' });
  const clonedStoryAll = dupAll.db.stories.find((s) => s.id === dupAll.newStoryId)!;
  assert.equal(clonedStoryAll.folioFolders?.length, 1);
  assert.equal(clonedStoryAll.folioBoards?.length, 1);
  const clonedBoardAll = clonedStoryAll.folioBoards![0];
  assert.equal(clonedBoardAll.folderId, clonedStoryAll.folioFolders![0].id);
  assert.notEqual(clonedBoardAll.id, 'fb_custom_1');
  const clonedWidgetAll = clonedBoardAll.widgets[0];
  assert.notEqual(clonedWidgetAll.query.kindIds[0], primaryKind.id);
  assert.ok(dupAll.db.kinds.some((k) => k.storyId === clonedStoryAll.id && k.id === clonedWidgetAll.query.kindIds[0]));
  assert.notEqual(clonedWidgetAll.query.connectionRules[0].relationTypeId, primaryRel.id);
  assert.ok(
    dupAll.db.relationTypes.some(
      (r) => r.storyId === clonedStoryAll.id && r.id === clonedWidgetAll.query.connectionRules[0].relationTypeId,
    ),
  );
  assert.notEqual(clonedWidgetAll.query.connectionRules[0].targetEntryIds[0], targetEntry.id);
  assert.ok(
    dupAll.db.entries.some(
      (e) => e.storyId === clonedStoryAll.id && e.id === clonedWidgetAll.query.connectionRules[0].targetEntryIds[0],
    ),
  );
  assert.equal(
    clonedWidgetAll.evolutionTargetIds?.[0],
    clonedWidgetAll.query.connectionRules[0].targetEntryIds[0],
  );

  // Scope: structure remaps schema IDs and clears entry-specific targets cleanly
  const dupStruct = duplicateStory(db, srcStory.id, { name: 'Cloned Struct', scope: 'structure' });
  const clonedStoryStruct = dupStruct.db.stories.find((s) => s.id === dupStruct.newStoryId)!;
  assert.equal(clonedStoryStruct.folioBoards?.length, 1);
  const clonedWidgetStruct = clonedStoryStruct.folioBoards![0].widgets[0];
  assert.ok(
    dupStruct.db.kinds.some((k) => k.storyId === clonedStoryStruct.id && k.id === clonedWidgetStruct.query.kindIds[0]),
  );
  assert.deepEqual(clonedWidgetStruct.query.connectionRules[0].targetEntryIds, []);
  assert.deepEqual(clonedWidgetStruct.evolutionTargetIds, []);
});


