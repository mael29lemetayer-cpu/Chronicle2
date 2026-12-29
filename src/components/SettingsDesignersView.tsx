import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  GitBranch,
  GitMerge,
  Layers,
  Link2,
  Loader2,
  Moon,
  Palette,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Shuffle,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { SafetySnapshotMeta } from '../data/storage';
import { SafetySnapshotsPanel } from './SafetySnapshotsPanel';
import { DatabaseHealthAndBackupPanel } from './DatabaseHealthAndBackupPanel';
import { PWAInstallButton } from './PWAControls';
import type {
  ChronicleDatabase,
  CompiledStoryIndex,
  EntryDetailLevel,
  EntryOpenMode,
  FieldType,
  FogOfWarMode,
  Kind,
  KindField,
  KindPreset,
  LibraryViewMode,
  LineStyle,
  MapNodeShape,
  PeekItemConfig,
  RelationCardinality,
  RelationType,
  RoleName,
  Story,
  StoryMap,
  StoryTemplate,
  StoryWorkspaceSettings,
  ThemeMode,
} from '../types/chronicle';
import {
  KIND_PRESETS,
  SUGGESTED_SIGILS,
  defaultSheetLayout,
  validateSigil,
} from '../templates/builtinTemplates';
import {
  canPopCustomizeUndo,
  clearCustomizeUndo,
  createCustomizeUndo,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizeKindAppearance,
  randomizeRelationAppearance,
} from '../utils/customizeHelpers';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import {
  convertKindFieldType,
  createKindFieldFromQuickInput,
  deleteFieldFromKind,
  duplicateKindField,
  getFieldQuickKind,
  moveActiveFieldOrder,
  partitionKindFields,
  partitionRelations,
  type QuickFieldKind,
} from '../utils/schemaFieldHelpers';
import { createId, formatUnitLabel, normalizePhrase } from '../engine/normalize';
import {
  ANDROID_OVERLAY_STATE_EVENT,
  getAndroidBridge,
  getAndroidOverlayStatus,
} from '../engine/androidBridge';
import {
  FLOATING_ARROW_COLOR_SWATCHES,
  FLOATING_ARROW_SHAPES,
  FLOATING_ARROW_SIZES,
  getFloatingArrowHandleStyle,
} from './FloatingArrowOverlay';
import {
  AVAILABLE_KIND_ICONS,
  AVAILABLE_NODE_SHAPES,
  KindIcon,
  ShapePreview,
} from './KindIcon';
import { isLocationKind } from '../utils/kindCapabilities';
import { getVisibleEntrySnapshots } from '../engine/storyIndex';
import { SearchableOptionSelect } from './SearchablePickers';
import { KindCaptureLayoutEditor } from './KindCaptureLayoutEditor';
import { ShortcutRolesEditor } from './ShortcutRolesEditor';
import { StudioPresetsTab } from './StudioPresetsTab';
import { StudioAccordionSection } from './StudioAccordionSection';
import {
  StudioAtlasSettingsSection,
  StudioMediaStorageSection,
  StudioOrganicSettingsSection,
} from './StudioMediaAndAtlasSections';
import { extractRelationPreset, type OrganicActions } from '../utils/organicResolver';
import { getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { getRemainingBinDays } from '../utils/storySyncEngine';
import { SearchInput } from './UiPrimitives';
import type { CapturePreset } from '../types/chronicle';
import {
  resolveStudioRoute,
  searchStudioSettings,
  STUDIO_HUB_META,
  type SchemaSubTab,
  type SettingsTab,
  type StudioHub,
} from '../utils/studioSearch';
import { RoleLadderEditor } from './RoleHierarchyComponents';

export type { SettingsTab, StudioHub, SchemaSubTab };

import { SmartColorPicker } from './SmartColorPicker';
import { StoryAppearancePanel } from './AppearanceDrawer';
import { MotionSettingsPanel } from './MotionSettingsPanel';
import type { ApplyPaletteOptions } from '../utils/appearancePalettes';
import { MOTION_PRESETS, normalizeMotionSettings } from '../utils/motionEngine';

interface SettingsDesignersViewProps {
  db: ChronicleDatabase;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  index: CompiledStoryIndex;
  maps?: StoryMap[];
  storyColors?: string[];
  initialTab?: SettingsTab;
  onUpdateStory: (patch: Partial<Story>) => void;
  onApplyStoryPalette?: (
    paletteId: string,
    options: ApplyPaletteOptions & { alsoApplyAccent?: boolean },
  ) => void;
  onAutoStyleRelationsSemantic?: () => void;
  onAddArc: (name: string, from: number, to: number) => void;
  onDeleteArcStatement: (statementId: string) => void;
  onSaveKind: (kind: Kind, isNew: boolean) => void;
  onDeleteKind: (kindId: string, reassignToKindId: string | null) => void;
  onReorderKinds?: (orderedKindIds: string[]) => void;
  onSaveUserKindPreset?: (kind: Kind, label?: string) => void;
  onDeleteUserKindPreset?: (presetId: string) => void;
  onSaveRelation: (rel: RelationType, isNew: boolean) => void;
  onDeleteRelation: (relId: string, reassignToRelId: string | null) => void;
  onPermanentDeleteRelation?: (relId: string, reassignToRelId: string | null) => void;
  onRestoreRelation?: (relId: string) => void;
  onSaveAsTemplate: (name: string, description: string) => void;
  onImportTemplate?: (template: StoryTemplate) => void;
  onUpdateTemplate?: (templateId: string, patch: { name: string; description: string }) => void;
  onDeleteTemplate: (templateId: string) => void;
  onExportFullJson: () => void;
  onExportFullZip?: () => void;
  onExportSingleStoryZip?: () => void;
  onExportSingleStoryJson?: () => void;
  onImportFullJson: (jsonText: string) => void;
  onImportBackupFile?: (file: File) => void;
  onExportObsidianMarkdown: () => void;
  onExportObsidianVaultZip?: () => void;
  onRepairDatabase?: () => void;
  onLoadScaleFixture: () => void;
  onRestoreStatement: (statementId: string) => void;
  onRestoreEntry: (entryId: string) => void;
  onRestoreNote: (noteId: string) => void;
  onPurgeBin: () => void;
  onRestoreStory?: (storyId: string) => void;
  onPurgeStory?: (storyId: string) => void;
  onPurgeAllDeletedStories?: () => void;
  onUpdateSettings: (patch: Partial<ChronicleDatabase['settings']>) => void;
  onSaveCapturePresets?: (presets: CapturePreset[]) => void;
  onOpenCaptureCreateKind?: (kindId: string) => void;
  onOpenCaptureWithRelation?: (relId: string) => void;
  onRunPresetInCapture?: (presetId: string) => void;
  organicActions?: OrganicActions;
  onOpenCloudSync?: () => void;
  cloudUserEmail?: string | null;
  cloudSyncStatusLabel?: string;
  safetySnapshots?: SafetySnapshotMeta[];
  onCreateSafetySnapshot?: () => Promise<void>;
  onRestoreSafetySnapshot?: (snapshotId: string) => Promise<void>;
  onDeleteSafetySnapshot?: (snapshotId: string) => Promise<void>;
}

const COLORS = [
  '#3730A3',
  '#4F46E5',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#059669',
  '#16A34A',
  '#65A30D',
  '#CA8A04',
  '#D97706',
  '#EA580C',
  '#C2410C',
  '#DC2626',
  '#E11D48',
  '#DB2777',
  '#9333EA',
  '#7C3AED',
  '#64748B',
];

const ACCENT_PRESETS = [
  { label: 'Indigo', value: '#3730A3' },
  { label: 'Cobalt', value: '#2563EB' },
  { label: 'Teal', value: '#0D9488' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#D97706' },
  { label: 'Terracotta', value: '#C2410C' },
  { label: 'Crimson', value: '#BE123C' },
  { label: 'Violet', value: '#7C3AED' },
];

function parseChoicesInput(text: string): Array<{ value: string; label?: string }> {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item) => {
      const colonIdx = item.indexOf(':');
      if (colonIdx > 0 && colonIdx < item.length - 1) {
        return {
          value: item.slice(0, colonIdx).trim(),
          label: item.slice(colonIdx + 1).trim(),
        };
      }
      return { value: item };
    });
}

function formatChoicesInput(choices: Array<{ value: string; label?: string }>): string {
  return choices.map((c) => (c.label && c.label !== c.value ? `${c.value}:${c.label}` : c.value)).join(', ');
}

