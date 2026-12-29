import type {
  ChronicleDatabase,
  FieldType,
  Kind,
  KindField,
  LadderChoice,
  LadderDirection,
  RelationType,
  Story,
} from '../types/chronicle';
import { createId, normalizePhrase } from '../engine/normalize';

export type QuickFieldKind =
  | 'text'
  | 'number'
  | 'choice'
  | 'ladder'
  | 'entry'
  | 'list'
  | 'date';

export function parseFieldChoicesText(input: string): LadderChoice[] {
  return input
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf(':');
      if (idx > 0) {
        const value = part.slice(0, idx).trim();
        const label = part.slice(idx + 1).trim();
        if (value) {
          return label ? { value, label } : { value };
        }
      }
      return { value: part };
    });
}

export function ensureUniqueFieldId(label: string, existingFields: KindField[]): string {
  const base =
    normalizePhrase(label)
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || createId('f');
  const existingIds = new Set(existingFields.map((f) => f.id));
  if (!existingIds.has(base)) return base;
  let n = 2;
  while (existingIds.has(`${base}_${n}`)) {
    n += 1;
  }
  return `${base}_${n}`;
}

export function createKindFieldFromQuickInput(
  input: {
    label: string;
    quickKind: QuickFieldKind;
    choicesText?: string;
    direction?: 'lowest_first' | 'highest_first';
    entryKindId?: string | null;
    aiHint?: string;
  },
  existingFields: KindField[],
): KindField {
  const cleanLabel = input.label.trim();
  const fieldType: FieldType = input.quickKind === 'ladder' ? 'choice' : input.quickKind;
  const isLadder = input.quickKind === 'ladder';
  const choices =
    fieldType === 'choice' ? parseFieldChoicesText(input.choicesText ?? '') : [];
  const id = ensureUniqueFieldId(cleanLabel, existingFields);

  return {
    id,
    label: cleanLabel,
    type: fieldType,
    choices,
    ordered: isLadder,
    direction: (input.direction ?? 'lowest_first') as LadderDirection,
    entryKindId: fieldType === 'entry' ? (input.entryKindId ?? null) : null,
    tracked: true,
    showOnPeek: true,
    showOnCapture: true,
    groupBy: fieldType === 'choice' || fieldType === 'entry',
    aiHint: input.aiHint?.trim() ?? '',
    archived: false,
  };
}

export function partitionKindFields(fields: KindField[]): {
  activeFields: KindField[];
  archivedFields: KindField[];
} {
  const activeFields: KindField[] = [];
  const archivedFields: KindField[] = [];
  for (const field of fields) {
    if (field.archived) {
      archivedFields.push(field);
    } else {
      activeFields.push(field);
    }
  }
  return { activeFields, archivedFields };
}

/**
 * Permanently removes a field definition from a Kind and cleans up any
 * display / capture / peek references pointing to that field ID.
 * Historical LogOp entries are untouched (append-only ledger).
 */
export function deleteFieldFromKind(kind: Kind, fieldId: string): Kind {
  const nextFields = kind.fields.filter((f) => f.id !== fieldId);
  const nextCaptureLayout = kind.captureLayout
    ? kind.captureLayout.filter((token) => token !== `field:${fieldId}`)
    : kind.captureLayout;
  const nextPeekLayout = kind.peekLayout.filter(
    (block) => !(block.type === 'field' && block.fieldId === fieldId),
  );

  return {
    ...kind,
    fields: nextFields,
    statusFieldId: kind.statusFieldId === fieldId ? null : kind.statusFieldId,
    summaryFieldId: kind.summaryFieldId === fieldId ? null : kind.summaryFieldId,
    librarySubtitleFieldId:
      kind.librarySubtitleFieldId === fieldId ? null : kind.librarySubtitleFieldId,
    captureLayout: nextCaptureLayout,
    peekLayout: nextPeekLayout,
  };
}

/**
 * Moves an active field up (-1) or down (+1) relative to other active fields,
 * skipping over archived fields so arrow controls never feel stuck.
 */
