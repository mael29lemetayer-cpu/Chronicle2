/**
 * Smart 4-Layer Organic Relation & Preset Resolver.
 *
 * Recognizes custom user relations (e.g. "situated in", "lies within", "situé dans", "under the crown of")
 * without forcing built-in presets:
 *  Layer 1 — Explicit bindings (preferredRelationsByIntent, story.roleMap, story.atlasSettings.locationRelationIds)
 *  Layer 2 — Actual story usage & structural shape (links already made between sourceKind -> targetKind, hierarchy, cardinality)
 *  Layer 3 — Lightweight multilingual/synonym intent scoring across name, reverseName, code, and phrases
 *  Layer 4 — Humble fallback: use_existing -> expand_existing (if Kinds restricted) -> create_preset (user presets first, then built-in)
 */
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  KindField,
  KindPreset,
  OrganicIntent,
  OrganicSettings,
  RelationPreset,
  RelationType,
  RoleName,
  Story,
  UnitNumber,
} from '../types/chronicle';
import type { QuickFieldKind } from './schemaFieldHelpers';

export interface OrganicActions {
  userRelationPresets: RelationPreset[];
  userKindPresets: KindPreset[];
  saveRelationAndMaybeLink: (params: {
    relation: RelationType;
    isNew: boolean;
    bindRole?: RoleName | null;
    addToAtlasLocations?: boolean;
    saveAsPreset?: boolean;
    presetIntent?: OrganicIntent;
    rememberIntent?: OrganicIntent | null;
    linksToCreate?: Array<{ sourceId: string; targetId: string; chapter: UnitNumber; role?: string }>;
    linksToEnd?: Array<{ sourceId: string; targetId: string; chapter: UnitNumber }>;
  }) => RelationType;
  saveKindInline: (kind: Kind) => Kind;
  duplicateKindInline: (kindId: string) => Kind | null;
  deleteKindInline: (kindId: string, reassignToKindId: string | null) => void;
  archiveRelationInline: (relId: string, reassignToRelId?: string | null) => void;
  deleteRelationInline: (relId: string, reassignToRelId?: string | null) => void;
  mergeRelationInline: (sourceRelId: string, targetRelId: string) => void;
  addOptionToFieldInline: (
    kindId: string,
    fieldId: string,
    option: {
      value: string;
      label?: string;
      position?: 'start' | 'end' | { afterValue: string };
    },
  ) => { added: boolean; normalizedValue: string };
  addFieldToKindInline: (
    kindId: string,
    input: {
      label: string;
      quickKind: QuickFieldKind;
      choicesText?: string;
      direction?: 'lowest_first' | 'highest_first';
      entryKindId?: string | null;
    },
  ) => KindField | null;
  getKindUsageCount: (kindId: string) => number;
  getRelationUsageCount: (relId: string) => number;
  getLoggedFieldValues: (kindId: string, fieldId: string) => string[];
  rememberIntentRelation: (intent: OrganicIntent, relationTypeId: string) => void;
  dismissSuggestionKey: (key: string) => void;
  updateOrganicSettings: (patch: Partial<OrganicSettings>) => void;
  saveUserRelationPreset: (preset: RelationPreset) => void;
  deleteUserRelationPreset: (presetId: string) => void;
}
import { DEFAULT_ORGANIC_SETTINGS, RELATION_PRESETS } from '../templates/builtinTemplates';
import { createId, normalizePhrase } from '../engine/normalize';
import { getActiveLinks } from '../engine/storyIndex';
import { isLocationKind } from './kindCapabilities';

export interface ScoredRelationCandidate {
  rel: RelationType;
  score: number;
  compatible: boolean;
  sourceAllowed: boolean;
  targetAllowed: boolean;
  reason: string;
}

export interface OrganicRelationResolution {
  intent: OrganicIntent;
  mode: 'use_existing' | 'expand_existing' | 'create_preset';
  recommendedRelation: RelationType | null;
  recommendedReason: string;
  expandDescription?: string;
  candidates: ScoredRelationCandidate[];
  recommendedPreset: RelationPreset;
  allPresets: RelationPreset[];
  alreadyLinked: boolean;
}

