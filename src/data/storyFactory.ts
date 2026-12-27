/**
 * Lightweight runtime story factory & export helpers.
 * Intentionally avoids importing the heavy showcase seed scripts (LOTM / Magus)
 * so the main initial bundle stays fast and small for returning users.
 */
import type {
  ChronicleDatabase,
  Entry,
  FolioDimensionSpec,
  Kind,
  LogOp,
  NoteItem,
  RelationType,
  Story,
  StoryTemplate,
  UnitNumber,
} from '../types/chronicle';
import { CLASSIC_FICTION_TEMPLATE } from '../templates/builtinTemplates';
import { createId } from '../engine/normalize';
import { buildStoryIndex, getActiveLinks, getVisibleEntrySnapshots } from '../engine/storyIndex';

export const MAGUS_SEED_ORIGIN = 'Magus of the Library (Atlatonan Chronicle)';
export const LOTM_BOOK1_SEED_ORIGIN = 'Lord of the Mysteries — Book 1 (Complete)';
export const GOLDEN_KAMUY_SEED_ORIGIN = 'Golden Kamuy (Hokkaido Gold Hunt)';

/**
 * Instant, zero-cost bootstrap database shell used for the ~3-5ms while
 * IndexedDB hydrates on startup (avoids synchronously compiling thousands of
 * showcase formula lines only to discard them once stored state loads).
 */
export function createBootstrapDatabase(): ChronicleDatabase {
  const { story, kinds, relationTypes } = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, {
    name: 'Chronicle',
    emoji: '📖',
    color: '#4F46E5',
    totalChapters: 1,
  });
  return {
    version: 4,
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
      floatingArrowYPercent: 52,
      floatingArrowCompact: true,
      floatingArrowOpacity: 0.92,
      aiLastTestedAt: null,
      aiLastTestOk: false,
    },
  };
}

export function createStoryFromTemplate(
  template: StoryTemplate,
  opts: {
    name: string;
    emoji?: string;
    color?: string;
    totalChapters?: number | null;
    fixedStoryId?: string;
  },
): { story: Story; kinds: Kind[]; relationTypes: RelationType[] } {
  const storyId = opts.fixedStoryId || createId('story');
  const kindIdMap = new Map<string, string>();
  const relIdMap = new Map<string, string>();

  for (const k of template.kinds) {
    kindIdMap.set(k.id, createId('kind'));
  }
  for (const r of template.relationTypes) {
    relIdMap.set(r.id, createId('rel'));
  }

  const mapId = (id: string | null | undefined, map: Map<string, string>): string | null => {
    if (!id) return null;
    return map.get(id) ?? id;
  };

  const kinds: Kind[] = template.kinds.map((k) => {
    const newId = kindIdMap.get(k.id)!;
    return {
      ...k,
      id: newId,
      storyId,
      fields: k.fields.map((f) => ({
        ...f,
        choices: f.choices.map((c) => ({ ...c })),
        entryKindId: mapId(f.entryKindId, kindIdMap),
      })),
      inactiveValues: [...k.inactiveValues],
      roleOptions: [...k.roleOptions],
      captureLayout: k.captureLayout.map((act) => {
        if (act.startsWith('rel:')) {
          const oldRel = act.slice(4);
          return `rel:${relIdMap.get(oldRel) ?? oldRel}`;
        }
        return act;
      }),
      sheetLayout: k.sheetLayout.map((s) => ({
        ...s,
        relationTypeId: s.relationTypeId ? (relIdMap.get(s.relationTypeId) ?? s.relationTypeId) : undefined,
      })),
      peekLayout: k.peekLayout.map((p) => ({
        ...p,
        relationTypeId: p.relationTypeId ? (relIdMap.get(p.relationTypeId) ?? p.relationTypeId) : undefined,
      })),
    };
  });

  const relationTypes: RelationType[] = template.relationTypes.map((r) => ({
    ...r,
    id: relIdMap.get(r.id)!,
    storyId,
    allowedSourceKindIds: r.allowedSourceKindIds.map((id) => kindIdMap.get(id) ?? id),
    allowedTargetKindIds: r.allowedTargetKindIds.map((id) => kindIdMap.get(id) ?? id),
    phrases: [...r.phrases],
  }));

  const story: Story = {
    id: storyId,
    name: opts.name.trim() || template.name,
    emoji: opts.emoji || '📖',
    color: opts.color || '#3730A3',
    readingChapter: 1,
    viewChapter: 1,
    liveFollow: true,
    totalChapters: opts.totalChapters ?? null,
    archived: false,
    createdAt: Date.now(),
    vocabulary: { ...template.vocabulary },
    features: { ...template.features },
    roleMap: {
      membership: mapId(template.roleMap.membership, relIdMap),
      ownership: mapId(template.roleMap.ownership, relIdMap),
      location: mapId(template.roleMap.location, relIdMap),
      participation: mapId(template.roleMap.participation, relIdMap),
    },
    aiNotes: template.aiNotes,
    aiPromptTemplate: null,
    aiPromptHistory: [],
    aiSettings: {
      entryDetailLevel: 'facts',
      tokenBudget: 12000,
      evidenceRequired: true,
      keepPastedText: false,
    },
    recapConfig: {
      ...template.recapConfig,
      counters: template.recapConfig.counters.map((c) => ({
        ...c,
        id: createId('cnt'),
        kindId: kindIdMap.get(c.kindId) ?? c.kindId,
      })),
    },
    capturePresets: (template.capturePresets ?? []).map((p) => ({
      ...p,
      id: createId('preset'),
      kindId: p.kindId ? (kindIdMap.get(p.kindId) ?? p.kindId) : undefined,
      relationTypeId: p.relationTypeId
        ? (relIdMap.get(p.relationTypeId) ?? p.relationTypeId)
        : undefined,
      defaultConnections: p.defaultConnections?.map((c) => ({
        ...c,
        relationTypeId: relIdMap.get(c.relationTypeId) ?? c.relationTypeId,
      })),
    })),
    templateOrigin: template.name,
    deletedAt: null,
  };

  return { story, kinds, relationTypes };
}

