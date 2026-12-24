import type {
  Kind,
  KindPreset,
  RelationType,
  Story,
  StoryFeatures,
  StoryTemplate,
  StoryVocabulary,
} from '../types/chronicle';
import { createId } from '../engine/normalize';
import { DEFAULT_FEATURES, DEFAULT_VOCABULARY } from '../templates/builtinTemplates';

export interface OrderedStoryTemplates {
  blankTemplate: StoryTemplate | null;
  userTemplates: StoryTemplate[];
  builtinStarterTemplates: StoryTemplate[];
  allOrdered: StoryTemplate[];
}

/**
 * Guarantees Blank Story comes FIRST, followed by user-created Story Presets,
 * with built-in starter templates strictly last (collapsed by default in UI).
 */
export function orderTemplatesBlankFirst(
  builtinTemplates: StoryTemplate[],
  userTemplates: StoryTemplate[],
): OrderedStoryTemplates {
  const blankTemplate =
    builtinTemplates.find((t) => t.id === 'tpl_blank' || t.kinds.length === 0) ?? null;
  const builtinStarterTemplates = builtinTemplates.filter((t) => t.id !== blankTemplate?.id);
  const liveUser = userTemplates.filter((t) => t.deletedAt === null);

  const allOrdered = [
    ...(blankTemplate ? [blankTemplate] : []),
    ...liveUser,
    ...builtinStarterTemplates,
  ];

  return {
    blankTemplate,
    userTemplates: liveUser,
    builtinStarterTemplates,
    allOrdered,
  };
}

/**
 * Snapshots a story's complete reusable structure (Kinds, Relations, Vocabulary,
 * Features, RoleMap, Recap config) into a user-owned Story Preset.
 */
export function createStoryPresetFromStory(params: {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  name: string;
  description: string;
}): StoryTemplate {
  return {
    id: createId('utpl'),
    name: params.name.trim() || `${params.story.name} Preset`,
    description:
      params.description.trim() ||
      `Custom preset saved from "${params.story.name}" (${params.kinds.length} kinds, ${params.relationTypes.filter((r) => !r.archived).length} relations).`,
    builtIn: false,
    vocabulary: { ...params.story.vocabulary },
    features: { ...params.story.features },
    kinds: params.kinds.map(({ storyId: _sid, ...k }) => ({
      ...k,
      fields: k.fields.map((f) => ({
        ...f,
        choices: f.choices.map((c) => ({ ...c })),
      })),
      inactiveValues: [...k.inactiveValues],
      roleOptions: [...k.roleOptions],
      captureLayout: [...k.captureLayout],
      sheetLayout: k.sheetLayout.map((s) => ({ ...s })),
      peekLayout: k.peekLayout.map((p) => ({ ...p })),
    })),
    relationTypes: params.relationTypes
      .filter((r) => !r.archived)
      .map(({ storyId: _sid, ...r }) => ({
        ...r,
        phrases: [...r.phrases],
        allowedSourceKindIds: [...r.allowedSourceKindIds],
        allowedTargetKindIds: [...r.allowedTargetKindIds],
        ...(r.rolePresets ? { rolePresets: [...r.rolePresets] } : {}),
      })),
    roleMap: { ...params.story.roleMap },
    recapConfig: {
      ...params.story.recapConfig,
      counters: params.story.recapConfig.counters.map((c) => ({ ...c })),
    },
    aiNotes: params.story.aiNotes ?? '',
    deletedAt: null,
  };
}

/**
 * Creates a brand-new blank custom Story Preset with user-chosen vocabulary & features.
 */
export function createCustomBlankStoryPreset(params: {
  name: string;
  description?: string;
  vocabulary?: Partial<StoryVocabulary>;
  features?: Partial<StoryFeatures>;
}): StoryTemplate {
  return {
    id: createId('utpl'),
    name: params.name.trim() || 'Custom Preset',
    description: params.description?.trim() || 'Custom blank story preset.',
    builtIn: false,
    vocabulary: {
      ...DEFAULT_VOCABULARY,
      ...(params.vocabulary ?? {}),
    },
    features: {
      ...DEFAULT_FEATURES,
      ...(params.features ?? {}),
    },
    kinds: [],
    relationTypes: [],
    roleMap: {
      membership: null,
      ownership: null,
      location: null,
      participation: null,
    },
    recapConfig: {
      continueReading: true,
      recentChapters: true,
      recentChanges: true,
      inboxCount: true,
      counters: [],
    },
    aiNotes: '',
    deletedAt: null,
  };
}

/**
 * Snapshots any existing Kind into a reusable user-owned Kind Preset.
 */
export function createUserKindPresetFromKind(kind: Kind, label?: string): KindPreset {
  const { id: _id, storyId: _sid, ...rest } = kind;
  return {
    id: createId('ukp'),
    label: (label?.trim() || kind.name || 'Custom Kind').trim(),
    description: kind.plural
      ? `Custom kind preset for ${kind.name} (${kind.plural}).`
      : `Custom kind preset for ${kind.name}.`,
    kind: {
      ...rest,
      fields: (kind.fields ?? []).map((f) => ({
        ...f,
        choices: Array.isArray(f.choices) ? f.choices.map((c) => ({ ...c })) : [],
      })),
      inactiveValues: Array.isArray(kind.inactiveValues) ? [...kind.inactiveValues] : [],
      roleOptions: Array.isArray(kind.roleOptions) ? [...kind.roleOptions] : [],
      sheetLayout: Array.isArray(kind.sheetLayout) ? kind.sheetLayout.map((s) => ({ ...s })) : [],
      peekLayout: Array.isArray(kind.peekLayout) ? kind.peekLayout.map((p) => ({ ...p })) : [],
      captureLayout: Array.isArray(kind.captureLayout) ? [...kind.captureLayout] : [],
    },
  };
}