export function getEffectiveOrganicSettings(story: Story): OrganicSettings {
  const s = story.organicSettings;
  if (!s) return { ...DEFAULT_ORGANIC_SETTINGS, preferredRelationsByIntent: {}, dismissedKeys: {} };
  return {
    ...DEFAULT_ORGANIC_SETTINGS,
    ...s,
    preferredRelationsByIntent: { ...(s.preferredRelationsByIntent ?? {}) },
    dismissedKeys: { ...(s.dismissedKeys ?? {}) },
  };
}

export function isOrganicTriggerEnabled(
  story: Story,
  trigger: keyof Pick<
    OrganicSettings,
    | 'atlasContainment'
    | 'atlasTerritoryBatch'
    | 'atlasPinMove'
    | 'atlasBorderAdjacent'
    | 'atlasDetailMap'
    | 'mindmapConnect'
    | 'libraryBulkGroup'
    | 'consoleUnknownSyntax'
    | 'eventChartLink'
  >,
  dismissKey?: string,
): boolean {
  const cfg = getEffectiveOrganicSettings(story);
  if (!cfg.enabled) return false;
  if (!cfg[trigger]) return false;
  if (dismissKey && cfg.dismissedKeys[dismissKey]) return false;
  return true;
}

const INTENT_VOCABULARY: Record<OrganicIntent, string[]> = {
  location_containment: [
    'located in',
    'situated in',
    'lies in',
    'lies within',
    'within',
    'inside',
    'in',
    'part of',
    'belongs to',
    'subregion',
    'region of',
    'province of',
    'district of',
    'contains',
    'encloses',
    'encompasses',
    'surrounds',
    'situe dans',
    'situé dans',
    'dans',
    'contient',
    'territory',
    'jurisdiction',
    'realm of',
    'under',
  ],
  location_presence: [
    'located at',
    'located in',
    'situated at',
    'present at',
    'present in',
    'at',
    'in',
    'resides',
    'lives in',
    'based in',
    'stationed at',
    'staying at',
    'visited',
    'traveled to',
    'arrived at',
    'hosts',
    'habite',
    'se trouve',
    'here',
  ],
  membership: [
    'member of',
    'belongs to',
    'part of',
    'joined',
    'serves',
    'works for',
    'affiliated',
    'enrolled in',
    'trainee of',
    'membre de',
    'appartient',
    'faction',
    'guild',
    'office',
    'clan',
    'house',
    'order',
  ],
  ownership: [
    'owns',
    'carries',
    'wields',
    'holds',
    'possesses',
    'bears',
    'keeps',
    'borrowed',
    'lent',
    'authored',
    'possede',
    'porte',
    'owned by',
  ],
  adjacency: [
    'borders',
    'adjacent',
    'neighbor',
    'neighbour',
    'next to',
    'beside',
    'connects to',
    'frontier',
    'frontiere',
    'voisin',
    'touches',
  ],
  participation: [
    'participated',
    'attended',
    'fought in',
    'involved in',
    'witnessed',
    'present at',
    'took part',
    'participe',
  ],
  social: [
    'ally',
    'friend',
    'rival',
    'enemy',
    'mentor',
    'teacher',
    'student',
    'sibling',
    'family',
    'kin',
    'knows',
    'peer',
    'classmate',
    'ami',
    'maitre',
  ],
  general: ['related', 'linked', 'connected', 'associated', 'ties'],
};

function relationMatchesKind(allowedIds: string[], kindId: string | null | undefined): boolean {
  if (!kindId || allowedIds.length === 0) return true;
  return allowedIds.includes(kindId);
}