export function extractTemplateFromStory(
  db: ChronicleDatabase,
  storyId: string,
  name: string,
  description: string,
): StoryTemplate {
  const story = db.stories.find((s) => s.id === storyId)!;
  const kinds = db.kinds.filter((k) => k.storyId === storyId);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === storyId && !r.archived);

  return {
    id: createId('utpl'),
    name: name.trim() || `${story.name} Template`,
    description: description.trim() || `Saved from ${story.name}`,
    builtIn: false,
    vocabulary: { ...story.vocabulary },
    features: { ...story.features },
    kinds: kinds.map(({ storyId: _sid, ...rest }) => JSON.parse(JSON.stringify(rest))),
    relationTypes: relationTypes.map(({ storyId: _sid, ...rest }) => JSON.parse(JSON.stringify(rest))),
    roleMap: { ...story.roleMap },
    aiNotes: story.aiNotes,
    recapConfig: JSON.parse(JSON.stringify(story.recapConfig)),
    capturePresets: story.capturePresets
      ? JSON.parse(JSON.stringify(story.capturePresets))
      : undefined,
    deletedAt: null,
  };
}

export function duplicateStory(
  db: ChronicleDatabase,
  sourceStoryId: string,
  opts: { name: string; emoji?: string; color?: string; scope: 'structure' | 'everything' },
): { db: ChronicleDatabase; newStoryId: string } {
  const sourceStory = db.stories.find((s) => s.id === sourceStoryId)!;
  const tpl = extractTemplateFromStory(db, sourceStoryId, opts.name, '');
  const { story: newStory, kinds: newKinds, relationTypes: newRels } = createStoryFromTemplate(tpl, {
    name: opts.name,
    emoji: opts.emoji ?? sourceStory.emoji,
    color: opts.color ?? sourceStory.color,
    totalChapters: sourceStory.totalChapters,
  });

  newStory.aiPromptTemplate = sourceStory.aiPromptTemplate;
  newStory.aiSettings = { ...sourceStory.aiSettings };

  const oldKinds = db.kinds.filter((k) => k.storyId === sourceStoryId);
  const oldRels = db.relationTypes.filter((r) => r.storyId === sourceStoryId && !r.archived);
  const kindIdMap = new Map<string, string>();
  oldKinds.forEach((ok, idx) => {
    if (newKinds[idx]) kindIdMap.set(ok.id, newKinds[idx].id);
  });
  const relIdMap = new Map<string, string>();
  oldRels.forEach((or, idx) => {
    if (newRels[idx]) relIdMap.set(or.id, newRels[idx].id);
  });

  if (sourceStory.atlasSettings) {
    newStory.atlasSettings = {
      ...sourceStory.atlasSettings,
      locationRelationIds: sourceStory.atlasSettings.locationRelationIds?.map(
        (rid) => relIdMap.get(rid) ?? rid,
      ),
    };
  }

  if (sourceStory.appearance) {
    newStory.appearance = { ...sourceStory.appearance };
  }

  if (sourceStory.organicSettings) {
    const remappedPreferred: NonNullable<Story['organicSettings']>['preferredRelationsByIntent'] = {};
    for (const [intentKey, rid] of Object.entries(
      sourceStory.organicSettings.preferredRelationsByIntent ?? {},
    )) {
      if (rid) {
        (remappedPreferred as Record<string, string>)[intentKey] = relIdMap.get(rid) ?? rid;
      }
    }
    newStory.organicSettings = {
      ...sourceStory.organicSettings,
      preferredRelationsByIntent: remappedPreferred,
      dismissedKeys: { ...(sourceStory.organicSettings.dismissedKeys ?? {}) },
    };
  }

  if (sourceStory.workspaceSettings) {
    const remapKindRecord = <T,>(rec: Record<string, T> | undefined): Record<string, T> => {
      const out: Record<string, T> = {};
      for (const [kid, val] of Object.entries(rec ?? {})) {
        out[kindIdMap.get(kid) ?? kid] = val;
      }
      return out;
    };
    newStory.workspaceSettings = {
      ...sourceStory.workspaceSettings,
      libraryViewByKind: remapKindRecord(sourceStory.workspaceSettings.libraryViewByKind),
      boardGroupByKind: remapKindRecord(sourceStory.workspaceSettings.boardGroupByKind),
      overviewWidgets: { ...sourceStory.workspaceSettings.overviewWidgets },
      swimlaneKindIds: (sourceStory.workspaceSettings.swimlaneKindIds ?? []).map(
        (kid) => kindIdMap.get(kid) ?? kid,
      ),
    };
  }

  if (sourceStory.savedConsoleQueries?.length) {
    newStory.savedConsoleQueries = sourceStory.savedConsoleQueries.map((q) => ({
      ...q,
      id: createId('sq'),
    }));
  }
  const folderIdMap = new Map<string, string>();
  if (sourceStory.folioFolders?.length) {
    newStory.folioFolders = sourceStory.folioFolders.map((f) => {
      const nextFolderId = createId('ff');
      folderIdMap.set(f.id, nextFolderId);
      return {
        ...f,
        id: nextFolderId,
        storyId: newStory.id,
      };
    });
  }

  const cloneFolioBoards = (entryMap: Map<string, string> | null) => {
    if (!sourceStory.folioBoards?.length) return undefined;
    const remapDim = (dim: FolioDimensionSpec | null | undefined): FolioDimensionSpec | null | undefined => {
      if (!dim) return dim;
      return {
        ...dim,
        relationTypeId: dim.relationTypeId ? (relIdMap.get(dim.relationTypeId) ?? dim.relationTypeId) : undefined,
      };
    };
    const remapEntryList = (ids: string[] | undefined): string[] | undefined => {
      if (!ids) return undefined;
      if (!entryMap) return [];
      return ids.map((id) => entryMap.get(id) ?? id);
    };
    return sourceStory.folioBoards.map((board) => ({
      ...board,
      id: createId('fb'),
      storyId: newStory.id,
      folderId: board.folderId ? (folderIdMap.get(board.folderId) ?? null) : null,
      widgets: board.widgets.map((w) => ({
        ...w,
        id: createId('fw'),
        query: {
          ...w.query,
          kindIds: w.query.kindIds.map((kid) => kindIdMap.get(kid) ?? kid),
          fieldRules: w.query.fieldRules.map((fr) => ({
            ...fr,
            id: createId('fr'),
            values: fr.values ? [...fr.values] : undefined,
            targetEntryId: fr.targetEntryId
              ? entryMap
                ? (entryMap.get(fr.targetEntryId) ?? fr.targetEntryId)
                : undefined
              : undefined,
          })),
          connectionRules: w.query.connectionRules.map((cr) => ({
            ...cr,
            id: createId('cr'),
            relationTypeId: cr.relationTypeId
              ? (relIdMap.get(cr.relationTypeId) ?? cr.relationTypeId)
              : null,
            targetKindIds: cr.targetKindIds.map((kid) => kindIdMap.get(kid) ?? kid),
            targetEntryIds: remapEntryList(cr.targetEntryIds) ?? [],
          })),
          arcId: w.query.arcId
            ? entryMap
              ? (entryMap.get(w.query.arcId) ?? w.query.arcId)
              : null
            : w.query.arcId,
          explicitEntryIds: w.query.explicitEntryIds
            ? entryMap
              ? w.query.explicitEntryIds.map((id) => entryMap.get(id) ?? id)
              : undefined
            : undefined,
        },
        groupBy: remapDim(w.groupBy) ?? undefined,
        secondaryGroupBy: remapDim(w.secondaryGroupBy) ?? undefined,
        ledgerGroupBy: remapDim(w.ledgerGroupBy),
        metric: w.metric
          ? {
              ...w.metric,
              relationTypeId: w.metric.relationTypeId
                ? (relIdMap.get(w.metric.relationTypeId) ?? w.metric.relationTypeId)
                : undefined,
            }
          : undefined,
        ledgerColumns: w.ledgerColumns?.map((col) => ({
          ...col,
          id: createId('fc'),
          relationTypeId: col.relationTypeId
            ? (relIdMap.get(col.relationTypeId) ?? col.relationTypeId)
            : undefined,
        })),
        evolutionTargetIds: remapEntryList(w.evolutionTargetIds),
      })),
    }));
  };

  if (opts.scope === 'structure') {
    const clonedBoards = cloneFolioBoards(null);
    if (clonedBoards) newStory.folioBoards = clonedBoards;
    return {
      newStoryId: newStory.id,
      db: {
        ...db,
        activeStoryId: newStory.id,
        stories: [...db.stories, newStory],
        kinds: [...db.kinds, ...newKinds],
        relationTypes: [...db.relationTypes, ...newRels],
      },
    };
  }

  const entryIdMap = new Map<string, string>();
  const copiedEntries: Entry[] = db.entries
    .filter((e) => e.storyId === sourceStoryId && e.deletedAt === null)
    .map((e) => {
      const nid = createId('ent');
      entryIdMap.set(e.id, nid);
      return {
        ...e,
        id: nid,
        storyId: newStory.id,
        kindId: kindIdMap.get(e.kindId) ?? e.kindId,
      };
    });

  const mediaIdMap = new Map<string, string>();
  const copiedMedia = db.media
    .filter((m) => m.storyId === sourceStoryId && m.deletedAt === null)
    .map((m) => {
      const mid = createId('med');
      mediaIdMap.set(m.id, mid);
      return {
        ...m,
        id: mid,
        storyId: newStory.id,
        entryId: entryIdMap.get(m.entryId) ?? m.entryId,
      };
    });

  const copiedLogs: LogOp[] = db.logs
    .filter((l) => l.storyId === sourceStoryId && l.deletedAt === null)
    .map((l) => {
      const p = { ...l.payload };
      if (p.targetId) p.targetId = entryIdMap.get(p.targetId) ?? p.targetId;
      if (p.atId) p.atId = entryIdMap.get(p.atId) ?? p.atId;
      if (p.absorbedId) p.absorbedId = entryIdMap.get(p.absorbedId) ?? p.absorbedId;
      if (p.byId) p.byId = entryIdMap.get(p.byId) ?? p.byId;
      if (p.entryIds) p.entryIds = p.entryIds.map((id) => entryIdMap.get(id) ?? id);
      if (p.relationTypeId) p.relationTypeId = relIdMap.get(p.relationTypeId) ?? p.relationTypeId;
      if (p.mediaId) p.mediaId = mediaIdMap.get(p.mediaId) ?? p.mediaId;
      return {
        ...l,
        id: createId('op'),
        storyId: newStory.id,
        entryId: l.entryId ? (entryIdMap.get(l.entryId) ?? l.entryId) : null,
        targetId: l.targetId ? (entryIdMap.get(l.targetId) ?? l.targetId) : null,
        payload: p,
      };
    });

  const copiedNotes: NoteItem[] = db.notes
    .filter((n) => n.storyId === sourceStoryId && n.deletedAt === null)
    .map((n) => ({
      ...n,
      id: createId('note'),
      storyId: newStory.id,
      mentionEntryIds: n.mentionEntryIds.map((id) => entryIdMap.get(id) ?? id),
    }));

  const mapIdMap = new Map<string, string>();
  const sourceMaps = (db.storyMaps ?? []).filter(
    (sm) => sm.storyId === sourceStoryId && sm.deletedAt === null,
  );
  sourceMaps.forEach((sm) => mapIdMap.set(sm.id, createId('map')));
  const copiedMaps = sourceMaps.map((sm) => ({
    ...sm,
    id: mapIdMap.get(sm.id)!,
    storyId: newStory.id,
    pins: sm.pins.map((pin) => ({
      ...pin,
      id: createId('pin'),
      entryId: entryIdMap.get(pin.entryId) ?? pin.entryId,
      linkedMapId: pin.linkedMapId ? (mapIdMap.get(pin.linkedMapId) ?? pin.linkedMapId) : pin.linkedMapId,
    })),
  }));

  const clonedBoards = cloneFolioBoards(entryIdMap);
  if (clonedBoards) newStory.folioBoards = clonedBoards;

  newStory.readingChapter = sourceStory.readingChapter;
  newStory.viewChapter = sourceStory.viewChapter;

  return {
    newStoryId: newStory.id,
    db: {
      ...db,
      activeStoryId: newStory.id,
      stories: [...db.stories, newStory],
      kinds: [...db.kinds, ...newKinds],
      relationTypes: [...db.relationTypes, ...newRels],
      entries: [...db.entries, ...copiedEntries],
      logs: [...db.logs, ...copiedLogs],
      notes: [...db.notes, ...copiedNotes],
      media: [...db.media, ...copiedMedia],
      storyMaps: [...(db.storyMaps ?? []), ...copiedMaps],
    },
  };
}