export function moveActiveFieldOrder(
  fields: KindField[],
  fieldId: string,
  direction: -1 | 1,
): KindField[] {
  const activeIndices: number[] = [];
  fields.forEach((f, idx) => {
    if (!f.archived) activeIndices.push(idx);
  });
  const activePos = activeIndices.findIndex((idx) => fields[idx].id === fieldId);
  if (activePos === -1) return fields;
  const swapActivePos = activePos + direction;
  if (swapActivePos < 0 || swapActivePos >= activeIndices.length) return fields;

  const fromIdx = activeIndices[activePos];
  const toIdx = activeIndices[swapActivePos];
  const next = [...fields];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function duplicateKindField(fields: KindField[], fieldId: string): KindField[] {
  const idx = fields.findIndex((f) => f.id === fieldId);
  if (idx === -1) return fields;
  const source = fields[idx];
  const copyLabel = `${source.label} (copy)`;
  const copyId = ensureUniqueFieldId(`${source.id}_copy`, fields);
  const duplicated: KindField = {
    ...source,
    id: copyId,
    label: copyLabel,
    choices: source.choices.map((c) => ({ ...c })),
    archived: false,
  };
  const next = [...fields];
  next.splice(idx + 1, 0, duplicated);
  return next;
}

export function partitionRelations(relations: RelationType[]): {
  activeRelations: RelationType[];
  archivedRelations: RelationType[];
} {
  const activeRelations: RelationType[] = [];
  const archivedRelations: RelationType[] = [];
  for (const rel of relations) {
    if (rel.archived) {
      archivedRelations.push(rel);
    } else {
      activeRelations.push(rel);
    }
  }
  return { activeRelations, archivedRelations };
}

/**
 * Permanently removes a RelationType from the story, optionally reassigning
 * active log links to another active relation first, and scrubbing roleMap,
 * Atlas locationRelationIds, and organic preferredRelationsByIntent references.
 */
export function deleteRelationPermanently(
  db: ChronicleDatabase,
  storyId: string,
  relId: string,
  reassignToRelId: string | null = null,
): ChronicleDatabase {
  const validTarget =
    reassignToRelId && reassignToRelId !== relId
      ? db.relationTypes.find(
          (r) => r.storyId === storyId && r.id === reassignToRelId && !r.archived,
        )
      : null;

  const nextLogs = validTarget
    ? db.logs.map((op) => {
        if (op.storyId !== storyId || op.deletedAt !== null) return op;
        if (op.payload.relationTypeId !== relId) return op;
        return {
          ...op,
          payload: {
            ...op.payload,
            relationTypeId: validTarget.id,
          },
        };
      })
    : db.logs;

  const nextStories = db.stories.map((s) => {
    if (s.id !== storyId) return s;

    const nextRoleMap: Story['roleMap'] = { ...s.roleMap };
    const roles: Array<keyof Story['roleMap']> = [
      'membership',
      'ownership',
      'location',
      'participation',
    ];
    for (const role of roles) {
      if (nextRoleMap[role] === relId) {
        nextRoleMap[role] = validTarget ? validTarget.id : null;
      }
    }

    let nextAtlasSettings = s.atlasSettings;
    if (s.atlasSettings?.locationRelationIds?.includes(relId)) {
      const filtered = s.atlasSettings.locationRelationIds.filter((id) => id !== relId);
      if (validTarget && !filtered.includes(validTarget.id)) {
        filtered.push(validTarget.id);
      }
      nextAtlasSettings = {
        ...s.atlasSettings,
        locationRelationIds: filtered,
      };
    }

    let nextOrganicSettings = s.organicSettings;
    if (s.organicSettings?.preferredRelationsByIntent) {
      const cleanedPrefs = { ...s.organicSettings.preferredRelationsByIntent };
      let changed = false;
      for (const [intent, mappedId] of Object.entries(cleanedPrefs)) {
        if (mappedId === relId) {
          if (validTarget) {
            cleanedPrefs[intent as keyof typeof cleanedPrefs] = validTarget.id;
          } else {
            delete cleanedPrefs[intent as keyof typeof cleanedPrefs];
          }
          changed = true;
        }
      }
      if (changed) {
        nextOrganicSettings = {
          ...s.organicSettings,
          preferredRelationsByIntent: cleanedPrefs,
        };
      }
    }

    return {
      ...s,
      roleMap: nextRoleMap,
      atlasSettings: nextAtlasSettings,
      organicSettings: nextOrganicSettings,
    };
  });

  const nextRelations = db.relationTypes.filter(
    (r) => !(r.storyId === storyId && r.id === relId),
  );

  return {
    ...db,
    stories: nextStories,
    relationTypes: nextRelations,
    logs: nextLogs,
  };
}

export function restoreArchivedRelation(
  db: ChronicleDatabase,
  storyId: string,
  relId: string,
): ChronicleDatabase {
  return {
    ...db,
    relationTypes: db.relationTypes.map((r) =>
      r.storyId === storyId && r.id === relId ? { ...r, archived: false } : r,
    ),
  };
}

export interface MiniStudioKindInput {
  storyId: string;
  name: string;
  plural: string;
  sigil: string;
  color: string;
  icon: string;
  isLocation: boolean;
  isGroup: boolean;
  isTimeline: boolean;
  fields: KindField[];
  statusFieldId: string | null;
  summaryFieldId: string | null;
  librarySubtitleFieldId: string | null;
  inactiveValues: string[];
  roleOptions: string[];
  sortFallback: number;
  defaultSheetLayout: Kind['sheetLayout'];
}

/**
 * Builds a new Kind or updates an existing Kind from Mini-Studio edits while
 * preserving every advanced Studio setting (roleLadder, sheetLayout, peekLayout,
 * portrait toggles, aiHint, sort, hiddenInLibrary, etc.) and automatically
 * syncing captureLayout / scrubbing references to deleted fields.
 */
export function buildKindFromMiniStudio(
  baseKind: Kind | null,
  input: MiniStudioKindInput,
): Kind {
  const cleanName = input.name.trim();
  const cleanPlural = input.plural.trim() || `${cleanName}s`;
  const existingFieldIds = new Set(input.fields.map((f) => f.id));
  const activeFieldIds = input.fields.filter((f) => !f.archived).map((f) => f.id);

  const safeStatusFieldId =
    input.statusFieldId && existingFieldIds.has(input.statusFieldId)
      ? input.statusFieldId
      : null;
  const safeSummaryFieldId =
    input.summaryFieldId && existingFieldIds.has(input.summaryFieldId)
      ? input.summaryFieldId
      : null;
  const safeLibrarySubtitleFieldId =
    input.librarySubtitleFieldId && existingFieldIds.has(input.librarySubtitleFieldId)
      ? input.librarySubtitleFieldId
      : null;

  if (baseKind) {
    const baseCapture = baseKind.captureLayout ?? ['note', 'describe'];
    const filteredCapture = baseCapture.filter((token) => {
      if (!token.startsWith('field:')) return true;
      return existingFieldIds.has(token.slice(6));
    });
    const baseHadFieldIds = new Set(baseKind.fields.map((f) => f.id));
    const newlyAddedFieldTokens = activeFieldIds
      .filter((fid) => !baseHadFieldIds.has(fid))
      .map((fid) => `field:${fid}`)
      .filter((tok) => !filteredCapture.includes(tok));

    const nextCaptureLayout = [...filteredCapture, ...newlyAddedFieldTokens];
    const nextPeekLayout = baseKind.peekLayout.filter(
      (block) =>
        !(block.type === 'field' && block.fieldId && !existingFieldIds.has(block.fieldId)),
    );

    return {
      ...baseKind,
      name: cleanName,
      plural: cleanPlural,
      sigil: input.sigil,
      color: input.color,
      icon: input.icon,
      isLocation: input.isLocation,
      isGroup: input.isGroup,
      isTimeline: input.isTimeline,
      fields: input.fields,
      statusFieldId: safeStatusFieldId,
      summaryFieldId: safeSummaryFieldId,
      librarySubtitleFieldId: safeLibrarySubtitleFieldId,
      inactiveValues: input.inactiveValues,
      roleOptions:
        input.roleOptions.length > 0
          ? input.roleOptions
          : input.isGroup
            ? ['Leader', 'Member']
            : [],
      captureLayout: nextCaptureLayout,
      peekLayout: nextPeekLayout,
    };
  }

  return {
    id: createId('kind'),
    storyId: input.storyId,
    name: cleanName,
    plural: cleanPlural,
    icon: input.icon,
    color: input.color,
    shape: input.isGroup
      ? 'hexagon'
      : input.isLocation
        ? 'square'
        : input.isTimeline
          ? 'diamond'
          : 'circle',
    sigil: input.sigil,
    nature: input.isGroup || input.isTimeline ? 'abstract' : 'physical',
    isGroup: input.isGroup,
    linkable: true,
    isTimeline: input.isTimeline,
    isLocation: input.isLocation,
    allowPortrait: true,
    showPortraitInLibrary: true,
    showPortraitOnMindmap: true,
    fields: input.fields,
    statusFieldId: safeStatusFieldId,
    summaryFieldId: safeSummaryFieldId,
    librarySubtitleFieldId: safeLibrarySubtitleFieldId,
    inactiveValues: input.inactiveValues,
    roleOptions:
      input.roleOptions.length > 0
        ? input.roleOptions
        : input.isGroup
          ? ['Leader', 'Member']
          : [],
    captureLayout: ['note', ...activeFieldIds.map((fid) => `field:${fid}`), 'describe'],
    sheetLayout: input.defaultSheetLayout,
    peekLayout: [{ type: 'last_seen' }, { type: 'summary' }],
    aiHint: '',
    sort: input.sortFallback,
  };
}

export function getFieldQuickKind(field: KindField): QuickFieldKind {
  if (field.type === 'choice' && field.ordered) return 'ladder';
  return field.type;
}

/**
 * Adds a new option / ladder rung to a Kind's choice or ordered-ladder field
 * (deduplicating case-insensitively and supporting start / end / afterValue placement).
 */
export function addOptionToKindField(
  kind: Kind,
  fieldId: string,
  optionInput: {
    value: string;
    label?: string;
    position?: 'start' | 'end' | { afterValue: string };
  },
): { kind: Kind; added: boolean; normalizedValue: string } {
  const rawValue = optionInput.value.trim();
  if (!rawValue) return { kind, added: false, normalizedValue: '' };

  let parsedValue = rawValue;
  let parsedLabel = optionInput.label?.trim() || undefined;
  if (!parsedLabel) {
    const colonIdx = rawValue.indexOf(':');
    if (colonIdx > 0) {
      const v = rawValue.slice(0, colonIdx).trim();
      const l = rawValue.slice(colonIdx + 1).trim();
      if (v) {
        parsedValue = v;
        parsedLabel = l || undefined;
      }
    }
  }

  let added = false;
  let normalizedValue = parsedValue;

  const nextFields = kind.fields.map((field) => {
    if (field.id !== fieldId) return field;
    const existing = field.choices.find(
      (c) => c.value.toLowerCase() === parsedValue.toLowerCase(),
    );
    if (existing) {
      normalizedValue = existing.value;
      return field;
    }
    const newChoice: LadderChoice = parsedLabel
      ? { value: parsedValue, label: parsedLabel }
      : { value: parsedValue };
    const nextChoices = [...field.choices];
    const pos = optionInput.position ?? 'end';
    if (pos === 'start') {
      nextChoices.unshift(newChoice);
    } else if (typeof pos === 'object' && 'afterValue' in pos) {
      const idx = nextChoices.findIndex(
        (c) => c.value.toLowerCase() === pos.afterValue.toLowerCase(),
      );
      if (idx >= 0) {
        nextChoices.splice(idx + 1, 0, newChoice);
      } else {
        nextChoices.push(newChoice);
      }
    } else {
      nextChoices.push(newChoice);
    }
    added = true;
    return {
      ...field,
      type: 'choice' as FieldType,
      choices: nextChoices,
    };
  });

  if (!added) {
    return { kind, added: false, normalizedValue };
  }
  return {
    kind: { ...kind, fields: nextFields },
    added: true,
    normalizedValue,
  };
}

/**
 * Adds a newly created field to a Kind and immediately registers it in captureLayout
 * so it appears right away in Capture and Overlay forms.
 */
export function addFieldToKind(
  kind: Kind,
  input: Parameters<typeof createKindFieldFromQuickInput>[0],
): { kind: Kind; field: KindField } {
  const field = createKindFieldFromQuickInput(input, kind.fields);
  const token = `field:${field.id}`;
  const nextCaptureLayout = kind.captureLayout
    ? kind.captureLayout.includes(token)
      ? kind.captureLayout
      : [...kind.captureLayout, token]
    : ['note', ...kind.fields.filter((f) => !f.archived).map((f) => `field:${f.id}`), token, 'describe'];
  return {
    kind: {
      ...kind,
      fields: [...kind.fields, field],
      captureLayout: nextCaptureLayout,
    },
    field,
  };
}

/**
 * Collects distinct historical values already logged via active SET ops for a
 * Kind's field, in chronological appearance order (ideal for upgrading a text
 * field into Choices or an Ordered Ladder without losing logged history).
 */
export function collectLoggedFieldValues(
  db: Pick<ChronicleDatabase, 'entries' | 'logs'>,
  storyId: string,
  kindId: string,
  fieldId: string,
): string[] {
  const kindEntryIds = new Set(
    db.entries
      .filter((e) => e.storyId === storyId && e.kindId === kindId && e.deletedAt === null)
      .map((e) => e.id),
  );
  if (kindEntryIds.size === 0) return [];

  const relevantOps = db.logs
    .filter((op) => {
      if (op.storyId !== storyId || op.deletedAt !== null || op.op !== 'SET') return false;
      if (!op.entryId || !kindEntryIds.has(op.entryId)) return false;
      const key = op.payload.fieldId ?? op.payload.key;
      return key === fieldId && op.payload.value !== undefined && op.payload.value !== null;
    })
    .sort((a, b) => a.chapter - b.chapter || a.seq - b.seq || a.sub - b.sub);

  const seen = new Set<string>();
  const values: string[] = [];

  const pushClean = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const norm = clean.toLowerCase();
    if (seen.has(norm)) return;
    seen.add(norm);
    values.push(clean);
  };

  for (const op of relevantOps) {
    const val = op.payload.value;
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' || typeof item === 'number') {
          pushClean(String(item));
        }
      }
    } else if (typeof val === 'string' || typeof val === 'number') {
      pushClean(String(val));
    }
  }

  return values;
}