function foldDiacritics(raw: string): string {
  return normalizePhrase(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function scoreVocabulary(rel: RelationType, intent: OrganicIntent): { pts: number; matched: string | null } {
  const vocab = INTENT_VOCABULARY[intent] ?? [];
  const haystack = [
    rel.name,
    rel.reverseName,
    rel.code.replace(/_/g, ' '),
    ...rel.phrases,
  ]
    .map((s) => foldDiacritics(s))
    .filter(Boolean);

  let bestPts = 0;
  let matched: string | null = null;

  for (const term of vocab) {
    const normTerm = foldDiacritics(term);
    if (!normTerm) continue;
    for (const h of haystack) {
      if (h === normTerm) {
        if (normTerm.length >= 4 && bestPts < 42) {
          bestPts = 42;
          matched = term;
        } else if (bestPts < 28) {
          bestPts = 28;
          matched = term;
        }
      } else if (
        normTerm.length >= 4 &&
        h.length >= 4 &&
        (h.includes(normTerm) || normTerm.includes(h))
      ) {
        if (bestPts < 30) {
          bestPts = 30;
          matched = term;
        }
      }
    }
  }
  return { pts: bestPts, matched };
}

/**
 * Infers the most natural OrganicIntent from two Kinds when connecting entries
 * (e.g. on the Mindmap or Entry Sheet).
 */
export function inferOrganicIntentFromKinds(
  sourceKind: Kind | null | undefined,
  targetKind: Kind | null | undefined,
  ctx?: { allKinds: Kind[]; story: Story; relationTypes: RelationType[] },
): OrganicIntent {
  const checkLoc = (k: Kind | null | undefined): boolean => {
    if (!k) return false;
    if (ctx) return isLocationKind(k, ctx.allKinds, ctx.story, ctx.relationTypes);
    return Boolean(k.isLocation);
  };
  const srcLoc = checkLoc(sourceKind);
  const tgtLoc = checkLoc(targetKind);
  if (srcLoc && tgtLoc) return 'location_containment';
  if (!srcLoc && tgtLoc) return 'location_presence';
  if (targetKind?.isGroup) return 'membership';
  if (targetKind?.isTimeline || sourceKind?.isTimeline) return 'participation';
  if (
    sourceKind &&
    targetKind &&
    sourceKind.id !== targetKind.id &&
    targetKind.nature === 'physical' &&
    !tgtLoc &&
    !targetKind.isGroup
  ) {
    return 'ownership';
  }
  if (sourceKind && targetKind && sourceKind.id === targetKind.id) {
    return 'social';
  }
  return 'general';
}

export function resolveOrganicRelation(params: {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  intent: OrganicIntent;
  sourceKindId?: string | null;
  targetKindId?: string | null;
  userRelationPresets?: RelationPreset[];
  chapter?: UnitNumber;
  pairCheck?: { sourceId: string; targetId: string };
}): OrganicRelationResolution {
  const {
    story,
    kinds,
    relationTypes,
    entries,
    index,
    intent,
    sourceKindId = null,
    targetKindId = null,
    userRelationPresets = [],
    chapter = story.viewChapter,
    pairCheck,
  } = params;

  const activeRels = relationTypes.filter((r) => !r.archived);
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const organicCfg = getEffectiveOrganicSettings(story);
  const atlasLocIds = new Set(story.atlasSettings?.locationRelationIds ?? []);

  // Build pair usage statistics per relationTypeId from compiled index (Layer 2)
  const pairUsageByRel = new Map<string, number>();
  const totalUsageByRel = new Map<string, number>();
  for (const iv of index.linkIntervals) {
    totalUsageByRel.set(iv.relationTypeId, (totalUsageByRel.get(iv.relationTypeId) ?? 0) + 1);
    if (sourceKindId && targetKindId) {
      const f = entriesById.get(iv.fromId);
      const t = entriesById.get(iv.toId);
      if (f?.kindId === sourceKindId && t?.kindId === targetKindId) {
        pairUsageByRel.set(iv.relationTypeId, (pairUsageByRel.get(iv.relationTypeId) ?? 0) + 1);
      }
    }
  }

  // Check if sourceId -> targetId is already actively linked by a matching/any relation at `chapter`
  let alreadyLinked = false;
  if (pairCheck) {
    const activeAtCh = getActiveLinks(index, chapter, { hideTheories: false });
    alreadyLinked = activeAtCh.some((l) => {
      const rel = activeRels.find((r) => r.id === l.relationTypeId);
      if (!rel) return false;
      const samePair =
        (l.fromId === pairCheck.sourceId && l.toId === pairCheck.targetId) ||
        (!rel.directed && l.fromId === pairCheck.targetId && l.toId === pairCheck.sourceId);
      if (!samePair) return false;
      // For containment/adjacency, if already linked with a matching intent relation (or location role/atlas rel), treat as linked
      if (intent === 'location_containment' || intent === 'location_presence') {
        return (
          rel.id === story.roleMap.location ||
          atlasLocIds.has(rel.id) ||
          rel.id === organicCfg.preferredRelationsByIntent[intent] ||
          rel.hierarchy ||
          scoreVocabulary(rel, intent).pts >= 28
        );
      }
      if (intent === 'adjacency') {
        return (
          rel.id === organicCfg.preferredRelationsByIntent.adjacency ||
          (!rel.directed && scoreVocabulary(rel, 'adjacency').pts >= 28)
        );
      }
      return true;
    });
  }

  const preferredRelId = organicCfg.preferredRelationsByIntent[intent] ?? null;

  const candidates: ScoredRelationCandidate[] = activeRels.map((rel) => {
    let score = 0;
    const reasons: string[] = [];

    const sourceAllowed = relationMatchesKind(rel.allowedSourceKindIds, sourceKindId);
    const targetAllowed = relationMatchesKind(rel.allowedTargetKindIds, targetKindId);
    const compatible = sourceAllowed && targetAllowed;

    // Layer 1: Explicit user preference / roleMap / Atlas binding
    if (preferredRelId && rel.id === preferredRelId) {
      score += 120;
      reasons.push('Remembered preference');
    }

    if (
      intent === 'location_presence' &&
      (story.roleMap.location === rel.id || atlasLocIds.has(rel.id))
    ) {
      score += story.roleMap.location === rel.id ? 75 : 58;
      reasons.push('Bound to Location / Atlas');
    } else if (
      intent === 'location_containment' &&
      (story.roleMap.location === rel.id || atlasLocIds.has(rel.id))
    ) {
      // Give a lighter boost for containment so dedicated hierarchical Place->Place relations
      // (e.g. "located in", "situated in") beat general character-at-place relations ("located at").
      score += rel.hierarchy ? 40 : 18;
      reasons.push('Bound to Location / Atlas');
    }
    if (intent === 'membership' && story.roleMap.membership === rel.id) {
      score += 85;
      reasons.push('Bound to Membership role');
    }
    if (intent === 'ownership' && story.roleMap.ownership === rel.id) {
      score += 85;
      reasons.push('Bound to Ownership role');
    }
    if (intent === 'participation' && story.roleMap.participation === rel.id) {
      score += 85;
      reasons.push('Bound to Participation role');
    }

    // Layer 2: Real story usage & structural shape
    const exactPairUses = pairUsageByRel.get(rel.id) ?? 0;
    if (exactPairUses > 0) {
      score += Math.min(55, 28 + exactPairUses * 5);
      reasons.push(`Used ${exactPairUses}× for these kinds`);
    }

    if (intent === 'location_containment') {
      if (rel.directed) score += 10;
      if (rel.hierarchy) {
        score += 24;
        reasons.push('Hierarchy relation');
      }
      if (rel.cardinality === 'one_per_source') score += 10;
      if (
        sourceKindId &&
        targetKindId &&
        rel.allowedSourceKindIds.includes(sourceKindId) &&
        rel.allowedTargetKindIds.includes(targetKindId)
      ) {
        score += 28;
        reasons.push('Scoped to these location kinds');
      }
    } else if (intent === 'location_presence') {
      if (rel.directed) score += 8;
      if (rel.cardinality === 'one_per_source') score += 14;
      if (targetKindId && rel.allowedTargetKindIds.includes(targetKindId)) score += 16;
    } else if (intent === 'membership') {
      if (rel.hierarchy) {
        score += 24;
        reasons.push('Hierarchy relation');
      }
      if (rel.groupInLibrary) score += 12;
      if (targetKindId && rel.allowedTargetKindIds.includes(targetKindId)) score += 14;
    } else if (intent === 'adjacency') {
      if (!rel.directed) {
        score += 18;
        reasons.push('Symmetric relation');
      } else {
        score -= 10;
      }
    } else if (intent === 'ownership') {
      if (rel.directed) score += 8;
      if (rel.cardinality === 'one_per_target') score += 12;
    } else if (intent === 'participation') {
      if (rel.directed) score += 8;
    }

    // Layer 3: Vocabulary / synonym intent match (catches "situated in", "lies within", etc.)
    const vocabHit = scoreVocabulary(rel, intent);
    if (vocabHit.pts > 0) {
      score += vocabHit.pts;
      reasons.push(`Matches "${vocabHit.matched}"`);
    }

    // Penalize unrelated identity relations unless intent is general
    if (rel.identity && intent !== 'general') {
      score -= 60;
    }

    // Slight boost for compatibility vs incompatibility
    if (compatible) {
      score += 8;
    }

    // Tie-breaker for active usage
    const totalUses = totalUsageByRel.get(rel.id) ?? 0;
    if (totalUses > 0 && score > 0) {
      score += Math.min(6, totalUses);
    }

    return {
      rel,
      score,
      compatible,
      sourceAllowed,
      targetAllowed,
      reason: reasons[0] ?? (compatible ? 'Compatible relation' : 'Needs kind expansion'),
    };
  });

  candidates.sort((a, b) => b.score - a.score);

  const allPresets = [...userRelationPresets, ...RELATION_PRESETS];
  const recommendedPreset =
    allPresets.find((p) => p.intent === intent) ??
    allPresets.find((p) => p.intent === 'general') ??
    RELATION_PRESETS[0];

  // Threshold needed to consider an existing relation a genuine match for the intent
  const matchThreshold = intent === 'general' || intent === 'social' ? 18 : 34;

  const bestCompatible = candidates.find((c) => c.compatible && c.score >= matchThreshold) ?? null;
  const bestExpandable = candidates.find((c) => !c.compatible && c.score >= matchThreshold) ?? null;

  // Decide mode (Layer 4)
  if (bestCompatible) {
    // If an incompatible relation scored dramatically higher (e.g. explicitly remembered or bound), still prefer compatible unless score gap is huge
    if (bestExpandable && bestExpandable.score > bestCompatible.score + 35) {
      const srcName = sourceKindId ? kindsById.get(sourceKindId)?.name ?? 'Source' : 'Source';
      const tgtName = targetKindId ? kindsById.get(targetKindId)?.name ?? 'Target' : 'Target';
      return {
        intent,
        mode: 'expand_existing',
        recommendedRelation: bestExpandable.rel,
        recommendedReason: bestExpandable.reason,
        expandDescription: `Allow ${srcName} → ${tgtName} on "${bestExpandable.rel.name}"`,
        candidates,
        recommendedPreset,
        allPresets,
        alreadyLinked,
      };
    }
    return {
      intent,
      mode: 'use_existing',
      recommendedRelation: bestCompatible.rel,
      recommendedReason: bestCompatible.reason,
      candidates,
      recommendedPreset,
      allPresets,
      alreadyLinked,
    };
  }

  if (bestExpandable) {
    const srcName = sourceKindId ? kindsById.get(sourceKindId)?.name ?? 'Source' : 'Source';
    const tgtName = targetKindId ? kindsById.get(targetKindId)?.name ?? 'Target' : 'Target';
    return {
      intent,
      mode: 'expand_existing',
      recommendedRelation: bestExpandable.rel,
      recommendedReason: bestExpandable.reason,
      expandDescription: `Allow ${srcName} → ${tgtName} on "${bestExpandable.rel.name}"`,
      candidates,
      recommendedPreset,
      allPresets,
      alreadyLinked,
    };
  }

  // Fallback for general/social intents when user has compatible relations even without exact keyword hit
  if ((intent === 'general' || intent === 'social') && candidates.some((c) => c.compatible)) {
    const fallback = candidates.find((c) => c.compatible && !c.rel.identity) ?? candidates.find((c) => c.compatible)!;
    return {
      intent,
      mode: 'use_existing',
      recommendedRelation: fallback.rel,
      recommendedReason: fallback.reason,
      candidates,
      recommendedPreset,
      allPresets,
      alreadyLinked,
    };
  }

  return {
    intent,
    mode: 'create_preset',
    recommendedRelation: null,
    recommendedReason: `No matching relation yet — suggested preset "${recommendedPreset.relation.name}"`,
    candidates,
    recommendedPreset,
    allPresets,
    alreadyLinked,
  };
}

/**
 * Builds a brand-new RelationType from a RelationPreset, organically scoped to the two Kinds being linked.
 */
export function buildRelationFromPreset(
  preset: RelationPreset,
  storyId: string,
  existingRelations: RelationType[],
  opts?: { sourceKindId?: string | null; targetKindId?: string | null; scopeToKinds?: boolean },
): RelationType {
  const existingCodes = new Set(existingRelations.map((r) => r.code));
  let code = preset.relation.code || 'custom_rel';
  let suffix = 2;
  while (existingCodes.has(code)) {
    code = `${preset.relation.code}_${suffix++}`;
  }
  const scope = opts?.scopeToKinds ?? true;
  const allowedSourceKindIds = scope && opts?.sourceKindId ? [opts.sourceKindId] : [];
  const allowedTargetKindIds = scope && opts?.targetKindId ? [opts.targetKindId] : [];

  return {
    ...preset.relation,
    id: createId('rel'),
    storyId,
    code,
    phrases: [...preset.relation.phrases],
    rolePresets: preset.relation.rolePresets ? [...preset.relation.rolePresets] : [],
    allowedSourceKindIds,
    allowedTargetKindIds,
    archived: false,
  };
}

/**
 * Expands an existing RelationType's allowedSourceKindIds / allowedTargetKindIds so it accepts
 * `sourceKindId -> targetKindId` without removing any existing allowed kinds.
 */
export function expandRelationAllowedKinds(
  rel: RelationType,
  sourceKindId?: string | null,
  targetKindId?: string | null,
): RelationType {
  const nextSources =
    rel.allowedSourceKindIds.length > 0 && sourceKindId && !rel.allowedSourceKindIds.includes(sourceKindId)
      ? [...rel.allowedSourceKindIds, sourceKindId]
      : [...rel.allowedSourceKindIds];
  const nextTargets =
    rel.allowedTargetKindIds.length > 0 && targetKindId && !rel.allowedTargetKindIds.includes(targetKindId)
      ? [...rel.allowedTargetKindIds, targetKindId]
      : [...rel.allowedTargetKindIds];
  return {
    ...rel,
    allowedSourceKindIds: nextSources,
    allowedTargetKindIds: nextTargets,
  };
}

/**
 * Extracts a reusable RelationPreset from any existing RelationType.
 */
export function extractRelationPreset(
  rel: RelationType,
  opts?: { label?: string; description?: string; intent?: OrganicIntent },
): RelationPreset {
  const intent: OrganicIntent =
    opts?.intent ??
    (rel.hierarchy
      ? 'membership'
      : !rel.directed
        ? 'social'
        : 'general');
  const {
    id: _id,
    storyId: _sid,
    allowedSourceKindIds: _src,
    allowedTargetKindIds: _tgt,
    archived: _arch,
    ...rest
  } = rel;
  return {
    id: createId('urpreset'),
    label: opts?.label?.trim() || rel.name,
    description: opts?.description?.trim() || `Custom relation preset "${rel.name}"`,
    intent,
    builtIn: false,
    roleHint: null,
    atlasLocationHint: false,
    relation: {
      ...rest,
      phrases: [...rest.phrases],
      rolePresets: rest.rolePresets ? [...rest.rolePresets] : [],
    },
  };
}