/**
 * Deterministic Scale Fixture F4: 1,400 units, 8 arcs, 2,000 entries, 40,000 operations.
 */
export function generateScaleFixture(
  db: ChronicleDatabase,
  opts?: { entryCount?: number; opCount?: number; chapterCount?: number },
): { db: ChronicleDatabase; storyId: string; generatedOps: number } {
  const entryCount = opts?.entryCount ?? 2000;
  const opCount = opts?.opCount ?? 40000;
  const chapterCount = opts?.chapterCount ?? 1400;

  const { story, kinds, relationTypes } = createStoryFromTemplate(CLASSIC_FICTION_TEMPLATE, {
    name: 'Scale Benchmark (1,400 Ch)',
    emoji: '📚',
    color: '#0D9488',
    totalChapters: chapterCount,
  });
  story.readingChapter = chapterCount;
  story.viewChapter = chapterCount;

  const entries: Entry[] = [];
  const logs: LogOp[] = [];
  const now = Date.now();
  let seq = 0;

  const arcSpan = Math.floor(chapterCount / 8);
  for (let a = 0; a < 8; a++) {
    const from = a * arcSpan + 1;
    const to = a === 7 ? chapterCount : (a + 1) * arcSpan;
    logs.push({
      id: `sc_arc_${a}`,
      storyId: story.id,
      chapter: from,
      seq: ++seq,
      sub: 0,
      batchId: 'scale_seed',
      statementId: `sc_stmt_arc_${a}`,
      op: 'ARC',
      entryId: null,
      targetId: null,
      payload: { arcName: `Arc ${a + 1}`, from, to },
      source: 'text',
      formulaText: `ARC("Arc ${a + 1}", ${from}, ${to})`,
      createdAt: now,
      editedAt: null,
      deletedAt: null,
    });
  }

  let seed = 0x51a7c3;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < entryCount; i++) {
    const kind = kinds[i % kinds.length];
    const eid = `sc_ent_${story.id}_${i}`;
    const firstCh = Math.max(1, Math.floor((i / entryCount) * chapterCount));
    entries.push({
      id: eid,
      storyId: story.id,
      kindId: kind.id,
      name: `${kind.name} ${i + 1}`,
      pinned: i < 12,
      minor: i > 400,
      createdAt: now,
      deletedAt: null,
    });
    logs.push({
      id: `sc_new_${i}`,
      storyId: story.id,
      chapter: firstCh,
      seq: ++seq,
      sub: 0,
      batchId: 'scale_seed',
      statementId: `sc_stmt_new_${i}`,
      op: 'NEW',
      entryId: eid,
      targetId: null,
      payload: {},
      source: 'text',
      formulaText: `NEW(${kind.sigil}[${kind.name} ${i + 1}])`,
      createdAt: now,
      editedAt: null,
      deletedAt: null,
    });
  }

  const remaining = Math.max(0, opCount - logs.length);
  const linkableRels = relationTypes.filter((r) => !r.hierarchy && r.id !== story.roleMap.participation);
  const firstKind = kinds[0];
  const statusFieldId = firstKind.statusFieldId ?? 'status';
  const statusChoices = firstKind.fields.find((f) => f.id === statusFieldId)?.choices.map((c) => c.value) ?? ['Active'];

  for (let i = 0; i < remaining; i++) {
    const idxA = Math.floor(rand() * entryCount);
    const entA = entries[idxA];
    const ch = Math.max(1, Math.floor(rand() * chapterCount));
    const roll = rand();

    if (roll < 0.45) {
      logs.push({
        id: `sc_op_${i}`,
        storyId: story.id,
        chapter: ch,
        seq: ++seq,
        sub: 0,
        batchId: 'scale_seed',
        statementId: `sc_stmt_${i}`,
        op: 'SEEN',
        entryId: entA.id,
        targetId: null,
        payload: { entryIds: [entA.id] },
        source: 'text',
        formulaText: `SEEN(${entA.name})`,
        createdAt: now,
        editedAt: null,
        deletedAt: null,
      });
    } else if (roll < 0.75 && linkableRels.length > 0) {
      const idxB = (idxA + 1 + Math.floor(rand() * 20)) % entryCount;
      const entB = entries[idxB];
      const rel = linkableRels[i % linkableRels.length];
      logs.push({
        id: `sc_op_${i}`,
        storyId: story.id,
        chapter: ch,
        seq: ++seq,
        sub: 0,
        batchId: 'scale_seed',
        statementId: `sc_stmt_${i}`,
        op: 'LINK',
        entryId: entA.id,
        targetId: entB.id,
        payload: { relationTypeId: rel.id, targetId: entB.id, certainty: 'confirmed' },
        source: 'text',
        formulaText: `LINK(${entA.name}, "${rel.name}", ${entB.name})`,
        createdAt: now,
        editedAt: null,
        deletedAt: null,
      });
    } else {
      const st = statusChoices[i % statusChoices.length];
      logs.push({
        id: `sc_op_${i}`,
        storyId: story.id,
        chapter: ch,
        seq: ++seq,
        sub: 0,
        batchId: 'scale_seed',
        statementId: `sc_stmt_${i}`,
        op: 'SET',
        entryId: entA.id,
        targetId: null,
        payload: { fieldId: statusFieldId, key: 'status', value: st, certainty: 'confirmed' },
        source: 'text',
        formulaText: `SET(${entA.name}, status, "${st}")`,
        createdAt: now,
        editedAt: null,
        deletedAt: null,
      });
    }
  }

  return {
    storyId: story.id,
    generatedOps: logs.length,
    db: {
      ...db,
      activeStoryId: story.id,
      stories: [...db.stories, story],
      kinds: [...db.kinds, ...kinds],
      relationTypes: [...db.relationTypes, ...relationTypes],
      entries: [...db.entries, ...entries],
      logs: [...db.logs, ...logs],
    },
  };
}