/**
 * Converts a field's type safely in place while keeping its ID, label, and
 * visibility flags intact. When converting into Choices or Ordered Ladder,
 * merges existing choices + manual choicesText + already-logged values.
 */
export function convertKindFieldType(
  field: KindField,
  targetQuickKind: QuickFieldKind,
  options: {
    existingLoggedValues?: string[];
    choicesText?: string;
    direction?: LadderDirection;
    entryKindId?: string | null;
  } = {},
): KindField {
  const nextType: FieldType = targetQuickKind === 'ladder' ? 'choice' : targetQuickKind;
  const nextOrdered = targetQuickKind === 'ladder';

  let nextChoices: LadderChoice[] = [];
  if (nextType === 'choice') {
    const merged: LadderChoice[] = [];
    const seen = new Set<string>();
    const addChoice = (c: LadderChoice) => {
      const cleanVal = c.value.trim();
      if (!cleanVal) return;
      const norm = cleanVal.toLowerCase();
      if (seen.has(norm)) return;
      seen.add(norm);
      merged.push(c.label ? { value: cleanVal, label: c.label.trim() } : { value: cleanVal });
    };

    if (options.choicesText !== undefined) {
      for (const c of parseFieldChoicesText(options.choicesText)) addChoice(c);
    } else {
      for (const c of field.choices) addChoice(c);
    }

    for (const loggedVal of options.existingLoggedValues ?? []) {
      addChoice({ value: loggedVal });
    }
    nextChoices = merged;
  }

  return {
    ...field,
    type: nextType,
    ordered: nextOrdered,
    direction: nextOrdered ? (options.direction ?? field.direction ?? 'lowest_first') : field.direction,
    choices: nextChoices,
    entryKindId:
      nextType === 'entry'
        ? options.entryKindId !== undefined
          ? options.entryKindId
          : field.entryKindId
        : null,
    groupBy: nextType === 'choice' || nextType === 'entry',
  };
}