export function SettingsDesignersView({
  db,
  story,
  kinds,
  relationTypes,
  index,
  maps = [],
  storyColors = [],
  initialTab = 'story',
  onUpdateStory,
  onApplyStoryPalette,
  onAutoStyleRelationsSemantic,
  onAddArc,
  onDeleteArcStatement,
  onSaveKind,
  onDeleteKind,
  onReorderKinds,
  onSaveUserKindPreset,
  onDeleteUserKindPreset,
  onSaveRelation,
  onDeleteRelation,
  onPermanentDeleteRelation,
  onRestoreRelation,
  onSaveAsTemplate,
  onImportTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onExportFullJson,
  onExportFullZip,
  onExportSingleStoryZip,
  onExportSingleStoryJson,
  onImportFullJson,
  onImportBackupFile,
  onExportObsidianMarkdown,
  onExportObsidianVaultZip,
  onRepairDatabase,
  onLoadScaleFixture,
  onRestoreStatement,
  onRestoreEntry,
  onRestoreNote,
  onPurgeBin,
  onRestoreStory,
  onPurgeStory,
  onPurgeAllDeletedStories,
  onUpdateSettings,
  onSaveCapturePresets,
  onOpenCaptureCreateKind,
  onOpenCaptureWithRelation,
  onRunPresetInCapture,
  organicActions,
  onOpenCloudSync,
  cloudUserEmail,
  cloudSyncStatusLabel,
  safetySnapshots = [],
  onCreateSafetySnapshot,
  onRestoreSafetySnapshot,
  onDeleteSafetySnapshot,
}: SettingsDesignersViewProps) {
  const initialResolved = resolveStudioRoute(initialTab);
  const [hub, setHub] = useState<StudioHub>(() => {
    if (initialTab !== 'story') return initialResolved.hub;
    const saved = loadStoryPageMemory(story.id).settingsTab as SettingsTab | undefined;
    return saved ? resolveStudioRoute(saved).hub : initialResolved.hub;
  });
  const [schemaSub, setSchemaSub] = useState<SchemaSubTab>(
    () => initialResolved.schemaSub ?? 'kinds',
  );
  const [studioSearch, setStudioSearch] = useState('');
  const prevInitialTabRef = useRef<SettingsTab>(initialTab);
  const [kindsSearchQuery, setKindsSearchQuery] = useState('');
  const [relationsSearchQuery, setRelationsSearchQuery] = useState('');
  const [binSearchQuery, setBinSearchQuery] = useState('');
  const [countersSearchQuery, setCountersSearchQuery] = useState('');
  const [arcsSearchQuery, setArcsSearchQuery] = useState('');
  const [kindFieldsSearchQuery, setKindFieldsSearchQuery] = useState('');
  const [savedTemplatesSearchQuery, setSavedTemplatesSearchQuery] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    'story:vocab': true,
    'story-workspace-reading': true,
    'capture:presets': true,
    'app:theme': true,
    'app:motion': false,
    'tpl:templates': true,
    ...(initialResolved.sectionKey ? { [initialResolved.sectionKey]: true } : {}),
  });
  const isSectionOpen = (key: string) => Boolean(openSections[key]);
  const toggleSection = (key: string, next?: boolean) =>
    setOpenSections((prev) => ({ ...prev, [key]: next ?? !prev[key] }));
  const setGroupOpen = (keys: string[], open: boolean) =>
    setOpenSections((prev) => {
      const next = { ...prev };
      for (const k of keys) next[k] = open;
      return next;
    });
  const setTab = (nextTab: SettingsTab) => {
    const resolved = resolveStudioRoute(nextTab);
    setHub(resolved.hub);
    if (resolved.schemaSub) setSchemaSub(resolved.schemaSub);
    if (resolved.sectionKey) {
      setOpenSections((prev) => ({ ...prev, [resolved.sectionKey!]: true }));
    }
  };
  useEffect(() => {
    if (prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      setTab(initialTab);
    }
  }, [initialTab]);
  useEffect(() => {
    saveStoryPageMemoryPatch(story.id, { settingsTab: hub });
  }, [story.id, hub]);

  // --- Story Tab State ---
  const [arcName, setArcName] = useState('');
  const [arcFrom, setArcFrom] = useState('1');
  const [arcTo, setArcTo] = useState('50');
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState<string | null>(null);
  // Recap custom counter builder
  const [counterLabel, setCounterLabel] = useState('');
  const [counterKindId, setCounterKindId] = useState<string>(kinds[0]?.id ?? '');
  const [counterFieldId, setCounterFieldId] = useState<string>('');
  const [counterFieldValue, setCounterFieldValue] = useState<string>('');

  // --- Kinds Tab State ---
  const [editingKindId, setEditingKindId] = useState<string | null>(kinds[0]?.id ?? null);
  const [showKindPicker, setShowKindPicker] = useState(false);
  const [kindPickerSearch, setKindPickerSearch] = useState('');
  const [showBuiltinKindPresets, setShowBuiltinKindPresets] = useState(false);
  const [kindPresetSavedLabel, setKindPresetSavedLabel] = useState<string | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingTemplateName, setEditingTemplateName] = useState('');
  const [editingTemplateDesc, setEditingTemplateDesc] = useState('');
  const [kindDraft, setKindDraft] = useState<Kind | null>(null);
  const [kindUndoStack, setKindUndoStack] = useState(() => createCustomizeUndo<Kind>(30));
  const kindEditorRef = useRef<HTMLDivElement | null>(null);
  const [iconSearch, setIconSearch] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [isNewKind, setIsNewKind] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldQuickKind, setNewFieldQuickKind] = useState<QuickFieldKind>('text');
  const [newFieldChoices, setNewFieldChoices] = useState('');
  const [newFieldDirection, setNewFieldDirection] = useState<'lowest_first' | 'highest_first'>('lowest_first');
  const [newFieldEntryKindId, setNewFieldEntryKindId] = useState<string>('');
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editingFieldChoicesText, setEditingFieldChoicesText] = useState('');
  const [confirmDeleteFieldId, setConfirmDeleteFieldId] = useState<string | null>(null);
  const [showArchivedFields, setShowArchivedFields] = useState(false);
  const [deleteKindTarget, setDeleteKindTarget] = useState<Kind | null>(null);
  const [reassignKindId, setReassignKindId] = useState<string>('');
  // Peek item builder
  const [newPeekType, setNewPeekType] = useState<PeekItemConfig['type']>('field');
  const [newPeekFieldId, setNewPeekFieldId] = useState<string>('');
  const [newPeekRelId, setNewPeekRelId] = useState<string>('');
  const [newPeekDir, setNewPeekDir] = useState<'out' | 'in' | 'both'>('out');

  // --- Relations Tab State ---
  const [editingRelId, setEditingRelId] = useState<string | null>(relationTypes[0]?.id ?? null);
  const [relDraft, setRelDraft] = useState<RelationType | null>(null);
  const [relUndoStack, setRelUndoStack] = useState(() => createCustomizeUndo<RelationType>(30));
  const [isNewRel, setIsNewRel] = useState(false);
  const [relPhrasesText, setRelPhrasesText] = useState('');
  const [relRolePresetsText, setRelRolePresetsText] = useState('');
  const [showAdvancedRel, setShowAdvancedRel] = useState(false);
  const [showFieldLinks, setShowFieldLinks] = useState(false);
  const [relMobileFormOpen, setRelMobileFormOpen] = useState(false);
  const [relDerivedTouched, setRelDerivedTouched] = useState({
    phrases: false,
    captureLabel: false,
    sheetHeading: false,
    sheetReverseHeading: false,
  });
  const [deleteRelTarget, setDeleteRelTarget] = useState<RelationType | null>(null);
  const [reassignRelId, setReassignRelId] = useState<string>('');
  const [showArchivedRelations, setShowArchivedRelations] = useState(false);
  const [confirmPurgeRelId, setConfirmPurgeRelId] = useState<string | null>(null);
  const relFormRef = useRef<HTMLDivElement | null>(null);
  const relNameInputRef = useRef<HTMLInputElement | null>(null);

  // --- Templates Tab State ---
  const [tplName, setTplName] = useState(`${story.name} Template`);
  const [tplDesc, setTplDesc] = useState('Custom story structure with kinds, fields, and relations.');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importTplInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImportedTpl, setPendingImportedTpl] = useState<StoryTemplate | null>(null);
  const [importTplError, setImportTplError] = useState<string | null>(null);

  const { activeRelations, archivedRelations } = useMemo(
    () => partitionRelations(relationTypes),
    [relationTypes],
  );

  // Sync kind draft when switching selection
  useEffect(() => {
    if (isNewKind) return;
    const found = kinds.find((k) => k.id === editingKindId) ?? kinds[0] ?? null;
    if (found) {
      setKindDraft(structuredClone(found));
      setEditingKindId(found.id);
      setEditingFieldId(null);
    } else {
      setKindDraft(null);
    }
  }, [editingKindId, kinds, isNewKind]);

  // Sync relation draft when switching selection
  useEffect(() => {
    if (isNewRel) return;
    const found =
      relationTypes.find((r) => r.id === editingRelId && !r.archived) ??
      relationTypes.find((r) => !r.archived) ??
      null;
    if (found) {
      setRelDraft(structuredClone(found));
      setRelPhrasesText(found.phrases.join(', '));
      setRelRolePresetsText((found.rolePresets ?? []).join(', '));
      setEditingRelId(found.id);
      setDeleteRelTarget(null);
      const capName = found.name ? found.name.charAt(0).toUpperCase() + found.name.slice(1) : '';
      const revSource = found.directed ? found.reverseName : found.name;
      const capRev = revSource ? revSource.charAt(0).toUpperCase() + revSource.slice(1) : '';
      setRelDerivedTouched({
        phrases: found.phrases.join(', ') !== found.name,
        captureLabel: Boolean(found.captureLabel && found.captureLabel !== `${capName}...`),
        sheetHeading: Boolean(found.sheetHeading && found.sheetHeading !== capName),
        sheetReverseHeading: Boolean(found.sheetReverseHeading && found.sheetReverseHeading !== capRev),
      });
    } else {
      setRelDraft(null);
    }
  }, [editingRelId, relationTypes, isNewRel]);

  // Other stories' kinds for "Fetch Kind from another story" (A2.4)
  const otherStoryKinds = useMemo(() => {
    const storyMap = new Map(db.stories.map((s) => [s.id, s]));
    return db.kinds
      .filter((k) => k.storyId !== story.id)
      .map((k) => ({ kind: k, storyName: storyMap.get(k.storyId)?.name ?? 'Other Story' }));
  }, [db.kinds, db.stories, story.id]);

  // Recently Deleted items for current story
  const deletedEntries = useMemo(
    () => db.entries.filter((e) => e.storyId === story.id && e.deletedAt !== null),
    [db.entries, story.id],
  );
  const deletedStatements = useMemo(() => {
    const map = new Map<string, { statementId: string; chapter: number; formulaText: string; deletedAt: number }>();
    for (const op of db.logs) {
      if (op.storyId === story.id && op.deletedAt !== null && !map.has(op.statementId)) {
        map.set(op.statementId, {
          statementId: op.statementId,
          chapter: op.chapter,
          formulaText: op.formulaText,
          deletedAt: op.deletedAt,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.deletedAt - a.deletedAt);
  }, [db.logs, story.id]);
  const deletedNotes = useMemo(
    () => db.notes.filter((n) => n.storyId === story.id && n.deletedAt !== null),
    [db.notes, story.id],
  );
  const deletedStories = useMemo(
    () =>
      db.stories
        .filter((s) => s.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
    [db.stories],
  );
  const [confirmPurgeStoryId, setConfirmPurgeStoryId] = useState<string | null>(null);

  // Active link counts per relation type (for Reassign-or-Archive wizard & Matrix)
  const activeLinkCountsByRel = useMemo(() => {
    const counts = new Map<string, number>();
    for (const iv of index.linkIntervals) {
      if (iv.end === null) {
        counts.set(iv.relationTypeId, (counts.get(iv.relationTypeId) ?? 0) + 1);
      }
    }
    return counts;
  }, [index.linkIntervals]);

  // Phrase collision check for currently edited relation
  const relPhraseConflicts = useMemo(() => {
    if (!relDraft) return [];
    const candidatePhrases = relPhrasesText
      .split(',')
      .map((p) => normalizePhrase(p))
      .filter(Boolean);
    const conflicts: Array<{ phrase: string; otherRelName: string }> = [];
    for (const other of activeRelations) {
      if (other.id === relDraft.id) continue;
      const otherSet = new Set(other.phrases.map((p) => normalizePhrase(p)));
      for (const cp of candidatePhrases) {
        if (otherSet.has(cp)) {
          conflicts.push({ phrase: cp, otherRelName: other.name });
        }
      }
    }
    return conflicts;
  }, [relDraft, relPhrasesText, activeRelations]);

  const handleTestAi = async () => {
    setAiTesting(true);
    setAiTestMsg(null);
    try {
      const res = await fetch('/api/ai/test', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        setAiTestMsg(`Connected (${data.model})`);
        onUpdateSettings({ aiLastTestedAt: Date.now(), aiLastTestOk: true });
      } else {
        setAiTestMsg(data.error || 'AI service unavailable');
        onUpdateSettings({ aiLastTestedAt: Date.now(), aiLastTestOk: false });
      }
    } catch {
      setAiTestMsg('Could not reach server AI endpoint');
    } finally {
      setAiTesting(false);
    }
  };

  const pickNextUnusedSigil = (): string => {
    const used = new Set(kinds.map((k) => k.sigil));
    return SUGGESTED_SIGILS.find((s) => !used.has(s)) ?? '^';
  };

  const startNewKind = (preset?: KindPreset | Kind) => {
    const sigil =
      preset && 'sigil' in preset && !kinds.some((k) => k.sigil === preset.sigil)
        ? preset.sigil
        : preset && 'kind' in preset && !kinds.some((k) => k.sigil === preset.kind.sigil)
          ? preset.kind.sigil
          : pickNextUnusedSigil();

    if (preset && 'kind' in preset) {
      const base = structuredClone(preset.kind);
      setKindDraft({
        ...base,
        id: createId('kind'),
        storyId: story.id,
        sigil,
        sort: kinds.length,
      });
    } else if (preset && 'storyId' in preset) {
      const base = structuredClone(preset);
      setKindDraft({
        ...base,
        id: createId('kind'),
        storyId: story.id,
        sigil,
        sort: kinds.length,
      });
    } else {
      setKindDraft({
        id: createId('kind'),
        storyId: story.id,
        name: '',
        plural: '',
        icon: 'star',
        color: COLORS[kinds.length % COLORS.length],
        shape: 'circle',
        sigil,
        nature: 'physical',
        isGroup: false,
        linkable: true,
        isTimeline: false,
        isLocation: false,
        fields: [],
        statusFieldId: null,
        summaryFieldId: null,
        librarySubtitleFieldId: null,
        inactiveValues: [],
        roleOptions: [],
        captureLayout: [],
        sheetLayout: defaultSheetLayout(false, false),
        peekLayout: [{ type: 'summary' }, { type: 'last_seen' }],
        aiHint: '',
        sort: kinds.length,
      });
    }
    setIsNewKind(true);
    setKindUndoStack((prev) => clearCustomizeUndo(prev));
    setEditingFieldId(null);
    setShowKindPicker(false);
    setOpenSections((prev) => ({ ...prev, 'kind:basics': true }));
    window.requestAnimationFrame(() => {
      kindEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  useEffect(() => {
    setKindUndoStack((prev) => (prev.past.length > 0 ? clearCustomizeUndo(prev) : prev));
  }, [editingKindId, isNewKind]);

  useEffect(() => {
    setRelUndoStack((prev) => (prev.past.length > 0 ? clearCustomizeUndo(prev) : prev));
  }, [editingRelId, isNewRel]);

  const updateKindDraftWithUndo = (patch: Partial<Kind>) => {
    setKindDraft((prev) => {
      if (!prev) return prev;
      setKindUndoStack((stack) => pushCustomizeUndo(stack, prev));
      return { ...prev, ...patch };
    });
  };

  const handleRandomizeKindLook = () => {
    if (!kindDraft) return;
    const next = randomizeKindAppearance(
      { color: kindDraft.color, shape: kindDraft.shape, icon: kindDraft.icon },
      { includeIcon: false, storyColors },
    );
    updateKindDraftWithUndo({ color: next.color, shape: next.shape });
  };

  const handleReturnKindDraft = () => {
    const popped = popCustomizeUndo(kindUndoStack);
    if (!popped) return;
    setKindUndoStack(popped.stack);
    setKindDraft(popped.value);
  };

  const updateRelDraftWithUndo = (patch: Partial<RelationType>) => {
    setRelDraft((prev) => {
      if (!prev) return prev;
      setRelUndoStack((stack) => pushCustomizeUndo(stack, prev));
      return { ...prev, ...patch };
    });
  };

  const handleRandomizeRelLook = () => {
    if (!relDraft) return;
    const next = randomizeRelationAppearance(
      { color: relDraft.color, lineStyle: relDraft.lineStyle },
      storyColors,
    );
    updateRelDraftWithUndo({ color: next.color, lineStyle: next.lineStyle });
  };

  const handleReturnRelDraft = () => {
    const popped = popCustomizeUndo(relUndoStack);
    if (!popped) return;
    setRelUndoStack(popped.stack);
    setRelDraft(popped.value);
  };

  const focusRelationForm = () => {
    window.requestAnimationFrame(() => {
      relFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      relNameInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleSelectRelationToEdit = (relId: string) => {
    setIsNewRel(false);
    setEditingRelId(relId);
    setShowAdvancedRel(false);
    setDeleteRelTarget(null);
    setRelMobileFormOpen(true);
    focusRelationForm();
  };

  const startNewRelation = () => {
    const fresh: RelationType = {
      id: createId('rel'),
      storyId: story.id,
      code: '',
      name: '',
      reverseName: '',
      directed: true,
      color: COLORS[relationTypes.length % COLORS.length],
      lineStyle: 'solid',
      allowedSourceKindIds: [],
      allowedTargetKindIds: [],
      phrases: [],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: '',
      sheetReverseHeading: '',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: '',
      aiHint: '',
      archived: false,
    };
    setRelDraft(fresh);
    setRelPhrasesText('');
    setRelRolePresetsText('');
    setRelDerivedTouched({
      phrases: false,
      captureLabel: false,
      sheetHeading: false,
      sheetReverseHeading: false,
    });
    setIsNewRel(true);
    setShowAdvancedRel(false);
    setDeleteRelTarget(null);
    setRelMobileFormOpen(true);
    focusRelationForm();
  };

  const handleCancelRelationEdit = () => {
    setDeleteRelTarget(null);
    setShowAdvancedRel(false);
    setRelMobileFormOpen(false);
    if (isNewRel) {
      setIsNewRel(false);
      const fallback =
        relationTypes.find((r) => r.id === editingRelId && !r.archived) ??
        relationTypes.find((r) => !r.archived) ??
        null;
      if (fallback) {
        setRelDraft(structuredClone(fallback));
        setRelPhrasesText(fallback.phrases.join(', '));
        setRelRolePresetsText((fallback.rolePresets ?? []).join(', '));
        setEditingRelId(fallback.id);
      } else {
        setRelDraft(null);
      }
    } else if (editingRelId) {
      const existing = relationTypes.find((r) => r.id === editingRelId && !r.archived);
      if (existing) {
        setRelDraft(structuredClone(existing));
        setRelPhrasesText(existing.phrases.join(', '));
        setRelRolePresetsText((existing.rolePresets ?? []).join(', '));
      }
    }
  };

  const updateRelNameDerived = (nextName: string) => {
    if (!relDraft) return;
    const trimmed = nextName.trim();
    const cap = trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : '';
    const nextDraft: RelationType = { ...relDraft, name: nextName };
    if (!relDerivedTouched.captureLabel) {
      nextDraft.captureLabel = cap ? `${cap}...` : '';
    }
    if (!relDerivedTouched.sheetHeading) {
      nextDraft.sheetHeading = cap;
    }
    if (!relDraft.directed) {
      nextDraft.reverseName = nextName;
      if (!relDerivedTouched.sheetReverseHeading) {
        nextDraft.sheetReverseHeading = cap;
      }
    }
    setRelDraft(nextDraft);
    if (!relDerivedTouched.phrases) {
      setRelPhrasesText(nextName);
    }
  };

  const updateRelReverseDerived = (nextReverse: string) => {
    if (!relDraft) return;
    const trimmed = nextReverse.trim();
    const cap = trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : '';
    const nextDraft: RelationType = { ...relDraft, reverseName: nextReverse };
    if (!relDerivedTouched.sheetReverseHeading) {
      nextDraft.sheetReverseHeading = cap;
    }
    setRelDraft(nextDraft);
  };

  const sigilError = useMemo(() => {
    if (!kindDraft) return null;
    const others = kinds.filter((k) => k.id !== kindDraft.id).map((k) => k.sigil);
    return validateSigil(kindDraft.sigil, others);
  }, [kindDraft, kinds]);

  // Live formula example preview for Kind Designer (A3)
  const liveFormulaExample = useMemo(() => {
    if (!kindDraft) return '';
    const sig = kindDraft.sigil || '@';
    const sampleName = kindDraft.name.trim()
      ? kindDraft.isLocation
        ? 'Harbor'
        : 'Vaelen'
      : 'Example';
    const activeFields = kindDraft.fields.filter((f) => !f.archived);
    const firstField = activeFields[0];
    if (!firstField) {
      return `${sig}${sampleName}: "Short description"`;
    }
    if (firstField.type === 'entry') {
      const targetKind = kinds.find((k) => k.id === firstField.entryKindId);
      const tSig = targetKind?.sigil ?? '%';
      return `${sig}${sampleName}.${firstField.id} = ${tSig}${targetKind?.name ?? 'Target'}`;
    }
    const sampleVal =
      firstField.choices[0]?.value ??
      (firstField.type === 'number' ? '5' : firstField.type === 'date' ? 'Year 1349' : 'Active');
    return `${sig}${sampleName}.${firstField.id} = ${sampleVal}`;
  }, [kindDraft, kinds]);

  const moveKindOrder = (indexPos: number, dir: -1 | 1) => {
    if (!onReorderKinds) return;
    const nextPos = indexPos + dir;
    if (nextPos < 0 || nextPos >= kinds.length) return;
    const ids = kinds.map((k) => k.id);
    const [moved] = ids.splice(indexPos, 1);
    ids.splice(nextPos, 0, moved);
    onReorderKinds(ids);
  };

  const moveSheetSection = (secIdx: number, dir: -1 | 1) => {
    if (!kindDraft) return;
    const nextIdx = secIdx + dir;
    if (nextIdx < 0 || nextIdx >= kindDraft.sheetLayout.length) return;
    const next = [...kindDraft.sheetLayout];
    const [moved] = next.splice(secIdx, 1);
    next.splice(nextIdx, 0, moved);
    setKindDraft({ ...kindDraft, sheetLayout: next });
  };

  const movePeekItem = (itemIdx: number, dir: -1 | 1) => {
    if (!kindDraft) return;
    const nextIdx = itemIdx + dir;
    if (nextIdx < 0 || nextIdx >= kindDraft.peekLayout.length) return;
    const next = [...kindDraft.peekLayout];
    const [moved] = next.splice(itemIdx, 1);
    next.splice(nextIdx, 0, moved);
    setKindDraft({ ...kindDraft, peekLayout: next });
  };

  const toggleAllowedKind = (field: 'allowedSourceKindIds' | 'allowedTargetKindIds', kindId: string) => {
    if (!relDraft) return;
    const current = relDraft[field];
    const next = current.includes(kindId)
      ? current.filter((id) => id !== kindId)
      : [...current, kindId];
    setRelDraft({ ...relDraft, [field]: next });
  };

  const handleExportSingleTemplate = (tpl: StoryTemplate) => {
    const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.chronicle-template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTemplateFileSelected = async (file: File) => {
    setImportTplError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<StoryTemplate>;
      if (!parsed || !parsed.name || !Array.isArray(parsed.kinds) || !Array.isArray(parsed.relationTypes)) {
        setImportTplError('Invalid template JSON: missing name, kinds, or relationTypes.');
        return;
      }
      const normalized: StoryTemplate = {
        id: createId('tpl'),
        name: parsed.name,
        description: parsed.description ?? 'Imported template',
        builtIn: false,
        vocabulary: parsed.vocabulary ?? { ...story.vocabulary },
        features: parsed.features ?? { ...story.features },
        kinds: parsed.kinds.map((k, idx) => ({ ...k, sort: k.sort ?? idx })),
        relationTypes: parsed.relationTypes,
        roleMap: parsed.roleMap ?? {
          membership: null,
          ownership: null,
          location: null,
          participation: null,
        },
        aiNotes: parsed.aiNotes ?? '',
        recapConfig: parsed.recapConfig ?? {
          continueReading: true,
          recentChapters: true,
          recentChanges: true,
          inboxCount: true,
          counters: [],
        },
        deletedAt: null,
      };
      setPendingImportedTpl(normalized);
    } catch {
      setImportTplError('Could not parse JSON file.');
    }
  };

  // Detect duplicate sigils inside a pending imported template
  const importedTplSigilConflicts = useMemo(() => {
    if (!pendingImportedTpl) return new Set<string>();
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const k of pendingImportedTpl.kinds) {
      const err = validateSigil(k.sigil, []);
      if (err || seen.has(k.sigil)) {
        dupes.add(k.id);
      }
      seen.add(k.sigil);
    }
    return dupes;
  }, [pendingImportedTpl]);

  const selectedCounterKind = useMemo(
    () => kinds.find((k) => k.id === counterKindId) ?? kinds[0] ?? null,
    [kinds, counterKindId],
  );

  const visibleSnapshotsForPresets = useMemo(() => {
    const storyEntries = db.entries.filter((e) => e.storyId === story.id && e.deletedAt === null);
    return getVisibleEntrySnapshots(index, storyEntries, kinds, story.viewChapter, {
      showFuture: db.settings.showFutureEntries,
    });
  }, [db.entries, db.settings.showFutureEntries, index, kinds, story.id, story.viewChapter]);

  const filteredKindsList = useMemo(() => {
    const q = kindsSearchQuery.trim().toLowerCase();
    if (!q) return kinds;
    return kinds.filter(
      (k) =>
        k.name.toLowerCase().includes(q) ||
        k.plural.toLowerCase().includes(q) ||
        k.sigil.toLowerCase().includes(q),
    );
  }, [kinds, kindsSearchQuery]);

  const deletedCount =
    deletedEntries.length + deletedStatements.length + deletedNotes.length + deletedStories.length;
  const presetsCount = (story.capturePresets ?? []).length;
  const studioSearchResults = useMemo(() => searchStudioSettings(studioSearch), [studioSearch]);

  const tabs: Array<{ id: StudioHub; label: string; count?: number }> = [
    { id: 'story', label: 'Story' },
    { id: 'schema', label: 'Schema', count: kinds.length + activeRelations.length },
    { id: 'capture', label: 'Capture', count: presetsCount > 0 ? presetsCount : undefined },
    { id: 'interface', label: 'Interface' },
    { id: 'data', label: 'Data', count: deletedCount > 0 ? deletedCount : undefined },
  ];

  const storySectionKeys = [
    'story:vocab',
    'story-workspace-reading',
    'story:recap',
    ...(story.features.arcs ? ['story:arcs'] : []),
    ...(story.features.atlas !== false ? ['story:atlas'] : []),
  ];
  const allStoryOpen = storySectionKeys.every((k) => isSectionOpen(k));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">
              Story Studio
            </h1>
            <p className="text-xs text-[var(--muted)] truncate">
              {story.name} · {STUDIO_HUB_META.find((m) => m.id === hub)?.description}
            </p>
          </div>
          <div className="w-full sm:w-64 shrink-0">
            <SearchInput
              value={studioSearch}
              onChange={setStudioSearch}
              placeholder="Find a setting…"
              ariaLabel="Find a setting across Story Studio"
              size="sm"
              surface="surface"
            />
          </div>
        </div>

        {/* Cross-hub Quick Search Jump Results */}
        {studioSearch.trim().length > 0 && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 space-y-1">
            {studioSearchResults.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-[var(--muted)]">
                No settings match “{studioSearch}”.
              </div>
            ) : (
              studioSearchResults.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => {
                    setHub(hit.hub);
                    if (hit.schemaSub) setSchemaSub(hit.schemaSub);
                    if (hit.sectionKey) {
                      setOpenSections((prev) => ({ ...prev, [hit.sectionKey!]: true }));
                    }
                    setStudioSearch('');
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">
                      {hit.title}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] truncate">
                      {hit.description}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--accent)] capitalize shrink-0">
                    {hit.hub} →
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {/* Clean Single-Row 5-Hub Editorial Underline Tab Bar */}
        <nav
          aria-label="Studio hubs"
          role="tablist"
          className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] no-scrollbar"
        >
          {tabs.map((t) => {
            const active = hub === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setHub(t.id)}
                className={`relative inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset ${
                  active
                    ? 'border-[var(--accent)] text-[var(--accent)] font-semibold'
                    : 'border-transparent text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border)]'
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      active ? 'text-[var(--accent)]/80' : 'text-[var(--muted)]/80'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ==================== 1. STORY HUB ==================== */}
      {hub === 'story' && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[var(--muted)]">
              Story identity, reading safety, arcs, recap counters, and map behavior.
            </span>
            <button
              type="button"
              onClick={() => setGroupOpen(storySectionKeys, !allStoryOpen)}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
            >
              {allStoryOpen ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          <StudioAccordionSection
            emoji="📖"
            title="Story & Vocabulary"
            subtitle="Title, emoji, chapter/episode words, and enabled features"
            meta={`${story.vocabulary.unitSingular} · ${story.vocabulary.arcSingular}`}
            open={isSectionOpen('story:vocab')}
            onToggle={(next) => toggleSection('story:vocab', next)}
          >

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Title</label>
                  <input
                    type="text"
                    value={story.name}
                    onChange={(e) => onUpdateStory({ name: e.target.value })}
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--muted)]">Total Units</label>
                  <input
                    type="number"
                    value={story.totalChapters ?? ''}
                    onChange={(e) =>
                      onUpdateStory({
                        totalChapters: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="∞"
                    className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm tabular-nums text-[var(--text)] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Unit Singular</label>
                  <input
                    type="text"
                    value={story.vocabulary.unitSingular}
                    onChange={(e) =>
                      onUpdateStory({
                        vocabulary: { ...story.vocabulary, unitSingular: e.target.value },
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Unit Plural</label>
                  <input
                    type="text"
                    value={story.vocabulary.unitPlural}
                    onChange={(e) =>
                      onUpdateStory({
                        vocabulary: { ...story.vocabulary, unitPlural: e.target.value },
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Short Label</label>
                  <input
                    type="text"
                    value={story.vocabulary.unitShort}
                    onChange={(e) =>
                      onUpdateStory({
                        vocabulary: { ...story.vocabulary, unitShort: e.target.value },
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Arc Singular</label>
                  <input
                    type="text"
                    value={story.vocabulary.arcSingular}
                    onChange={(e) =>
                      onUpdateStory({
                        vocabulary: { ...story.vocabulary, arcSingular: e.target.value },
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <label className="text-xs font-medium text-[var(--muted)]">Arc Plural</label>
                  <input
                    type="text"
                    value={story.vocabulary.arcPlural}
                    onChange={(e) =>
                      onUpdateStory({
                        vocabulary: { ...story.vocabulary, arcPlural: e.target.value },
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
              </div>

              {/* Feature Switches */}
              <div className="border-t border-[var(--border)] pt-3">
                <div className="text-xs font-semibold text-[var(--text)] mb-2">Feature Switches</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      ['arcs', `${story.vocabulary.arcPlural} bands`],
                      ['journal', `${story.vocabulary.unitSingular} journal`],
                      ['pictures', 'Entry portraits & pictures'],
                      ['quotes', 'Quotes'],
                      ['theories', 'Theories (maybe)'],
                      ['inbox', 'Notes & Inbox'],
                      ['map', 'Mindmap'],
                      ['atlas', 'Story Maps (Atlas)'],
                      ['chart', 'Timeline'],
                    ] as Array<[keyof Story['features'], string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]"
                    >
                      <input
                        type="checkbox"
                        checked={key === 'atlas' ? story.features.atlas !== false : Boolean(story.features[key])}
                        onChange={(e) =>
                          onUpdateStory({
                            features: { ...story.features, [key]: e.target.checked },
                          })
                        }
                        className="accent-[var(--accent)]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
          </StudioAccordionSection>

          {/* Recap Card Customizer */}
          <StudioAccordionSection
            emoji="📊"
            title="Recap Card & Counters"
            subtitle="Customize the summary bar and live counters at the top of Library"
            meta={`${(story.recapConfig.counters ?? []).length} custom`}
            open={isSectionOpen('story:recap')}
            onToggle={(next) => toggleSection('story:recap', next)}
          >
            <p className="text-xs text-[var(--muted)] -mt-1">
              Choose which summary blocks and live counters appear on the Library’s “Where I left off” strip.
            </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ['recentChapters', `Recent ${story.vocabulary.unitPlural.toLowerCase()}`],
                    ['recentChanges', 'Recent story changes'],
                    ['inboxCount', 'Unsorted inbox count'],
                  ] as Array<['recentChapters' | 'recentChanges' | 'inboxCount', string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]"
                  >
                    <input
                      type="checkbox"
                      checked={story.recapConfig[key]}
                      onChange={(e) =>
                        onUpdateStory({
                          recapConfig: { ...story.recapConfig, [key]: e.target.checked },
                        })
                      }
                      className="accent-[var(--accent)]"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="border-t border-[var(--border)] pt-3 flex flex-col gap-2">
                <div className="text-xs font-semibold text-[var(--text)]">Custom Counters</div>
                {(story.recapConfig.counters ?? []).length === 0 ? (
                  <div className="text-xs text-[var(--muted)]">
                    No custom counters yet (e.g. “Active Quests” or “Living Characters”).
                  </div>
                ) : (() => {
                  const allCounters = story.recapConfig.counters ?? [];
                  const cq = countersSearchQuery.trim().toLowerCase();
                  const visibleCounters = cq
                    ? allCounters.filter((c) => {
                        const k = kinds.find((kind) => kind.id === c.kindId);
                        return (
                          c.label.toLowerCase().includes(cq) ||
                          (k?.name ?? '').toLowerCase().includes(cq) ||
                          (k?.plural ?? '').toLowerCase().includes(cq) ||
                          (c.fieldId ?? '').toLowerCase().includes(cq) ||
                          (c.fieldValue ?? '').toLowerCase().includes(cq)
                        );
                      })
                    : allCounters;
                  return (
                    <div className="flex flex-col gap-1.5">
                      {allCounters.length > 2 && (
                        <SearchInput
                          value={countersSearchQuery}
                          onChange={setCountersSearchQuery}
                          placeholder="Filter custom counters…"
                          ariaLabel="Filter custom counters"
                          size="sm"
                          surface="surface-2"
                          count={
                            cq
                              ? { shown: visibleCounters.length, total: allCounters.length }
                              : undefined
                          }
                        />
                      )}
                      {visibleCounters.length === 0 ? (
                        <div className="text-xs text-[var(--muted)] py-1">
                          No counters match "{countersSearchQuery}".
                        </div>
                      ) : (
                        visibleCounters.map((c) => {
                          const k = kinds.find((kind) => kind.id === c.kindId);
                          return (
                            <div
                              key={c.id}
                              className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[var(--text)]">{c.label}</span>
                                <span className="ml-2 text-[11px] text-[var(--muted)]">
                                  {k?.plural ?? 'Kind'}
                                  {c.fieldId && c.fieldValue ? ` · ${c.fieldId} = ${c.fieldValue}` : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStory({
                                    recapConfig: {
                                      ...story.recapConfig,
                                      counters: allCounters.filter((x) => x.id !== c.id),
                                    },
                                  })
                                }
                                className="text-[var(--muted)] hover:text-[var(--danger)]"
                                aria-label={`Remove ${c.label}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })()}

                {kinds.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs">
                    <input
                      type="text"
                      value={counterLabel}
                      onChange={(e) => setCounterLabel(e.target.value)}
                      placeholder="Counter label (e.g. Active Quests)"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                    />
                    <SearchableOptionSelect
                      value={counterKindId || kinds[0]?.id || ''}
                      onChange={(nextId) => {
                        if (!nextId) return;
                        setCounterKindId(nextId);
                        setCounterFieldId('');
                      }}
                      placeholder="Count kind…"
                      searchPlaceholder="Search kinds…"
                      ariaLabel="Recap counter kind"
                      options={kinds.map((k) => ({
                        value: k.id,
                        label: `Count ${k.plural}`,
                        sigil: k.sigil,
                        color: k.color,
                      }))}
                    />
                    <SearchableOptionSelect
                      value={counterFieldId}
                      onChange={setCounterFieldId}
                      placeholder="(All entries of this kind)"
                      searchPlaceholder="Search fields…"
                      ariaLabel="Recap counter field filter"
                      allowClear
                      options={(selectedCounterKind?.fields ?? [])
                        .filter((f) => !f.archived)
                        .map((f) => ({
                          value: f.id,
                          label: `Filter by ${f.label}`,
                          sublabel: f.type,
                        }))}
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={counterFieldValue}
                        onChange={(e) => setCounterFieldValue(e.target.value)}
                        disabled={!counterFieldId}
                        placeholder={counterFieldId ? 'Equals value...' : 'No filter'}
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none disabled:opacity-40"
                      />
                      <button
                        type="button"
                        disabled={!counterLabel.trim() || !(counterKindId || kinds[0]?.id)}
                        onClick={() => {
                          const targetKind = counterKindId || kinds[0]?.id;
                          if (!targetKind) return;
                          onUpdateStory({
                            recapConfig: {
                              ...story.recapConfig,
                              counters: [
                                ...(story.recapConfig.counters ?? []),
                                {
                                  id: createId('cnt'),
                                  label: counterLabel.trim(),
                                  kindId: targetKind,
                                  fieldId: counterFieldId || undefined,
                                  fieldValue: counterFieldId ? counterFieldValue.trim() || undefined : undefined,
                                },
                              ],
                            },
                          });
                          setCounterLabel('');
                          setCounterFieldValue('');
                        }}
                        className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
          </StudioAccordionSection>

          {/* Maps & Journey (Atlas) Settings */}
          {story.features.atlas !== false && (
            <StudioAtlasSettingsSection
              story={story}
              kinds={kinds}
              activeRelations={activeRelations}
              open={isSectionOpen('story:atlas')}
              onToggle={(next) => toggleSection('story:atlas', next)}
              onUpdateStory={onUpdateStory}
            />
          )}

          {/* Arcs Manager */}
          {story.features.arcs && (
            <StudioAccordionSection
              emoji="📚"
              title={story.vocabulary.arcPlural}
              subtitle="Define chapter ranges and colors for story arcs & volumes"
              meta={`${index.arcs.length}`}
              open={isSectionOpen('story:arcs')}
              onToggle={(next) => toggleSection('story:arcs', next)}
            >
                {(() => {
                  const aq = arcsSearchQuery.trim().toLowerCase();
                  const visibleArcs = aq
                    ? index.arcs.filter(
                        (arc) =>
                          arc.name.toLowerCase().includes(aq) ||
                          String(arc.from).includes(aq) ||
                          String(arc.to).includes(aq),
                      )
                    : index.arcs;
                  return (
                    <div className="flex flex-col gap-1.5">
                      {index.arcs.length > 2 && (
                        <SearchInput
                          value={arcsSearchQuery}
                          onChange={setArcsSearchQuery}
                          placeholder={`Filter ${story.vocabulary.arcPlural.toLowerCase()}…`}
                          ariaLabel={`Filter ${story.vocabulary.arcPlural.toLowerCase()}`}
                          size="sm"
                          surface="surface-2"
                          count={
                            aq ? { shown: visibleArcs.length, total: index.arcs.length } : undefined
                          }
                        />
                      )}
                      {aq && visibleArcs.length === 0 ? (
                        <div className="text-xs text-[var(--muted)] py-1">
                          No {story.vocabulary.arcPlural.toLowerCase()} match "{arcsSearchQuery}".
                        </div>
                      ) : (
                        visibleArcs.map((arc) => (
                          <div
                            key={arc.id}
                            className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: arc.color }}
                              />
                              <span className="font-semibold text-[var(--text)]">{arc.name}</span>
                              <span className="tabular-nums text-[var(--muted)]">
                                {formatUnitLabel(story.vocabulary.unitShort, arc.from)} –{' '}
                                {formatUnitLabel(story.vocabulary.unitShort, arc.to)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteArcStatement(arc.statementId)}
                              className="text-[var(--muted)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_64px_64px_auto] gap-1.5">
                  <input
                    type="text"
                    value={arcName}
                    onChange={(e) => setArcName(e.target.value)}
                    placeholder={`New ${story.vocabulary.arcSingular.toLowerCase()} name...`}
                    className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                  <div className="grid grid-cols-2 sm:contents gap-1.5">
                    <input
                      type="number"
                      value={arcFrom}
                      onChange={(e) => setArcFrom(e.target.value)}
                      placeholder="From"
                      className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] outline-none"
                    />
                    <input
                      type="number"
                      value={arcTo}
                      onChange={(e) => setArcTo(e.target.value)}
                      placeholder="To"
                      className="w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!arcName.trim()}
                    onClick={() => {
                      onAddArc(arcName.trim(), Number(arcFrom) || 1, Number(arcTo) || 10);
                      setArcName('');
                    }}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
            </StudioAccordionSection>
          )}

          {/* (Batch Extract & AI Settings moved cleanly to the Capture hub) */}

          {/* Workspace, Reading & Overview Preferences (Per-Story Customizable) */}
          {(() => {
            const ws = getEffectiveWorkspaceSettings(story);
            const patchWs = (patch: Partial<StoryWorkspaceSettings>) =>
              onUpdateStory({
                workspaceSettings: {
                  ...ws,
                  ...patch,
                  overviewWidgets: {
                    ...ws.overviewWidgets,
                    ...(patch.overviewWidgets ?? {}),
                  },
                },
              });
            return (
              <StudioAccordionSection
                id="story-workspace-reading"
                emoji="🔒"
                title="Workspace, Reading & Spoiler Safety"
                subtitle="Reading bookmark, Spoiler Lock, Fog of War, and sheet defaults"
                meta={`Fog: ${ws.fogOfWarMode} · Click opens ${ws.defaultOpenBehavior === 'peek' ? 'Split Peek' : 'Full Sheet'} · Recap ${ws.recapLookbackChapters} ${story.vocabulary.unitPlural.toLowerCase()}`}
                open={isSectionOpen('story-workspace-reading')}
                onToggle={() => toggleSection('story-workspace-reading')}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="text-[var(--muted)] font-medium">Default Fog of War (Maps & Mindmap)</label>
                    <select
                      value={ws.fogOfWarMode}
                      onChange={(e) => patchWs({ fogOfWarMode: e.target.value as FogOfWarMode })}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="off">Off — show all places & nodes</option>
                      <option value="dim">Dim — softly fade undiscovered</option>
                      <option value="hide">Hide — hide undiscovered until debut</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[var(--muted)] font-medium">Entry Click Opens</label>
                    <select
                      value={ws.defaultOpenBehavior}
                      onChange={(e) => patchWs({ defaultOpenBehavior: e.target.value as EntryOpenMode })}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="peek">Split Peek Drawer (keeps canvas live)</option>
                      <option value="full">Full Editorial Entry Sheet</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[var(--muted)] font-medium">
                      "Previously On…" Default Lookback ({story.vocabulary.unitPlural})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ws.recapLookbackChapters}
                      onChange={(e) =>
                        patchWs({
                          recapLookbackChapters: Math.max(1, Math.min(100, Number(e.target.value) || 5)),
                        })
                      }
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-mono-code tabular-nums text-[var(--text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ws.spoilerLocked}
                      onChange={(e) =>
                        patchWs({
                          spoilerLocked: e.target.checked,
                          spoilerMaxChapter: e.target.checked
                            ? ws.spoilerMaxChapter ?? story.viewChapter
                            : null,
                        })
                      }
                      className="accent-[var(--accent)]"
                    />
                    Spoiler Lock active (caps slider, search & recaps)
                  </label>
                  <label className="inline-flex items-center gap-2 text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ws.enableHoverPreviews}
                      onChange={(e) => patchWs({ enableHoverPreviews: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Hover Wiki-Previews on entry mentions
                  </label>
                  <label className="inline-flex items-center gap-2 text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ws.enableEditorialBanners}
                      onChange={(e) => patchWs({ enableEditorialBanners: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Editorial Hero Cover Banners on Overview & Sheets
                  </label>
                </div>

                <div className="border-t border-[var(--border)] pt-3 mt-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] mb-2">
                    Overview Home Sections
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {(
                      [
                        ['heroBanner', 'Story Hero Banner'],
                        ['chapterCast', 'Chapter Cast Strip'],
                        ['recap', 'Previously On… Recap'],
                        ['pinnedFavorites', 'Pinned Favorites'],
                        ['quickMap', 'Quick Atlas Preview'],
                        ['recentChanges', 'Recent Activity'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2 text-[var(--text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ws.overviewWidgets[key]}
                          onChange={(e) =>
                            patchWs({
                              overviewWidgets: {
                                ...ws.overviewWidgets,
                                [key]: e.target.checked,
                              },
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </StudioAccordionSection>
            );
          })()}
        </div>
      )}

      {/* ==================== 2. SCHEMA HUB (KINDS · RELATIONS · SHORTCUTS) ==================== */}
      {hub === 'schema' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Schema sections"
              className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs"
            >
              {(
                [
                  { id: 'kinds', label: 'Kinds', count: kinds.length },
                  { id: 'relations', label: 'Relations', count: activeRelations.length },
                  { id: 'shortcuts', label: 'Shortcut Roles' },
                ] as Array<{ id: SchemaSubTab; label: string; count?: number }>
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={schemaSub === sub.id}
                  onClick={() => setSchemaSub(sub.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    schemaSub === sub.id
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{sub.label}</span>
                  {typeof sub.count === 'number' && (
                    <span className="font-mono tabular-nums text-[11px] opacity-80">
                      {sub.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--muted)]">
              {schemaSub === 'kinds'
                ? 'Entity types, fields, Group role ladders & sheet layouts'
                : schemaSub === 'relations'
                  ? 'Link verbs, direction, cardinality & visual styles'
                  : 'Default membership/location/item roles & 1-tap shortcuts'}
            </span>
          </div>

      {/* ==================== KINDS DESIGNER ==================== */}
      {schemaSub === 'kinds' && (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
          {/* Left Kind List */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => startNewKind()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs cursor-pointer hover:opacity-95"
              >
                <Plus className="h-3.5 w-3.5" />
                New Blank Kind
              </button>
              <button
                type="button"
                onClick={() => setShowKindPicker((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  showKindPicker
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]/50'
                }`}
              >
                Presets
                {(db.userKindPresets?.length ?? 0) > 0 && (
                  <span className="font-mono-code text-[10px] font-semibold text-[var(--accent)]">
                    ({db.userKindPresets!.length})
                  </span>
                )}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showKindPicker ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showKindPicker && (() => {
              const q = kindPickerSearch.trim().toLowerCase();
              const userKindPresets = db.userKindPresets ?? [];
              const filteredUserPresets = userKindPresets.filter(
                (p) => !q || p.label.toLowerCase().includes(q) || p.kind.name.toLowerCase().includes(q),
              );
              const filteredOtherKinds = otherStoryKinds.filter(
                ({ kind, storyName }) =>
                  !q || kind.name.toLowerCase().includes(q) || storyName.toLowerCase().includes(q),
              );
              const filteredBuiltinPresets = KIND_PRESETS.filter(
                (p) => !q || p.label.toLowerCase().includes(q) || p.kind.name.toLowerCase().includes(q),
              );

              return (
                <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface)] p-3 flex flex-col gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => startNewKind()}
                    className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/40 px-2.5 py-1.5 text-left font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    + Blank Custom Kind
                  </button>

                  <SearchInput
                    value={kindPickerSearch}
                    onChange={setKindPickerSearch}
                    placeholder="Filter presets & story kinds…"
                    ariaLabel="Filter kind presets and story kinds"
                    size="sm"
                    surface="surface-2"
                  />

                  {/* User Kind Presets first */}
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] pt-0.5">
                    Your Kind Presets ({filteredUserPresets.length})
                  </div>
                  {filteredUserPresets.length === 0 ? (
                    <div className="text-[11px] text-[var(--muted)] px-1">
                      {userKindPresets.length === 0
                        ? 'None saved yet. Use “Save as Preset” in any Kind editor.'
                        : 'No saved presets match.'}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                      {filteredUserPresets.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-1 rounded-lg px-2 py-1 hover:bg-[var(--surface-2)]"
                        >
                          <button
                            type="button"
                            onClick={() => startNewKind(p)}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[var(--text)] cursor-pointer"
                          >
                            <span className="font-mono font-bold" style={{ color: p.kind.color }}>
                              {p.kind.sigil}
                            </span>
                            <span className="truncate font-medium">{p.label}</span>
                          </button>
                          {onDeleteUserKindPreset && (
                            <button
                              type="button"
                              onClick={() => onDeleteUserKindPreset(p.id)}
                              title="Delete kind preset"
                              className="p-0.5 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Other stories' kinds */}
                  {otherStoryKinds.length > 0 && (
                    <>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] pt-1 border-t border-[var(--border)]/60">
                        Fetch from another story ({filteredOtherKinds.length})
                      </div>
                      <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                        {filteredOtherKinds.map(({ kind, storyName }) => (
                          <button
                            key={kind.id}
                            type="button"
                            onClick={() => startNewKind(kind)}
                            className="flex items-center justify-between rounded-lg px-2 py-1 text-left hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <span className="font-medium text-[var(--text)] truncate">{kind.name}</span>
                            <span className="truncate max-w-[90px] text-[10px] text-[var(--muted)]">
                              {storyName}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {/* Built-in starters collapsed by default */}
                  <div className="pt-1 border-t border-[var(--border)]/60">
                    <button
                      type="button"
                      onClick={() => setShowBuiltinKindPresets((v) => !v)}
                      className="flex w-full items-center justify-between text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer py-0.5"
                    >
                      <span>Built-in starter kinds ({filteredBuiltinPresets.length})</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          showBuiltinKindPresets || Boolean(q) ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {(showBuiltinKindPresets || Boolean(q)) && (
                      <div className="mt-1 flex flex-col gap-1 max-h-36 overflow-y-auto">
                        {filteredBuiltinPresets.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => startNewKind(p)}
                            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <span className="font-mono font-bold" style={{ color: p.kind.color }}>
                              {p.kind.sigil}
                            </span>
                            <span>{p.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Search Kinds */}
            <SearchInput
              value={kindsSearchQuery}
              onChange={setKindsSearchQuery}
              placeholder="Search kinds…"
              ariaLabel="Search kinds"
              size="sm"
              surface="surface"
              count={
                kindsSearchQuery.trim()
                  ? { shown: filteredKindsList.length, total: kinds.length }
                  : undefined
              }
            />

            <div className="flex flex-col gap-1">
              {filteredKindsList.map((k) => {
                const idx = kinds.findIndex((item) => item.id === k.id);
                return (
                <div
                  key={k.id}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                    !isNewKind && editingKindId === k.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewKind(false);
                      setEditingKindId(k.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left cursor-pointer"
                  >
                    <span style={{ color: k.color }}>
                      <KindIcon name={k.icon} className="h-4 w-4" />
                    </span>
                    <span className={`truncate font-semibold ${k.hiddenInLibrary ? 'opacity-50' : ''}`}>
                      {k.name}
                    </span>
                  </button>
                  <span className="font-mono text-[11px] font-bold text-[var(--muted)] pr-1">
                    {k.sigil}
                  </span>
                  {onOpenCaptureCreateKind && (
                    <button
                      type="button"
                      onClick={() => onOpenCaptureCreateKind(k.id)}
                      title={`Create ${k.name} in Capture`}
                      aria-label={`Create ${k.name}`}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      + Create
                    </button>
                  )}
                  <div className="flex items-center gap-0.5">
                    {onReorderKinds && !kindsSearchQuery.trim() && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveKindOrder(idx, -1)}
                          title="Move up"
                          className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === kinds.length - 1}
                          onClick={() => moveKindOrder(idx, 1)}
                          title="Move down"
                          className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onSaveKind({ ...k, hiddenInLibrary: !k.hiddenInLibrary }, false)}
                      title={k.hiddenInLibrary ? 'Hidden in Library — click to show' : 'Visible in Library — click to hide'}
                      className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      {k.hiddenInLibrary ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </button>
                  </div>
                </div>
                );
              })}
              {filteredKindsList.length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
                  No kinds match “{kindsSearchQuery}”.
                </div>
              )}
            </div>
          </div>

          {/* Right Kind Editor */}
          {kindDraft && (() => {
            const kindSectionKeys = [
              'kind:basics',
              'kind:capabilities',
              'kind:fields',
              'kind:display',
              'kind:layout',
            ];
            const allKindOpen = kindSectionKeys.every((k) => isSectionOpen(k));
            const activeFieldCount = kindDraft.fields.filter((f) => !f.archived).length;
            const capFlags = [
              kindDraft.isGroup ? 'Group' : null,
              kindDraft.linkable ? 'Mindmap' : null,
              kindDraft.isTimeline ? 'Timeline' : null,
              isLocationKind(kindDraft, kinds, story, relationTypes) ? 'Place' : null,
            ].filter(Boolean);
            return (
            <div ref={kindEditorRef} className="flex flex-col gap-2.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                      {isNewKind ? 'Create Kind' : `Edit ${kindDraft.name}`}
                    </h2>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                      Formula preview: <span className="text-[var(--text)]">{liveFormulaExample}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGroupOpen(kindSectionKeys, !allKindOpen)}
                      className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer mr-1"
                    >
                      {allKindOpen ? 'Collapse all' : 'Expand all'}
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnKindDraft}
                      disabled={!canPopCustomizeUndo(kindUndoStack)}
                      title="Return to previous kind style change"
                      aria-label="Return previous kind change"
                      className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRandomizeKindLook}
                      title="Randomize Kind color & Mindmap shape"
                      aria-label="Randomize kind appearance"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Randomize</span>
                    </button>
                    {onSaveUserKindPreset && kindDraft.name.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveUserKindPreset(kindDraft, kindDraft.name.trim());
                          setKindPresetSavedLabel(kindDraft.name.trim());
                          window.setTimeout(() => setKindPresetSavedLabel(null), 2400);
                        }}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {kindPresetSavedLabel === kindDraft.name.trim() ? 'Saved Preset ✓' : 'Save as Preset'}
                      </button>
                    )}
                    {!isNewKind && organicActions && (
                      <button
                        type="button"
                        onClick={() => {
                          const copy = organicActions.duplicateKindInline(kindDraft.id);
                          if (copy) {
                            setKindDraft(copy);
                            setEditingKindId(copy.id);
                            setIsNewKind(false);
                          }
                        }}
                        title="Clone this kind with all its fields, ladders & layouts"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicate
                      </button>
                    )}
                    {!isNewKind && kinds.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteKindTarget(kindDraft);
                          setReassignKindId(kinds.find((k) => k.id !== kindDraft.id)?.id ?? '');
                        }}
                        className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                      >
                        Delete Kind
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(sigilError) || !kindDraft.name.trim()}
                      onClick={() => {
                        const normalizedKind: Kind = {
                          ...kindDraft,
                          name: kindDraft.name.trim(),
                          plural: kindDraft.plural.trim() || `${kindDraft.name.trim()}s`,
                        };
                        onSaveKind(normalizedKind, isNewKind);
                        setKindDraft(normalizedKind);
                        setIsNewKind(false);
                        setEditingKindId(normalizedKind.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Kind
                    </button>
                  </div>
                </div>

                {deleteKindTarget?.id === kindDraft.id && (
                  <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--text)]">Reassign existing entries to:</span>
                      <div className="w-56">
                        <SearchableOptionSelect
                          value={reassignKindId}
                          onChange={setReassignKindId}
                          options={[
                            { value: '', label: 'Delete entries too' },
                            ...kinds
                              .filter((k) => k.id !== kindDraft.id)
                              .map((k) => ({
                                value: k.id,
                                label: k.name,
                                sigil: k.sigil,
                                color: k.color,
                              })),
                          ]}
                          allowClear={false}
                          placeholder="Choose reassignment…"
                          searchPlaceholder="Search kinds…"
                          ariaLabel="Reassign entries to kind"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteKindTarget(null)}
                        className="text-[var(--muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteKind(kindDraft.id, reassignKindId || null);
                          setDeleteKindTarget(null);
                        }}
                        className="rounded-md bg-[var(--danger)] px-2.5 py-1 font-semibold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <StudioAccordionSection
                emoji="🎨"
                title="Basics, Icon, Shape & Color"
                subtitle="Name, sigil, icon, Mindmap shape, and portrait settings"
                meta={`${kindDraft.sigil || '?'} · ${kindDraft.shape}`}
                open={isSectionOpen('kind:basics')}
                onToggle={(next) => toggleSection('kind:basics', next)}
              >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Name (Singular)</label>
                  <input
                    type="text"
                    value={kindDraft.name}
                    onChange={(e) => setKindDraft({ ...kindDraft, name: e.target.value })}
                    placeholder="e.g. Character, Relic, Place…"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Plural</label>
                  <input
                    type="text"
                    value={kindDraft.plural}
                    onChange={(e) => setKindDraft({ ...kindDraft, plural: e.target.value })}
                    placeholder="e.g. Characters, Relics, Places…"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Sigil</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={kindDraft.sigil}
                    onChange={(e) => setKindDraft({ ...kindDraft, sigil: e.target.value })}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono font-bold text-[var(--text)] outline-none ${
                      sigilError
                        ? 'border-[var(--danger)] bg-[var(--danger)]/10'
                        : 'border-[var(--border)] bg-[var(--surface-2)]'
                    }`}
                  />
                  {sigilError && <span className="text-[11px] text-[var(--danger)]">{sigilError}</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Nature</label>
                  <select
                    value={kindDraft.nature}
                    onChange={(e) => {
                      const nextNature = e.target.value as 'physical' | 'abstract';
                      setKindDraft({ ...kindDraft, nature: nextNature });
                    }}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)]"
                  >
                    <option value="physical">Physical (person, place, item)</option>
                    <option value="abstract">Abstract (theme, quest, rule)</option>
                  </select>
                </div>

                {/* Searchable Visual Icon Picker */}
                <div className="flex flex-col gap-1 relative">
                  <label className="text-[var(--muted)]">Icon</label>
                  <button
                    type="button"
                    onClick={() => setShowIconPicker((v) => !v)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: kindDraft.color }}
                      >
                        <KindIcon name={kindDraft.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-medium capitalize">{kindDraft.icon}</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" />
                  </button>
                  {showIconPicker && (
                    <div className="mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-lg flex flex-col gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--muted)]" />
                        <input
                          type="text"
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder="Search 36 icons..."
                          className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-6 pr-2 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      <div className="grid grid-cols-6 sm:grid-cols-9 gap-1 max-h-36 overflow-y-auto">
                        {AVAILABLE_KIND_ICONS.filter((ic) =>
                          !iconSearch.trim()
                            ? true
                            : ic.toLowerCase().includes(iconSearch.trim().toLowerCase()),
                        ).map((ic) => (
                          <button
                            key={ic}
                            type="button"
                            title={ic}
                            onClick={() => {
                              updateKindDraftWithUndo({ icon: ic });
                              setShowIconPicker(false);
                              setIconSearch('');
                            }}
                            className={`flex flex-col items-center justify-center rounded-lg border p-1.5 transition-colors ${
                              kindDraft.icon === ic
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <KindIcon name={ic} className="h-4 w-4" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Map Node Shape Visual Picker (10 shapes) */}
              <div className="flex flex-col gap-1.5 text-xs">
                <label className="text-[var(--muted)]">Map Node Shape</label>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {AVAILABLE_NODE_SHAPES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => updateKindDraftWithUndo({ shape: s.value })}
                      title={s.label}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 transition-colors ${
                        kindDraft.shape === s.value
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                      }`}
                    >
                      <ShapePreview shape={s.value} color={kindDraft.color} className="h-4 w-4" />
                      <span className="text-[10px] font-medium truncate max-w-full">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Swatches + Custom Color Picker */}
              <SmartColorPicker
                label="Color"
                value={kindDraft.color}
                onChange={(color) => updateKindDraftWithUndo({ color })}
                storyColors={storyColors}
              />

              </StudioAccordionSection>

              {/* Capability Switches */}
              <StudioAccordionSection
                emoji="⚙️"
                title="Capabilities"
                subtitle="Choose whether this kind links, forms clusters, pins on maps, or tracks timelines"
                meta={capFlags.length > 0 ? capFlags.join(' · ') : 'None'}
                open={isSectionOpen('kind:capabilities')}
                onToggle={(next) => toggleSection('kind:capabilities', next)}
              >
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap gap-4 text-xs pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={kindDraft.isGroup}
                      onChange={(e) => setKindDraft({ ...kindDraft, isGroup: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Can contain members (Group)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={kindDraft.linkable}
                      onChange={(e) => setKindDraft({ ...kindDraft, linkable: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Show as Mindmap node (Linkable)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={kindDraft.isTimeline}
                      onChange={(e) => setKindDraft({ ...kindDraft, isTimeline: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Timeline Events Kind
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={isLocationKind(kindDraft, kinds, story, relationTypes)}
                      onChange={(e) => setKindDraft({ ...kindDraft, isLocation: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Place / Setting Kind
                  </label>
                </div>
                {isLocationKind(kindDraft, kinds, story, relationTypes) && (
                  <p className="text-[11px] text-[var(--muted)]">
                    Place / Setting mode: entries of this kind appear whenever you pick a Location in Events, Batch Shared Scene, Presets, or Story Maps (Atlas).
                  </p>
                )}
                {kindDraft.isGroup && !kindDraft.linkable && (
                  <p className="text-[11px] text-[var(--muted)]">
                    Tag/Cluster mode: entries can join this group and cluster visually on the Mindmap without adding standalone group nodes.
                  </p>
                )}

                {/* Per-Kind Portrait Customization */}
                <div className="mt-2 pt-3 border-t border-[var(--border)] space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text)]">Portraits &amp; Profile Images</div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                      <input
                        type="checkbox"
                        checked={kindDraft.allowPortrait !== false}
                        onChange={(e) =>
                          setKindDraft({ ...kindDraft, allowPortrait: e.target.checked })
                        }
                        className="accent-[var(--accent)]"
                      />
                      Allow portraits on sheets
                    </label>
                    {kindDraft.allowPortrait !== false && (
                      <>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                          <input
                            type="checkbox"
                            checked={kindDraft.showPortraitInLibrary !== false}
                            onChange={(e) =>
                              setKindDraft({ ...kindDraft, showPortraitInLibrary: e.target.checked })
                            }
                            className="accent-[var(--accent)]"
                          />
                          Show in Library rows
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                          <input
                            type="checkbox"
                            checked={kindDraft.showPortraitOnMindmap !== false}
                            onChange={(e) =>
                              setKindDraft({ ...kindDraft, showPortraitOnMindmap: e.target.checked })
                            }
                            className="accent-[var(--accent)]"
                          />
                          Show on Mindmap nodes
                        </label>
                      </>
                    )}
                  </div>
                  {kindDraft.allowPortrait !== false && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[var(--muted)]">Portrait frame shape</span>
                      <div className="inline-flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
                        {(
                          [
                            ['inherit', 'Match node'],
                            ['circle', 'Circle'],
                            ['rounded', 'Rounded'],
                            ['square', 'Square'],
                            ['tall', 'Tall card'],
                          ] as const
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setKindDraft({ ...kindDraft, portraitShape: val })}
                            className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                              (kindDraft.portraitShape ?? 'inherit') === val
                                ? 'bg-[var(--accent)] text-white'
                                : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              </StudioAccordionSection>

              {/* Group-Only Default Role Hierarchy Ladder */}
              {kindDraft.isGroup && (
                <StudioAccordionSection
                  emoji="🏛️"
                  title="Default Role Hierarchy Ladder"
                  subtitle="Rank tiers inherited by all entries of this Group kind (overridable per group)"
                  meta={`${(kindDraft.defaultRoleHierarchy ?? []).reduce((n, t) => n + t.roles.length, 0)} roles`}
                  open={isSectionOpen('kind:hierarchy')}
                  onToggle={(next) => toggleSection('kind:hierarchy', next)}
                >
                  <RoleLadderEditor
                    tiers={kindDraft.defaultRoleHierarchy ?? []}
                    onChange={(nextTiers) =>
                      setKindDraft({
                        ...kindDraft,
                        defaultRoleHierarchy: nextTiers,
                      })
                    }
                    compact
                  />
                </StudioAccordionSection>
              )}

              {/* Fields & Cross-Kind References Editor */}
              {(() => {
                const { activeFields, archivedFields } = partitionKindFields(kindDraft.fields);
                const fq = kindFieldsSearchQuery.trim().toLowerCase();
                const matchField = (field: KindField) =>
                  !fq ||
                  field.label.toLowerCase().includes(fq) ||
                  field.id.toLowerCase().includes(fq) ||
                  field.type.toLowerCase().includes(fq) ||
                  field.choices.some((c) => c.value.toLowerCase().includes(fq));
                const visibleActiveFields = activeFields.filter(matchField);
                const visibleArchivedFields = archivedFields.filter(matchField);

                const handleAddNewKindField = () => {
                  if (!newFieldLabel.trim()) return;
                  const nextField = createKindFieldFromQuickInput(
                    {
                      label: newFieldLabel,
                      quickKind: newFieldQuickKind,
                      choicesText: newFieldChoices,
                      direction: newFieldDirection,
                      entryKindId: newFieldQuickKind === 'entry' ? newFieldEntryKindId || null : null,
                    },
                    kindDraft.fields,
                  );
                  const nextCaptureLayout = kindDraft.captureLayout
                    ? kindDraft.captureLayout.includes(`field:${nextField.id}`)
                      ? kindDraft.captureLayout
                      : [...kindDraft.captureLayout, `field:${nextField.id}`]
                    : kindDraft.captureLayout;
                  setKindDraft({
                    ...kindDraft,
                    fields: [...kindDraft.fields, nextField],
                    captureLayout: nextCaptureLayout,
                  });
                  setNewFieldLabel('');
                  setNewFieldChoices('');
                };

                const handleDeleteField = (fieldId: string) => {
                  setKindDraft(deleteFieldFromKind(kindDraft, fieldId));
                  if (editingFieldId === fieldId) setEditingFieldId(null);
                  setConfirmDeleteFieldId(null);
                };

                return (
              <StudioAccordionSection
                emoji="📋"
                title="Fields, Ladders & Cross-Kind References"
                subtitle="Tracked stats, power ranks, choices, and linked fields"
                meta={
                  archivedFields.length > 0
                    ? `${activeFieldCount} active · ${archivedFields.length} archived`
                    : `${activeFieldCount} active`
                }
                open={isSectionOpen('kind:fields')}
                onToggle={(next) => toggleSection('kind:fields', next)}
              >
              <div className="flex flex-col gap-2.5">
                {activeFields.length > 3 && (
                  <SearchInput
                    value={kindFieldsSearchQuery}
                    onChange={setKindFieldsSearchQuery}
                    placeholder="Search fields, ladders, or links…"
                    ariaLabel="Search kind fields"
                    size="sm"
                    surface="surface-2"
                    count={
                      fq
                        ? { shown: visibleActiveFields.length, total: activeFields.length }
                        : undefined
                    }
                  />
                )}

                {visibleActiveFields.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border)] px-3 py-3 text-xs text-[var(--muted)]">
                    {fq
                      ? `No active fields match "${kindFieldsSearchQuery}".`
                      : 'No active fields yet. Add a stat, ordered ladder, or cross-kind link below.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {visibleActiveFields.map((field, activeIdx) => {
                      const isEditingThis = editingFieldId === field.id;
                      const isConfirmingDelete = confirmDeleteFieldId === field.id;
                      const refKind = field.entryKindId
                        ? kinds.find((k) => k.id === field.entryKindId)
                        : null;
                      return (
                        <div
                          key={field.id}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-semibold text-[var(--text)]">{field.label}</span>
                              <span className="ml-2 font-mono text-[11px] text-[var(--muted)]">
                                .{field.id} ·{' '}
                                {field.type === 'entry'
                                  ? `ref → ${refKind ? `${refKind.sigil} ${refKind.name}` : 'any kind'}`
                                  : field.type}
                                {field.ordered
                                  ? ` · ladder (${field.direction === 'highest_first' ? 'high → low' : 'low → high'})`
                                  : ''}
                              </span>
                              {field.choices.length > 0 && !isEditingThis && (
                                <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                                  {field.choices.map((c) => c.value).join(' → ')}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {!fq && (
                                <>
                                  <button
                                    type="button"
                                    disabled={activeIdx === 0}
                                    onClick={() =>
                                      setKindDraft({
                                        ...kindDraft,
                                        fields: moveActiveFieldOrder(kindDraft.fields, field.id, -1),
                                      })
                                    }
                                    className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                                    title="Move field up"
                                    aria-label={`Move ${field.label} up`}
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={activeIdx === visibleActiveFields.length - 1}
                                    onClick={() =>
                                      setKindDraft({
                                        ...kindDraft,
                                        fields: moveActiveFieldOrder(kindDraft.fields, field.id, 1),
                                      })
                                    }
                                    className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                                    title="Move field down"
                                    aria-label={`Move ${field.label} down`}
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setKindDraft({
                                    ...kindDraft,
                                    fields: duplicateKindField(kindDraft.fields, field.id),
                                  })
                                }
                                className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                                title="Duplicate field"
                                aria-label={`Duplicate ${field.label}`}
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteFieldId(null);
                                  if (isEditingThis) {
                                    setEditingFieldId(null);
                                  } else {
                                    setEditingFieldId(field.id);
                                    setEditingFieldChoicesText(formatChoicesInput(field.choices));
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                {isEditingThis ? 'Done' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingFieldId === field.id) setEditingFieldId(null);
                                  setConfirmDeleteFieldId(null);
                                  setKindDraft({
                                    ...kindDraft,
                                    fields: kindDraft.fields.map((f) =>
                                      f.id === field.id ? { ...f, archived: true } : f,
                                    ),
                                  });
                                }}
                                title="Hide field from active forms (reversible in Archived tray)"
                                className="rounded px-1.5 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
                              >
                                Archive
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteFieldId(isConfirmingDelete ? null : field.id)
                                }
                                title="Delete field permanently"
                                aria-label={`Delete field ${field.label}`}
                                className="rounded p-1 text-[var(--muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isConfirmingDelete && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-2.5 py-2 text-[11px]">
                              <span className="text-[var(--text)]">
                                Delete <span className="font-semibold">“{field.label}”</span> permanently?
                                Historical chapter logs stay safe, but this field will be removed.
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFieldId(null)}
                                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteField(field.id)}
                                  className="rounded-md bg-[var(--danger)] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          )}

                          {isEditingThis && (
                            <div className="border-t border-[var(--border)] pt-2.5 flex flex-col gap-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="flex flex-col gap-1">
                                  <label className="text-[11px] text-[var(--muted)]">Label</label>
                                  <input
                                    type="text"
                                    value={field.label}
                                    onChange={(e) =>
                                      setKindDraft({
                                        ...kindDraft,
                                        fields: kindDraft.fields.map((f) =>
                                          f.id === field.id ? { ...f, label: e.target.value } : f,
                                        ),
                                      })
                                    }
                                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                                  />
                                </div>
                                <div className="flex flex-col gap-1">
                                  <label className="text-[11px] text-[var(--muted)]">Type</label>
                                  <select
                                    value={getFieldQuickKind(field)}
                                    onChange={(e) => {
                                      const nextQuick = e.target.value as QuickFieldKind;
                                      const loggedValues =
                                        (nextQuick === 'choice' || nextQuick === 'ladder') &&
                                        !isNewKind &&
                                        organicActions
                                          ? organicActions.getLoggedFieldValues(
                                              kindDraft.id,
                                              field.id,
                                            )
                                          : [];
                                      const converted = convertKindFieldType(field, nextQuick, {
                                        existingLoggedValues: loggedValues,
                                        entryKindId:
                                          nextQuick === 'entry'
                                            ? field.entryKindId ??
                                              kinds.find((k) => k.id !== kindDraft.id)?.id ??
                                              null
                                            : null,
                                      });
                                      setKindDraft({
                                        ...kindDraft,
                                        fields: kindDraft.fields.map((f) =>
                                          f.id === field.id ? converted : f,
                                        ),
                                      });
                                      if (nextQuick === 'choice' || nextQuick === 'ladder') {
                                        setEditingFieldChoicesText(
                                          formatChoicesInput(converted.choices),
                                        );
                                      }
                                    }}
                                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
                                  >
                                    <option value="text">Text</option>
                                    <option value="number">Number</option>
                                    <option value="choice">Choices</option>
                                    <option value="ladder">Ordered Ladder</option>
                                    <option value="list">List (tags/skills)</option>
                                    <option value="date">Date / Label</option>
                                    <option value="entry">Cross-Kind Link</option>
                                  </select>
                                </div>
                                {field.type === 'entry' ? (
                                  <div className="flex flex-col gap-1">
                                    <label className="text-[11px] text-[var(--muted)]">Target Kind</label>
                                    <SearchableOptionSelect
                                      value={field.entryKindId ?? ''}
                                      onChange={(nextVal) =>
                                        setKindDraft({
                                          ...kindDraft,
                                          fields: kindDraft.fields.map((f) =>
                                            f.id === field.id
                                              ? { ...f, entryKindId: nextVal || null }
                                              : f,
                                          ),
                                        })
                                      }
                                      options={[
                                        { value: '', label: 'Any kind' },
                                        ...kinds.map((k) => ({
                                          value: k.id,
                                          label: k.name,
                                          sigil: k.sigil,
                                          color: k.color,
                                        })),
                                      ]}
                                      allowClear={false}
                                      placeholder="Any kind"
                                      searchPlaceholder="Search kinds…"
                                      ariaLabel="Target kind for reference field"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-1">
                                    <label className="text-[11px] text-[var(--muted)]">AI Hint</label>
                                    <input
                                      type="text"
                                      value={field.aiHint ?? ''}
                                      onChange={(e) =>
                                        setKindDraft({
                                          ...kindDraft,
                                          fields: kindDraft.fields.map((f) =>
                                            f.id === field.id ? { ...f, aiHint: e.target.value } : f,
                                          ),
                                        })
                                      }
                                      placeholder="Optional extraction hint..."
                                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                                    />
                                  </div>
                                )}
                              </div>

                              {field.type === 'choice' && (
                                <div className="flex flex-col gap-2">
                                  <div className="flex flex-col gap-1">
                                    <label className="text-[11px] text-[var(--muted)]">
                                      Choices (comma-separated, optional value:Label)
                                    </label>
                                    <input
                                      type="text"
                                      value={editingFieldChoicesText}
                                      onChange={(e) => {
                                        setEditingFieldChoicesText(e.target.value);
                                        setKindDraft({
                                          ...kindDraft,
                                          fields: kindDraft.fields.map((f) =>
                                            f.id === field.id
                                              ? { ...f, choices: parseChoicesInput(e.target.value) }
                                              : f,
                                          ),
                                        });
                                      }}
                                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                                    />
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3">
                                    <label className="inline-flex items-center gap-1.5 text-[var(--text)] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={field.ordered}
                                        onChange={(e) =>
                                          setKindDraft({
                                            ...kindDraft,
                                            fields: kindDraft.fields.map((f) =>
                                              f.id === field.id ? { ...f, ordered: e.target.checked } : f,
                                            ),
                                          })
                                        }
                                        className="accent-[var(--accent)]"
                                      />
                                      Ordered ladder (1-tap Rank Up / Down)
                                    </label>
                                    {field.ordered && (
                                      <select
                                        value={field.direction ?? 'lowest_first'}
                                        onChange={(e) =>
                                          setKindDraft({
                                            ...kindDraft,
                                            fields: kindDraft.fields.map((f) =>
                                              f.id === field.id
                                                ? {
                                                    ...f,
                                                    direction: e.target.value as 'lowest_first' | 'highest_first',
                                                  }
                                                : f,
                                            ),
                                          })
                                        }
                                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--text)]"
                                      >
                                        <option value="lowest_first">First listed is lowest (Bronze → Gold)</option>
                                        <option value="highest_first">First listed is highest (Seq 0 → Seq 9)</option>
                                      </select>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text)]">
                                {(
                                  [
                                    ['showOnCapture', 'Show in Capture'],
                                    ['showOnPeek', 'Show on Peek'],
                                    ['tracked', 'Track history'],
                                    ['groupBy', 'Groupable in Library'],
                                  ] as Array<['showOnCapture' | 'showOnPeek' | 'tracked' | 'groupBy', string]>
                                ).map(([prop, label]) => (
                                  <label key={prop} className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(field[prop])}
                                      onChange={(e) =>
                                        setKindDraft({
                                          ...kindDraft,
                                          fields: kindDraft.fields.map((f) =>
                                            f.id === field.id ? { ...f, [prop]: e.target.checked } : f,
                                          ),
                                        })
                                      }
                                      className="accent-[var(--accent)]"
                                    />
                                    {label}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Streamlined 1-Click Add Field / Ladder / Cross-Kind Composer */}
                <div className="rounded-xl border border-dashed border-[var(--border)] p-3 flex flex-col gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['text', 'Text'],
                        ['number', 'Number'],
                        ['choice', 'Choices'],
                        ['ladder', 'Ordered Ladder'],
                        ['entry', 'Cross-Kind Link'],
                        ['list', 'List'],
                        ['date', 'Date'],
                      ] as Array<[QuickFieldKind, string]>
                    ).map(([qk, label]) => (
                      <button
                        key={qk}
                        type="button"
                        onClick={() => {
                          setNewFieldQuickKind(qk);
                          if (qk === 'entry' && !newFieldEntryKindId && kinds.length > 0) {
                            setNewFieldEntryKindId(
                              kinds.find((k) => k.id !== kindDraft.id)?.id ?? kinds[0].id,
                            );
                          }
                        }}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          newFieldQuickKind === qk
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddNewKindField();
                        }
                      }}
                      placeholder={
                        newFieldQuickKind === 'ladder'
                          ? 'Ladder label (e.g. Sequence, Cultivation Realm, Rank)...'
                          : newFieldQuickKind === 'entry'
                            ? 'Cross-kind link label (e.g. Pathway, Home Base, Mentor)...'
                            : 'New field label (e.g. Hometown, Bounty, Status)...'
                      }
                      className="flex-1 min-w-[200px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      disabled={!newFieldLabel.trim()}
                      onClick={handleAddNewKindField}
                      className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      + Add {newFieldQuickKind === 'ladder' ? 'Ladder' : newFieldQuickKind === 'entry' ? 'Link' : 'Field'}
                    </button>
                  </div>

                  {(newFieldQuickKind === 'choice' || newFieldQuickKind === 'ladder') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newFieldChoices}
                        onChange={(e) => setNewFieldChoices(e.target.value)}
                        placeholder={
                          newFieldQuickKind === 'ladder'
                            ? 'Ordered steps comma-separated (e.g. Bronze, Silver, Gold or Seq 9, Seq 8)'
                            : 'Choices comma-separated (e.g. Alive, Missing, Dead)'
                        }
                        className="flex-1 min-w-[200px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      {newFieldQuickKind === 'ladder' && (
                        <select
                          value={newFieldDirection}
                          onChange={(e) =>
                            setNewFieldDirection(e.target.value as 'lowest_first' | 'highest_first')
                          }
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-[11px] text-[var(--text)]"
                        >
                          <option value="lowest_first">Low → High</option>
                          <option value="highest_first">High → Low</option>
                        </select>
                      )}
                    </div>
                  )}

                  {newFieldQuickKind === 'entry' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span className="text-[var(--muted)]">Points to entries of kind:</span>
                      <div className="w-44">
                        <SearchableOptionSelect
                          value={newFieldEntryKindId}
                          onChange={setNewFieldEntryKindId}
                          options={[
                            { value: '', label: 'Any kind' },
                            ...kinds.map((k) => ({
                              value: k.id,
                              label: k.name,
                              sigil: k.sigil,
                              color: k.color,
                            })),
                          ]}
                          allowClear={false}
                          placeholder="Any kind"
                          searchPlaceholder="Search kinds…"
                          ariaLabel="Target kind for new reference field"
                        />
                      </div>
                      <span className="text-[11px] text-[var(--muted)]">
                        (Clickable link on sheets &amp; survives renames)
                      </span>
                    </div>
                  )}
                </div>

                {/* Collapsed Archived Fields Tray (keeps archived fields out of the active workspace) */}
                {archivedFields.length > 0 && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden text-xs">
                    <button
                      type="button"
                      aria-expanded={showArchivedFields}
                      onClick={() => setShowArchivedFields((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {showArchivedFields ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        Archived fields ({archivedFields.length})
                      </span>
                      <span className="text-[11px]">Hidden from forms &amp; sheets</span>
                    </button>
                    {showArchivedFields && (
                      <div className="border-t border-[var(--border)] p-2.5 flex flex-col gap-1.5">
                        {visibleArchivedFields.map((field) => {
                          const refKind = field.entryKindId
                            ? kinds.find((k) => k.id === field.entryKindId)
                            : null;
                          return (
                            <div
                              key={field.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 px-2.5 py-1.5"
                            >
                              <div className="min-w-0">
                                <span className="font-medium text-[var(--muted)] line-through">
                                  {field.label}
                                </span>
                                <span className="ml-2 font-mono text-[10px] text-[var(--muted)]">
                                  .{field.id} ·{' '}
                                  {field.ordered
                                    ? 'ladder'
                                    : field.type === 'entry'
                                      ? `ref → ${refKind ? refKind.name : 'any kind'}`
                                      : field.type}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKindDraft({
                                      ...kindDraft,
                                      fields: kindDraft.fields.map((f) =>
                                        f.id === field.id ? { ...f, archived: false } : f,
                                      ),
                                    })
                                  }
                                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                                >
                                  Restore
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteField(field.id)}
                                  aria-label={`Permanently delete archived field ${field.label}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/20 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
              </StudioAccordionSection>
                );
              })()}

              {/* Advanced Kind Settings Fold: Status/Summary/Subtitle/Roles/AI Hint */}
              <StudioAccordionSection
                emoji="👁️"
                title="Display Fields, Inactive States & Hints"
                subtitle="Which fields show on Library cards and which values dim inactive entries"
                open={isSectionOpen('kind:display')}
                onToggle={(next) => toggleSection('kind:display', next)}
              >
                  <div className="flex flex-col gap-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[var(--muted)]">Status Field</label>
                        <SearchableOptionSelect
                          value={kindDraft.statusFieldId ?? ''}
                          onChange={(nextVal) =>
                            setKindDraft({ ...kindDraft, statusFieldId: nextVal || null })
                          }
                          options={kindDraft.fields
                            .filter((f) => !f.archived)
                            .map((f) => ({
                              value: f.id,
                              label: f.label,
                              sublabel: f.type,
                            }))}
                          placeholder="(None)"
                          searchPlaceholder="Search fields…"
                          ariaLabel="Status field"
                          allowClear
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[var(--muted)]">Summary Field (Peek)</label>
                        <SearchableOptionSelect
                          value={kindDraft.summaryFieldId ?? ''}
                          onChange={(nextVal) =>
                            setKindDraft({ ...kindDraft, summaryFieldId: nextVal || null })
                          }
                          options={kindDraft.fields
                            .filter((f) => !f.archived)
                            .map((f) => ({
                              value: f.id,
                              label: f.label,
                              sublabel: f.type,
                            }))}
                          placeholder="(Description)"
                          searchPlaceholder="Search fields…"
                          ariaLabel="Summary field for peek card"
                          allowClear
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[var(--muted)]">Library Card Subtitle</label>
                        <SearchableOptionSelect
                          value={kindDraft.librarySubtitleFieldId ?? ''}
                          onChange={(nextVal) =>
                            setKindDraft({
                              ...kindDraft,
                              librarySubtitleFieldId: nextVal || null,
                            })
                          }
                          options={kindDraft.fields
                            .filter((f) => !f.archived)
                            .map((f) => ({
                              value: f.id,
                              label: f.label,
                              sublabel: f.type,
                            }))}
                          placeholder="(Description)"
                          searchPlaceholder="Search fields…"
                          ariaLabel="Library card subtitle field"
                          allowClear
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[var(--muted)]">
                          Inactive Status Values (dimmed on map/cards)
                        </label>
                        <input
                          type="text"
                          value={kindDraft.inactiveValues.join(', ')}
                          onChange={(e) =>
                            setKindDraft({
                              ...kindDraft,
                              inactiveValues: e.target.value
                                .split(',')
                                .map((v) => v.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder="e.g. Dead, Destroyed, Retired"
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                        />
                      </div>
                      {kindDraft.isGroup ? (
                        <div className="flex flex-col gap-1">
                          <label className="text-[var(--muted)]">
                            Suggested Member Roles (quick chips in Capture)
                          </label>
                          <input
                            type="text"
                            value={kindDraft.roleOptions.join(', ')}
                            onChange={(e) =>
                              setKindDraft({
                                ...kindDraft,
                                roleOptions: e.target.value
                                  .split(',')
                                  .map((v) => v.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="e.g. Captain, Member, Founder, Spy"
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <label className="text-[var(--muted)]">AI Extraction Hint</label>
                          <input
                            type="text"
                            value={kindDraft.aiHint ?? ''}
                            onChange={(e) => setKindDraft({ ...kindDraft, aiHint: e.target.value })}
                            placeholder={`Tell Batch Extract what counts as a ${kindDraft.name}...`}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {kindDraft.isGroup && (
                      <div className="flex flex-col gap-1">
                        <label className="text-[var(--muted)]">AI Extraction Hint</label>
                        <input
                          type="text"
                          value={kindDraft.aiHint ?? ''}
                          onChange={(e) => setKindDraft({ ...kindDraft, aiHint: e.target.value })}
                          placeholder={`Tell Batch Extract what counts as a ${kindDraft.name}...`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                        />
                      </div>
                    )}
                  </div>
              </StudioAccordionSection>

              {/* Entry Sheet, Peek Card & Tap Capture Layout Customizer */}
              <StudioAccordionSection
                emoji="🧩"
                title="Sheet, Peek & Tap Capture Layout"
                subtitle="Reorder sections on Entry Sheets, Peek cards, and quick-capture buttons"
                meta={`${kindDraft.peekLayout.length} peek rows`}
                open={isSectionOpen('kind:layout')}
                onToggle={(next) => toggleSection('kind:layout', next)}
              >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    {/* Sheet Sections */}
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
                      <div className="font-semibold text-[var(--text)]">Entry Sheet Sections</div>
                      <p className="text-[11px] text-[var(--muted)]">
                        Reorder, rename, hide, or collapse sections by default.
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {kindDraft.sheetLayout.map((sec, idx) => (
                          <div
                            key={sec.id}
                            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5"
                          >
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveSheetSection(idx, -1)}
                                className="text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                              >
                                <ArrowUp className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === kindDraft.sheetLayout.length - 1}
                                onClick={() => moveSheetSection(idx, 1)}
                                className="text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                              >
                                <ArrowDown className="h-2.5 w-2.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={sec.title ?? sec.type}
                              onChange={(e) =>
                                setKindDraft({
                                  ...kindDraft,
                                  sheetLayout: kindDraft.sheetLayout.map((s) =>
                                    s.id === sec.id ? { ...s, title: e.target.value } : s,
                                  ),
                                })
                              }
                              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-[var(--text)] focus:border-[var(--border)] focus:bg-[var(--surface-2)] outline-none"
                            />
                            <label className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(sec.collapsed)}
                                onChange={(e) =>
                                  setKindDraft({
                                    ...kindDraft,
                                    sheetLayout: kindDraft.sheetLayout.map((s) =>
                                      s.id === sec.id ? { ...s, collapsed: e.target.checked } : s,
                                    ),
                                  })
                                }
                                className="accent-[var(--accent)]"
                              />
                              Fold
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setKindDraft({
                                  ...kindDraft,
                                  sheetLayout: kindDraft.sheetLayout.map((s) =>
                                    s.id === sec.id ? { ...s, hidden: !s.hidden } : s,
                                  ),
                                })
                              }
                              title={sec.hidden ? 'Hidden' : 'Visible'}
                              className="p-0.5 text-[var(--muted)] hover:text-[var(--text)]"
                            >
                              {sec.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Peek Card Layout */}
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
                      <div className="font-semibold text-[var(--text)]">
                        Peek Card Rows ({kindDraft.peekLayout.length}/5)
                      </div>
                      <p className="text-[11px] text-[var(--muted)]">
                        Shown when you tap an entry’s name anywhere in the app.
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {kindDraft.peekLayout.map((item, idx) => {
                          const label =
                            item.type === 'field'
                              ? `Field: ${kindDraft.fields.find((f) => f.id === item.fieldId)?.label ?? item.fieldId}`
                              : item.type === 'relation'
                                ? `Relation: ${relationTypes.find((r) => r.id === item.relationTypeId)?.name ?? item.relationTypeId} (${item.direction ?? 'out'})`
                                : item.type.replace('_', ' ');
                          return (
                            <div
                              key={`${item.type}-${idx}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5"
                            >
                              <span className="truncate capitalize font-medium text-[var(--text)]">
                                {label}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => movePeekItem(idx, -1)}
                                  className="text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === kindDraft.peekLayout.length - 1}
                                  onClick={() => movePeekItem(idx, 1)}
                                  className="text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKindDraft({
                                      ...kindDraft,
                                      peekLayout: kindDraft.peekLayout.filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="text-[var(--muted)] hover:text-[var(--danger)]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {kindDraft.peekLayout.length < 5 && (
                        <div className="mt-1 flex flex-col gap-1.5 border-t border-[var(--border)] pt-2">
                          <div className="flex gap-1.5">
                            <select
                              value={newPeekType}
                              onChange={(e) => setNewPeekType(e.target.value as PeekItemConfig['type'])}
                              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
                            >
                              <option value="status">Status badge</option>
                              <option value="summary">Summary / Description</option>
                              <option value="field">Specific Field</option>
                              <option value="relation">Specific Relation</option>
                              <option value="last_seen">Last Seen Unit</option>
                              <option value="role">Group Role</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                const nextItem: PeekItemConfig = { type: newPeekType };
                                if (newPeekType === 'field') {
                                  const fid =
                                    newPeekFieldId || kindDraft.fields.find((f) => !f.archived)?.id;
                                  if (!fid) return;
                                  nextItem.fieldId = fid;
                                }
                                if (newPeekType === 'relation') {
                                  const rid = newPeekRelId || activeRelations[0]?.id;
                                  if (!rid) return;
                                  nextItem.relationTypeId = rid;
                                  nextItem.direction = newPeekDir;
                                }
                                setKindDraft({
                                  ...kindDraft,
                                  peekLayout: [...kindDraft.peekLayout, nextItem],
                                });
                              }}
                              className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              + Add
                            </button>
                          </div>
                          {newPeekType === 'field' && (
                            <SearchableOptionSelect
                              value={newPeekFieldId || kindDraft.fields.find((f) => !f.archived)?.id || ''}
                              onChange={setNewPeekFieldId}
                              options={kindDraft.fields
                                .filter((f) => !f.archived)
                                .map((f) => ({
                                  value: f.id,
                                  label: f.label,
                                  sublabel: f.type,
                                }))}
                              allowClear={false}
                              placeholder="Choose field…"
                              searchPlaceholder="Search fields…"
                              ariaLabel="Peek card field"
                            />
                          )}
                          {newPeekType === 'relation' && (
                            <div className="flex gap-1.5">
                              <div className="min-w-0 flex-1">
                                <SearchableOptionSelect
                                  value={newPeekRelId || activeRelations[0]?.id || ''}
                                  onChange={setNewPeekRelId}
                                  options={activeRelations.map((r) => ({
                                    value: r.id,
                                    label: r.name,
                                    color: r.color,
                                  }))}
                                  allowClear={false}
                                  placeholder="Choose relation…"
                                  searchPlaceholder="Search relations…"
                                  ariaLabel="Peek card relation"
                                />
                              </div>
                              <select
                                value={newPeekDir}
                                onChange={(e) => setNewPeekDir(e.target.value as 'out' | 'in' | 'both')}
                                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
                              >
                                <option value="out">Outgoing</option>
                                <option value="in">Incoming</option>
                                <option value="both">Both</option>
                              </select>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                {/* Per-Kind Tap Capture Actions Customizer */}
                <KindCaptureLayoutEditor
                  kindDraft={kindDraft}
                  relationTypes={relationTypes}
                  quotesEnabled={Boolean(story.features.quotes)}
                  onChangeLayout={(nextLayout) =>
                    setKindDraft({ ...kindDraft, captureLayout: nextLayout })
                  }
                />
              </StudioAccordionSection>
            </div>
            );
          })()}
        </div>
      )}

      {/* ==================== RELATIONS DESIGNER ==================== */}
      {schemaSub === 'relations' && (() => {
        const storyEntriesForPreview = db.entries.filter(
          (e) => e.storyId === story.id && e.deletedAt === null,
        );

        const formatKindSummary = (ids: string[]) => {
          if (ids.length === 0) return 'Anything';
          const names = ids
            .map((id) => kinds.find((k) => k.id === id)?.name)
            .filter((n): n is string => Boolean(n));
          return names.length > 0 ? names.join(', ') : 'Anything';
        };

        const fieldLinkRows = kinds.flatMap((k) =>
          k.fields
            .filter((f) => !f.archived && f.type === 'entry')
            .map((f) => ({
              kind: k,
              field: f,
              targetKind: f.entryKindId ? kinds.find((tk) => tk.id === f.entryKindId) ?? null : null,
            })),
        );

        // Pick real entries from the story for the live sentence preview
        const previewSamples = (() => {
          if (!relDraft) return { fromName: 'Entry A', toName: 'Entry B' };
          const matchSource = (e: { kindId: string }) =>
            relDraft.allowedSourceKindIds.length === 0 ||
            relDraft.allowedSourceKindIds.includes(e.kindId);
          const matchTarget = (e: { kindId: string }) =>
            relDraft.allowedTargetKindIds.length === 0 ||
            relDraft.allowedTargetKindIds.includes(e.kindId);

          const srcEntry =
            storyEntriesForPreview.find(matchSource) ?? storyEntriesForPreview[0] ?? null;
          const tgtEntry =
            storyEntriesForPreview.find((e) => e.id !== srcEntry?.id && matchTarget(e)) ??
            storyEntriesForPreview.find(matchTarget) ??
            storyEntriesForPreview.find((e) => e.id !== srcEntry?.id) ??
            null;

          const fallbackSrc =
            relDraft.allowedSourceKindIds.length > 0
              ? kinds.find((k) => k.id === relDraft.allowedSourceKindIds[0])?.name ?? 'Entry A'
              : 'Entry A';
          const fallbackTgt =
            relDraft.allowedTargetKindIds.length > 0
              ? kinds.find((k) => k.id === relDraft.allowedTargetKindIds[0])?.name ?? 'Entry B'
              : 'Entry B';

          return {
            fromName: srcEntry?.name ?? fallbackSrc,
            toName: tgtEntry?.name ?? fallbackTgt,
          };
        })();

        const handleSaveRelDraft = () => {
          if (!relDraft) return;
          const cleanName = relDraft.name.trim();
          if (!cleanName) return;
          const capName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
          const cleanReverse = relDraft.directed
            ? relDraft.reverseName.trim() || `linked from (${cleanName})`
            : cleanName;
          const capRev = cleanReverse.charAt(0).toUpperCase() + cleanReverse.slice(1);
          const phrases = relPhrasesText
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);
          const rolePresets = relRolePresetsText
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);

          const updated: RelationType = {
            ...relDraft,
            name: cleanName,
            reverseName: cleanReverse,
            code: normalizePhrase(cleanName).replace(/\s+/g, '_'),
            phrases: phrases.length > 0 ? phrases : [cleanName],
            captureLabel: relDraft.captureLabel.trim() || `${capName}...`,
            sheetHeading: relDraft.sheetHeading.trim() || capName,
            sheetReverseHeading: relDraft.sheetReverseHeading.trim() || capRev,
            roleLabel: relDraft.roleLabel?.trim() || undefined,
            rolePresets: rolePresets.length > 0 ? rolePresets : undefined,
          };
          onSaveRelation(updated, isNewRel);
          setIsNewRel(false);
          setEditingRelId(updated.id);
          setRelMobileFormOpen(false);
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(310px,420px)_1fr] gap-5 items-start">
            {/* Left column (hidden under 1024px when editing/creating) */}
            <div className={`${relMobileFormOpen ? 'hidden lg:flex' : 'flex'} flex-col gap-3`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  Relations ({activeRelations.length})
                </span>
                <button
                  type="button"
                  onClick={startNewRelation}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Relation
                </button>
              </div>

              {/* Search Relations */}
              {(() => {
                const rq = relationsSearchQuery.trim().toLowerCase();
                const filteredActiveRelations = rq
                  ? activeRelations.filter((r) => {
                      const fromLabel = formatKindSummary(r.allowedSourceKindIds).toLowerCase();
                      const toLabel = formatKindSummary(r.allowedTargetKindIds).toLowerCase();
                      return (
                        r.name.toLowerCase().includes(rq) ||
                        r.reverseName.toLowerCase().includes(rq) ||
                        r.phrases.some((p) => p.toLowerCase().includes(rq)) ||
                        fromLabel.includes(rq) ||
                        toLabel.includes(rq)
                      );
                    })
                  : activeRelations;
                return (
                  <>
                    <SearchInput
                      value={relationsSearchQuery}
                      onChange={setRelationsSearchQuery}
                      placeholder="Search relations by name, phrase, or kind…"
                      ariaLabel="Search relations"
                      size="sm"
                      surface="surface"
                      count={
                        rq
                          ? { shown: filteredActiveRelations.length, total: activeRelations.length }
                          : undefined
                      }
                    />

                    {/* Single Sentence List */}
                    <div className="flex flex-col gap-1.5">
                      {filteredActiveRelations.map((r) => {
                  const fromLabel = formatKindSummary(r.allowedSourceKindIds);
                  const toLabel = formatKindSummary(r.allowedTargetKindIds);
                  const linkCount = activeLinkCountsByRel.get(r.id) ?? 0;
                  const active = !isNewRel && editingRelId === r.id;

                  return (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectRelationToEdit(r.id)}
                        className="flex flex-1 items-start gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="leading-snug text-[var(--text)]">
                          <span className="text-[var(--muted)]">{fromLabel}</span>
                          {r.directed ? (
                            <>
                              <span className="mx-1 text-[var(--muted)]">·</span>
                              <span className="font-semibold" style={{ color: r.color }}>
                                {r.name}
                              </span>
                              <span className="mx-1 text-[var(--muted)]">·</span>
                            </>
                          ) : (
                            <>
                              <span className="mx-1 text-[var(--muted)]">↔</span>
                              <span className="font-semibold" style={{ color: r.color }}>
                                {r.name}
                              </span>
                              <span className="mx-1 text-[var(--muted)]">↔</span>
                            </>
                          )}
                          <span className="text-[var(--muted)]">{toLabel}</span>
                          <span className="text-[var(--muted)]">
                            {' '}
                            — {linkCount} {linkCount === 1 ? 'link' : 'links'}
                          </span>
                        </span>
                      </button>
                      {onOpenCaptureWithRelation && (
                        <button
                          type="button"
                          onClick={() => onOpenCaptureWithRelation(r.id)}
                          title={`Connect entries with "${r.name}" in Capture`}
                          aria-label={`Use ${r.name} in Capture`}
                          className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          Use
                        </button>
                      )}
                    </div>
                  );
                })}
                {activeRelations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
                    No relations yet. Create one to connect entries.
                  </div>
                ) : (
                  rq &&
                  filteredActiveRelations.length === 0 && (
                    <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
                      No relations match "{relationsSearchQuery}".
                    </div>
                  )
                )}
                    </div>
                  </>
                );
              })()}

              {/* Collapsed "Links created by fields" group */}
              {fieldLinkRows.length > 0 && (
                <div className="mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden text-xs">
                  <button
                    type="button"
                    aria-expanded={showFieldLinks}
                    onClick={() => setShowFieldLinks((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left font-medium text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {showFieldLinks ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--muted)]" />
                      )}
                      Links created by fields ({fieldLinkRows.length})
                    </span>
                  </button>
                  {showFieldLinks && (
                    <div className="border-t border-[var(--border)] px-3 py-2.5 flex flex-col gap-2">
                      <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                        A field inside a kind that points to another entry, such as Faction → Base → Location. Edit it in Kinds.
                      </p>
                      <div className="flex flex-col gap-1">
                        {fieldLinkRows.map(({ kind: k, field: f, targetKind }) => (
                          <button
                            key={`${k.id}-${f.id}`}
                            type="button"
                            onClick={() => {
                              setTab('kinds');
                              setIsNewKind(false);
                              setEditingKindId(k.id);
                            }}
                            className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-left hover:border-[var(--accent)]/50 cursor-pointer"
                          >
                            <span className="truncate text-[var(--text)]">
                              {k.name} → <span className="font-semibold">{f.label}</span> →{' '}
                              {targetKind ? targetKind.name : 'Anything'}
                            </span>
                            <span className="shrink-0 text-[10px] font-medium text-[var(--accent)]">
                              Edit in Kinds
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsed "Archived relations" drawer */}
              {archivedRelations.length > 0 && (
                <div className="mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden text-xs">
                  <button
                    type="button"
                    aria-expanded={showArchivedRelations}
                    onClick={() => setShowArchivedRelations((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {showArchivedRelations ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      Archived relations ({archivedRelations.length})
                    </span>
                  </button>
                  {showArchivedRelations && (
                    <div className="border-t border-[var(--border)] p-2.5 flex flex-col gap-1.5">
                      {archivedRelations.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2 w-2 rounded-full shrink-0 opacity-60"
                              style={{ backgroundColor: r.color }}
                            />
                            <span className="truncate text-[var(--muted)] line-through">
                              {r.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {onRestoreRelation && (
                              <button
                                type="button"
                                onClick={() => onRestoreRelation(r.id)}
                                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                Restore
                              </button>
                            )}
                            {onPermanentDeleteRelation && (
                              confirmPurgeRelId === r.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPermanentDeleteRelation(r.id, null);
                                    setConfirmPurgeRelId(null);
                                  }}
                                  className="rounded-md bg-[var(--danger)] px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeRelId(r.id)}
                                  aria-label={`Delete archived relation ${r.name} permanently`}
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-2 py-0.5 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/20 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right column: Short New/Edit Form (replaces list under 1024px) */}
            {relDraft && (
              <div
                ref={relFormRef}
                className={`${relMobileFormOpen ? 'flex' : 'hidden lg:flex'} scroll-mt-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)] flex-col`}
              >
                <div className="p-5 flex flex-col gap-4">
                  {/* Form Header with <1024px Back button */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={handleCancelRelationEdit}
                        aria-label="Back to relations list"
                        className="inline-flex lg:hidden items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs font-medium text-[var(--text)] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                      </button>
                      <h2 className="font-display text-lg font-semibold text-[var(--text)] truncate">
                        {isNewRel
                          ? 'New Relation'
                          : relDraft.name.trim()
                            ? `Edit “${relDraft.name}”`
                            : 'Edit Relation'}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleReturnRelDraft}
                        disabled={!canPopCustomizeUndo(relUndoStack)}
                        title="Return to previous relation style change"
                        aria-label="Return previous relation change"
                        className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRandomizeRelLook}
                        title="Randomize relation color & line style"
                        aria-label="Randomize relation appearance"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Randomize</span>
                      </button>
                      {!isNewRel && (
                        <>
                          {organicActions && (
                            <button
                              type="button"
                              onClick={() =>
                                organicActions.saveUserRelationPreset(extractRelationPreset(relDraft))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                              title="Save this relation as a reusable preset for all stories"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                              Save as Preset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteRelTarget(relDraft);
                              setReassignRelId('');
                            }}
                            className="shrink-0 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                          >
                            Archive / Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Reassign, Archive, or Permanently Delete Relation Wizard */}
                  {deleteRelTarget?.id === relDraft.id && (
                    <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3.5 flex flex-col gap-2.5 text-xs">
                      <div className="font-semibold text-[var(--text)]">
                        Remove “{relDraft.name}”? (
                        {activeLinkCountsByRel.get(relDraft.id) ?? 0} active links currently use this relation)
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[var(--muted)]">What should happen to existing links?</span>
                        <select
                          value={reassignRelId}
                          onChange={(e) => setReassignRelId(e.target.value)}
                          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)]"
                        >
                          <option value="">Keep historical links as-is</option>
                          {activeRelations
                            .filter((r) => r.id !== relDraft.id)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                Reassign all links to “{r.name}”
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteRelTarget(null)}
                          className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer mr-auto"
                        >
                          Cancel
                        </button>
                        {organicActions && reassignRelId && (
                          <button
                            type="button"
                            onClick={() => {
                              organicActions.mergeRelationInline(relDraft.id, reassignRelId);
                              setDeleteRelTarget(null);
                              setRelMobileFormOpen(false);
                            }}
                            title="Move all links and keep this relation's phrases as aliases on the target relation"
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1 font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                          >
                            <GitMerge className="h-3 w-3" />
                            Merge into target
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRelation(relDraft.id, reassignRelId || null);
                            setDeleteRelTarget(null);
                            setRelMobileFormOpen(false);
                          }}
                          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {reassignRelId ? 'Reassign & Archive' : 'Archive (hide)'}
                        </button>
                        {onPermanentDeleteRelation && (
                          <button
                            type="button"
                            onClick={() => {
                              onPermanentDeleteRelation(relDraft.id, reassignRelId || null);
                              setDeleteRelTarget(null);
                              setRelMobileFormOpen(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--danger)] px-3 py-1 font-semibold text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            {reassignRelId ? 'Reassign & Delete' : 'Delete permanently'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 1. From (kinds) */}
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[var(--muted)]">From</span>
                      <span className="text-[11px] text-[var(--muted)]">
                        {relDraft.allowedSourceKindIds.length === 0 ? 'Anything' : `${relDraft.allowedSourceKindIds.length} selected`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRelDraft({ ...relDraft, allowedSourceKindIds: [] })}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                          relDraft.allowedSourceKindIds.length === 0
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        Anything
                      </button>
                      {kinds.map((k) => {
                        const active = relDraft.allowedSourceKindIds.includes(k.id);
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => toggleAllowedKind('allowedSourceKindIds', k.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <span className="font-mono">{k.sigil}</span>
                            {k.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Relation Name + Direction Switch */}
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end text-xs">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="rel-name-input" className="font-medium text-[var(--muted)]">
                        Relation name
                      </label>
                      <input
                        id="rel-name-input"
                        ref={relNameInputRef}
                        type="text"
                        value={relDraft.name}
                        onChange={(e) => updateRelNameDerived(e.target.value)}
                        placeholder="e.g. walks, belongs to, wields"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-[var(--muted)]">Direction</span>
                      <div
                        role="group"
                        aria-label="Relation direction"
                        className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={relDraft.directed}
                          onClick={() => setRelDraft({ ...relDraft, directed: true })}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                            relDraft.directed
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          One-way →
                        </button>
                        <button
                          type="button"
                          aria-pressed={!relDraft.directed}
                          onClick={() => {
                            const cap = relDraft.name.trim()
                              ? relDraft.name.trim().charAt(0).toUpperCase() + relDraft.name.trim().slice(1)
                              : '';
                            setRelDraft({
                              ...relDraft,
                              directed: false,
                              reverseName: relDraft.name,
                              sheetReverseHeading: relDerivedTouched.sheetReverseHeading
                                ? relDraft.sheetReverseHeading
                                : cap,
                            });
                          }}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                            !relDraft.directed
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Mutual ↔
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 3. Reverse Name (One-way only) */}
                  {relDraft.directed && (
                    <div className="flex flex-col gap-1 text-xs">
                      <label htmlFor="rel-reverse-input" className="font-medium text-[var(--muted)]">
                        Reverse name (optional)
                      </label>
                      <input
                        id="rel-reverse-input"
                        type="text"
                        value={relDraft.reverseName}
                        onChange={(e) => updateRelReverseDerived(e.target.value)}
                        placeholder="e.g. walked by, has member, wielded by"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  )}

                  {/* 4. To (kinds) */}
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[var(--muted)]">To</span>
                      <span className="text-[11px] text-[var(--muted)]">
                        {relDraft.allowedTargetKindIds.length === 0 ? 'Anything' : `${relDraft.allowedTargetKindIds.length} selected`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRelDraft({ ...relDraft, allowedTargetKindIds: [] })}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                          relDraft.allowedTargetKindIds.length === 0
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        Anything
                      </button>
                      {kinds.map((k) => {
                        const active = relDraft.allowedTargetKindIds.includes(k.id);
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => toggleAllowedKind('allowedTargetKindIds', k.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <span className="font-mono">{k.sigil}</span>
                            {k.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5. Color & Line Style */}
                  <div className="space-y-2.5">
                    <SmartColorPicker
                      label="Color"
                      value={relDraft.color}
                      onChange={(color) => updateRelDraftWithUndo({ color })}
                      storyColors={storyColors}
                    />
                    <div className="flex flex-col gap-1 text-xs">
                      <span className="text-[11px] font-medium text-[var(--muted)]">Line Style</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['solid', 'dashed', 'dotted'] as LineStyle[]).map((ls) => {
                          const active = relDraft.lineStyle === ls;
                          const dash =
                            ls === 'dashed' ? '6 3' : ls === 'dotted' ? '2 3' : undefined;
                          return (
                            <button
                              key={ls}
                              type="button"
                              onClick={() => updateRelDraftWithUndo({ lineStyle: ls })}
                              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/60'
                              }`}
                            >
                              <svg width="36" height="6" viewBox="0 0 36 6">
                                <line
                                  x1="2"
                                  y1="3"
                                  x2="34"
                                  y2="3"
                                  stroke={relDraft.color}
                                  strokeWidth="2.4"
                                  strokeDasharray={dash}
                                  strokeLinecap="round"
                                />
                              </svg>
                              {ls}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Live Preview with Real Story Entries */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      Preview
                    </span>
                    <div className="text-[var(--text)] font-medium">
                      <span>{previewSamples.fromName}</span>{' '}
                      <span className="font-semibold" style={{ color: relDraft.color }}>
                        {relDraft.name.trim() || '…'}
                      </span>{' '}
                      <span>{previewSamples.toName}</span>
                    </div>
                    {relDraft.directed && (relDraft.reverseName.trim() || relDraft.name.trim()) && (
                      <div className="text-[var(--muted)]">
                        <span>{previewSamples.toName}</span>{' '}
                        <span className="font-medium text-[var(--text)]">
                          {relDraft.reverseName.trim() || `linked from (${relDraft.name.trim()})`}
                        </span>{' '}
                        <span>{previewSamples.fromName}</span>
                      </div>
                    )}
                    {!relDraft.directed && (
                      <div className="text-[var(--muted)]">
                        <span>{previewSamples.toName}</span>{' '}
                        <span className="font-medium" style={{ color: relDraft.color }}>
                          {relDraft.name.trim() || '…'}
                        </span>{' '}
                        <span>{previewSamples.fromName}</span>
                      </div>
                    )}
                  </div>

                  {/* Phrase conflict warning (surfaces immediately if a typed name/phrase collides) */}
                  {relPhraseConflicts.length > 0 && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3 py-2 text-[11px] text-[var(--warning)]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Phrase conflict:{' '}
                        {relPhraseConflicts
                          .map((c) => `“${c.phrase}” is already used by ${c.otherRelName}`)
                          .join(' · ')}
                      </span>
                    </div>
                  )}

                  {/* More Options Fold (everything else lives here) */}
                  <div className="border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      aria-expanded={showAdvancedRel}
                      onClick={() => setShowAdvancedRel((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {showAdvancedRel ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      More options
                    </button>

                    {showAdvancedRel && (
                      <div className="mt-3 flex flex-col gap-3 text-xs">
                        <div className="flex flex-col gap-1">
                          <label className="text-[var(--muted)]">
                            Formula phrases (comma-separated, auto-derived from name)
                          </label>
                          <input
                            type="text"
                            value={relPhrasesText}
                            onChange={(e) => {
                              setRelDerivedTouched((t) => ({ ...t, phrases: true }));
                              setRelPhrasesText(e.target.value);
                            }}
                            placeholder={relDraft.name.trim() || 'e.g. carries, wields, holds'}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Capture button label</label>
                            <input
                              type="text"
                              value={relDraft.captureLabel}
                              onChange={(e) => {
                                setRelDerivedTouched((t) => ({ ...t, captureLabel: true }));
                                setRelDraft({ ...relDraft, captureLabel: e.target.value });
                              }}
                              placeholder={relDraft.name.trim() ? `${relDraft.name.trim()}...` : 'Button label'}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Map line style</label>
                            <select
                              value={relDraft.lineStyle}
                              onChange={(e) =>
                                setRelDraft({ ...relDraft, lineStyle: e.target.value as LineStyle })
                              }
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)]"
                            >
                              <option value="solid">Solid</option>
                              <option value="dashed">Dashed</option>
                              <option value="dotted">Dotted</option>
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Sheet heading (forward)</label>
                            <input
                              type="text"
                              value={relDraft.sheetHeading}
                              onChange={(e) => {
                                setRelDerivedTouched((t) => ({ ...t, sheetHeading: true }));
                                setRelDraft({ ...relDraft, sheetHeading: e.target.value });
                              }}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Sheet heading (reverse)</label>
                            <input
                              type="text"
                              value={relDraft.sheetReverseHeading}
                              onChange={(e) => {
                                setRelDerivedTouched((t) => ({ ...t, sheetReverseHeading: true }));
                                setRelDraft({ ...relDraft, sheetReverseHeading: e.target.value });
                              }}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Link role / level label</label>
                            <input
                              type="text"
                              value={relDraft.roleLabel ?? ''}
                              onChange={(e) => setRelDraft({ ...relDraft, roleLabel: e.target.value })}
                              placeholder="e.g. Current Rank, Position"
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Role presets (comma-separated)</label>
                            <input
                              type="text"
                              value={relRolePresetsText}
                              onChange={(e) => setRelRolePresetsText(e.target.value)}
                              placeholder="e.g. Initiate, Adept, Master"
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Cardinality</label>
                            <select
                              value={relDraft.cardinality}
                              onChange={(e) =>
                                setRelDraft({
                                  ...relDraft,
                                  cardinality: e.target.value as RelationCardinality,
                                })
                              }
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)]"
                            >
                              <option value="many">Many (unlimited)</option>
                              <option value="one_per_source">One per source (e.g. location)</option>
                              <option value="one_per_target">One per target (e.g. unique owner)</option>
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[var(--muted)]">Exclusive set (optional key)</label>
                            <input
                              type="text"
                              value={relDraft.exclusiveSet ?? ''}
                              onChange={(e) =>
                                setRelDraft({ ...relDraft, exclusiveSet: e.target.value.trim() || null })
                              }
                              placeholder="e.g. stance"
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-4">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={relDraft.showOnCapture}
                              onChange={(e) => setRelDraft({ ...relDraft, showOnCapture: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            Show on Capture
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={relDraft.showOnMap}
                              onChange={(e) => setRelDraft({ ...relDraft, showOnMap: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            Show on Mindmap
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={relDraft.sheetSection}
                              onChange={(e) => setRelDraft({ ...relDraft, sheetSection: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            Show on Entry Sheet
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={relDraft.hierarchy}
                              onChange={(e) => setRelDraft({ ...relDraft, hierarchy: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            Hierarchy (nests members)
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={relDraft.identity}
                              onChange={(e) => setRelDraft({ ...relDraft, identity: e.target.checked })}
                              className="accent-[var(--accent)]"
                            />
                            Identity / Persona roll-up
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                            <input
                              type="checkbox"
                              checked={Boolean(relDraft.groupInLibrary)}
                              onChange={(e) =>
                                setRelDraft({ ...relDraft, groupInLibrary: e.target.checked })
                              }
                              className="accent-[var(--accent)]"
                            />
                            Can group in Library
                          </label>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[var(--muted)]">AI Extraction Hint</label>
                          <input
                            type="text"
                            value={relDraft.aiHint ?? ''}
                            onChange={(e) => setRelDraft({ ...relDraft, aiHint: e.target.value })}
                            placeholder={`When should Batch Extract pick up “${relDraft.name || 'this relation'}”?`}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--text)] outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky Bottom Save / Cancel Bar */}
                <div className="sticky bottom-14 md:bottom-0 z-10 flex items-center justify-end gap-2 rounded-b-2xl border-t border-[var(--border)] bg-[var(--surface)]/95 px-5 py-3 backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={handleCancelRelationEdit}
                    className="rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!relDraft.name.trim()}
                    onClick={handleSaveRelDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Relation
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ==================== SHORTCUT ROLES SUB-TAB ==================== */}
      {schemaSub === 'shortcuts' && (
        <div className="flex flex-col gap-2.5">
          <ShortcutRolesEditor
            story={story}
            kinds={kinds}
            activeRelations={activeRelations}
            onUpdateStory={onUpdateStory}
            onOpenCaptureCreateKind={onOpenCaptureCreateKind}
            onOpenCaptureWithRelation={onOpenCaptureWithRelation}
            shortcutsOpen={true}
            onToggleShortcuts={() => {}}
            renderMode="shortcuts"
          />
        </div>
      )}
        </div>
      )}

      {/* ==================== 3. CAPTURE HUB ==================== */}
      {hub === 'capture' && (() => {
        const capKeys = ['capture:presets', 'capture:organic', 'capture:ai'];
        const allCapOpen = capKeys.every((k) => isSectionOpen(k));
        return (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-[var(--muted)]">
                Reusable capture presets, smart schema prompts, and chapter extraction defaults.
              </span>
              <button
                type="button"
                onClick={() => setGroupOpen(capKeys, !allCapOpen)}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
              >
                {allCapOpen ? 'Collapse all' : 'Expand all'}
              </button>
            </div>

            <StudioAccordionSection
              emoji="⚡"
              title="Capture Presets"
              subtitle="One-tap templates for new entries, multi-pick actions, and formula macros"
              meta={`${presetsCount} saved`}
              open={isSectionOpen('capture:presets')}
              onToggle={(next) => toggleSection('capture:presets', next)}
            >
              <StudioPresetsTab
                story={story}
                kinds={kinds}
                relationTypes={relationTypes}
                visibleSnapshots={visibleSnapshotsForPresets}
                presets={story.capturePresets ?? []}
                onSavePresets={(next) => {
                  if (onSaveCapturePresets) {
                    onSaveCapturePresets(next);
                  } else {
                    onUpdateStory({ capturePresets: next });
                  }
                }}
                onRunPresetInCapture={onRunPresetInCapture}
                organicActions={organicActions}
              />
            </StudioAccordionSection>

            {organicActions && (
              <StudioOrganicSettingsSection
                story={story}
                activeRelations={activeRelations}
                open={isSectionOpen('capture:organic')}
                onToggle={(next) => toggleSection('capture:organic', next)}
                organicActions={organicActions}
              />
            )}

            <StudioAccordionSection
              emoji="🤖"
              title="Batch Extract & AI Settings"
              subtitle="Configure optional chapter summary extraction and detail level"
              meta={story.aiSettings.entryDetailLevel}
              open={isSectionOpen('capture:ai')}
              onToggle={(next) => toggleSection('capture:ai', next)}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--muted)]">
                  Configure context depth, extraction hints, and connection checks.
                </span>
                <button
                  type="button"
                  onClick={handleTestAi}
                  disabled={aiTesting}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {aiTesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                  )}
                  Test Connection
                </button>
              </div>
              {aiTestMsg && <div className="text-xs text-[var(--muted)]">{aiTestMsg}</div>}
              <textarea
                value={story.aiNotes}
                onChange={(e) => onUpdateStory({ aiNotes: e.target.value })}
                rows={2}
                placeholder="Story-specific AI hints (e.g. magic system rules, naming conventions)..."
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs text-[var(--text)] outline-none"
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Entry Detail Level</label>
                  <select
                    value={story.aiSettings.entryDetailLevel}
                    onChange={(e) =>
                      onUpdateStory({
                        aiSettings: {
                          ...story.aiSettings,
                          entryDetailLevel: e.target.value as EntryDetailLevel,
                        },
                      })
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    <option value="names">Names only</option>
                    <option value="facts">Names + Key Facts</option>
                    <option value="full">Full context</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[var(--muted)]">Context Token Budget</label>
                  <input
                    type="number"
                    step="5000"
                    value={story.aiSettings.tokenBudget}
                    onChange={(e) =>
                      onUpdateStory({
                        aiSettings: {
                          ...story.aiSettings,
                          tokenBudget: Math.max(4000, Number(e.target.value) || 40000),
                        },
                      })
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)]"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={story.aiSettings.evidenceRequired}
                  onChange={(e) =>
                    onUpdateStory({
                      aiSettings: { ...story.aiSettings, evidenceRequired: e.target.checked },
                    })
                  }
                  className="accent-[var(--accent)]"
                />
                Require verbatim evidence quotes verified against source text
              </label>
            </StudioAccordionSection>
          </div>
        );
      })()}

      {/* ==================== 5. DATA HUB (SYNC · TEMPLATES · MEDIA · BACKUP · BIN) ==================== */}
      {hub === 'data' && (() => {
        const dataKeys = ['tpl:templates', 'data:media', 'tpl:backup', 'data:bin'];
        const allDataOpen = dataKeys.every((k) => isSectionOpen(k));
        const savedTplCount = db.userTemplates.filter((t) => t.deletedAt === null).length;
        return (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[var(--muted)]">
              Cloud sync, story blueprints, image storage, exports, and recycle bin.
            </span>
            <button
              type="button"
              onClick={() => setGroupOpen(dataKeys, !allDataOpen)}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
            >
              {allDataOpen ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          {onOpenCloudSync && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                  <Cloud className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  <span>Cloud Sync</span>
                  <span className="text-[11px] font-normal text-[var(--muted)]">
                    · {cloudSyncStatusLabel || 'Not connected'}
                    {cloudUserEmail ? ` · ${cloudUserEmail}` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--muted)] mt-0.5">
                  Stories &amp; 30-day Story Bin sync via GitHub Vault; full-quality portraits &amp; maps sync via Google Drive.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <PWAInstallButton />
                <button
                  type="button"
                  onClick={onOpenCloudSync}
                  className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-95"
                >
                  Open Sync Hub
                </button>
              </div>
            </div>
          )}

          {onCreateSafetySnapshot && onRestoreSafetySnapshot && onDeleteSafetySnapshot && (
            <SafetySnapshotsPanel
              snapshots={safetySnapshots}
              onCreateManual={onCreateSafetySnapshot}
              onRestore={onRestoreSafetySnapshot}
              onDelete={onDeleteSafetySnapshot}
            />
          )}

          <StudioAccordionSection
            emoji="📦"
            title="Story Blueprints & Templates"
            subtitle="Save this story's structure as a reusable blueprint for future stories"
            meta={`${savedTplCount} saved`}
            open={isSectionOpen('tpl:templates')}
            onToggle={(next) => toggleSection('tpl:templates', next)}
          >
            <p className="text-xs text-[var(--muted)] -mt-1">
              Saves all kinds, fields, ladders, cross-kind rules, relations, vocabulary, and feature switches from “
              {story.name}” without copying story entries. (Saved Kind Presets live in Schema → Kinds.)
            </p>
            <input
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template name..."
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] outline-none"
            />
            <input
              type="text"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Short description..."
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!tplName.trim()}
                onClick={() => onSaveAsTemplate(tplName.trim(), tplDesc.trim())}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                Save User Template
              </button>
              {onImportTemplate && (
                <>
                  <button
                    type="button"
                    onClick={() => importTplInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Import Template JSON
                  </button>
                  <input
                    ref={importTplInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleTemplateFileSelected(file);
                      e.target.value = '';
                    }}
                  />
                </>
              )}
            </div>

            {importTplError && (
              <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {importTplError}
              </div>
            )}

            {/* Template Import Conflict Resolution Wizard */}
            {pendingImportedTpl && onImportTemplate && (
              <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface-2)] p-3.5 flex flex-col gap-2.5 text-xs">
                <div className="font-semibold text-[var(--text)]">
                  Review Imported Template: “{pendingImportedTpl.name}”
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {pendingImportedTpl.kinds.length} kinds · {pendingImportedTpl.relationTypes.length} relations.
                  {importedTplSigilConflicts.size > 0
                    ? ' Resolve highlighted sigils before importing.'
                    : ' All sigils look valid.'}
                </div>
                <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                  {pendingImportedTpl.kinds.map((k) => {
                    const hasConflict = importedTplSigilConflicts.has(k.id);
                    return (
                      <div
                        key={k.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                          hasConflict
                            ? 'border-[var(--danger)] bg-[var(--danger)]/10'
                            : 'border-[var(--border)] bg-[var(--surface)]'
                        }`}
                      >
                        <span className="font-medium text-[var(--text)]">{k.name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-[var(--muted)]">Sigil:</span>
                          <input
                            type="text"
                            maxLength={2}
                            value={k.sigil}
                            onChange={(e) =>
                              setPendingImportedTpl({
                                ...pendingImportedTpl,
                                kinds: pendingImportedTpl.kinds.map((item) =>
                                  item.id === k.id ? { ...item, sigil: e.target.value } : item,
                                ),
                              })
                            }
                            className="w-10 rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-center font-mono font-bold text-[var(--text)]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingImportedTpl(null)}
                    className="text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={importedTplSigilConflicts.size > 0}
                    onClick={() => {
                      onImportTemplate(pendingImportedTpl);
                      setPendingImportedTpl(null);
                    }}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-white disabled:opacity-40"
                  >
                    Save to My Templates
                  </button>
                </div>
              </div>
            )}

            {(() => {
              const savedTpls = db.userTemplates.filter((t) => t.deletedAt === null);
              if (savedTpls.length === 0) return null;
              const tq = savedTemplatesSearchQuery.trim().toLowerCase();
              const visibleTpls = tq
                ? savedTpls.filter(
                    (t) =>
                      t.name.toLowerCase().includes(tq) ||
                      t.description.toLowerCase().includes(tq),
                  )
                : savedTpls;
              return (
                <div className="mt-2 border-t border-[var(--border)] pt-3 flex flex-col gap-1.5">
                  <div className="text-xs font-semibold text-[var(--text)]">
                    Your Saved Story Presets ({savedTpls.length})
                  </div>
                  {savedTpls.length > 1 && (
                    <SearchInput
                      value={savedTemplatesSearchQuery}
                      onChange={setSavedTemplatesSearchQuery}
                      placeholder="Filter saved story presets…"
                      ariaLabel="Filter saved story presets"
                      size="sm"
                      surface="surface-2"
                      count={
                        tq ? { shown: visibleTpls.length, total: savedTpls.length } : undefined
                      }
                    />
                  )}
                  {visibleTpls.length === 0 ? (
                    <div className="text-xs text-[var(--muted)] py-1">
                      No saved story presets match "{savedTemplatesSearchQuery}".
                    </div>
                  ) : (
                    visibleTpls.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                      >
                        {editingTemplateId === t.id && onUpdateTemplate ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editingTemplateName}
                              onChange={(e) => setEditingTemplateName(e.target.value)}
                              placeholder="Preset name"
                              className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                            />
                            <input
                              type="text"
                              value={editingTemplateDesc}
                              onChange={(e) => setEditingTemplateDesc(e.target.value)}
                              placeholder="Short description"
                              className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTemplateId(null)}
                                className="px-2 py-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!editingTemplateName.trim()}
                                onClick={() => {
                                  onUpdateTemplate(t.id, {
                                    name: editingTemplateName.trim(),
                                    description: editingTemplateDesc.trim(),
                                  });
                                  setEditingTemplateId(null);
                                }}
                                className="rounded-md bg-[var(--accent)] px-2.5 py-0.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--text)] truncate">{t.name}</div>
                              {t.description && (
                                <div className="text-[11px] text-[var(--muted)] truncate">{t.description}</div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onUpdateTemplate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTemplateId(t.id);
                                    setEditingTemplateName(t.name);
                                    setEditingTemplateDesc(t.description);
                                  }}
                                  title="Edit preset name & description"
                                  className="text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleExportSingleTemplate(t)}
                                title="Export preset JSON"
                                className="text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTemplate(t.id)}
                                title="Delete preset"
                                className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              );
            })()}

          </StudioAccordionSection>

          <StudioMediaStorageSection
            db={db}
            open={isSectionOpen('data:media')}
            onToggle={(next) => toggleSection('data:media', next)}
            onUpdateSettings={onUpdateSettings}
          />

          <StudioAccordionSection
            emoji="💾"
            title="Backup, Export & Database Health"
            subtitle="Complete .zip archives with images, single-story export/import, Obsidian Vaults & integrity checks"
            meta="ZIP · JSON · Obsidian"
            open={isSectionOpen('tpl:backup')}
            onToggle={(next) => toggleSection('tpl:backup', next)}
          >
            <div className="flex flex-col gap-2.5">
              {onOpenCloudSync && (
                <button
                  type="button"
                  onClick={onOpenCloudSync}
                  className="flex items-center justify-between rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Cloud className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <span className="truncate">
                      {cloudUserEmail ? `Cloud Sync (${cloudUserEmail})` : 'Free Cloud Sync (PC & Phone)'}
                    </span>
                  </span>
                  <span className="text-[var(--accent)] shrink-0 ml-2">
                    {cloudSyncStatusLabel || (cloudUserEmail ? 'Connected' : 'Sign in')}
                  </span>
                </button>
              )}

              {onExportFullZip &&
                onExportSingleStoryZip &&
                onExportSingleStoryJson &&
                onExportObsidianVaultZip &&
                onRepairDatabase && (
                  <DatabaseHealthAndBackupPanel
                    db={db}
                    activeStory={story}
                    onRepairDatabase={onRepairDatabase}
                    onExportFullZip={onExportFullZip}
                    onExportSingleStoryZip={onExportSingleStoryZip}
                    onExportSingleStoryJson={onExportSingleStoryJson}
                    onExportObsidianVaultZip={onExportObsidianVaultZip}
                  />
                )}

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Upload className="h-4 w-4 text-[var(--accent)]" />
                  Import Backup or Story (.zip / .json)
                </span>
                <span className="text-[var(--muted)]">Full restore or merge story</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".zip,.json,application/zip,application/x-zip-compressed,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (onImportBackupFile) {
                    onImportBackupFile(file);
                  } else {
                    file.text().then((txt) => onImportFullJson(txt));
                  }
                  e.target.value = '';
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportFullJson}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Download className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <span className="truncate">Export Full Database (.json)</span>
                  </span>
                  <span className="text-[var(--muted)] shrink-0 ml-1.5">
                    {db.settings.mediaIncludeInExport ? 'With images' : 'Text only'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onExportObsidianMarkdown}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileCode2 className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <span className="truncate">Export Single-File Markdown</span>
                  </span>
                  <span className="text-[var(--muted)] shrink-0 ml-1.5">.md</span>
                </button>
              </div>

              <div className="mt-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={onLoadScaleFixture}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Database className="h-4 w-4 text-[var(--accent)]" />
                    Load Long-Series Scale Fixture (F4)
                  </span>
                  <span className="tabular-nums text-[var(--muted)]">1,400 Ch · 40k ops</span>
                </button>
              </div>
            </div>
          </StudioAccordionSection>

          {/* Recycle Bin & 30-Day Story Bin inside Data Hub */}
          <StudioAccordionSection
            emoji="🗑️"
            title="Recycle Bin & 30-Day Story Bin"
            subtitle="Restore or permanently purge deleted entries, logs, notes, and stories"
            meta={`${deletedCount} item${deletedCount === 1 ? '' : 's'}`}
            open={isSectionOpen('data:bin')}
            onToggle={(next) => toggleSection('data:bin', next)}
          >
        <div className="flex flex-col gap-5">
          {/* Synced 30-day Deleted Stories Bin */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Deleted Stories ({db.settings.binRetentionDays || 30}-Day Synced Bin)
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Deleted stories stay here across devices for {db.settings.binRetentionDays || 30}{' '}
                  days, then delete permanently from GitHub Vault and Cloud Sync.
                </p>
              </div>
              {deletedStories.length > 0 && onPurgeAllDeletedStories && (
                <button
                  type="button"
                  onClick={onPurgeAllDeletedStories}
                  className="shrink-0 rounded-lg border border-[var(--danger)]/40 px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                >
                  Empty Story Bin
                </button>
              )}
            </div>

            {deletedStories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] py-5 text-center text-xs text-[var(--muted)]">
                No deleted stories in the bin.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {deletedStories.map((st) => {
                  const daysLeft = getRemainingBinDays(
                    st.deletedAt ?? Date.now(),
                    db.settings.binRetentionDays || 30,
                  );
                  return (
                    <div
                      key={st.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm"
                            style={{ backgroundColor: `${st.color}20` }}
                          >
                            {st.emoji}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[var(--text)]">
                              {st.name}
                            </div>
                            <div className="text-[11px] text-[var(--muted)] tabular-nums">
                              {daysLeft === 0
                                ? 'Expires today'
                                : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left before permanent cloud/GitHub removal`}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {onRestoreStory && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmPurgeStoryId(null);
                                onRestoreStory(st.id);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Restore
                            </button>
                          )}
                          {onPurgeStory && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmPurgeStoryId(confirmPurgeStoryId === st.id ? null : st.id)
                              }
                              className="inline-flex items-center gap-1 font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Forever
                            </button>
                          )}
                        </div>
                      </div>
                      {confirmPurgeStoryId === st.id && onPurgeStory && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-[11px]">
                          <span className="text-[var(--text)]">
                            Permanently delete “{st.name}” locally, from GitHub Vault, and Cloud
                            Sync?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmPurgeStoryId(null)}
                              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmPurgeStoryId(null);
                                onPurgeStory(st.id);
                              }}
                              className="rounded-md bg-[var(--danger)] px-2.5 py-1 font-semibold text-white cursor-pointer"
                            >
                              Delete Forever
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Recently Deleted in “{story.name}”
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Deleted entries, logs, and notes can be restored intact at any time.
                </p>
              </div>
              {deletedEntries.length + deletedStatements.length + deletedNotes.length > 0 && (
                <button
                  type="button"
                  onClick={onPurgeBin}
                  className="rounded-lg border border-[var(--danger)]/40 px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                >
                  Empty Story Items
                </button>
              )}
            </div>

            {deletedEntries.length + deletedStatements.length + deletedNotes.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--muted)]">
                Nothing in the bin for “{story.name}”.
              </div>
            ) : (() => {
              const bq = binSearchQuery.trim().toLowerCase();
              const fEntries = bq
                ? deletedEntries.filter((e) => e.name.toLowerCase().includes(bq))
                : deletedEntries;
              const fStmts = bq
                ? deletedStatements.filter((s) => s.formulaText.toLowerCase().includes(bq))
                : deletedStatements;
              const fNotes = bq
                ? deletedNotes.filter((n) => n.text.toLowerCase().includes(bq))
                : deletedNotes;
              return (
              <div className="flex flex-col gap-3">
                <SearchInput
                  value={binSearchQuery}
                  onChange={setBinSearchQuery}
                  placeholder="Search deleted entries, logs, and notes…"
                  ariaLabel="Search deleted bin"
                  size="sm"
                  surface="surface-2"
                  count={
                    bq
                      ? {
                          shown: fEntries.length + fStmts.length + fNotes.length,
                          total:
                            deletedEntries.length + deletedStatements.length + deletedNotes.length,
                        }
                      : undefined
                  }
                />
                <div className="flex flex-col gap-2">
                  {fEntries.map((e) => {
                    const entryKind = db.kinds.find((k) => k.id === e.kindId);
                    return (
                      <div
                        key={e.id}
                        className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs"
                      >
                        <div className="min-w-0 pr-3">
                          <span className="font-semibold text-[var(--text)]">Entry: {e.name}</span>
                          {entryKind && (
                            <span className="ml-2 text-[11px] text-[var(--muted)]">
                              ({entryKind.name}
                              {entryKind.deletedAt ? ' — Kind will also be restored' : ''})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreEntry(e.id)}
                          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      </div>
                    );
                  })}
                  {fStmts.map((s) => (
                    <div
                      key={s.statementId}
                      className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs"
                    >
                      <div className="min-w-0 pr-3">
                        <span className="font-semibold tabular-nums text-[var(--muted)] mr-2">
                          {formatUnitLabel(story.vocabulary.unitShort, s.chapter)}
                        </span>
                        <span className="font-mono text-[var(--text)]">{s.formulaText}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRestoreStatement(s.statementId)}
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                  {fNotes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-xs"
                    >
                      <span className="truncate text-[var(--text)] pr-3">Note: {n.text}</span>
                      <button
                        type="button"
                        onClick={() => onRestoreNote(n.id)}
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                  {fEntries.length + fStmts.length + fNotes.length === 0 && (
                    <div className="py-6 text-center text-xs text-[var(--muted)]">
                      No deleted items match “{binSearchQuery}”.
                    </div>
                  )}
                </div>
              </div>
              );
            })()}
          </div>
        </div>
          </StudioAccordionSection>
        </div>
        );
      })()}

      {/* ==================== 4. INTERFACE HUB ==================== */}
      {hub === 'interface' && (() => {
        const appKeys = ['app:theme', 'app:motion', 'interface:nav', 'app:arrow', 'app:android'];
        const allAppOpen = appKeys.every((k) => isSectionOpen(k));
        const normalizedMotion = normalizeMotionSettings(db.settings.motion);
        return (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[var(--muted)]">
              Theme, palettes, typography, motion feel, navigation tabs, and quick overlays.
            </span>
            <button
              type="button"
              onClick={() => setGroupOpen(appKeys, !allAppOpen)}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {allAppOpen ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          <StudioAccordionSection
            emoji="🎨"
            title="Theme, Palettes & Visual Style"
            subtitle="Light/Sepia/Dark themes, story palettes, accent color, corners & typography"
            meta={`${db.settings.theme} · ${db.settings.colorVibrancy ?? 'balanced'} · ${db.settings.density ?? 'comfortable'}`}
            open={isSectionOpen('app:theme')}
            onToggle={(next) => toggleSection('app:theme', next)}
          >
            {onApplyStoryPalette ? (
              <StoryAppearancePanel
                story={story}
                kinds={kinds}
                relationTypes={relationTypes}
                maps={maps}
                settings={db.settings}
                onUpdateSettings={onUpdateSettings}
                onUpdateStory={onUpdateStory}
                onApplyStoryPalette={onApplyStoryPalette}
                onAutoStyleRelationsSemantic={onAutoStyleRelationsSemantic}
              />
            ) : null}

            {/* UI Corner Shape Customization */}
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
              <span className="font-semibold text-[var(--text)]">Card & Control Form</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['sharp', 'Sharp', 'rounded-sm'],
                    ['balanced', 'Balanced', 'rounded-xl'],
                    ['soft', 'Soft', 'rounded-2xl'],
                  ] as Array<['sharp' | 'balanced' | 'soft', string, string]>
                ).map(([styleVal, label, previewCls]) => {
                  const active = (db.settings.cornerStyle ?? 'balanced') === styleVal;
                  return (
                    <button
                      key={styleVal}
                      type="button"
                      onClick={() => onUpdateSettings({ cornerStyle: styleVal })}
                      className={`flex flex-col items-center gap-1.5 border p-2.5 text-xs font-semibold transition-colors cursor-pointer ${previewCls} ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <span
                        className={`h-4 w-8 border-2 border-current opacity-70 ${previewCls}`}
                      />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* UI Density Customization */}
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
              <span className="font-semibold text-[var(--text)]">Information Density</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['comfortable', 'Comfortable', 'Relaxed spacing for casual reading'],
                    ['compact', 'Compact', 'Tighter layout for large stories'],
                  ] as Array<['comfortable' | 'compact', string, string]>
                ).map(([densityVal, label, desc]) => {
                  const active = (db.settings.density ?? 'comfortable') === densityVal;
                  return (
                    <button
                      key={densityVal}
                      type="button"
                      onClick={() => onUpdateSettings({ density: densityVal })}
                      className={`flex flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <span className="font-semibold">{label}</span>
                      <span className="text-[10px] opacity-80">{desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography / Font Style Customization */}
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
              <span className="font-semibold text-[var(--text)]">Typography Style</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['editorial', 'Editorial', 'Serif headings'],
                    ['modern', 'Modern', 'Clean sans'],
                    ['mono', 'Archival', 'Monospace'],
                  ] as Array<['editorial' | 'modern' | 'mono', string, string]>
                ).map(([fontVal, label, desc]) => {
                  const active = (db.settings.fontStyle ?? 'editorial') === fontVal;
                  return (
                    <button
                      key={fontVal}
                      type="button"
                      onClick={() => onUpdateSettings({ fontStyle: fontVal })}
                      className={`flex flex-col items-center gap-0.5 rounded-xl border p-2.5 text-center transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <span className="font-semibold">{label}</span>
                      <span className="text-[10px] opacity-80">{desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--text)] cursor-pointer">
              <div>
                <div className="font-semibold">Show future entries dimmed</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Keep off for strict spoiler protection ahead of your reading chapter.
                </div>
              </div>
              <input
                type="checkbox"
                checked={db.settings.showFutureEntries}
                onChange={(e) => onUpdateSettings({ showFutureEntries: e.target.checked })}
                className="accent-[var(--accent)]"
              />
            </label>
          </StudioAccordionSection>

          <StudioAccordionSection
            emoji="✨"
            title="Motion & Feel"
            subtitle="Animation intensity, pace, per-area switches, haptics & interactive sandbox"
            meta={`${MOTION_PRESETS[normalizedMotion.level].shortLabel} · ${normalizedMotion.speed}`}
            open={isSectionOpen('app:motion')}
            onToggle={(next) => toggleSection('app:motion', next)}
          >
            <MotionSettingsPanel
              motion={db.settings.motion}
              onChange={(nextMotion) => onUpdateSettings({ motion: nextMotion })}
            />
          </StudioAccordionSection>

          <StudioAccordionSection
            emoji="⚡"
            title="Floating Quick-Capture Arrow"
            subtitle="Customize form, size, color, transparency & edge dock"
            meta={
              db.settings.floatingArrowEnabled
                ? `On · ${db.settings.floatingArrowSide} · ${Math.round(db.settings.floatingArrowOpacity * 100)}%`
                : 'Off'
            }
            open={isSectionOpen('app:arrow')}
            onToggle={(next) => toggleSection('app:arrow', next)}
          >
            <p className="text-xs text-[var(--muted)] -mt-1 leading-relaxed">
              Docks along the screen edge for fast logging while reading. Inside the Android APK, it floats above other apps like your e-reader with the exact same shape, size, color, and visibility.
            </p>

            {/* Live Edge Handle Preview */}
            {(() => {
              const previewSide = db.settings.floatingArrowSide;
              const previewShape = db.settings.floatingArrowShape ?? 'tab';
              const previewSize = db.settings.floatingArrowSize ?? 'md';
              const previewColor = db.settings.floatingArrowColor ?? '';
              const previewOpacity = db.settings.floatingArrowOpacity;
              const previewVisuals = getFloatingArrowHandleStyle({
                side: previewSide,
                shape: previewShape,
                size: previewSize,
                color: previewColor,
                opacity: previewOpacity,
              });
              return (
                <div className="relative h-24 rounded-xl border border-[var(--border)] bg-[var(--canvas)] overflow-hidden flex items-center justify-center">
                  {/* Subtle reading-page mock lines behind arrow so transparency is immediately clear */}
                  <div className="pointer-events-none select-none w-3/4 space-y-2 opacity-25">
                    <div className="h-2 w-full rounded bg-[var(--ink-muted)]" />
                    <div className="h-2 w-5/6 rounded bg-[var(--ink-muted)]" />
                    <div className="h-2 w-4/5 rounded bg-[var(--ink-muted)]" />
                    <div className="h-2 w-2/3 rounded bg-[var(--ink-muted)]" />
                  </div>
                  <div className="absolute bottom-1.5 left-2.5 text-[10px] font-mono-code text-[var(--muted)]">
                    Live preview · {previewOpacity <= 0.01 ? 'Stealth (0% — still tappable)' : `${Math.round(previewOpacity * 100)}% visible`}
                  </div>
                  <div
                    aria-hidden="true"
                    style={previewVisuals.style}
                    className={`absolute top-1/2 -translate-y-1/2 ${previewVisuals.className}`}
                  >
                    {previewSide === 'right' ? (
                      <ChevronLeft className={previewVisuals.iconClassName} />
                    ) : (
                      <ChevronRight className={previewVisuals.iconClassName} />
                    )}
                  </div>
                </div>
              );
            })()}

            <label className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--text)] cursor-pointer">
              <span className="font-semibold">Show draggable edge arrow</span>
              <input
                type="checkbox"
                checked={db.settings.floatingArrowEnabled}
                onChange={(e) => onUpdateSettings({ floatingArrowEnabled: e.target.checked })}
                className="accent-[var(--accent)]"
              />
            </label>

            {/* Dock Side */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onUpdateSettings({ floatingArrowSide: 'left' })}
                className={`rounded-xl border py-2 font-semibold cursor-pointer ${
                  db.settings.floatingArrowSide === 'left'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                Dock Left Edge
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ floatingArrowSide: 'right' })}
                className={`rounded-xl border py-2 font-semibold cursor-pointer ${
                  db.settings.floatingArrowSide === 'right'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                Dock Right Edge
              </button>
            </div>

            {/* Form / Shape Selector */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[var(--muted)]">
                <span className="font-medium text-[var(--text)]">Form / Shape</span>
                <span className="text-[11px]">
                  {FLOATING_ARROW_SHAPES.find((s) => s.id === (db.settings.floatingArrowShape ?? 'tab'))?.desc}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {FLOATING_ARROW_SHAPES.map((opt) => {
                  const active = (db.settings.floatingArrowShape ?? 'tab') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ floatingArrowShape: opt.id })}
                      className={`rounded-lg border px-1.5 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector */}
            <div className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--text)]">Size</span>
              <div className="grid grid-cols-4 gap-1.5">
                {FLOATING_ARROW_SIZES.map((opt) => {
                  const active = (db.settings.floatingArrowSize ?? 'md') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ floatingArrowSize: opt.id })}
                      className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Selector */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--text)]">Color</span>
                <span className="font-mono-code text-[11px] text-[var(--muted)]">
                  {db.settings.floatingArrowColor || 'Theme default'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ floatingArrowColor: '' })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    !db.settings.floatingArrowColor
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                  }`}
                >
                  Theme
                </button>
                {FLOATING_ARROW_COLOR_SWATCHES.map((sw) => {
                  const active =
                    (db.settings.floatingArrowColor ?? '').toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => onUpdateSettings({ floatingArrowColor: sw.hex })}
                      title={sw.label}
                      aria-label={`Set floating arrow color to ${sw.label}`}
                      style={{ backgroundColor: sw.hex }}
                      className={`h-7 w-7 rounded-lg border-2 transition-transform cursor-pointer ${
                        active
                          ? 'border-[var(--ink)] scale-110 ring-2 ring-[var(--accent)]/40'
                          : 'border-white/40 hover:scale-105'
                      }`}
                    />
                  );
                })}
                <label
                  title="Pick any custom color"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] cursor-pointer"
                >
                  <input
                    type="color"
                    value={db.settings.floatingArrowColor || '#4F46E5'}
                    onChange={(e) => onUpdateSettings({ floatingArrowColor: e.target.value.toUpperCase() })}
                    aria-label="Custom floating arrow color"
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  Custom
                </label>
              </div>
            </div>

            {/* Transparency / Visibility Slider (0% stealth invisible -> 100% solid deep) */}
            <div className="flex flex-col gap-1.5 text-xs">
              <div className="flex justify-between text-[var(--muted)]">
                <span className="font-medium text-[var(--text)]">Visibility / Transparency</span>
                <span className="font-mono-code tabular-nums text-[var(--accent)] font-semibold">
                  {Math.round(db.settings.floatingArrowOpacity * 100)}%
                  {db.settings.floatingArrowOpacity <= 0.01 ? ' (Invisible)' : ''}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                aria-label="Floating arrow visibility"
                value={db.settings.floatingArrowOpacity}
                onChange={(e) =>
                  onUpdateSettings({ floatingArrowOpacity: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                {[
                  { label: '0% Stealth', val: 0 },
                  { label: '25% Faint', val: 0.25 },
                  { label: '60% Soft', val: 0.6 },
                  { label: '100% Deep', val: 1 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateSettings({ floatingArrowOpacity: preset.val })}
                    className={`rounded-md border px-2 py-0.5 font-medium cursor-pointer ${
                      Math.abs(db.settings.floatingArrowOpacity - preset.val) < 0.02
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--text)] cursor-pointer">
              <span className="font-semibold">Compact capture drawer</span>
              <input
                type="checkbox"
                checked={db.settings.floatingArrowCompact}
                onChange={(e) => onUpdateSettings({ floatingArrowCompact: e.target.checked })}
                className="accent-[var(--accent)]"
              />
            </label>

          </StudioAccordionSection>

          <ShortcutRolesEditor
            story={story}
            kinds={kinds}
            activeRelations={activeRelations}
            onUpdateStory={onUpdateStory}
            onOpenCaptureCreateKind={onOpenCaptureCreateKind}
            onOpenCaptureWithRelation={onOpenCaptureWithRelation}
            mobileNavOpen={isSectionOpen('interface:nav')}
            onToggleMobileNav={(next) => toggleSection('interface:nav', next)}
            renderMode="nav"
          />

          <StudioAccordionSection
            emoji="📱"
            title="Android System-Wide Overlay"
            subtitle="Floating overlay bubble inside the companion Android shell"
            meta="Free shell"
            open={isSectionOpen('app:android')}
            onToggle={(next) => toggleSection('app:android', next)}
          >
            <AndroidOverlayCard />
          </StudioAccordionSection>
        </div>
        );
      })()}
    </div>
  );
}

function AndroidOverlayCard() {
  const [status, setStatus] = useState(() => getAndroidOverlayStatus());
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    const refresh = () => setStatus(getAndroidOverlayStatus());
    const onMessage = (e: MessageEvent) => {
      if (e.data && typeof e.data === 'object' && e.data.type === 'chronicle-overlay-collapse') {
        setPreviewOpen(false);
      }
    };
    window.addEventListener(ANDROID_OVERLAY_STATE_EVENT, refresh);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener(ANDROID_OVERLAY_STATE_EVENT, refresh);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const bridge = getAndroidBridge();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
          <Smartphone className="h-4 w-4" />
        </div>
        <p className="text-xs text-[var(--muted)]">
          {status.isNative
            ? `Running natively in Chronicle Android ${status.appVersion ?? ''}`
            : 'Float the edge arrow above Kindle, Mihon, or any Android e-reader · $0 local storage'}
        </p>
      </div>

      {status.isNative ? (
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-[var(--text)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
              Draw over other apps
            </span>
            <span
              className={`font-semibold ${
                status.hasPermission ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
              }`}
            >
              {status.hasPermission ? 'Granted' : 'Needed'}
            </span>
          </div>

          {!status.hasPermission ? (
            <button
              type="button"
              onClick={() => bridge?.requestOverlayPermission?.()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 font-semibold text-white hover:opacity-95"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Grant &ldquo;Draw Over Apps&rdquo; Permission
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (status.isRunning) {
                  bridge?.stopOverlay?.();
                } else {
                  bridge?.startOverlay?.();
                }
                window.setTimeout(() => setStatus(getAndroidOverlayStatus()), 300);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold ${
                status.isRunning
                  ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                  : 'bg-[var(--accent)] text-white hover:opacity-95'
              }`}
            >
              {status.isRunning ? (
                <>
                  <Square className="h-3.5 w-3.5" />
                  Stop System Floating Arrow
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Start System Floating Arrow
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/github-repo.zip"
              download="chronicle-github-repo.zip"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 font-semibold text-white hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              Download Full GitHub Repo (.zip)
            </a>
            <a
              href="/api/android-shell.zip"
              download="chronicle-android-shell.zip"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              Android Shell Only (.zip)
            </a>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview Overlay Window
            </button>
          </div>

          <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--muted)] leading-relaxed">
            <li>
              Push this repo to GitHub (via AI Studio GitHub export or by uploading the <strong>Full GitHub Repo (.zip)</strong> above).
            </li>
            <li>
              Free GitHub Actions automatically builds <code className="font-mono text-[var(--text)]">Chronicle-Android.apk</code> and publishes it under your repo&apos;s <strong>Releases</strong> (and <strong>Actions → Artifacts</strong>).
            </li>
            <li>
              Download and install <code className="font-mono text-[var(--text)]">Chronicle-Android.apk</code> on your phone, enable <em>Display over other apps</em>, and tap the floating arrow over any e-reader.
            </li>
          </ol>
        </div>
      )}

      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="flex flex-col w-full max-w-[390px] h-[580px] max-h-[86vh] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between bg-[#1E1B4B] px-3 py-2 text-xs text-white">
              <span className="font-medium">⋮⋮ Android Overlay Preview (?overlay=1)</span>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded p-1 hover:bg-white/15"
                aria-label="Close overlay preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              src="/?overlay=1"
              title="Chronicle Android Overlay Window Preview"
              className="flex-1 w-full border-0 bg-[var(--surface)]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