/**
 * Generates Obsidian-compatible Markdown with [[wikilinks]] for a story at `chapter`.
 */
export function exportStoryMarkdown(
  db: ChronicleDatabase,
  storyId: string,
  chapter: UnitNumber,
): string {
  const story = db.stories.find((s) => s.id === storyId);
  if (!story) return '';
  const kinds = db.kinds.filter((k) => k.storyId === storyId);
  const rels = db.relationTypes.filter((r) => r.storyId === storyId);
  const entries = db.entries.filter((e) => e.storyId === storyId);
  const index = buildStoryIndex(storyId, db.logs, rels);
  const snaps = getVisibleEntrySnapshots(index, entries, kinds, chapter);
  const links = getActiveLinks(index, chapter);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const relsById = new Map(rels.map((r) => [r.id, r]));

  const lines: string[] = [
    `# ${story.name}`,
    ``,
    `> Snapshot as of ${story.vocabulary.unitSingular} ${chapter}`,
    ``,
  ];

  const storyNotes = db.notes.filter(
    (n) => n.storyId === storyId && n.deletedAt === null && n.chapter <= chapter,
  );

  for (const snap of snaps) {
    lines.push(`---`);
    lines.push(`## ${snap.entry.name} (${snap.kind.name})`);
    if (snap.aliases.length > 0) {
      lines.push(`**Also known as:** ${snap.aliases.map((a) => a.name).join(', ')}`);
    }
    if (snap.status) {
      lines.push(`**Status:** ${snap.status}`);
    }
    if (snap.description) {
      lines.push(``, snap.description);
    }
    const fieldRows: string[] = [];
    for (const f of snap.kind.fields) {
      if (f.archived) continue;
      if (f.type === 'list') {
        const vals = snap.listFields[f.id];
        if (vals && vals.length > 0) {
          fieldRows.push(`- **${f.label}:** ${vals.join(', ')}`);
        }
      } else if (snap.fields[f.id]?.value) {
        fieldRows.push(`- **${f.label}:** ${snap.fields[f.id].value}`);
      }
    }
    if (fieldRows.length > 0) {
      lines.push(``, `### Details`, ...fieldRows);
    }
    const entryLinks = links.filter((l) => l.fromId === snap.entry.id || l.toId === snap.entry.id);
    if (entryLinks.length > 0) {
      lines.push(``, `### Connections`);
      for (const l of entryLinks) {
        const rel = relsById.get(l.relationTypeId);
        const isOut = l.fromId === snap.entry.id;
        const other = entriesById.get(isOut ? l.toId : l.fromId);
        if (!rel || !other) continue;
        const label = isOut ? rel.name : rel.reverseName;
        lines.push(`- ${label} [[${other.name}]]${l.role ? ` (${l.role})` : ''}`);
      }
    }
    if (snap.quotes.length > 0) {
      lines.push(``, `### Quotes`);
      for (const q of snap.quotes) {
        lines.push(`> "${q.text}" (${story.vocabulary.unitSingular} ${q.chapter})`);
      }
    }
    const attachedNotes = storyNotes.filter((n) => n.mentionEntryIds.includes(snap.entry.id));
    if (snap.logNotes.length > 0 || attachedNotes.length > 0) {
      lines.push(``, `### Notes`);
      for (const n of snap.logNotes) {
        lines.push(`- **${story.vocabulary.unitSingular} ${n.chapter}:** ${n.text}`);
      }
      for (const an of attachedNotes) {
        lines.push(`- **${story.vocabulary.unitSingular} ${an.chapter}:** ${an.text}`);
      }
    }
    const entryEvents = index.events.filter(
      (ev) => ev.chapter <= chapter && ev.entryId === snap.entry.id,
    );
    if (entryEvents.length > 0) {
      lines.push(``, `### Timeline`);
      for (const ev of entryEvents) {
        const desc = ev.note ? `${ev.title} — ${ev.note}` : ev.title;
        lines.push(`- **${story.vocabulary.unitSingular} ${ev.chapter}:** ${desc}`);
      }
    }
    lines.push(``);
  }

  return lines.join('\n');
}