/**
 * Duplicates a Kind with all its fields, ladders, cross-kind links, layouts,
 * and capabilities, automatically picking a unique name and non-colliding sigil.
 */
export function duplicateKindDefinition(
  sourceKind: Kind,
  existingKinds: Kind[],
  suggestedSigils: string[],
): Kind {
  const usedSigils = new Set(existingKinds.map((k) => k.sigil));
  const fallbackSigils = [...suggestedSigils, '~', '^', '*', '=', '+', '$', '%', '!', '?', '&'];
  const nextSigil = fallbackSigils.find((s) => !usedSigils.has(s)) ?? '&';

  const usedNames = new Set(existingKinds.map((k) => k.name.trim().toLowerCase()));
  let copyName = `${sourceKind.name} Copy`;
  let suffix = 2;
  while (usedNames.has(copyName.toLowerCase())) {
    copyName = `${sourceKind.name} Copy ${suffix++}`;
  }
  const copyPlural = `${copyName}s`;

  return {
    ...sourceKind,
    id: createId('kind'),
    name: copyName,
    plural: copyPlural,
    sigil: nextSigil,
    deletedAt: undefined,
    fields: sourceKind.fields.map((f) => ({
      ...f,
      choices: f.choices.map((c) => ({ ...c })),
    })),
    inactiveValues: [...sourceKind.inactiveValues],
    roleOptions: [...sourceKind.roleOptions],
    defaultRoleHierarchy: sourceKind.defaultRoleHierarchy
      ? sourceKind.defaultRoleHierarchy.map((tier) => ({ ...tier, roles: [...tier.roles] }))
      : undefined,
    captureLayout: [...(sourceKind.captureLayout ?? [])],
    sheetLayout: sourceKind.sheetLayout.map((s) => ({ ...s })),
    peekLayout: sourceKind.peekLayout.map((p) => ({ ...p })),
    sort: existingKinds.length,
  };
}

/**
 * Merges a duplicate RelationType into an active target RelationType:
 * - Preserves source relation phrases/names on the target so old formulas still parse
 * - Widens allowed source/target kind constraints so migrated links stay valid
 * - Reassigns all active log links, roleMap, Atlas, and organic preferences
 * - Permanently deletes the merged duplicate relation
 */
export function mergeRelationInto(
  db: ChronicleDatabase,
  storyId: string,
  sourceRelId: string,
  targetRelId: string,
): ChronicleDatabase {
  if (!sourceRelId || !targetRelId || sourceRelId === targetRelId) return db;
  const sourceRel = db.relationTypes.find(
    (r) => r.storyId === storyId && r.id === sourceRelId,
  );
  const targetRel = db.relationTypes.find(
    (r) => r.storyId === storyId && r.id === targetRelId && !r.archived,
  );
  if (!sourceRel || !targetRel) return db;

  const seenPhrases = new Set(
    [targetRel.name, targetRel.reverseName, ...targetRel.phrases]
      .map((p) => normalizePhrase(p))
      .filter(Boolean),
  );
  const mergedPhrases = [...targetRel.phrases];
  for (const candidate of [sourceRel.name, sourceRel.reverseName, ...sourceRel.phrases]) {
    const clean = candidate.trim();
    const norm = normalizePhrase(clean);
    if (!clean || !norm || seenPhrases.has(norm)) continue;
    seenPhrases.add(norm);
    mergedPhrases.push(clean);
  }

  const mergeAllowedKinds = (a: string[], b: string[]): string[] => {
    if (a.length === 0 || b.length === 0) return [];
    return Array.from(new Set([...a, ...b]));
  };

  const mergedRolePresets =
    targetRel.rolePresets || sourceRel.rolePresets
      ? Array.from(new Set([...(targetRel.rolePresets ?? []), ...(sourceRel.rolePresets ?? [])]))
      : undefined;

  const updatedTarget: RelationType = {
    ...targetRel,
    phrases: mergedPhrases,
    allowedSourceKindIds: mergeAllowedKinds(
      targetRel.allowedSourceKindIds,
      sourceRel.allowedSourceKindIds,
    ),
    allowedTargetKindIds: mergeAllowedKinds(
      targetRel.allowedTargetKindIds,
      sourceRel.allowedTargetKindIds,
    ),
    rolePresets: mergedRolePresets,
  };

  const withMergedTarget: ChronicleDatabase = {
    ...db,
    relationTypes: db.relationTypes.map((r) =>
      r.storyId === storyId && r.id === targetRelId ? updatedTarget : r,
    ),
  };

  return deleteRelationPermanently(withMergedTarget, storyId, sourceRelId, targetRelId);
}

export function countKindUsage(
  db: Pick<ChronicleDatabase, 'entries'>,
  storyId: string,
  kindId: string,
): { entryCount: number } {
  let entryCount = 0;
  for (const e of db.entries) {
    if (e.storyId === storyId && e.kindId === kindId && e.deletedAt === null) {
      entryCount += 1;
    }
  }
  return { entryCount };
}

export function countRelationUsage(
  db: Pick<ChronicleDatabase, 'logs'>,
  storyId: string,
  relId: string,
): { opCount: number } {
  let opCount = 0;
  for (const op of db.logs) {
    if (
      op.storyId === storyId &&
      op.deletedAt === null &&
      op.payload.relationTypeId === relId
    ) {
      opCount += 1;
    }
  }
  return { opCount };
}

