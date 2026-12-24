import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  ExternalLink,
  FileText,
  GripVertical,
  HelpCircle,
  Layers,
  Link2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Unlink,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Diagnostic,
  Entry,
  ExecutionPlan,
  Kind,
  KindField,
  OpSource,
  QuickFix,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import {
  createId,
  formatChapterSpan,
  formatReference,
  formatUnitLabel,
  normalizeName,
  quoteString,
} from '../engine/normalize';
import { compileFormulas } from '../engine/formulaEngine';
import { FUNCTION_MAP, FUNCTION_REGISTRY } from '../engine/registry';
import {
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import {
  buildBatchDiscoveryFormulas,
  formatFormulaValueToken,
  getEntryActiveRelationSummaries,
  type BatchEntryDraft,
  type BatchLinkDraft,
} from '../engine/workspaceHelpers';
import { ClickableFormulaText } from './ClickableFormulaText';
import { EntryAvatar, KindIcon } from './KindIcon';
import { KindFieldsEditor } from './KindFieldsEditor';
import { CapturePresetEditor, CapturePresetRunner } from './CapturePresetPanel';
import {
  MiniKindEditorModal,
  MiniRelationEditorModal,
  type MiniRelationSaveOptions,
} from './MiniStudioModals';
import { DuplicateNameHint, SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';
import { usePersistentState } from '../hooks/usePersistentState';
import { PRESET_COLORS, type CapturePreset } from '../utils/capturePresets';
import { extractActiveBulkSegment } from '../utils/entryMatchHelpers';
import { getLocationKindIds, getTimelineKinds } from '../utils/kindCapabilities';
import { isOrganicTriggerEnabled, type OrganicActions } from '../utils/organicResolver';
import {
  buildEnhancedBatchFormulas,
  type EnhancedBatchSceneContext,
} from '../utils/batchDiscoveryBuilder';
import {
  filterActiveLinksForCapture,
  filterAndGroupCaptureActions,
  getCompleteCaptureCatalog,
  selectCaptureActiveLinks,
} from '../utils/captureLayoutHelpers';
import { mergeLegacyPresets, readLegacyLocalPresets } from '../utils/presetMigration';

interface StagedItem {
  id: string;
  formula: string;
  summary: string;
  certainty: 'confirmed' | 'suspected';
}

interface InlineInitConn {
  id: string;
  relationTypeId: string;
  targetEntryId: string;
  role: string;
}

export interface CaptureSurfaceProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: import('../types/chronicle').MediaItem[];
  index: CompiledStoryIndex;
  initialEntryId?: string | null;
  initialFormula?: string;
  initialChapter?: UnitNumber;
  initialMode?: 'tap' | 'batch' | 'text';
  initialNewKindId?: string | null;
  initialRelationId?: string | null;
  initialBatchEntryIds?: string[] | null;
  initialPresetId?: string | null;
  capturePresets?: CapturePreset[];
  onSaveCapturePresets?: (presets: CapturePreset[]) => void;
  draftText?: string;
  onDraftChange?: (text: string) => void;
  recentFormulas?: string[];
  compactMode?: boolean;
  editingStatement?: {
    statementId: string;
    formulaText: string;
    chapter: UnitNumber;
  } | null;
  onApplyPlan: (
    plan: ExecutionPlan,
    source: OpSource,
    options?: { replaceStatementId?: string; autoAcknowledgeRelations?: boolean },
  ) => void;
  onSaveQuickNote?: (text: string, chapter: UnitNumber) => void;
  onCreateRelationInline?: (params: {
    name: string;
    directed: boolean;
    color: string;
    roleLabel?: string;
  }) => RelationType;
  onLinkIdentity?: (params: {
    sourceEntryId: string;
    targetEntryId: string | null;
    newName?: string;
    newKindId?: string;
    chapter: UnitNumber;
  }) => void;
  onAssignRole?: (
    role: 'membership' | 'ownership' | 'location' | 'participation',
    relId: string,
  ) => void;
  onEnableFeature?: (feature: keyof Story['features']) => void;
  onPeekEntry?: (entryId: string) => void;
  onOpenEntry?: (entryId: string) => void;
  onOpenPortraitModal?: (entryId: string, chapter: UnitNumber) => void;
  onClose?: () => void;
  onDone?: () => void;
  organicActions?: OrganicActions;
}

type ActiveAction =
  | { type: 'field'; field: KindField }
  | { type: 'relation'; rel: RelationType }
  | { type: 'multi_fields' }
  | { type: 'rename' }
  | { type: 'alias' }
  | { type: 'desc' }
  | { type: 'quote' }
  | { type: 'note' }
  | { type: 'event' }
  | null;

function makeEmptyBatchDraft(kindId: string): BatchEntryDraft {
  return {
    tempId: createId('bd'),
    isExisting: false,
    kindId,
    name: '',
    description: '',
    aliases: [],
    fields: {},
    entryFieldRefs: {},
    suspected: false,
  };
}

export function CaptureSurface({
  story,
  kinds,
  relationTypes,
  entries,
  media = [],
  index,
  initialEntryId = null,
  initialFormula = '',
  initialChapter,
  initialMode = 'tap',
  initialNewKindId = null,
  initialRelationId = null,
  initialBatchEntryIds = null,
  initialPresetId = null,
  capturePresets: capturePresetsProp,
  onSaveCapturePresets,
  draftText = '',
  onDraftChange,
  recentFormulas = [],
  compactMode = false,
  editingStatement = null,
  onApplyPlan,
  onSaveQuickNote,
  onCreateRelationInline,
  onAssignRole,
  onEnableFeature,
  onPeekEntry,
  onOpenPortraitModal,
  organicActions,
  onClose,
  onDone,
}: CaptureSurfaceProps) {
  const defaultKindId = kinds.find((k) => !k.isTimeline)?.id ?? kinds[0]?.id ?? '';

  const [miniKindModal, setMiniKindModal] = useState<{ sigil: string } | null>(null);
  const [miniRelModal, setMiniRelModal] = useState<{ name: string } | null>(null);
  const [addPhraseRelId, setAddPhraseRelId] = useState('');

  const [mode, setMode] = useState<'tap' | 'batch' | 'text'>(
    editingStatement ? 'text' : initialFormula ? 'text' : initialMode,
  );
  const [chapter, setChapter] = useState<UnitNumber>(
    editingStatement?.chapter ??
      initialChapter ??
      (story.liveFollow ? Math.max(index.maxChapter, story.readingChapter) : story.viewChapter),
  );
  const [editingChapter, setEditingChapter] = useState(false);
  const [chapterDraft, setChapterDraft] = useState(String(chapter));

  // Tap mode: subject selection & kind filter
  const [subjectId, setSubjectId] = useState<string | null>(initialEntryId);
  const [subjectKindFilter, setSubjectKindFilter] = useState<string>('');
  const [subjectQuery, setSubjectQuery] = useState('');
  const [tapPresetSearch, setTapPresetSearch] = useState('');

  // Tap mode: Kind-adapted New Entry Builder
  const [showNewEntryInline, setShowNewEntryInline] = useState(false);
  const [newEntryKindId, setNewEntryKindId] = useState<string>(defaultKindId);
  const [newEntryName, setNewEntryName] = useState('');
  const [newEntryDesc, setNewEntryDesc] = useState('');
  const [newEntryAliasesText, setNewEntryAliasesText] = useState('');
  const [newEntryFields, setNewEntryFields] = useState<Record<string, string>>({});
  const [newEntryFieldRefs, setNewEntryFieldRefs] = useState<Record<string, string>>({});
  const [newEntryConns, setNewEntryConns] = useState<InlineInitConn[]>([]);
  const [newEntrySuspected, setNewEntrySuspected] = useState(false);

  // Tap mode: active action state
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [actionValue, setActionValue] = useState('');
  const [actionRole, setActionRole] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [actionTargetQuery, setActionTargetQuery] = useState('');
  const [actionSelectedTargetId, setActionSelectedTargetId] = useState<string | null>(null);
  const [actionNewTargetKindId, setActionNewTargetKindId] = useState<string>(defaultKindId);
  const [actionSuspected, setActionSuspected] = useState(false);
  const [multiFieldValues, setMultiFieldValues] = useState<Record<string, string>>({});
  const [multiFieldRefs, setMultiFieldRefs] = useState<Record<string, string>>({});
  const [actionChoiceQuery, setActionChoiceQuery] = useState('');
  const [tapActionQuery, setTapActionQuery] = useState('');
  const [tapShowAllActions, setTapShowAllActions] = useState(false);
  const [activeLinksOpen, setActiveLinksOpen] = useState(false);
  const [activeLinksQuery, setActiveLinksQuery] = useState('');
  const [renameKeepAlias, setRenameKeepAlias] = useState(true);
  const tapActionPanelRef = useRef<HTMLDivElement | null>(null);

  // Tap mode: event builder
  const [eventKindId, setEventKindId] = useState<string>('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventTimeLabel, setEventTimeLabel] = useState('');
  const [eventParticipantIds, setEventParticipantIds] = useState<string[]>([]);
  const [eventParticipantQuery, setEventParticipantQuery] = useState('');
  const [eventPlaceId, setEventPlaceId] = useState<string | null>(null);

  useEffect(() => {
    setActionChoiceQuery('');
    setEventParticipantQuery('');
  }, [activeAction]);

  useEffect(() => {
    setTapActionQuery('');
    setActiveLinksQuery('');
  }, [subjectId]);

  // Tap mode: Custom user-defined Capture Presets (DB-persisted via story.capturePresets with legacy fallback)
  const [localFallbackPresets, setLocalFallbackPresets] = usePersistentState<CapturePreset[]>(
    `chronicle.capture.presets.${story.id}`,
    [],
  );
  const capturePresets = useMemo(
    () =>
      onSaveCapturePresets
        ? capturePresetsProp ?? story.capturePresets ?? []
        : localFallbackPresets,
    [capturePresetsProp, localFallbackPresets, onSaveCapturePresets, story.capturePresets],
  );
  const updateCapturePresets = (updater: (prev: CapturePreset[]) => CapturePreset[]) => {
    const next = updater(capturePresets);
    if (onSaveCapturePresets) {
      onSaveCapturePresets(next);
    } else {
      setLocalFallbackPresets(next);
    }
  };

  // One-time legacy localStorage preset migration into story DB when handler is provided
  const migratedStoryRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onSaveCapturePresets || migratedStoryRef.current === story.id) return;
    migratedStoryRef.current = story.id;
    const legacy = readLegacyLocalPresets(story.id);
    if (legacy.length === 0) return;
    const { merged, hadLegacyAdditions } = mergeLegacyPresets(story.capturePresets ?? [], legacy);
    if (hadLegacyAdditions) {
      onSaveCapturePresets(merged);
    }
  }, [onSaveCapturePresets, story.capturePresets, story.id]);

  const [showPresetEditor, setShowPresetEditor] = useState(false);
  const [editingPreset, setEditingPreset] = useState<CapturePreset | null>(null);
  const [runningPresetId, setRunningPresetId] = useState<string | null>(null);
  const [activeNewEntryPresetId, setActiveNewEntryPresetId] = useState<string | null>(null);

  // Tap mode: Quick Connect (any entry -> relation -> any entry, with inline relation creation)
  const [showQuickConnect, setShowQuickConnect] = useState(Boolean(initialRelationId));
  const [qcFromId, setQcFromId] = useState<string>(initialEntryId ?? '');
  const [qcFromQuery, setQcFromQuery] = useState('');
  const [qcRelId, setQcRelId] = useState<string>(initialRelationId ?? '');
  const [qcToId, setQcToId] = useState<string>('');
  const [qcToQuery, setQcToQuery] = useState('');
  const [qcRole, setQcRole] = useState('');
  const [qcNote, setQcNote] = useState('');
  const [qcSuspected, setQcSuspected] = useState(false);
  const [qcAddingRel, setQcAddingRel] = useState(false);
  const [qcNewRelName, setQcNewRelName] = useState('');
  const [qcNewRelDirected, setQcNewRelDirected] = useState(true);
  const [qcNewRelColor, setQcNewRelColor] = useState('#4F46E5');

  // Tap mode: staging tray
  const [staged, setStaged] = useState<StagedItem[]>([]);
  const [showStagedFormulas, setShowStagedFormulas] = useState(false);

  // Batch mode state (Large-Scale Connected Discovery Builder)
  const [batchDrafts, setBatchDrafts] = useState<BatchEntryDraft[]>(() => [
    makeEmptyBatchDraft(defaultKindId),
  ]);
  const [batchExpandedIds, setBatchExpandedIds] = useState<Set<string>>(new Set());
  const [batchLinks, setBatchLinks] = useState<BatchLinkDraft[]>([]);
  const [batchSceneOpen, setBatchSceneOpen] = useState(false);
  const [batchScene, setBatchScene] = useState<EnhancedBatchSceneContext>({
    eventKindId: null,
    eventTitle: '',
    eventTimeLabel: '',
    eventPlaceRef: null,
    sharedLinkRelationId: null,
    sharedLinkTargetRef: null,
    sharedLinkRole: '',
  });
  const [quickBulkKindId, setQuickBulkKindId] = useState<string>(defaultKindId);
  const [quickBulkNames, setQuickBulkNames] = useState('');
  const [includeExistingId, setIncludeExistingId] = useState('');

  // Text mode state
  const [textValue, setTextValue] = useState(
    editingStatement?.formulaText ?? (initialFormula || draftText || ''),
  );
  const [cursorPos, setCursorPos] = useState<number>(
    (editingStatement?.formulaText ?? (initialFormula || draftText || '')).length,
  );
  const [acknowledgedRelations, setAcknowledgedRelations] = useState<Set<string>>(new Set());
  const [showSignatureHelp, setShowSignatureHelp] = useState(false);
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [autocompleteIdx, setAutocompleteIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editingStatement) {
      setMode('text');
      setChapter(editingStatement.chapter);
      setChapterDraft(String(editingStatement.chapter));
      setTextValue(editingStatement.formulaText);
      setCursorPos(editingStatement.formulaText.length);
    }
  }, [editingStatement]);

  useEffect(() => {
    if (!editingStatement && initialFormula) {
      setMode('text');
      setTextValue(initialFormula);
      setCursorPos(initialFormula.length);
    }
  }, [initialFormula, editingStatement]);

  useEffect(() => {
    if (initialEntryId) {
      setSubjectId(initialEntryId);
    }
  }, [initialEntryId]);

  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;

  useEffect(() => {
    if (!editingStatement && !initialFormula && mode === 'text' && textValue !== draftText) {
      onDraftChangeRef.current?.(textValue);
    }
  }, [textValue, draftText, mode, editingStatement, initialFormula]);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const visibleSnapshots = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, chapter, {
        showFuture: true,
      }),
    [index, entries, kinds, chapter],
  );

  const activeLinksAtChapter = useMemo(
    () => getActiveLinks(index, chapter),
    [index, chapter],
  );

  const subjectEntry = useMemo(
    () => entries.find((e) => e.id === subjectId && e.deletedAt === null) ?? null,
    [entries, subjectId],
  );
  const subjectKind = subjectEntry ? kindsById.get(subjectEntry.kindId) ?? null : null;
  const subjectDisplayName = useMemo(
    () =>
      subjectEntry
        ? getEntryNameAt(index, entriesById, subjectEntry.id, chapter) || subjectEntry.name
        : '',
    [index, entriesById, subjectEntry, chapter],
  );
  const subjectSnapshot = useMemo(
    () =>
      subjectEntry
        ? getEntrySnapshot(index, entriesById, kindsById, subjectEntry.id, chapter, {
            showFuture: true,
          })
        : null,
    [index, entriesById, kindsById, subjectEntry, chapter],
  );

  const subjectActiveLinks = useMemo(() => {
    if (!subjectEntry) return [];
    return selectCaptureActiveLinks(
      getEntryActiveRelationSummaries(
        index,
        subjectEntry.id,
        chapter,
        entriesById,
        kindsById,
        relsById,
        activeLinksAtChapter,
      ),
    );
  }, [index, subjectEntry, chapter, entriesById, kindsById, relsById, activeLinksAtChapter]);

  const filteredSubjectActiveLinks = useMemo(
    () =>
      filterActiveLinksForCapture(
        subjectActiveLinks,
        activeLinksQuery,
        (entryId, fallback) => getEntryNameAt(index, entriesById, entryId, chapter) || fallback,
      ),
    [subjectActiveLinks, activeLinksQuery, index, entriesById, chapter],
  );

  // Recent entries sorted by lastSeen desc (respecting Kind filter)
  const recentEntries = useMemo(() => {
    return [...visibleSnapshots]
      .filter((s) => !subjectKindFilter || s.entry.kindId === subjectKindFilter)
      .sort((a, b) => b.lastSeen - a.lastSeen || a.entry.name.localeCompare(b.entry.name))
      .slice(0, compactMode ? 8 : 12);
  }, [visibleSnapshots, subjectKindFilter, compactMode]);

  // Filtered subject matches
  const subjectMatches = useMemo(() => {
    const q = normalizeName(subjectQuery);
    if (!q) return recentEntries;
    return visibleSnapshots
      .filter((s) => !subjectKindFilter || s.entry.kindId === subjectKindFilter)
      .filter((s) => {
        if (normalizeName(s.entry.name).includes(q)) return true;
        return s.aliases.some((a) => normalizeName(a.name).includes(q));
      })
      .slice(0, 12);
  }, [subjectQuery, subjectKindFilter, visibleSnapshots, recentEntries]);

  // Dynamic actions for chosen subject kind
  const subjectFields = useMemo(() => {
    if (!subjectKind) return [];
    return subjectKind.fields.filter((f) => !f.archived && f.showOnCapture);
  }, [subjectKind]);

  const subjectRelations = useMemo(() => {
    if (!subjectKind) return [];
    return relationTypes.filter(
      (r) =>
        !r.archived &&
        r.showOnCapture &&
        (r.allowedSourceKindIds.length === 0 || r.allowedSourceKindIds.includes(subjectKind.id)),
    );
  }, [subjectKind, relationTypes]);

  const formatEntryRef = (entry: Entry): string => {
    const k = kindsById.get(entry.kindId);
    return formatReference(k?.sigil ?? '', entry.name);
  };

  // Batch compiled lines (live!)
  const batchBuildResult = useMemo(() => {
    if (mode !== 'batch') return { items: [], missingEventTitle: false };
    return buildEnhancedBatchFormulas({
      drafts: batchDrafts,
      links: batchLinks,
      scene: batchSceneOpen ? batchScene : undefined,
      kinds,
      relationTypes,
      entries,
    });
  }, [mode, batchDrafts, batchLinks, batchSceneOpen, batchScene, kinds, relationTypes, entries]);

  const batchCompiledItems = batchBuildResult.items;

  // Clean mode switching (Tap/Batch -> Text hands off formulas seamlessly)
  const handleSwitchMode = (nextMode: 'tap' | 'batch' | 'text') => {
    if (nextMode === mode) return;
    if (nextMode === 'text') {
      if (mode === 'tap' && staged.length > 0) {
        const joined = staged.map((s) => s.formula).join('\n');
        setTextValue((prev) => (prev.trim() ? `${prev.trim()}\n${joined}` : joined));
        setStaged([]);
      } else if (mode === 'batch' && batchCompiledItems.length > 0) {
        const joined = batchCompiledItems.map((s) => s.formula).join('\n');
        setTextValue((prev) => (prev.trim() ? `${prev.trim()}\n${joined}` : joined));
      }
    }
    setMode(nextMode);
  };

  const pushStaged = (formula: string, summary: string, suspected = false) => {
    const finalFormula =
      suspected && !formula.trim().toLowerCase().startsWith('maybe ')
        ? `maybe ${formula}`
        : formula;
    setStaged((prev) => [
      ...prev,
      {
        id: createId('stg'),
        formula: finalFormula,
        summary: suspected ? `Theory: ${summary}` : summary,
        certainty: suspected ? 'suspected' : 'confirmed',
      },
    ]);
    setActiveAction(null);
    setActionValue('');
    setActionRole('');
    setActionNote('');
    setActionTargetQuery('');
    setActionSelectedTargetId(null);
    setActionSuspected(false);
  };

  // Instant 1-tap ladder Rank Up / Down
  const handleLadderStep = (field: KindField, delta: 1 | -1) => {
    if (!subjectEntry || !subjectSnapshot) return;
    const choices = field.choices;
    if (choices.length === 0) return;
    const currentVal = subjectSnapshot.fields[field.id]?.value ?? '';
    const currentIdx = choices.findIndex(
      (c) => normalizeName(c.value) === normalizeName(currentVal),
    );
    let nextIdx: number;
    if (currentIdx < 0) {
      nextIdx = field.direction === 'highest_first' ? choices.length - 1 : 0;
    } else {
      const step = field.direction === 'highest_first' ? -delta : delta;
      nextIdx = Math.max(0, Math.min(choices.length - 1, currentIdx + step));
    }
    const nextChoice = choices[nextIdx];
    if (!nextChoice || nextChoice.value === currentVal) return;

    const ref = formatEntryRef(subjectEntry);
    pushStaged(
      `${ref}.${field.id} = ${formatFormulaValueToken(nextChoice.value)}`,
      `${subjectEntry.name} · ${field.label}: ${currentVal || '—'} → ${nextChoice.label ?? nextChoice.value}`,
    );
  };

  // Stage Kind-Adapted New Entry (Entry + Aliases + Kind Fields + Initial Connections)
  const handleStageNewEntry = () => {
    const trimmedName = newEntryName.trim();
    const kind = kindsById.get(newEntryKindId) ?? kinds[0];
    if (!trimmedName || !kind) return;

    const draftTempId = createId('newent');
    const draft: BatchEntryDraft = {
      tempId: draftTempId,
      isExisting: false,
      kindId: kind.id,
      name: trimmedName,
      description: newEntryDesc.trim(),
      aliases: newEntryAliasesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      fields: newEntryFields,
      entryFieldRefs: newEntryFieldRefs,
      suspected: newEntrySuspected,
    };

    const initLinks: BatchLinkDraft[] = newEntryConns
      .filter((c) => c.relationTypeId && c.targetEntryId)
      .map((c) => ({
        id: c.id,
        fromRef: `tmp:${draftTempId}`,
        relationTypeId: c.relationTypeId,
        toRef: `ent:${c.targetEntryId}`,
        role: c.role,
        suspected: newEntrySuspected,
      }));

    const items = buildBatchDiscoveryFormulas({
      drafts: [draft],
      links: initLinks,
      kinds,
      relationTypes,
      entries,
    });

    if (items.length > 0) {
      setStaged((prev) => [
        ...prev,
        ...items.map((it) => ({
          id: createId('stg'),
          formula: it.formula,
          summary: it.summary,
          certainty: it.suspected ? ('suspected' as const) : ('confirmed' as const),
        })),
      ]);
    }

    setNewEntryName('');
    setNewEntryDesc('');
    setNewEntryAliasesText('');
    setNewEntryFields({});
    setNewEntryFieldRefs({});
    setNewEntryConns([]);
    setNewEntrySuspected(false);
    setShowNewEntryInline(false);
  };

  // Stage Multi-Field Edit on Selected Subject (only changed fields)
  const handleStageMultiFields = () => {
    if (!subjectEntry || !subjectKind || !subjectSnapshot) return;
    const ref = formatEntryRef(subjectEntry);
    const additions: StagedItem[] = [];

    for (const f of subjectKind.fields) {
      if (f.archived) continue;
      const prevVal = subjectSnapshot.fields[f.id]?.value ?? '';
      const nextVal = (multiFieldValues[f.id] ?? '').trim();
      const nextRef = (multiFieldRefs[f.id] ?? '').trim();

      if (f.type === 'list') {
        if (!nextVal) continue;
        const items = nextVal
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const it of items) {
          const formula = `${ref}.${f.id} += ${formatFormulaValueToken(it)}`;
          additions.push({
            id: createId('stg'),
            formula: actionSuspected ? `maybe ${formula}` : formula,
            summary: `${subjectEntry.name} + ${f.label}: ${it}`,
            certainty: actionSuspected ? 'suspected' : 'confirmed',
          });
        }
        continue;
      }

      if (f.type === 'entry') {
        if (!nextVal || nextVal === prevVal) continue;
        const targetKind = f.entryKindId ? kindsById.get(f.entryKindId) : undefined;
        const token =
          nextRef ||
          (targetKind ? formatReference(targetKind.sigil, nextVal) : formatFormulaValueToken(nextVal));
        const formula = `${ref}.${f.id} = ${token}`;
        additions.push({
          id: createId('stg'),
          formula: actionSuspected ? `maybe ${formula}` : formula,
          summary: `${subjectEntry.name} · ${f.label} → ${nextVal}`,
          certainty: actionSuspected ? 'suspected' : 'confirmed',
        });
        continue;
      }

      if (nextVal && nextVal !== prevVal) {
        const formula = `${ref}.${f.id} = ${formatFormulaValueToken(nextVal)}`;
        additions.push({
          id: createId('stg'),
          formula: actionSuspected ? `maybe ${formula}` : formula,
          summary: `${subjectEntry.name} · ${f.label} → ${nextVal}`,
          certainty: actionSuspected ? 'suspected' : 'confirmed',
        });
      }
    }

    if (additions.length > 0) {
      setStaged((prev) => [...prev, ...additions]);
    }
    setActiveAction(null);
    setActionSuspected(false);
  };

  // Commit active sub-action panel to staging tray
  const handleCommitAction = () => {
    if (!activeAction) return;
    if (activeAction.type === 'multi_fields') {
      handleStageMultiFields();
      return;
    }

    if (activeAction.type === 'event') {
      const t = eventTitle.trim();
      if (!t) return;
      const allTlKinds = getTimelineKinds(kinds);
      const chosenTl =
        (eventKindId ? allTlKinds.find((k) => k.id === eventKindId) : undefined) ?? allTlKinds[0];
      const eventArgs: string[] = [quoteString(t)];
      for (const pid of eventParticipantIds) {
        const pe = entries.find((e) => e.id === pid);
        if (pe) eventArgs.push(formatEntryRef(pe));
      }
      if (chosenTl) {
        eventArgs.push(`kind: ${quoteString(chosenTl.name)}`);
      }
      if (eventPlaceId) {
        const pl = entries.find((e) => e.id === eventPlaceId);
        if (pl) eventArgs.push(`at: ${formatEntryRef(pl)}`);
      }
      if (eventTimeLabel.trim()) {
        eventArgs.push(`time: ${quoteString(eventTimeLabel.trim())}`);
      }
      pushStaged(
        `EVENT(${eventArgs.join(', ')})`,
        `${chosenTl?.name ?? 'Event'} "${t}"`,
        actionSuspected,
      );
      setEventTitle('');
      setEventTimeLabel('');
      setEventParticipantIds([]);
      setEventPlaceId(null);
      return;
    }

    if (!subjectEntry) return;
    const ref = formatEntryRef(subjectEntry);

    if (activeAction.type === 'field') {
      const f = activeAction.field;
      if (f.type === 'entry') {
        if (actionSelectedTargetId) {
          const target = entries.find((e) => e.id === actionSelectedTargetId);
          if (target) {
            pushStaged(
              `${ref}.${f.id} = ${formatEntryRef(target)}`,
              `${subjectEntry.name} · ${f.label} → ${target.name}`,
              actionSuspected,
            );
            return;
          }
        }
        const typed = actionTargetQuery.trim() || actionValue.trim();
        if (!typed) return;
        const targetKind =
          (f.entryKindId ? kindsById.get(f.entryKindId) : undefined) ??
          kindsById.get(actionNewTargetKindId) ??
          kinds[0];
        if (!targetKind) return;
        const targetRef = formatReference(targetKind.sigil, typed);
        setStaged((prev) => [
          ...prev,
          {
            id: createId('stg'),
            formula: `NEW(${targetRef})`,
            summary: `New ${targetKind.name}: ${typed}`,
            certainty: 'confirmed',
          },
          {
            id: createId('stg'),
            formula: actionSuspected
              ? `maybe ${ref}.${f.id} = ${targetRef}`
              : `${ref}.${f.id} = ${targetRef}`,
            summary: `${subjectEntry.name} · ${f.label} → ${typed}`,
            certainty: actionSuspected ? 'suspected' : 'confirmed',
          },
        ]);
        setActiveAction(null);
        setActionTargetQuery('');
        setActionValue('');
        setActionSuspected(false);
        return;
      }

      const val = actionValue.trim();
      if (!val) return;
      if (f.type === 'list') {
        const items = val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const it of items) {
          pushStaged(
            `${ref}.${f.id} += ${formatFormulaValueToken(it)}`,
            `${subjectEntry.name} + ${f.label}: ${it}`,
            actionSuspected,
          );
        }
      } else {
        pushStaged(
          `${ref}.${f.id} = ${formatFormulaValueToken(val)}`,
          `${subjectEntry.name} · ${f.label} → ${val}`,
          actionSuspected,
        );
      }
      return;
    }

    if (activeAction.type === 'relation') {
      const rel = activeAction.rel;
      const phrase = rel.phrases[0] || rel.name;
      const existingTarget = entries.find((e) => e.id === actionSelectedTargetId);

      if (existingTarget) {
        const targetRef = formatEntryRef(existingTarget);
        const parts = [`${ref} ${phrase} ${targetRef}`];
        if (actionRole.trim()) parts.push(`as ${quoteString(actionRole.trim())}`);
        if (actionNote.trim()) parts.push(`note: ${quoteString(actionNote.trim())}`);
        pushStaged(
          parts.join(' '),
          `${subjectEntry.name} ${phrase} ${existingTarget.name}${actionRole.trim() ? ` (${actionRole.trim()})` : ''}`,
          actionSuspected,
        );
        return;
      }

      // Inline create & link if user typed a brand-new target name
      const newTargetName = actionTargetQuery.trim();
      if (!newTargetName) return;
      const allowedTargetKindId =
        rel.allowedTargetKindIds.length === 1
          ? rel.allowedTargetKindIds[0]
          : rel.allowedTargetKindIds.includes(actionNewTargetKindId)
            ? actionNewTargetKindId
            : rel.allowedTargetKindIds[0] ?? actionNewTargetKindId;
      const targetKind = kindsById.get(allowedTargetKindId) ?? kinds[0];
      if (!targetKind) return;
      const targetRef = formatReference(targetKind.sigil, newTargetName);
      const parts = [`${ref} ${phrase} ${targetRef}`];
      if (actionRole.trim()) parts.push(`as ${quoteString(actionRole.trim())}`);
      if (actionNote.trim()) parts.push(`note: ${quoteString(actionNote.trim())}`);
      const linkLine = actionSuspected ? `maybe ${parts.join(' ')}` : parts.join(' ');
      setStaged((prev) => [
        ...prev,
        {
          id: createId('stg'),
          formula: `NEW(${targetRef})`,
          summary: `New ${targetKind.name}: ${newTargetName}`,
          certainty: 'confirmed',
        },
        {
          id: createId('stg'),
          formula: linkLine,
          summary: `${subjectEntry.name} ${phrase} ${newTargetName}${actionRole.trim() ? ` (${actionRole.trim()})` : ''}`,
          certainty: actionSuspected ? 'suspected' : 'confirmed',
        },
      ]);
      setActiveAction(null);
      setActionTargetQuery('');
      setActionRole('');
      setActionNote('');
      setActionSuspected(false);
      return;
    }

    if (activeAction.type === 'rename') {
      const nextName = actionValue.trim();
      if (!nextName) return;
      const parts = [`RENAME(${ref}, ${quoteString(nextName)}`];
      if (actionNote.trim()) parts.push(`, note: ${quoteString(actionNote.trim())}`);
      parts.push(')');
      const renameFormula = actionSuspected ? `maybe ${parts.join('')}` : parts.join('');
      const currentName = subjectDisplayName || subjectEntry.name;
      const shouldKeepAlias =
        renameKeepAlias &&
        currentName.trim().length > 0 &&
        normalizeName(currentName) !== normalizeName(nextName);
      setStaged((prev) => [
        ...prev,
        {
          id: createId('stg'),
          formula: renameFormula,
          summary: `Update name: ${currentName} → ${nextName}`,
          certainty: actionSuspected ? 'suspected' : 'confirmed',
        },
        ...(shouldKeepAlias
          ? [
              {
                id: createId('stg'),
                formula: `ALIAS(${ref}, ${quoteString(currentName)})`,
                summary: `Keep "${currentName}" as alias`,
                certainty: 'confirmed' as const,
              },
            ]
          : []),
      ]);
      setActiveAction(null);
      setActionValue('');
      setActionNote('');
      setActionSuspected(false);
      return;
    }

    if (activeAction.type === 'alias') {
      if (!actionValue.trim()) return;
      const parts = [`ALIAS(${ref}, ${quoteString(actionValue.trim())}`];
      if (actionNote.trim()) parts.push(`, ctx: ${quoteString(actionNote.trim())}`);
      parts.push(')');
      pushStaged(
        parts.join(''),
        `${subjectDisplayName} also known as "${actionValue.trim()}"`,
        actionSuspected,
      );
      return;
    }

    if (activeAction.type === 'desc') {
      if (!actionValue.trim()) return;
      pushStaged(
        `${ref}: ${quoteString(actionValue.trim())}`,
        `Description for ${subjectEntry.name}`,
        actionSuspected,
      );
      return;
    }

    if (activeAction.type === 'quote') {
      if (!actionValue.trim()) return;
      pushStaged(
        `QUOTE(${ref}, ${quoteString(actionValue.trim())})`,
        `Quote from ${subjectEntry.name}`,
        false,
      );
      return;
    }

    if (activeAction.type === 'note') {
      if (!actionValue.trim()) return;
      pushStaged(
        `NOTE(${ref}, ${quoteString(actionValue.trim())})`,
        `Note on ${subjectEntry.name}`,
        false,
      );
    }
  };

  // Custom Capture Preset CRUD & execution helpers
  const runningPreset = useMemo(
    () => capturePresets.find((p) => p.id === runningPresetId) ?? null,
    [capturePresets, runningPresetId],
  );
  const activeNewEntryPreset = useMemo(
    () => capturePresets.find((p) => p.id === activeNewEntryPresetId) ?? null,
    [capturePresets, activeNewEntryPresetId],
  );

  const handleSavePreset = (preset: CapturePreset) => {
    updateCapturePresets((prev) => {
      const idx = prev.findIndex((p) => p.id === preset.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = preset;
        return next;
      }
      return [...prev, preset];
    });
    setShowPresetEditor(false);
    setEditingPreset(null);
  };

  const handleDeletePreset = (presetId: string) => {
    updateCapturePresets((prev) => prev.filter((p) => p.id !== presetId));
    if (runningPresetId === presetId) setRunningPresetId(null);
    if (activeNewEntryPresetId === presetId) setActiveNewEntryPresetId(null);
    if (editingPreset?.id === presetId) {
      setEditingPreset(null);
      setShowPresetEditor(false);
    }
  };

  // Apply external launch intents (from Library "+ Create", Studio "Create / Use in Capture", Bulk "Send to Batch")
  const appliedLaunchRef = useRef<string>('');
  useEffect(() => {
    const launchSig = [
      initialNewKindId ?? '',
      initialRelationId ?? '',
      (initialBatchEntryIds ?? []).join(','),
      initialPresetId ?? '',
    ].join('|');
    if (!launchSig.replace(/\|/g, '') || appliedLaunchRef.current === launchSig) return;
    appliedLaunchRef.current = launchSig;

    if (initialPresetId) {
      const preset = capturePresets.find((p) => p.id === initialPresetId);
      if (preset) {
        setMode('tap');
        handleRunPreset(preset);
        return;
      }
    }
    if (initialBatchEntryIds && initialBatchEntryIds.length > 0) {
      setMode('batch');
      const drafts: BatchEntryDraft[] = [];
      for (const eid of initialBatchEntryIds) {
        const ent = entriesById.get(eid);
        if (!ent || ent.deletedAt !== null) continue;
        drafts.push({
          tempId: createId('bd'),
          isExisting: true,
          existingEntryId: ent.id,
          kindId: ent.kindId,
          name: ent.name,
          description: '',
          aliases: [],
          fields: {},
          entryFieldRefs: {},
          suspected: false,
        });
      }
      if (drafts.length > 0) {
        setBatchDrafts(drafts);
      }
      return;
    }
    if (initialNewKindId && kindsById.has(initialNewKindId)) {
      setMode('tap');
      setSubjectId(null);
      setNewEntryKindId(initialNewKindId);
      setShowNewEntryInline(true);
      setShowQuickConnect(false);
      return;
    }
    if (initialRelationId) {
      setMode('tap');
      setQcRelId(initialRelationId);
      setShowQuickConnect(true);
      setShowNewEntryInline(false);
    }
  }, [initialBatchEntryIds, initialNewKindId, initialPresetId, initialRelationId]);

  const handleRunPreset = (preset: CapturePreset) => {
    setShowQuickConnect(false);
    setShowPresetEditor(false);
    setEditingPreset(null);
    setActiveAction(null);

    if (preset.mode === 'new_entry') {
      setRunningPresetId(null);
      const targetKindId =
        preset.kindId && kindsById.has(preset.kindId) ? preset.kindId : defaultKindId;
      setNewEntryKindId(targetKindId);
      setNewEntryName('');
      setNewEntryDesc(preset.defaultDescription ?? '');
      setNewEntryAliasesText(preset.defaultAliases ?? '');
      setNewEntryFields({ ...(preset.defaultFields ?? {}) });
      setNewEntryFieldRefs({});
      setNewEntryConns(
        (preset.defaultConnections ?? []).map((c) => ({
          id: createId('ic'),
          relationTypeId: c.relationTypeId,
          targetEntryId: c.targetEntryId,
          role: c.role,
        })),
      );
      setNewEntrySuspected(Boolean(preset.suspected));
      setActiveNewEntryPresetId(preset.id);
      setShowNewEntryInline(true);
      return;
    }

    setShowNewEntryInline(false);
    setActiveNewEntryPresetId(null);
    setRunningPresetId((prev) => (prev === preset.id ? null : preset.id));
  };

  const handleOpenEditPreset = (preset: CapturePreset) => {
    setShowQuickConnect(false);
    setShowNewEntryInline(false);
    setRunningPresetId(null);
    setActiveNewEntryPresetId(null);
    setActiveAction(null);
    setEditingPreset(preset);
    setShowPresetEditor(true);
  };

  const handleSaveCurrentNewEntryAsPreset = () => {
    const kind = kindsById.get(newEntryKindId) ?? kinds[0];
    const draftPreset: CapturePreset = {
      id: createId('cpre'),
      name: kind ? `New ${kind.name}` : 'New Entry Preset',
      color: kind?.color ?? PRESET_COLORS[0],
      mode: 'new_entry',
      kindId: newEntryKindId,
      defaultDescription: newEntryDesc.trim() || undefined,
      defaultAliases: newEntryAliasesText.trim() || undefined,
      defaultFields: { ...newEntryFields },
      defaultConnections: newEntryConns.map((c) => ({
        relationTypeId: c.relationTypeId,
        targetEntryId: c.targetEntryId,
        role: c.role,
      })),
      suspected: newEntrySuspected,
    };
    setShowNewEntryInline(false);
    setActiveNewEntryPresetId(null);
    setEditingPreset(draftPreset);
    setShowPresetEditor(true);
  };

  // Quick Connect helpers
  const activeNonArchivedRels = useMemo(
    () => relationTypes.filter((r) => !r.archived),
    [relationTypes],
  );
  const qcEffectiveRel = useMemo(
    () => activeNonArchivedRels.find((r) => r.id === qcRelId) ?? activeNonArchivedRels[0] ?? null,
    [activeNonArchivedRels, qcRelId],
  );
  const qcFromMatches = useMemo(() => {
    const q = normalizeName(qcFromQuery);
    return visibleSnapshots
      .filter((s) => !s.kind.isTimeline)
      .filter((s) =>
        !q
          ? true
          : normalizeName(s.entry.name).includes(q) ||
            s.aliases.some((a) => normalizeName(a.name).includes(q)),
      )
      .slice(0, 10);
  }, [visibleSnapshots, qcFromQuery]);
  const qcToMatches = useMemo(() => {
    const q = normalizeName(qcToQuery);
    return visibleSnapshots
      .filter((s) => !s.kind.isTimeline && s.entry.id !== qcFromId)
      .filter((s) => {
        if (
          qcEffectiveRel &&
          qcEffectiveRel.allowedTargetKindIds.length > 0 &&
          !qcEffectiveRel.allowedTargetKindIds.includes(s.entry.kindId)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          normalizeName(s.entry.name).includes(q) ||
          s.aliases.some((a) => normalizeName(a.name).includes(q))
        );
      })
      .slice(0, 10);
  }, [visibleSnapshots, qcToQuery, qcFromId, qcEffectiveRel]);

  const handleSubmitQuickConnect = (applyImmediately: boolean) => {
    const fromEntry = entriesById.get(qcFromId);
    const toEntry = entriesById.get(qcToId);
    const rel = qcEffectiveRel;
    if (!fromEntry || !toEntry || !rel) return;

    const phrase = rel.phrases[0] || rel.name;
    let formula = `${formatEntryRef(fromEntry)} ${phrase} ${formatEntryRef(toEntry)}`;
    if (qcRole.trim()) formula += ` as ${quoteString(qcRole.trim())}`;
    if (qcNote.trim()) formula += ` (${quoteString(qcNote.trim())})`;
    if (qcSuspected) formula = `maybe ${formula}`;

    const summary = `${fromEntry.name} ${phrase} ${toEntry.name}${qcRole.trim() ? ` (${qcRole.trim()})` : ''}`;

    if (applyImmediately) {
      const plan = compileFormulas(formula, {
        story,
        kinds,
        relationTypes,
        entries,
        index,
        defaultChapter: chapter,
      });
      onApplyPlan(plan, 'tap', { autoAcknowledgeRelations: true });
      setQcToId('');
      setQcToQuery('');
      setQcRole('');
      setQcNote('');
      setQcSuspected(false);
    } else {
      pushStaged(formula, summary, false);
      setQcToId('');
      setQcToQuery('');
      setQcRole('');
      setQcNote('');
      setQcSuspected(false);
    }
  };

  // Batch helpers (new entries always appear at the TOP of the list)
  const handleQuickBulkAdd = () => {
    const names = quickBulkNames
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    const nextRows: BatchEntryDraft[] = names.map((nm) => ({
      ...makeEmptyBatchDraft(quickBulkKindId || defaultKindId),
      name: nm,
    }));
    setBatchDrafts((prev) => {
      const cleaned =
        prev.length === 1 && !prev[0].name.trim() && !prev[0].isExisting ? [] : prev;
      return [...nextRows, ...cleaned];
    });
    setQuickBulkNames('');
  };

  const handleIncludeExistingInBatch = (entryId: string) => {
    if (!entryId) return;
    const entry = entriesById.get(entryId);
    if (!entry) return;
    if (batchDrafts.some((d) => d.existingEntryId === entry.id)) {
      setIncludeExistingId('');
      return;
    }
    const row: BatchEntryDraft = {
      tempId: createId('bd'),
      isExisting: true,
      existingEntryId: entry.id,
      kindId: entry.kindId,
      name: entry.name,
      description: '',
      aliases: [],
      fields: {},
      entryFieldRefs: {},
      suspected: false,
    };
    setBatchDrafts((prev) => {
      const cleaned =
        prev.length === 1 && !prev[0].name.trim() && !prev[0].isExisting ? [] : prev;
      return [row, ...cleaned];
    });
    setIncludeExistingId('');
  };

  const updateBatchDraft = (
    tempId: string,
    updater: (draft: BatchEntryDraft) => BatchEntryDraft,
  ) => {
    setBatchDrafts((prev) => prev.map((d) => (d.tempId === tempId ? updater(d) : d)));
  };

  const toggleBatchExpand = (tempId: string) => {
    setBatchExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tempId)) next.delete(tempId);
      else next.add(tempId);
      return next;
    });
  };

  const addBatchLinkRow = () => {
    const namedDrafts = batchDrafts.filter((d) => d.name.trim());
    const firstFrom = namedDrafts[0] ? `tmp:${namedDrafts[0].tempId}` : '';
    const firstKindId = namedDrafts[0]?.kindId ?? defaultKindId;
    const validRel =
      relationTypes.find(
        (r) =>
          !r.archived &&
          (r.allowedSourceKindIds.length === 0 || r.allowedSourceKindIds.includes(firstKindId)),
      ) ?? relationTypes.find((r) => !r.archived);
    const secondTo = namedDrafts[1] ? `tmp:${namedDrafts[1].tempId}` : '';
    setBatchLinks((prev) => [
      ...prev,
      {
        id: createId('blk'),
        fromRef: firstFrom,
        relationTypeId: validRel?.id ?? '',
        toRef: secondTo,
        role: '',
        suspected: false,
      },
    ]);
  };

  // Combine script across Tap / Batch / Text
  const combinedSourceScript = useMemo(() => {
    if (mode === 'text') return textValue;
    if (mode === 'batch') return batchCompiledItems.map((i) => i.formula).join('\n');
    return staged.map((s) => s.formula).join('\n');
  }, [mode, textValue, batchCompiledItems, staged]);

  const plan = useMemo<ExecutionPlan | null>(() => {
    if (!combinedSourceScript.trim()) return null;
    return compileFormulas(combinedSourceScript, {
      story,
      kinds,
      relationTypes,
      entries,
      index,
      defaultChapter: chapter,
      allowSigilLess: mode === 'text',
      acknowledgedRelations,
    });
  }, [
    combinedSourceScript,
    story,
    kinds,
    relationTypes,
    entries,
    index,
    chapter,
    mode,
    acknowledgedRelations,
  ]);

  // Apply quick fix on text mode
  const handleQuickFix = (fix: QuickFix, diag: Diagnostic) => {
    const replaceInText = (findText: string | undefined, replacement: string): string => {
      if (diag.rangeStart !== undefined && diag.rangeEnd !== undefined) {
        return textValue.slice(0, diag.rangeStart) + replacement + textValue.slice(diag.rangeEnd);
      }
      if (findText) {
        const idx = textValue.indexOf(findText);
        if (idx >= 0) {
          return textValue.slice(0, idx) + replacement + textValue.slice(idx + findText.length);
        }
        // Try case-insensitive fallback
        const lowerIdx = textValue.toLowerCase().indexOf(findText.toLowerCase());
        if (lowerIdx >= 0) {
          return (
            textValue.slice(0, lowerIdx) +
            replacement +
            textValue.slice(lowerIdx + findText.length)
          );
        }
      }
      // If statement index matches a single line, replace that line
      const stmt = plan?.statements[diag.statementIndex];
      if (stmt?.rawText) {
        const idx = textValue.indexOf(stmt.rawText);
        if (idx >= 0) {
          return textValue.slice(0, idx) + replacement + textValue.slice(idx + stmt.rawText.length);
        }
      }
      return textValue.trim() ? `${textValue.trim()}\n${replacement}` : replacement;
    };

    if (fix.kind === 'replace_text' && fix.payload.replacement) {
      const next = replaceInText(fix.payload.find, fix.payload.replacement);
      setTextValue(next);
      setCursorPos(next.length);
      return;
    }
    if (fix.kind === 'use_existing') {
      const replacement =
        fix.payload.replacement ??
        (fix.payload.sigil && fix.payload.name
          ? formatReference(fix.payload.sigil, fix.payload.name)
          : undefined);
      const findText =
        fix.payload.find ??
        (fix.payload.sigil && fix.payload.rawName
          ? formatReference(fix.payload.sigil, fix.payload.rawName)
          : fix.payload.rawName);
      if (replacement) {
        const next = replaceInText(findText, replacement);
        setTextValue(next);
        setCursorPos(next.length);
      }
      return;
    }
    if (fix.kind === 'use_existing_and_alias') {
      const replacement =
        fix.payload.replacement ??
        (fix.payload.sigil && fix.payload.name
          ? formatReference(fix.payload.sigil, fix.payload.name)
          : undefined);
      const aliasLine =
        fix.payload.aliasLine ??
        (replacement && fix.payload.alias
          ? `ALIAS(${replacement}, ${quoteString(fix.payload.alias)})`
          : undefined);
      if (replacement) {
        const updated = replaceInText(fix.payload.find, replacement);
        const next = aliasLine ? `${updated.trim()}\n${aliasLine}` : updated;
        setTextValue(next);
        setCursorPos(next.length);
      }
      return;
    }
    if (fix.kind === 'acknowledge_relation') {
      const relKey = fix.payload.phrase || fix.payload.relationName || fix.payload.name;
      if (relKey) {
        setAcknowledgedRelations((prev) => new Set([...prev, relKey.toLowerCase()]));
      }
      return;
    }
    if (fix.kind === 'assign_role' && fix.payload.role && onAssignRole) {
      const targetRelId =
        fix.payload.relationId ?? relationTypes.find((r) => !r.archived)?.id;
      if (targetRelId) {
        onAssignRole(
          fix.payload.role as 'membership' | 'ownership' | 'location' | 'participation',
          targetRelId,
        );
      }
      return;
    }
    if (fix.kind === 'enable_feature' && fix.payload.feature && onEnableFeature) {
      onEnableFeature(fix.payload.feature as keyof Story['features']);
    }
  };

  // Upgraded Text mode autocomplete: Sigil entries, Kind `.fields`, Relation phrases, Functions
  // Handles bare (@Klein), bracketed (@[Klein Moretti]), and quoted (@"Klein Moretti") references!
  const autocompleteSuggestions = useMemo(() => {
    if (mode !== 'text' || !autocompleteOpen) return [];
    const safeCursor = Math.max(0, Math.min(cursorPos, textValue.length));
    const before = textValue.slice(0, safeCursor);
    const currentLine = before.split('\n').pop() ?? '';

    const sigilsEscaped = kinds
      .map((k) => k.sigil)
      .filter(Boolean)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('');
    const refPattern = sigilsEscaped
      ? `([${sigilsEscaped}](?:\\[[^\\]]+\\]|"[^"]+"|[^\\s(),;.:=+\\-]+))`
      : `([^\\s(),;.:=+\\-]+)`;

    // 1. Field autocomplete after `<sigil><Name>.<partial>`, `<sigil>[Full Name].<partial>`, or `<sigil>"Full Name".<partial>`
    const fieldDotRegex = new RegExp(`${refPattern}\\.([A-Za-z0-9_-]*)$`);
    const fieldDotMatch = currentLine.match(fieldDotRegex);
    if (fieldDotMatch) {
      const rawRef = fieldDotMatch[1];
      const fieldPrefix = normalizeName(fieldDotMatch[2]);
      const matchingKind = kinds.find((k) => k.sigil && rawRef.startsWith(k.sigil));
      if (matchingKind) {
        return matchingKind.fields
          .filter((f) => !f.archived)
          .filter(
            (f) =>
              !fieldPrefix ||
              normalizeName(f.id).includes(fieldPrefix) ||
              normalizeName(f.label).includes(fieldPrefix),
          )
          .slice(0, 8)
          .map((f) => ({
            label: `.${f.id}`,
            sublabel: `${f.label} (${f.type})`,
            insert: `${f.id}${f.type === 'list' ? ' += ' : ' = '}`,
            replaceLen: fieldDotMatch[2].length,
          }));
      }
    }

    // 2. Relation phrase autocomplete after `<sigil><EntryRef> <partialWord>`
    const relAfterRefRegex = new RegExp(
      `^\\s*(?:(?:maybe|end)\\s+)?${refPattern}\\s+([A-Za-z][A-Za-z\\s]{0,20})$`,
    );
    const relAfterRefMatch = currentLine.match(relAfterRefRegex);
    if (relAfterRefMatch) {
      const rawRef = relAfterRefMatch[1];
      const phrasePrefix = normalizeName(relAfterRefMatch[2]);
      const matchingKind = kinds.find((k) => k.sigil && rawRef.startsWith(k.sigil));
      if (matchingKind && phrasePrefix.length >= 1) {
        const validRels = relationTypes.filter(
          (r) =>
            !r.archived &&
            (r.allowedSourceKindIds.length === 0 ||
              r.allowedSourceKindIds.includes(matchingKind.id)),
        );
        const matches = validRels
          .filter((r) => {
            const p0 = r.phrases[0] || r.name;
            return (
              normalizeName(p0).includes(phrasePrefix) ||
              normalizeName(r.name).includes(phrasePrefix) ||
              r.phrases.some((p) => normalizeName(p).includes(phrasePrefix))
            );
          })
          .slice(0, 6);
        if (matches.length > 0) {
          return matches.map((r) => {
            const p0 = r.phrases[0] || r.name;
            const targetHint =
              r.allowedTargetKindIds.length > 0
                ? r.allowedTargetKindIds
                    .map((id) => kindsById.get(id)?.sigil ?? '')
                    .filter(Boolean)
                    .join('/')
                : 'any';
            return {
              label: p0,
              sublabel: `${r.name} → ${targetHint}`,
              insert: `${p0} `,
              replaceLen: relAfterRefMatch[2].length,
            };
          });
        }
      }
    }

    // 3. Sigil entry match (supports `@K`, `@[Klein`, `@"Klein`)
    const sigilTokenRegex = sigilsEscaped
      ? new RegExp(`([${sigilsEscaped}](?:\\[[^\\]]*|\\"[^\\"]*|[^\\s(),;.:=+\\-]*))$`)
      : null;
    const sigilTokenMatch = sigilTokenRegex ? currentLine.match(sigilTokenRegex) : null;
    if (sigilTokenMatch) {
      const token = sigilTokenMatch[1];
      const matchingKind = kinds.find((k) => k.sigil && token.startsWith(k.sigil));
      if (matchingKind) {
        const rawQuery = token.slice(matchingKind.sigil.length).replace(/^[\["]/, '');
        const q = normalizeName(rawQuery);
        return visibleSnapshots
          .filter((s) => s.entry.kindId === matchingKind.id)
          .filter(
            (s) =>
              !q ||
              normalizeName(s.entry.name).includes(q) ||
              s.aliases.some((a) => normalizeName(a.name).includes(q)),
          )
          .slice(0, 8)
          .map((s) => ({
            label: s.entry.name,
            sublabel: matchingKind.name,
            insert: formatReference(matchingKind.sigil, s.entry.name),
            replaceLen: token.length,
          }));
      }
    }

    // 4. Canonical function match
    const tokenMatch = currentLine.match(/([A-Za-z]{2,})$/);
    if (tokenMatch) {
      const token = tokenMatch[1];
      const upper = token.toUpperCase();
      return FUNCTION_REGISTRY.filter((fn) => fn.name.startsWith(upper))
        .slice(0, 6)
        .map((fn) => ({
          label: fn.name,
          sublabel: fn.signature,
          insert: `${fn.name}(`,
          replaceLen: token.length,
        }));
    }

    return [];
  }, [
    mode,
    autocompleteOpen,
    cursorPos,
    textValue,
    kinds,
    relationTypes,
    kindsById,
    visibleSnapshots,
  ]);

  useEffect(() => {
    setAutocompleteIdx(0);
  }, [autocompleteSuggestions.length, cursorPos]);

  const activeSignatureSpec = useMemo(() => {
    if (mode !== 'text') return null;
    const safeCursor = Math.max(0, Math.min(cursorPos, textValue.length));
    const match = textValue.slice(0, safeCursor).match(/([A-Z]+)\([^)]*$/);
    if (!match) return null;
    return FUNCTION_MAP.get(match[1]) ?? null;
  }, [mode, textValue, cursorPos]);

  const insertAtCursor = (snippet: string, replaceLen = 0, openAcAfter = false) => {
    const el = textareaRef.current;
    const selStart = el ? el.selectionStart : cursorPos;
    const selEnd = el ? el.selectionEnd : cursorPos;
    const start = Math.max(0, selStart - replaceLen);
    const next = textValue.slice(0, start) + snippet + textValue.slice(selEnd);
    const nextPos = start + snippet.length;
    setTextValue(next);
    setCursorPos(nextPos);
    setAutocompleteOpen(openAcAfter);
    setTimeout(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleApply = () => {
    if (mode === 'batch' && batchBuildResult.missingEventTitle) return;
    if (!plan || plan.validCount === 0) return;
    onApplyPlan(plan, mode === 'text' ? 'text' : 'tap', {
      replaceStatementId: editingStatement?.statementId,
      autoAcknowledgeRelations: true,
    });
    setStaged([]);
    setTextValue('');
    setBatchDrafts([makeEmptyBatchDraft(defaultKindId)]);
    setBatchLinks([]);
    setBatchExpandedIds(new Set());
    setBatchScene({
      eventKindId: null,
      eventTitle: '',
      eventTimeLabel: '',
      eventPlaceRef: null,
      sharedLinkRelationId: null,
      sharedLinkTargetRef: null,
      sharedLinkRole: '',
    });
    onDraftChange?.('');
    onDone?.();
  };

  // Target candidates for relation action in Tap mode
  const targetCandidates = useMemo(() => {
    if (activeAction?.type !== 'relation') return [];
    const rel = activeAction.rel;
    const q = normalizeName(actionTargetQuery);
    return visibleSnapshots
      .filter((s) => s.entry.id !== subjectId)
      .filter(
        (s) =>
          rel.allowedTargetKindIds.length === 0 ||
          rel.allowedTargetKindIds.includes(s.entry.kindId),
      )
      .filter(
        (s) =>
          !q ||
          normalizeName(s.entry.name).includes(q) ||
          s.aliases.some((a) => normalizeName(a.name).includes(q)),
      )
      .slice(0, 12);
  }, [activeAction, actionTargetQuery, visibleSnapshots, subjectId]);

  const commitChapterEdit = () => {
    const parsed = Number(chapterDraft);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setChapter(parsed);
    } else {
      setChapterDraft(String(chapter));
    }
    setEditingChapter(false);
  };

  const timelineKinds = useMemo(() => getTimelineKinds(kinds), [kinds]);
  const timelineKind = timelineKinds[0];
  const locationKindIds = useMemo(
    () => getLocationKindIds(kinds, story, relationTypes),
    [kinds, story, relationTypes],
  );

  const newEntryKind = kindsById.get(newEntryKindId) ?? kinds[0];
  const newEntryValidRelations = useMemo(() => {
    if (!newEntryKind) return [];
    return relationTypes.filter(
      (r) =>
        !r.archived &&
        (r.allowedSourceKindIds.length === 0 ||
          r.allowedSourceKindIds.includes(newEntryKind.id)),
    );
  }, [newEntryKind, relationTypes]);

  // Helper to resolve kindId of a batch refKey ("tmp:..." or "ent:...")
  const getRefKindId = (refKey: string): string | null => {
    if (refKey.startsWith('tmp:')) {
      return batchDrafts.find((d) => d.tempId === refKey.slice(4))?.kindId ?? null;
    }
    if (refKey.startsWith('ent:')) {
      return entriesById.get(refKey.slice(4))?.kindId ?? null;
    }
    return null;
  };

  return (
    <div className={`flex flex-col ${compactMode ? 'gap-2.5' : 'gap-4'}`}>
      {/* Top Bar: Chapter chip + 3-Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {editingChapter ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] px-2 py-1">
              <span className="text-xs font-medium text-[var(--muted)]">
                {story.vocabulary.unitShort}
              </span>
              <input
                type="number"
                step="0.5"
                value={chapterDraft}
                onChange={(e) => setChapterDraft(e.target.value)}
                onBlur={commitChapterEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitChapterEdit();
                  if (e.key === 'Escape') setEditingChapter(false);
                }}
                autoFocus
                className="w-16 bg-transparent text-xs font-semibold tabular-nums text-[var(--text)] outline-none"
              />
            </div>
          ) : (
            <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setChapterDraft(String(chapter));
                  setEditingChapter(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-[var(--text)] hover:text-[var(--accent)] transition-colors"
                title={`Click to change ${story.vocabulary.unitSingular.toLowerCase()}`}
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{formatUnitLabel(story.vocabulary.unitShort, chapter)}</span>
              </button>
              {!editingStatement && (
                <button
                  type="button"
                  onClick={() => setChapter((c) => Number((c + 1).toFixed(2)))}
                  title={`Log at next ${story.vocabulary.unitSingular.toLowerCase()} (+1)`}
                  className="border-l border-[var(--border)] px-2 py-1.5 text-[11px] font-mono-code font-semibold text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--accent)] transition-colors"
                >
                  +1
                </button>
              )}
            </div>
          )}

          {editingStatement && (
            <span className="text-xs font-medium text-[var(--warning)]">
              Editing existing log line
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!editingStatement && (
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleSwitchMode('tap')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  mode === 'tap'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                Tap
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('batch')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  mode === 'batch'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Batch
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('text')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  mode === 'text'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Text
              </button>
            </div>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              aria-label="Close capture"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAP MODE (Kind-Adapted Single Entry & Quick Updates)               */}
      {/* ================================================================== */}
      {mode === 'tap' && (
        <div className="flex flex-col gap-3">
          {/* Subject Bar */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-[var(--muted)]">Subject</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showQuickConnect;
                    setShowQuickConnect(nextOpen);
                    setShowPresetEditor(false);
                    setEditingPreset(null);
                    setRunningPresetId(null);
                    setShowNewEntryInline(false);
                    setActiveNewEntryPresetId(null);
                    setActiveAction(null);
                    if (nextOpen) {
                      if (!qcFromId && subjectId) setQcFromId(subjectId);
                      if (!qcRelId && activeNonArchivedRels[0]) setQcRelId(activeNonArchivedRels[0].id);
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    showQuickConnect
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Connect
                </button>
                {timelineKind && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAction({ type: 'event' });
                      setShowQuickConnect(false);
                      setShowPresetEditor(false);
                      setEditingPreset(null);
                      setRunningPresetId(null);
                      setShowNewEntryInline(false);
                      setActiveNewEntryPresetId(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      activeAction?.type === 'event'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />+ {timelineKind.name}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showNewEntryInline;
                    setShowNewEntryInline(nextOpen);
                    setActiveNewEntryPresetId(null);
                    setShowQuickConnect(false);
                    setShowPresetEditor(false);
                    setEditingPreset(null);
                    setRunningPresetId(null);
                    setActiveAction(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    showNewEntryInline
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New entry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !(showPresetEditor && !editingPreset);
                    setEditingPreset(null);
                    setShowPresetEditor(nextOpen);
                    setShowQuickConnect(false);
                    setShowNewEntryInline(false);
                    setRunningPresetId(null);
                    setActiveNewEntryPresetId(null);
                    setActiveAction(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    showPresetEditor
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  + Preset
                </button>
              </div>
            </div>

            {/* User-defined Capture Presets Strip */}
            {capturePresets.length > 0 && (() => {
              const pq = tapPresetSearch.trim().toLowerCase();
              const visiblePresets = pq
                ? capturePresets.filter(
                    (preset) =>
                      preset.name.toLowerCase().includes(pq) ||
                      (preset.description ?? '').toLowerCase().includes(pq),
                  )
                : capturePresets;
              return (
                <div className="mb-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[var(--muted)] mr-0.5">
                      Presets:
                    </span>
                    {capturePresets.length > 4 && (
                      <SearchInput
                        value={tapPresetSearch}
                        onChange={setTapPresetSearch}
                        placeholder="Filter presets…"
                        ariaLabel="Filter capture presets"
                        size="sm"
                        surface="surface-2"
                        className="w-40"
                        count={
                          pq
                            ? { shown: visiblePresets.length, total: capturePresets.length }
                            : undefined
                        }
                      />
                    )}
                    {visiblePresets.length === 0 ? (
                      <span className="text-[11px] text-[var(--muted)]">
                        No presets match "{tapPresetSearch}".
                      </span>
                    ) : (
                      visiblePresets.map((preset) => {
                        const isActive =
                          runningPresetId === preset.id ||
                          (showNewEntryInline && activeNewEntryPresetId === preset.id);
                        return (
                          <div
                            key={preset.id}
                            className={`inline-flex items-center rounded-md border text-xs transition-colors ${
                              isActive
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleRunPreset(preset)}
                              className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 font-medium cursor-pointer"
                              title={preset.description || `Run preset: ${preset.name}`}
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: preset.color }}
                              />
                              <span>{preset.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditPreset(preset)}
                              aria-label={`Edit preset ${preset.name}`}
                              title={`Edit ${preset.name}`}
                              className="border-l border-[var(--border)]/70 px-1.5 py-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}

            {subjectEntry && subjectKind ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2">
                {onPeekEntry ? (
                  <button
                    type="button"
                    onClick={() => onPeekEntry(subjectEntry.id)}
                    title={`Peek ${subjectDisplayName} sheet`}
                    aria-label={`Peek ${subjectDisplayName}`}
                    className="group flex items-center gap-2.5 min-w-0 text-left rounded-md -ml-1 px-1 py-0.5 transition-colors hover:bg-[var(--surface)] cursor-pointer"
                  >
                    <EntryAvatar
                      name={subjectDisplayName}
                      kind={subjectKind}
                      mediaItem={
                        subjectSnapshot?.pictureId
                          ? media.find((m) => m.id === subjectSnapshot.pictureId && m.deletedAt === null) ?? null
                          : null
                      }
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate text-sm font-semibold text-[var(--text)] group-hover:text-[var(--accent)] group-hover:underline underline-offset-2">
                          {subjectDisplayName}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-[var(--muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--accent)]" />
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        {subjectKind.name}
                        {subjectSnapshot?.status ? ` · ${subjectSnapshot.status}` : ''}
                      </div>
                    </div>
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EntryAvatar
                      name={subjectDisplayName}
                      kind={subjectKind}
                      mediaItem={
                        subjectSnapshot?.pictureId
                          ? media.find((m) => m.id === subjectSnapshot.pictureId && m.deletedAt === null) ?? null
                          : null
                      }
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text)]">
                        {subjectDisplayName}
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        {subjectKind.name}
                        {subjectSnapshot?.status ? ` · ${subjectSnapshot.status}` : ''}
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-1.5 shrink-0">
                  {subjectKind.fields.some((f) => !f.archived) && (
                    <button
                      type="button"
                      onClick={() => {
                        const initVals: Record<string, string> = {};
                        const initRefs: Record<string, string> = {};
                        for (const f of subjectKind.fields) {
                          if (f.archived) continue;
                          if (f.type === 'list') {
                            initVals[f.id] = '';
                          } else {
                            const snapField = subjectSnapshot?.fields[f.id];
                            initVals[f.id] = snapField?.value ?? '';
                            if (f.type === 'entry' && snapField?.targetId) {
                              const te = entriesById.get(snapField.targetId);
                              if (te) initRefs[f.id] = formatEntryRef(te);
                            }
                          }
                        }
                        setMultiFieldValues(initVals);
                        setMultiFieldRefs(initRefs);
                        setActiveAction({ type: 'multi_fields' });
                      }}
                      title={`Update ${subjectKind.name.toLowerCase()} fields at ${formatUnitLabel(story.vocabulary.unitShort, chapter)}`}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        activeAction?.type === 'multi_fields'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Update fields
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubjectId(null);
                      setActiveAction(null);
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {/* Searchable Kind Filter (scales cleanly to large stories) */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-full sm:w-56">
                    <SearchableOptionSelect
                      value={subjectKindFilter}
                      onChange={setSubjectKindFilter}
                      placeholder="All kinds"
                      searchPlaceholder="Filter by kind..."
                      ariaLabel="Filter subject list by kind"
                      allowClear
                      options={kinds
                        .filter((k) => !k.isTimeline)
                        .map((k) => ({
                          value: k.id,
                          label: k.plural,
                          sublabel: k.name,
                          sigil: k.sigil,
                          color: k.color,
                        }))}
                    />
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                  <input
                    type="text"
                    value={subjectQuery}
                    onChange={(e) => setSubjectQuery(e.target.value)}
                    placeholder="Pick an entry or search by name or alias..."
                    aria-label="Search entries"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-2 pl-8 pr-8 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {subjectQuery && (
                    <button
                      type="button"
                      onClick={() => setSubjectQuery('')}
                      aria-label="Clear entry search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {subjectMatches.map((snap) => (
                    <button
                      key={snap.entry.id}
                      type="button"
                      onClick={() => {
                        setSubjectId(snap.entry.id);
                        setSubjectQuery('');
                        setRunningPresetId(null);
                        setShowNewEntryInline(false);
                        setActiveNewEntryPresetId(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: snap.kind.color }}
                      />
                      <span>{snap.entry.name}</span>
                    </button>
                  ))}
                  {subjectMatches.length === 0 && subjectQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewEntryName(subjectQuery.trim());
                        if (subjectKindFilter) setNewEntryKindId(subjectKindFilter);
                        setShowNewEntryInline(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create "{subjectQuery.trim()}"
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Kind-Adapted New Entry Builder */}
            {showNewEntryInline && newEntryKind && (
              <div className="mt-3 rounded-xl border border-[var(--accent)]/60 bg-[var(--surface-2)] p-3.5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      New {newEntryKind.name} ({newEntryKind.sigil})
                    </span>
                    {activeNewEntryPreset && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                        Preset: {activeNewEntryPreset.name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveCurrentNewEntryAsPreset}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <BookmarkPlus className="h-3 w-3" />
                      Save as preset
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('batch')}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Many? Batch →
                    </button>
                  </div>
                </div>

                {/* Searchable Kind Selector (list with search bar, matching Batch) */}
                <div className="max-w-xs">
                  <SearchableOptionSelect
                    value={newEntryKindId}
                    onChange={(nextKindId) => {
                      if (!nextKindId) return;
                      setNewEntryKindId(nextKindId);
                      setNewEntryFields({});
                      setNewEntryFieldRefs({});
                      setNewEntryConns([]);
                    }}
                    placeholder="Choose kind..."
                    searchPlaceholder="Search kinds..."
                    ariaLabel="New entry kind"
                    options={kinds.map((k) => ({
                      value: k.id,
                      label: k.name,
                      sublabel: k.isTimeline
                        ? 'Timeline event'
                        : k.isLocation
                          ? 'Place / Setting'
                          : k.isGroup
                            ? 'Group'
                            : k.plural,
                      sigil: k.sigil,
                      color: k.color,
                    }))}
                  />
                </div>

                {/* Core identity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex flex-col">
                    <input
                      type="text"
                      value={newEntryName}
                      onChange={(e) => setNewEntryName(e.target.value)}
                      placeholder={`${newEntryKind.name} name...`}
                      autoFocus
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <DuplicateNameHint
                      query={newEntryName}
                      visibleSnapshots={visibleSnapshots}
                      preferredKindId={newEntryKind.id}
                      actionHint="Select existing entry instead of creating a duplicate"
                      onSelectExisting={(snap) => {
                        setSubjectId(snap.entry.id);
                        setShowNewEntryInline(false);
                        setNewEntryName('');
                      }}
                    />
                  </div>
                  <input
                    type="text"
                    value={newEntryAliasesText}
                    onChange={(e) => setNewEntryAliasesText(e.target.value)}
                    placeholder="Aliases / titles (comma-separated, optional)"
                    className="w-full self-start rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={newEntryDesc}
                  onChange={(e) => setNewEntryDesc(e.target.value)}
                  placeholder="Short description (optional)..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />

                {/* Adapted Kind-Specific Fields */}
                {newEntryKind.fields.some((f) => !f.archived) && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)]/70 p-2.5">
                    <div className="text-[11px] font-semibold text-[var(--muted)] mb-2">
                      {newEntryKind.name} fields
                    </div>
                    <KindFieldsEditor
                      kind={newEntryKind}
                      values={newEntryFields}
                      entryRefs={newEntryFieldRefs}
                      kindsById={kindsById}
                      visibleSnapshots={visibleSnapshots}
                      compact={compactMode}
                      onChangeValue={(fid, val) =>
                        setNewEntryFields((prev) => ({ ...prev, [fid]: val }))
                      }
                      onChangeEntryRef={(fid, tok) =>
                        setNewEntryFieldRefs((prev) => ({ ...prev, [fid]: tok }))
                      }
                    />
                  </div>
                )}

                {/* Initial Connections */}
                {newEntryValidRelations.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--muted)]">
                        Initial connections
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNewEntryConns((prev) => [
                            ...prev,
                            {
                              id: createId('ic'),
                              relationTypeId: newEntryValidRelations[0].id,
                              targetEntryId: '',
                              role: '',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        Add connection
                      </button>
                    </div>
                    {newEntryConns.map((conn) => {
                      const rel = relsById.get(conn.relationTypeId);
                      const validTargets = visibleSnapshots.filter(
                        (s) =>
                          !rel ||
                          rel.allowedTargetKindIds.length === 0 ||
                          rel.allowedTargetKindIds.includes(s.entry.kindId),
                      );
                      const presets = rel?.rolePresets ?? [];
                      return (
                        <div
                          key={conn.id}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 flex flex-col gap-1.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-center">
                            <SearchableOptionSelect
                              value={conn.relationTypeId}
                              onChange={(nextRelId) => {
                                if (!nextRelId) return;
                                setNewEntryConns((prev) =>
                                  prev.map((c) =>
                                    c.id === conn.id
                                      ? { ...c, relationTypeId: nextRelId, targetEntryId: '' }
                                      : c,
                                  ),
                                );
                              }}
                              options={newEntryValidRelations.map((r) => ({
                                value: r.id,
                                label: r.phrases[0] || r.name,
                                sublabel: r.name !== (r.phrases[0] || r.name) ? r.name : undefined,
                                color: r.color,
                                keywords: r.phrases,
                              }))}
                              allowClear={false}
                              placeholder="Relation…"
                              searchPlaceholder="Search relations…"
                              ariaLabel="Connection relation"
                            />

                            <SearchableOptionSelect
                              value={conn.targetEntryId}
                              onChange={(nextTargetId) =>
                                setNewEntryConns((prev) =>
                                  prev.map((c) =>
                                    c.id === conn.id ? { ...c, targetEntryId: nextTargetId } : c,
                                  ),
                                )
                              }
                              placeholder="— Target —"
                              searchPlaceholder="Search target..."
                              ariaLabel="Connection target"
                              options={validTargets.map((s) => ({
                                value: s.entry.id,
                                label: s.entry.name,
                                sublabel: s.kind.name,
                                color: s.kind.color,
                                sigil: s.kind.sigil,
                                keywords: s.aliases.map((a) => a.name),
                              }))}
                            />

                            <input
                              type="text"
                              value={conn.role}
                              onChange={(e) =>
                                setNewEntryConns((prev) =>
                                  prev.map((c) =>
                                    c.id === conn.id ? { ...c, role: e.target.value } : c,
                                  ),
                                )
                              }
                              placeholder={`${rel?.roleLabel || 'Role / Level'} (opt)`}
                              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                            />

                            <button
                              type="button"
                              onClick={() =>
                                setNewEntryConns((prev) => prev.filter((c) => c.id !== conn.id))
                              }
                              aria-label="Remove connection"
                              className="p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {presets.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {presets.slice(0, 6).map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    setNewEntryConns((prev) =>
                                      prev.map((c) =>
                                        c.id === conn.id
                                          ? { ...c, role: c.role === preset ? '' : preset }
                                          : c,
                                      ),
                                    )
                                  }
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                    conn.role === preset
                                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {story.features.theories ? (
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newEntrySuspected}
                        onChange={(e) => setNewEntrySuspected(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      Theory (maybe)
                    </label>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewEntryInline(false)}
                      className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleStageNewEntry}
                      disabled={!newEntryName.trim()}
                      className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Stage {newEntryKind.name}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Connect Panel — direct effortless connection builder */}
            {showQuickConnect && (
              <div className="mt-3 rounded-xl border border-[var(--accent)]/60 bg-[var(--surface-2)] p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Quick Connection ({formatUnitLabel(story.vocabulary.unitShort, chapter)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQuickConnect(false)}
                    className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)]"
                    aria-label="Close quick connect"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* From & To searchable pickers + Relation */}
                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 items-start">
                  {/* FROM */}
                  <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <span className="text-[11px] font-semibold text-[var(--muted)]">From</span>
                    {qcFromId && entriesById.get(qcFromId) ? (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs">
                        {onPeekEntry ? (
                          <button
                            type="button"
                            onClick={() => onPeekEntry(qcFromId)}
                            title="Peek entry sheet"
                            className="font-semibold text-[var(--text)] truncate hover:text-[var(--accent)] hover:underline underline-offset-2 text-left cursor-pointer"
                          >
                            {getEntryNameAt(index, entriesById, qcFromId, chapter) ||
                              entriesById.get(qcFromId)!.name}
                          </button>
                        ) : (
                          <span className="font-semibold text-[var(--text)] truncate">
                            {entriesById.get(qcFromId)!.name}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setQcFromId('');
                            setQcFromQuery('');
                          }}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline shrink-0"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--muted)]" />
                          <input
                            type="text"
                            value={qcFromQuery}
                            onChange={(e) => setQcFromQuery(e.target.value)}
                            placeholder="Search source entry..."
                            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-6 pr-2 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                          {qcFromMatches.map((s) => (
                            <button
                              key={s.entry.id}
                              type="button"
                              onClick={() => {
                                setQcFromId(s.entry.id);
                                setQcFromQuery('');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: s.kind.color }}
                              />
                              {s.entry.name}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* RELATION */}
                  <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 md:min-w-[190px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--muted)]">Relation</span>
                      {onCreateRelationInline && (
                        <button
                          type="button"
                          onClick={() => setQcAddingRel((v) => !v)}
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                        >
                          <Plus className="h-3 w-3" />
                          {qcAddingRel ? 'Cancel' : 'New'}
                        </button>
                      )}
                    </div>
                    {!qcAddingRel ? (
                      <SearchableOptionSelect
                        value={qcEffectiveRel?.id ?? ''}
                        onChange={(nextRelId) => {
                          if (!nextRelId) return;
                          setQcRelId(nextRelId);
                          setQcRole('');
                        }}
                        placeholder="Choose relation..."
                        searchPlaceholder="Search relations..."
                        ariaLabel="Choose relation"
                        options={activeNonArchivedRels.map((r) => ({
                          value: r.id,
                          label: r.phrases[0] || r.name,
                          sublabel: r.directed ? `→ ${r.reverseName}` : '↔ mutual',
                          color: r.color,
                        }))}
                      />
                    ) : (
                      <div className="flex flex-col gap-1.5 rounded-md border border-[var(--accent)]/40 bg-[var(--surface-2)] p-2">
                        <input
                          type="text"
                          value={qcNewRelName}
                          onChange={(e) => setQcNewRelName(e.target.value)}
                          placeholder='e.g. "mentors", "rivals"'
                          autoFocus
                          className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={qcNewRelDirected}
                              onChange={(e) => setQcNewRelDirected(e.target.checked)}
                              className="accent-[var(--accent)]"
                            />
                            Directed (→)
                          </label>
                          <input
                            type="color"
                            value={qcNewRelColor}
                            onChange={(e) => setQcNewRelColor(e.target.value)}
                            aria-label="Relation color"
                            className="h-5 w-7 cursor-pointer rounded border border-[var(--border)] bg-transparent"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!qcNewRelName.trim() || !onCreateRelationInline}
                          onClick={() => {
                            if (!onCreateRelationInline || !qcNewRelName.trim()) return;
                            const created = onCreateRelationInline({
                              name: qcNewRelName.trim(),
                              directed: qcNewRelDirected,
                              color: qcNewRelColor,
                            });
                            setQcRelId(created.id);
                            setQcNewRelName('');
                            setQcAddingRel(false);
                          }}
                          className="rounded bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                        >
                          Create relation
                        </button>
                      </div>
                    )}
                    {qcEffectiveRel && (
                      <span className="text-[10px] text-[var(--muted)]">
                        {qcEffectiveRel.directed ? 'One-way (From → To)' : 'Two-way (From ↔ To)'}
                      </span>
                    )}
                  </div>

                  {/* TO */}
                  <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <span className="text-[11px] font-semibold text-[var(--muted)]">To</span>
                    {qcToId && entriesById.get(qcToId) ? (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs">
                        {onPeekEntry ? (
                          <button
                            type="button"
                            onClick={() => onPeekEntry(qcToId)}
                            title="Peek entry sheet"
                            className="font-semibold text-[var(--text)] truncate hover:text-[var(--accent)] hover:underline underline-offset-2 text-left cursor-pointer"
                          >
                            {getEntryNameAt(index, entriesById, qcToId, chapter) ||
                              entriesById.get(qcToId)!.name}
                          </button>
                        ) : (
                          <span className="font-semibold text-[var(--text)] truncate">
                            {entriesById.get(qcToId)!.name}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setQcToId('');
                            setQcToQuery('');
                          }}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline shrink-0"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--muted)]" />
                          <input
                            type="text"
                            value={qcToQuery}
                            onChange={(e) => setQcToQuery(e.target.value)}
                            placeholder="Search target entry..."
                            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-6 pr-2 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                          {qcToMatches.map((s) => (
                            <button
                              key={s.entry.id}
                              type="button"
                              onClick={() => {
                                setQcToId(s.entry.id);
                                setQcToQuery('');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: s.kind.color }}
                              />
                              {s.entry.name}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Role/Level presets + Role + Note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <input
                      type="text"
                      value={qcRole}
                      onChange={(e) => setQcRole(e.target.value)}
                      placeholder={`${qcEffectiveRel?.roleLabel || 'Role / Level'} (optional)`}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                    {qcEffectiveRel && (qcEffectiveRel.rolePresets ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(qcEffectiveRel.rolePresets ?? []).slice(0, 6).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setQcRole(qcRole === preset ? '' : preset)}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              qcRole === preset
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={qcNote}
                    onChange={(e) => setQcNote(e.target.value)}
                    placeholder="Context note (optional)"
                    className="w-full self-start rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {story.features.theories ? (
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qcSuspected}
                        onChange={(e) => setQcSuspected(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      Theory (maybe)
                    </label>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!qcFromId || !qcToId || !qcEffectiveRel}
                      onClick={() => handleSubmitQuickConnect(false)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                    >
                      Add to tray
                    </button>
                    <button
                      type="button"
                      disabled={!qcFromId || !qcToId || !qcEffectiveRel}
                      onClick={() => handleSubmitQuickConnect(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Connect now
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Custom Preset Editor (Create / Update / Delete) */}
            {showPresetEditor && (
              <CapturePresetEditor
                story={story}
                kinds={kinds}
                relationTypes={relationTypes}
                visibleSnapshots={visibleSnapshots}
                kindsById={kindsById}
                relsById={relsById}
                initialPreset={editingPreset}
                onSave={handleSavePreset}
                onDelete={editingPreset ? handleDeletePreset : undefined}
                onCancel={() => {
                  setShowPresetEditor(false);
                  setEditingPreset(null);
                }}
              />
            )}

            {/* Custom Preset Runner (Multi-Entry & Formula Templates) */}
            {runningPreset && runningPreset.mode !== 'new_entry' && (
              <CapturePresetRunner
                key={runningPreset.id}
                preset={runningPreset}
                story={story}
                chapter={chapter}
                kinds={kinds}
                relationTypes={relationTypes}
                entries={entries}
                entriesById={entriesById}
                kindsById={kindsById}
                relsById={relsById}
                visibleSnapshots={visibleSnapshots}
                subjectEntry={subjectEntry}
                onStageItems={(items) => {
                  setStaged((prev) => [
                    ...prev,
                    ...items.map((it) => ({
                      id: createId('stg'),
                      formula: it.formula,
                      summary: it.summary,
                      certainty: it.suspected ? ('suspected' as const) : ('confirmed' as const),
                    })),
                  ]);
                }}
                onEditPreset={handleOpenEditPreset}
                onDeletePreset={handleDeletePreset}
                onClose={() => setRunningPresetId(null)}
              />
            )}
          </div>

          {/* Dynamic Action Row & Active Links for Selected Subject */}
          {subjectEntry && subjectKind && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-3">
              {/* Studio-Style Collapsible & Searchable Active Links Accordion */}
              {subjectActiveLinks.length > 0 && (
                <section
                  aria-label="Active links"
                  className={`rounded-xl border bg-[var(--surface-2)]/35 overflow-hidden transition-colors ${
                    activeLinksOpen
                      ? 'border-[var(--accent)]/40'
                      : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveLinksOpen((prev) => !prev)}
                    aria-expanded={activeLinksOpen}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left cursor-pointer hover:bg-[var(--surface-2)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset"
                  >
                    <div className="min-w-0 flex flex-col">
                      <div className="flex min-w-0 items-baseline gap-2 flex-wrap">
                        <span className="font-display text-[13.5px] font-semibold text-[var(--text)]">
                          Active links
                        </span>
                        <span className="text-[11.5px] text-[var(--muted)] font-mono-code tabular-nums">
                          {activeLinksOpen && activeLinksQuery.trim()
                            ? `${filteredSubjectActiveLinks.length} of ${subjectActiveLinks.length}`
                            : `${subjectActiveLinks.length}`}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                        Tap to update {subjectKind.name.toLowerCase()} progression or end
                      </span>
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
                        activeLinksOpen ? 'rotate-90 text-[var(--accent)]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {activeLinksOpen && (
                    <div className="border-t border-[var(--border)] bg-[var(--surface)]/75 p-2.5 flex flex-col gap-2.5">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                        <input
                          type="text"
                          value={activeLinksQuery}
                          onChange={(e) => setActiveLinksQuery(e.target.value)}
                          placeholder={`Search ${subjectActiveLinks.length} active ${subjectActiveLinks.length === 1 ? 'link' : 'links'} by target, relation, or role…`}
                          aria-label="Search active links"
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-8 pr-7 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        {activeLinksQuery && (
                          <button
                            type="button"
                            onClick={() => setActiveLinksQuery('')}
                            aria-label="Clear active links search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {filteredSubjectActiveLinks.length === 0 ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">
                          <span>No active links match &ldquo;{activeLinksQuery}&rdquo;.</span>
                          <button
                            type="button"
                            onClick={() => setActiveLinksQuery('')}
                            className="font-medium text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                          >
                            Clear search
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                          {filteredSubjectActiveLinks.map((item, idx) => {
                            const otherDisplayName =
                              getEntryNameAt(index, entriesById, item.other.id, chapter) ||
                              item.other.name;
                            const spanText = formatChapterSpan(
                              story.vocabulary.unitShort,
                              item.link.interval.start,
                              item.link.interval.end,
                              chapter,
                            );
                            return (
                              <div
                                key={`${item.link.fromId}_${item.link.relationTypeId}_${item.link.toId}_${idx}`}
                                className="flex w-full sm:w-auto sm:inline-flex items-center justify-between sm:justify-start gap-1.5 sm:gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] pl-2.5 sm:pl-2 pr-1.5 sm:pr-1 py-1.5 sm:py-1 text-xs max-w-full"
                              >
                                <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-1 gap-y-0.5 min-w-0">
                                  <span
                                    className="h-2 w-2 rounded-full shrink-0"
                                    style={{ backgroundColor: item.rel.color }}
                                  />
                                  <span className="text-[var(--muted)] shrink-0">
                                    {item.rel.phrases[0] || item.rel.name}
                                  </span>
                                  {onPeekEntry ? (
                                    <button
                                      type="button"
                                      onClick={() => onPeekEntry(item.other.id)}
                                      title={`Peek ${otherDisplayName} sheet`}
                                      className="font-semibold text-[var(--text)] hover:text-[var(--accent)] hover:underline underline-offset-2 cursor-pointer text-left sm:truncate"
                                    >
                                      {otherDisplayName}
                                    </button>
                                  ) : (
                                    <span className="font-semibold text-[var(--text)] sm:truncate">
                                      {otherDisplayName}
                                    </span>
                                  )}
                                  {item.link.role && (
                                    <span className="text-[var(--accent)] font-medium sm:truncate">
                                      · {item.link.role}
                                    </span>
                                  )}
                                  <span className="text-[10.5px] text-[var(--muted)] font-mono-code tabular-nums shrink-0">
                                    · {spanText}
                                  </span>
                                </div>
                                <div className="inline-flex items-center gap-0.5 shrink-0 sm:ml-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveAction({ type: 'relation', rel: item.rel });
                                      setActionSelectedTargetId(item.other.id);
                                      setActionTargetQuery(otherDisplayName);
                                      setActionRole(item.link.role ?? '');
                                      setActionNote(item.link.note ?? '');
                                      requestAnimationFrame(() => {
                                        tapActionPanelRef.current?.scrollIntoView({
                                          behavior: 'smooth',
                                          block: 'nearest',
                                        });
                                      });
                                    }}
                                    title="Update role / level on this link"
                                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                                  >
                                    Update
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const fromEntry =
                                        entriesById.get(item.link.fromId) ?? subjectEntry;
                                      const toEntry =
                                        entriesById.get(item.link.toId) ?? item.other;
                                      const phrase = item.rel.phrases[0] || item.rel.name;
                                      pushStaged(
                                        `UNLINK(${formatEntryRef(fromEntry)}, ${quoteString(phrase)}, ${formatEntryRef(toEntry)})`,
                                        `End ${subjectDisplayName} ${phrase} ${otherDisplayName}`,
                                      );
                                    }}
                                    title="End this link"
                                    aria-label={`End link to ${otherDisplayName}`}
                                    className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                                  >
                                    <Unlink className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Ordered Ladder 1-tap controls */}
              {subjectFields.some(
                (f) => f.type === 'choice' && f.ordered && f.choices.length > 0,
              ) && (
                <div className="flex flex-wrap gap-2">
                  {subjectFields
                    .filter((f) => f.type === 'choice' && f.ordered && f.choices.length > 0)
                    .map((field) => {
                      const curr = subjectSnapshot?.fields[field.id]?.value ?? '—';
                      return (
                        <div
                          key={field.id}
                          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5"
                        >
                          <div className="text-xs">
                            <span className="text-[var(--muted)]">{field.label}: </span>
                            <span className="font-semibold text-[var(--text)] tabular-nums">
                              {curr}
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleLadderStep(field, 1)}
                              className="inline-flex items-center gap-0.5 rounded-md bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-white hover:opacity-90 cursor-pointer"
                              title={`Step ${field.label} up`}
                            >
                              <ArrowUp className="h-3 w-3" />
                              Up
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLadderStep(field, -1)}
                              className="inline-flex items-center gap-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                              title={`Step ${field.label} down`}
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Grouped, Searchable Capture Update Deck */}
              {(() => {
                const catalog = getCompleteCaptureCatalog(subjectKind, relationTypes, {
                  allowQuotes: story.features.quotes,
                  allowPortrait: Boolean(onOpenPortraitModal),
                  allowEvents: timelineKinds.length > 0,
                });
                const { groups, hiddenCount, totalCount } = filterAndGroupCaptureActions(catalog, {
                  showAll: tapShowAllActions,
                  query: tapActionQuery,
                });
                const matchingCustomShortcuts = (story.customShortcuts ?? []).filter(
                  (sc) => !sc.kindId || !sc.relationTypeId || sc.kindId === subjectKind.id,
                );

                return (
                  <div className="space-y-3">
                    {/* Action Filter & Quick / Show All Segmented Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                        <input
                          type="text"
                          value={tapActionQuery}
                          onChange={(e) => setTapActionQuery(e.target.value)}
                          placeholder={`Filter updates for ${subjectDisplayName}…`}
                          aria-label={`Filter updates for ${subjectDisplayName}`}
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-8 pr-7 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        {tapActionQuery && (
                          <button
                            type="button"
                            onClick={() => setTapActionQuery('')}
                            aria-label="Clear update filter"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      <div
                        role="group"
                        aria-label="Capture updates visibility"
                        className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px] shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setTapShowAllActions(false)}
                          aria-pressed={!tapShowAllActions}
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                            !tapShowAllActions
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-2xs'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Quick
                        </button>
                        <button
                          type="button"
                          onClick={() => setTapShowAllActions(true)}
                          aria-pressed={tapShowAllActions}
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                            tapShowAllActions
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-2xs'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Show all ({totalCount})
                        </button>
                      </div>
                    </div>

                    {groups.length === 0 ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]">
                        <span>No updates match &ldquo;{tapActionQuery}&rdquo;.</span>
                        <button
                          type="button"
                          onClick={() => setTapActionQuery('')}
                          className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Clear filter
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {groups.map((grp, gIdx) => (
                          <div
                            key={grp.group}
                            className={
                              gIdx > 0 ? 'pt-2.5 border-t border-[var(--border)]/70 space-y-1.5' : 'space-y-1.5'
                            }
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                                {grp.title}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {grp.items.map((act) => {
                                if (act.kind === 'field' && act.field) {
                                  const field = act.field;
                                  const snapField = subjectSnapshot?.fields[field.id];
                                  const listItems = subjectSnapshot?.listFields[field.id];
                                  const currentVal =
                                    field.type === 'list'
                                      ? listItems && listItems.length > 0
                                        ? `${listItems.length}`
                                        : ''
                                      : snapField?.value ?? '';
                                  const isActive =
                                    activeAction?.type === 'field' &&
                                    activeAction.field.id === field.id;
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'field', field });
                                        setActionSelectedTargetId(
                                          field.type === 'entry'
                                            ? subjectSnapshot?.fields[field.id]?.targetId ?? null
                                            : null,
                                        );
                                        setActionTargetQuery('');
                                        setActionNewTargetKindId(field.entryKindId ?? defaultKindId);
                                        setActionValue(
                                          field.type === 'list'
                                            ? ''
                                            : subjectSnapshot?.fields[field.id]?.value ?? '',
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        isActive
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : act.pinned
                                            ? 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                            : 'border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      <span>
                                        {field.type === 'list' ? `+ ${field.label}` : field.label}
                                      </span>
                                      {currentVal && (
                                        <span className="max-w-[110px] truncate text-[11px] font-normal text-[var(--muted)]">
                                          · {currentVal}
                                        </span>
                                      )}
                                    </button>
                                  );
                                }

                                if (act.kind === 'relation' && act.relation) {
                                  const rel = act.relation;
                                  const isActive =
                                    activeAction?.type === 'relation' &&
                                    activeAction.rel.id === rel.id;
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'relation', rel });
                                        setActionSelectedTargetId(null);
                                        setActionTargetQuery('');
                                        setActionNewTargetKindId(
                                          rel.allowedTargetKindIds[0] ?? defaultKindId,
                                        );
                                        setActionRole('');
                                        setActionNote('');
                                      }}
                                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        isActive
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : act.pinned
                                            ? 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                            : 'border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      <span
                                        className="h-2 w-2 rounded-full shrink-0"
                                        style={{ backgroundColor: rel.color }}
                                      />
                                      {rel.captureLabel || rel.name}
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'rename') {
                                  const isActive = activeAction?.type === 'rename';
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'rename' });
                                        setActionValue('');
                                        setActionNote('');
                                        setActionSuspected(false);
                                        setRenameKeepAlias(
                                          !normalizeName(subjectDisplayName).startsWith('unknown'),
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        isActive
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      <Tag className="h-3 w-3 text-[var(--muted)]" />
                                      Update Name
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'alias') {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'alias' });
                                        setActionValue('');
                                        setActionNote('');
                                      }}
                                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        activeAction?.type === 'alias'
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      + Alias
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'portrait' && onOpenPortraitModal) {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() =>
                                        onOpenPortraitModal(subjectEntry.id, chapter)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                                    >
                                      <Camera className="h-3 w-3 text-[var(--muted)]" />
                                      Portrait
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'desc') {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'desc' });
                                        setActionValue('');
                                      }}
                                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        activeAction?.type === 'desc'
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      + Description
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'quote') {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'quote' });
                                        setActionValue('');
                                      }}
                                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        activeAction?.type === 'quote'
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      + Quote
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'note') {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveAction({ type: 'note' });
                                        setActionValue('');
                                      }}
                                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        activeAction?.type === 'note'
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      + Note
                                    </button>
                                  );
                                }

                                if (act.coreAction === 'event') {
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      title={`Log an event involving ${subjectDisplayName}`}
                                      onClick={() => {
                                        setEventParticipantIds([subjectEntry.id]);
                                        setEventTitle('');
                                        setEventTimeLabel('');
                                        setEventPlaceId(null);
                                        setActiveAction({ type: 'event' });
                                      }}
                                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        activeAction?.type === 'event'
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      + Event
                                    </button>
                                  );
                                }

                                return null;
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {!tapShowAllActions && !tapActionQuery.trim() && hiddenCount > 0 && (
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => setTapShowAllActions(true)}
                          className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                        >
                          +{hiddenCount} more {hiddenCount === 1 ? 'update' : 'updates'} available in Show all
                        </button>
                      </div>
                    )}

                    {matchingCustomShortcuts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-dashed border-[var(--border)]">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)] mr-1">
                          Shortcuts
                        </span>
                        {matchingCustomShortcuts.map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => {
                              if (sc.relationTypeId) {
                                const rel = relsById.get(sc.relationTypeId);
                                if (!rel) return;
                                setActiveAction({ type: 'relation', rel });
                                setActionSelectedTargetId(null);
                                setActionTargetQuery('');
                                setActionNewTargetKindId(
                                  rel.allowedTargetKindIds[0] ?? defaultKindId,
                                );
                                setActionRole(sc.defaultRole ?? '');
                                setActionNote('');
                              } else if (sc.kindId && kindsById.has(sc.kindId)) {
                                setNewEntryKindId(sc.kindId);
                                setShowNewEntryInline(true);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: sc.color || 'var(--accent)' }}
                            />
                            {sc.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Active Action Input Panel */}
          {activeAction && (
            <div
              ref={tapActionPanelRef}
              className="rounded-xl border border-[var(--accent)] bg-[var(--surface)] p-3.5 flex flex-col gap-2.5"
            >
              {activeAction.type === 'multi_fields' && subjectKind && subjectEntry && (
                <>
                  <div className="text-xs font-semibold text-[var(--text)]">
                    Update {subjectKind.name} fields for {subjectDisplayName}
                  </div>
                  <KindFieldsEditor
                    kind={subjectKind}
                    values={multiFieldValues}
                    entryRefs={multiFieldRefs}
                    kindsById={kindsById}
                    visibleSnapshots={visibleSnapshots}
                    excludeEntryId={subjectEntry.id}
                    compact={compactMode}
                    onChangeValue={(fid, val) =>
                      setMultiFieldValues((prev) => ({ ...prev, [fid]: val }))
                    }
                    onChangeEntryRef={(fid, tok) =>
                      setMultiFieldRefs((prev) => ({ ...prev, [fid]: tok }))
                    }
                  />
                </>
              )}

              {activeAction.type === 'field' && (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text)]">
                    <span>
                      {activeAction.field.type === 'list' ? 'Add to' : 'Set'}{' '}
                      {activeAction.field.label}
                    </span>
                    {activeAction.field.type === 'entry' && activeAction.field.entryKindId && (
                      <span className="font-normal text-[11px] text-[var(--muted)]">
                        {kindsById.get(activeAction.field.entryKindId)?.plural ?? 'Entries'}
                      </span>
                    )}
                  </div>
                  {activeAction.field.type === 'entry' ? (
                    (() => {
                      const entryCandidates = visibleSnapshots
                        .filter((snap) => {
                          if (snap.entry.id === subjectEntry?.id) return false;
                          if (
                            activeAction.field.entryKindId &&
                            snap.entry.kindId !== activeAction.field.entryKindId
                          ) {
                            return false;
                          }
                          if (!actionTargetQuery.trim()) return true;
                          const q = normalizeName(actionTargetQuery);
                          return (
                            normalizeName(snap.entry.name).includes(q) ||
                            snap.aliases.some((a) => normalizeName(a.name).includes(q))
                          );
                        })
                        .slice(0, 24);
                      const exactMatch = entryCandidates.some(
                        (s) => normalizeName(s.entry.name) === normalizeName(actionTargetQuery),
                      );
                      return (
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            value={actionTargetQuery}
                            onChange={(e) => {
                              setActionTargetQuery(e.target.value);
                              setActionSelectedTargetId(null);
                            }}
                            placeholder={`Search or type new ${
                              activeAction.field.entryKindId
                                ? kindsById.get(activeAction.field.entryKindId)?.name.toLowerCase() ??
                                  'entry'
                                : 'entry'
                            }...`}
                            autoFocus
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                            {entryCandidates.map((snap) => (
                              <button
                                key={snap.entry.id}
                                type="button"
                                onClick={() => {
                                  setActionSelectedTargetId(snap.entry.id);
                                  setActionValue(snap.entry.name);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                  actionSelectedTargetId === snap.entry.id
                                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                                }`}
                              >
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{
                                    backgroundColor:
                                      actionSelectedTargetId === snap.entry.id
                                        ? '#fff'
                                        : snap.kind.color,
                                  }}
                                />
                                {snap.entry.name}
                              </button>
                            ))}
                          </div>
                          {actionTargetQuery.trim() && !exactMatch && !actionSelectedTargetId && (
                            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-[var(--accent)]/60 bg-[var(--accent-soft)]/40 px-2.5 py-1.5 text-xs">
                              <span className="text-[var(--text)]">
                                Will create new{' '}
                                <strong>
                                  {kindsById.get(
                                    activeAction.field.entryKindId ?? actionNewTargetKindId,
                                  )?.name ?? 'Entry'}
                                </strong>{' '}
                                "{actionTargetQuery.trim()}" and link it
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : activeAction.field.type === 'choice' &&
                    activeAction.field.choices.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {activeAction.field.choices.length > 8 && (
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                          <input
                            type="text"
                            value={actionChoiceQuery}
                            onChange={(e) => setActionChoiceQuery(e.target.value)}
                            placeholder={`Search ${activeAction.field.label.toLowerCase()}...`}
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-8 pr-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {activeAction.field.choices
                          .filter((c) => {
                            const q = normalizeName(actionChoiceQuery);
                            if (!q) return true;
                            return (
                              normalizeName(c.value).includes(q) ||
                              (c.label ? normalizeName(c.label).includes(q) : false)
                            );
                          })
                          .map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setActionValue(c.value)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                actionValue === c.value
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                              }`}
                            >
                              {c.label ? `${c.value} (${c.label})` : c.value}
                            </button>
                          ))}
                      </div>
                    </div>
                  ) : (
                    <input
                      type={activeAction.field.type === 'number' ? 'number' : 'text'}
                      value={actionValue}
                      onChange={(e) => setActionValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitAction();
                      }}
                      autoFocus
                      placeholder={
                        activeAction.field.type === 'list'
                          ? `Add ${activeAction.field.label.toLowerCase()} (comma-separated for multiple)...`
                          : `Enter ${activeAction.field.label.toLowerCase()}...`
                      }
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  )}
                </>
              )}

              {activeAction.type === 'relation' &&
                (() => {
                  const selectedTargetEntry = actionSelectedTargetId
                    ? entries.find((e) => e.id === actionSelectedTargetId)
                    : null;
                  const selectedTargetKind = selectedTargetEntry
                    ? kindsById.get(selectedTargetEntry.kindId)
                    : null;
                  const suggestedRoles = Array.from(
                    new Set([
                      ...(activeAction.rel.rolePresets ?? []),
                      ...(selectedTargetKind?.roleOptions ?? []),
                    ]),
                  );
                  const roleFieldLabel = activeAction.rel.roleLabel?.trim() || 'Role / Level';
                  const allowedTargetKinds =
                    activeAction.rel.allowedTargetKindIds.length > 0
                      ? activeAction.rel.allowedTargetKindIds
                          .map((id) => kindsById.get(id))
                          .filter((k): k is Kind => Boolean(k))
                      : kinds.filter((k) => !k.isTimeline);
                  const allowedTargetLabel =
                    activeAction.rel.allowedTargetKindIds.length > 0
                      ? allowedTargetKinds.map((k) => k.plural).join(', ')
                      : null;
                  const hasExactMatch = targetCandidates.some(
                    (s) => normalizeName(s.entry.name) === normalizeName(actionTargetQuery),
                  );

                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text)]">
                        <span>
                          {subjectDisplayName}{' '}
                          {activeAction.rel.phrases[0] || activeAction.rel.name}...
                        </span>
                        {allowedTargetLabel && (
                          <span className="font-normal text-[11px] text-[var(--muted)]">
                            Targets: {allowedTargetLabel}
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={actionTargetQuery}
                        onChange={(e) => {
                          setActionTargetQuery(e.target.value);
                          setActionSelectedTargetId(null);
                        }}
                        placeholder="Search existing target or type a new name..."
                        autoFocus
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                        {targetCandidates.map((snap) => (
                          <button
                            key={snap.entry.id}
                            type="button"
                            onClick={() => setActionSelectedTargetId(snap.entry.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              actionSelectedTargetId === snap.entry.id
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor:
                                  actionSelectedTargetId === snap.entry.id
                                    ? '#fff'
                                    : snap.kind.color,
                              }}
                            />
                            {snap.entry.name}
                          </button>
                        ))}
                      </div>

                      {/* Inline Create & Link Banner when typed target isn't in story yet */}
                      {actionTargetQuery.trim() && !hasExactMatch && !actionSelectedTargetId && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--accent)]/60 bg-[var(--accent-soft)]/40 px-2.5 py-1.5 text-xs">
                          <span className="text-[var(--text)]">
                            Create new target <strong>"{actionTargetQuery.trim()}"</strong> as
                          </span>
                          {allowedTargetKinds.length > 1 ? (
                            <div className="w-40">
                              <SearchableOptionSelect
                                value={actionNewTargetKindId}
                                onChange={(v) => v && setActionNewTargetKindId(v)}
                                options={allowedTargetKinds.map((k) => ({
                                  value: k.id,
                                  label: k.name,
                                  sigil: k.sigil,
                                  color: k.color,
                                }))}
                                allowClear={false}
                                placeholder="Kind…"
                                searchPlaceholder="Search kinds…"
                                ariaLabel="New target kind"
                              />
                            </div>
                          ) : (
                            <span className="font-semibold text-[var(--accent)]">
                              {allowedTargetKinds[0]?.name} ({allowedTargetKinds[0]?.sigil})
                            </span>
                          )}
                        </div>
                      )}

                      {suggestedRoles.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-[var(--muted)]">{roleFieldLabel}:</span>
                          {suggestedRoles.map((roleOpt) => (
                            <button
                              key={roleOpt}
                              type="button"
                              onClick={() => setActionRole(actionRole === roleOpt ? '' : roleOpt)}
                              className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                                actionRole === roleOpt
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                              }`}
                            >
                              {roleOpt}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={actionRole}
                          onChange={(e) => setActionRole(e.target.value)}
                          placeholder={`${roleFieldLabel} (optional)...`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                        />
                        <input
                          type="text"
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="Note (optional)..."
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                        />
                      </div>
                    </>
                  );
                })()}

              {(activeAction.type === 'desc' ||
                activeAction.type === 'quote' ||
                activeAction.type === 'note' ||
                activeAction.type === 'alias') && (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text)]">
                    <span>
                      {activeAction.type === 'desc' &&
                        `Add description for ${subjectDisplayName} (${formatUnitLabel(story.vocabulary.unitShort, chapter)})`}
                      {activeAction.type === 'quote' && `Quote by ${subjectDisplayName}`}
                      {activeAction.type === 'note' && `Note on ${subjectDisplayName}`}
                      {activeAction.type === 'alias' && `Alias for ${subjectDisplayName}`}
                    </span>
                    {activeAction.type === 'desc' && subjectSnapshot?.description && !actionValue && (
                      <button
                        type="button"
                        onClick={() => setActionValue(subjectSnapshot.description)}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        Copy previous
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitAction();
                    }}
                    autoFocus
                    placeholder={
                      activeAction.type === 'alias'
                        ? 'Alias or title...'
                        : activeAction.type === 'quote'
                          ? 'Exact quote...'
                          : activeAction.type === 'desc'
                            ? `What changed or was revealed at ${formatUnitLabel(story.vocabulary.unitShort, chapter)}?`
                            : 'Write here...'
                    }
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {activeAction.type === 'alias' && (
                    <>
                      <DuplicateNameHint
                        query={actionValue}
                        visibleSnapshots={visibleSnapshots}
                        excludeEntryId={subjectEntry?.id}
                      />
                      <input
                        type="text"
                        value={actionNote}
                        onChange={(e) => setActionNote(e.target.value)}
                        placeholder="Context (optional, e.g. among friends)..."
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                      />
                    </>
                  )}
                </>
              )}

              {activeAction.type === 'rename' && subjectEntry && (
                <>
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[var(--text)]">
                      Update name for {subjectDisplayName} at{' '}
                      {formatUnitLabel(story.vocabulary.unitShort, chapter)}
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      Records a chapter-stamped name reveal in the chronicle. To fix a typo without
                      adding history, edit the entry in Logs.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitAction();
                    }}
                    autoFocus
                    placeholder="New revealed name or identity..."
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <DuplicateNameHint
                    query={actionValue}
                    visibleSnapshots={visibleSnapshots}
                    excludeEntryId={subjectEntry.id}
                  />
                  <input
                    type="text"
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    placeholder="Reason / context (optional, e.g. True name revealed)..."
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={renameKeepAlias}
                      onChange={(e) => setRenameKeepAlias(e.target.checked)}
                      className="rounded border-[var(--border)] accent-[var(--accent)]"
                    />
                    Keep &ldquo;{subjectDisplayName}&rdquo; as a searchable alias
                  </label>
                </>
              )}

              {activeAction.type === 'event' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text)]">
                      Log{' '}
                      {(eventKindId
                        ? timelineKinds.find((k) => k.id === eventKindId)?.name
                        : timelineKind?.name) ?? 'Event'}
                    </div>
                    {timelineKinds.length > 1 && (
                      <div className="w-44">
                        <SearchableOptionSelect
                          value={eventKindId || timelineKind?.id || ''}
                          onChange={(v) => v && setEventKindId(v)}
                          options={timelineKinds.map((tk) => ({
                            value: tk.id,
                            label: tk.name,
                            sigil: tk.sigil,
                            color: tk.color,
                          }))}
                          allowClear={false}
                          placeholder="Event kind…"
                          searchPlaceholder="Search event kinds…"
                          ariaLabel="Tap event kind"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <input
                      type="text"
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder="What happened? *"
                      autoFocus
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <DuplicateNameHint
                      query={eventTitle}
                      visibleSnapshots={visibleSnapshots}
                      preferredKindId={eventKindId || timelineKind?.id}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="text"
                        value={eventParticipantQuery}
                        onChange={(e) => setEventParticipantQuery(e.target.value)}
                        placeholder="Search participants..."
                        aria-label="Search event participants"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-8 pr-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {(() => {
                        const q = normalizeName(eventParticipantQuery);
                        const matching = visibleSnapshots.filter((s) => {
                          if (eventParticipantIds.includes(s.entry.id)) return true;
                          if (!q) return true;
                          return (
                            normalizeName(s.entry.name).includes(q) ||
                            s.aliases.some((a) => normalizeName(a.name).includes(q))
                          );
                        });
                        const shown = q
                          ? matching.slice(0, 32)
                          : [
                              ...matching.filter((s) => eventParticipantIds.includes(s.entry.id)),
                              ...matching
                                .filter((s) => !eventParticipantIds.includes(s.entry.id))
                                .slice(0, 20),
                            ];
                        return shown.map((s) => {
                          const picked = eventParticipantIds.includes(s.entry.id);
                          return (
                            <button
                              key={s.entry.id}
                              type="button"
                              onClick={() =>
                                setEventParticipantIds((prev) =>
                                  picked
                                    ? prev.filter((id) => id !== s.entry.id)
                                    : [...prev, s.entry.id],
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium cursor-pointer ${
                                picked
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                              }`}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: picked ? '#fff' : s.kind.color }}
                              />
                              {s.entry.name}
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <SearchableOptionSelect
                      value={eventPlaceId ?? ''}
                      onChange={(nextVal) => setEventPlaceId(nextVal || null)}
                      placeholder="Location (optional)"
                      searchPlaceholder="Search location..."
                      ariaLabel="Event location"
                      options={visibleSnapshots
                        .filter(
                          (s) =>
                            locationKindIds.size === 0 || locationKindIds.has(s.entry.kindId),
                        )
                        .map((s) => ({
                          value: s.entry.id,
                          label: s.entry.name,
                          sublabel: s.kind.name,
                          color: s.kind.color,
                          sigil: s.kind.sigil,
                          keywords: s.aliases.map((a) => a.name),
                        }))}
                    />
                    <input
                      type="text"
                      value={eventTimeLabel}
                      onChange={(e) => setEventTimeLabel(e.target.value)}
                      placeholder="In-story time (optional)"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-1">
                {story.features.theories &&
                activeAction.type !== 'quote' &&
                activeAction.type !== 'note' ? (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={actionSuspected}
                      onChange={(e) => setActionSuspected(e.target.checked)}
                      className="rounded border-[var(--border)] accent-[var(--accent)]"
                    />
                    Mark as theory (maybe)
                  </label>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveAction(null)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitAction}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white"
                  >
                    Stage
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Staging Tray */}
          {staged.length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text)]">
                  Staging Tray ({staged.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowStagedFormulas((v) => !v)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  {showStagedFormulas ? 'Plain text' : 'Show formulas'}
                </button>
              </div>
              <div className="flex flex-col divide-y divide-[var(--border)]">
                {staged.map((item, idx) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[var(--text)]">
                          {onPeekEntry ? (
                            <ClickableFormulaText
                              text={item.summary}
                              entries={entries}
                              kinds={kinds}
                              onClickEntry={onPeekEntry}
                              matchPlainNames
                            />
                          ) : (
                            item.summary
                          )}
                        </div>
                        {showStagedFormulas && (
                          <div className="truncate font-mono text-[11px] text-[var(--muted)]">
                            {onPeekEntry ? (
                              <ClickableFormulaText
                                text={item.formula}
                                entries={entries}
                                kinds={kinds}
                                onClickEntry={onPeekEntry}
                              />
                            ) : (
                              item.formula
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStaged((prev) => {
                              const copy = prev.slice();
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              return copy;
                            })
                          }
                          className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)]"
                          title="Move up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStaged((prev) => prev.filter((s) => s.id !== item.id))}
                        className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* BATCH MODE (Large-Scale Connected Discovery Builder)               */}
      {/* ================================================================== */}
      {mode === 'batch' && (
        <div className="flex flex-col gap-3">
          {/* Optional Shared Scene & Bulk Context */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setBatchSceneOpen((v) => !v)}
              className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-[var(--surface-2)]/60 transition-colors ${
                batchSceneOpen ? 'rounded-t-xl' : 'rounded-xl'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {batchSceneOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                )}
                <span className="text-xs font-semibold text-[var(--text)]">
                  Shared Scene & Context
                </span>
                <span className="text-[11px] text-[var(--muted)] truncate">
                  Link everyone in this batch to an event, place, or group at once
                </span>
              </div>
              {batchSceneOpen &&
                (batchScene.eventTitle ||
                  batchScene.eventPlaceRef ||
                  batchScene.eventTimeLabel ||
                  batchScene.sharedLinkRelationId) && (
                  <span
                    className={`text-[11px] font-medium shrink-0 ${
                      batchBuildResult.missingEventTitle ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--accent)]'
                    }`}
                  >
                    {batchBuildResult.missingEventTitle ? 'Title required' : 'Active'}
                  </span>
                )}
            </button>

            {batchSceneOpen && (
              <div className="rounded-b-xl border-t border-[var(--border)] p-3 flex flex-col gap-3 bg-[var(--surface-2)]/40">
                {/* Shared Event (choose Timeline Event Kind, mandatory Title, batch or existing Place/Setting) */}
                {timelineKinds.length > 0 && (() => {
                  const selectedSceneEventKind =
                    (batchScene.eventKindId
                      ? timelineKinds.find((k) => k.id === batchScene.eventKindId)
                      : undefined) ?? timelineKinds[0];

                  const batchLocationOpts = batchDrafts
                    .filter(
                      (d) =>
                        d.name.trim() &&
                        (locationKindIds.size === 0
                          ? !kindsById.get(d.kindId)?.isTimeline
                          : locationKindIds.has(d.kindId)),
                    )
                    .map((d) => {
                      const dk = kindsById.get(d.kindId);
                      return {
                        value: `tmp:${d.tempId}`,
                        label: d.name.trim(),
                        sublabel: d.isExisting ? 'Batch' : `New · ${dk?.name ?? ''}`,
                        group: 'In this batch',
                        color: dk?.color,
                        sigil: dk?.sigil,
                      };
                    });

                  const existingLocationOpts = visibleSnapshots
                    .filter(
                      (s) =>
                        locationKindIds.size === 0
                          ? !s.kind.isTimeline
                          : locationKindIds.has(s.entry.kindId),
                    )
                    .map((s) => ({
                      value: `ent:${s.entry.id}`,
                      label: s.entry.name,
                      sublabel: s.kind.name,
                      group: 'Existing places',
                      color: s.kind.color,
                      sigil: s.kind.sigil,
                      keywords: s.aliases.map((a) => a.name),
                    }));

                  return (
                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <SearchableOptionSelect
                          value={selectedSceneEventKind.id}
                          onChange={(v) => {
                            if (!v) return;
                            setBatchScene((s) => ({
                              ...s,
                              eventKindId: v,
                            }));
                          }}
                          options={timelineKinds.map((tk) => ({
                            value: tk.id,
                            label: tk.name,
                            sigil: tk.sigil,
                            color: tk.color,
                          }))}
                          allowClear={false}
                          placeholder="Event kind…"
                          searchPlaceholder="Search event kinds…"
                          ariaLabel="Shared scene event kind"
                        />
                        <input
                          type="text"
                          value={batchScene.eventTitle ?? ''}
                          onChange={(e) =>
                            setBatchScene((s) => ({ ...s, eventTitle: e.target.value }))
                          }
                          placeholder={`${selectedSceneEventKind.name} title (required) *`}
                          aria-label="Shared scene event title"
                          aria-required="true"
                          className={`rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)] ${
                            batchBuildResult.missingEventTitle
                              ? 'border-amber-500 ring-1 ring-amber-500/30'
                              : 'border-[var(--border)]'
                          }`}
                        />
                        <SearchableOptionSelect
                          value={batchScene.eventPlaceRef ?? ''}
                          onChange={(nextVal) =>
                            setBatchScene((s) => ({
                              ...s,
                              eventPlaceRef: nextVal || null,
                            }))
                          }
                          placeholder="Location (optional)"
                          searchPlaceholder="Search batch or existing place..."
                          ariaLabel="Shared event location"
                          options={[...batchLocationOpts, ...existingLocationOpts]}
                        />
                        <input
                          type="text"
                          value={batchScene.eventTimeLabel ?? ''}
                          onChange={(e) =>
                            setBatchScene((s) => ({ ...s, eventTimeLabel: e.target.value }))
                          }
                          placeholder="In-story time (optional)"
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      {batchBuildResult.missingEventTitle && (
                        <div
                          role="alert"
                          className="flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Enter a {selectedSceneEventKind.name.toLowerCase()} title (required) or clear the location/time fields.
                          </span>
                        </div>
                      )}
                      <DuplicateNameHint
                        query={batchScene.eventTitle ?? ''}
                        visibleSnapshots={visibleSnapshots}
                        preferredKindId={selectedSceneEventKind.id}
                      />
                    </div>
                  );
                })()}

                {/* Shared Context Relation applied to all compatible batch entries */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <SearchableOptionSelect
                    value={batchScene.sharedLinkRelationId ?? ''}
                    onChange={(nextRelId) =>
                      setBatchScene((s) => ({
                        ...s,
                        sharedLinkRelationId: nextRelId || null,
                        sharedLinkTargetRef: null,
                      }))
                    }
                    placeholder="Apply shared link to compatible entries..."
                    searchPlaceholder="Search relations..."
                    ariaLabel="Shared relation for batch"
                    allowClear
                    options={relationTypes
                      .filter((r) => !r.archived)
                      .map((r) => ({
                        value: r.id,
                        label: `All ${r.phrases[0] || r.name}…`,
                        sublabel: r.name,
                        color: r.color,
                      }))}
                  />

                  {batchScene.sharedLinkRelationId && (
                    <>
                      {(() => {
                        const rel = relsById.get(batchScene.sharedLinkRelationId!);
                        const allow = rel?.allowedTargetKindIds ?? [];
                        const batchOpts = batchDrafts
                          .filter(
                            (d) =>
                              d.name.trim() && (allow.length === 0 || allow.includes(d.kindId)),
                          )
                          .map((d) => {
                            const dk = kindsById.get(d.kindId);
                            return {
                              value: `tmp:${d.tempId}`,
                              label: d.name.trim(),
                              sublabel: d.isExisting ? 'Batch' : `New · ${dk?.name ?? ''}`,
                              group: 'In this batch',
                              color: dk?.color,
                              sigil: dk?.sigil,
                            };
                          });
                        const existOpts = visibleSnapshots
                          .filter((s) => allow.length === 0 || allow.includes(s.entry.kindId))
                          .map((s) => ({
                            value: `ent:${s.entry.id}`,
                            label: s.entry.name,
                            sublabel: s.kind.name,
                            group: 'Existing entries',
                            color: s.kind.color,
                            sigil: s.kind.sigil,
                            keywords: s.aliases.map((a) => a.name),
                          }));
                        return (
                          <SearchableOptionSelect
                            value={batchScene.sharedLinkTargetRef ?? ''}
                            onChange={(nextVal) =>
                              setBatchScene((s) => ({
                                ...s,
                                sharedLinkTargetRef: nextVal || null,
                              }))
                            }
                            placeholder="— Target —"
                            searchPlaceholder="Search target..."
                            ariaLabel="Shared relation target"
                            options={[...batchOpts, ...existOpts]}
                          />
                        );
                      })()}

                      <input
                        type="text"
                        value={batchScene.sharedLinkRole ?? ''}
                        onChange={(e) =>
                          setBatchScene((s) => ({ ...s, sharedLinkRole: e.target.value }))
                        }
                        placeholder={`${relsById.get(batchScene.sharedLinkRelationId)?.roleLabel || 'Role / Level'} (opt)`}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Entries in this Discovery */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text)]">
                Entries in Discovery ({batchDrafts.filter((d) => d.name.trim()).length})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <SearchableOptionSelect
                  value={includeExistingId}
                  onChange={(nextId) => handleIncludeExistingInBatch(nextId)}
                  placeholder="+ Include existing..."
                  searchPlaceholder="Search existing entries..."
                  ariaLabel="Include existing entry in batch"
                  allowClear={false}
                  className="w-[195px]"
                  options={visibleSnapshots
                    .filter((s) => !s.kind.isTimeline)
                    .map((s) => ({
                      value: s.entry.id,
                      label: s.entry.name,
                      sublabel: s.kind.name,
                      color: s.kind.color,
                      sigil: s.kind.sigil,
                      keywords: s.aliases.map((a) => a.name),
                    }))}
                />
                <button
                  type="button"
                  onClick={() =>
                    setBatchDrafts((prev) => [
                      makeEmptyBatchDraft(quickBulkKindId || defaultKindId),
                      ...prev,
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add entry
                </button>
              </div>
            </div>

            {/* Quick Bulk Add Strip (comma-separated names) */}
            <div className="flex flex-col gap-1 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="w-40">
                  <SearchableOptionSelect
                    value={quickBulkKindId}
                    onChange={(nextId) => {
                      if (nextId) setQuickBulkKindId(nextId);
                    }}
                    placeholder="Kind..."
                    searchPlaceholder="Search kinds..."
                    ariaLabel="Bulk add kind"
                    options={kinds
                      .filter((k) => !k.isTimeline)
                      .map((k) => ({
                        value: k.id,
                        label: k.name,
                        sigil: k.sigil,
                        color: k.color,
                      }))}
                  />
                </div>
                <input
                  type="text"
                  value={quickBulkNames}
                  onChange={(e) => setQuickBulkNames(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleQuickBulkAdd();
                  }}
                  placeholder="Quick add multiple: e.g. Old Neil, Frye, Kenley..."
                  className="flex-1 min-w-[180px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={handleQuickBulkAdd}
                  disabled={!quickBulkNames.trim()}
                  className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap"
                >
                  Add all
                </button>
              </div>
              <DuplicateNameHint
                query={extractActiveBulkSegment(quickBulkNames)}
                visibleSnapshots={visibleSnapshots}
                preferredKindId={quickBulkKindId}
                actionHint="Include existing entry in batch instead of duplicating"
                onSelectExisting={(snap) => {
                  handleIncludeExistingInBatch(snap.entry.id);
                  const parts = quickBulkNames.split(',');
                  parts.pop();
                  setQuickBulkNames(parts.length > 0 ? `${parts.join(',')}, ` : '');
                }}
              />
            </div>

            {/* Entry Cards */}
            <div className="flex flex-col gap-2">
              {batchDrafts.map((draft, idx) => {
                const kind = kindsById.get(draft.kindId) ?? kinds[0];
                const isExpanded = batchExpandedIds.has(draft.tempId);
                const filledFieldCount =
                  Object.values(draft.fields).filter((v) => v.trim()).length +
                  draft.aliases.filter((a) => a.trim()).length;

                return (
                  <div
                    key={draft.tempId}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {draft.isExisting ? (
                        onPeekEntry && draft.existingEntryId ? (
                          <button
                            type="button"
                            onClick={() => onPeekEntry(draft.existingEntryId!)}
                            title={`Peek ${draft.name} sheet`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: kind?.color ?? 'var(--accent)' }}
                            />
                            {draft.name}
                            <span className="text-[10px] font-normal text-[var(--muted)]">
                              Existing · {kind?.name}
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-semibold text-[var(--text)]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: kind?.color ?? 'var(--accent)' }}
                            />
                            {draft.name}
                            <span className="text-[10px] font-normal text-[var(--muted)]">
                              Existing · {kind?.name}
                            </span>
                          </span>
                        )
                      ) : (
                        <>
                          <div className="w-36 shrink-0">
                            <SearchableOptionSelect
                              value={draft.kindId}
                              onChange={(nextKindId) => {
                                if (!nextKindId) return;
                                updateBatchDraft(draft.tempId, (d) => ({
                                  ...d,
                                  kindId: nextKindId,
                                  fields: {},
                                  entryFieldRefs: {},
                                }));
                              }}
                              placeholder="Kind..."
                              searchPlaceholder="Search kinds..."
                              ariaLabel={`Entry ${idx + 1} kind`}
                              options={kinds
                                .filter((k) => !k.isTimeline)
                                .map((k) => ({
                                  value: k.id,
                                  label: k.name,
                                  sigil: k.sigil,
                                  color: k.color,
                                }))}
                            />
                          </div>
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              updateBatchDraft(draft.tempId, (d) => ({
                                ...d,
                                name: e.target.value,
                              }))
                            }
                            placeholder={`${kind?.name ?? 'Entry'} name...`}
                            className="flex-1 min-w-[140px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] outline-none focus:border-[var(--accent)]"
                          />
                        </>
                      )}

                      <input
                        type="text"
                        value={draft.description}
                        onChange={(e) =>
                          updateBatchDraft(draft.tempId, (d) => ({
                            ...d,
                            description: e.target.value,
                          }))
                        }
                        placeholder="Short description (optional)..."
                        className="flex-[1.3] min-w-[160px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />

                      <div className="flex items-center gap-1 ml-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleBatchExpand(draft.tempId)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            isExpanded || filledFieldCount > 0
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          {kind?.name} fields
                          {filledFieldCount > 0 ? ` (${filledFieldCount})` : ''}
                        </button>
                        {batchDrafts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setBatchDrafts((prev) =>
                                prev.filter((d) => d.tempId !== draft.tempId),
                              );
                              setBatchLinks((prev) =>
                                prev.filter(
                                  (l) =>
                                    l.fromRef !== `tmp:${draft.tempId}` &&
                                    l.toRef !== `tmp:${draft.tempId}`,
                                ),
                              );
                            }}
                            aria-label="Remove entry from batch"
                            className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live duplicate hint while typing a new batch entry name */}
                    {!draft.isExisting && (
                      <DuplicateNameHint
                        query={draft.name}
                        visibleSnapshots={visibleSnapshots}
                        preferredKindId={draft.kindId}
                        actionHint="Switch this row to the existing entry instead of creating a duplicate"
                        onSelectExisting={(snap) =>
                          updateBatchDraft(draft.tempId, (d) => ({
                            ...d,
                            isExisting: true,
                            existingEntryId: snap.entry.id,
                            kindId: snap.entry.kindId,
                            name: snap.entry.name,
                          }))
                        }
                      />
                    )}

                    {/* Expanded Kind-Specific Fields & Aliases */}
                    {isExpanded && kind && (
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 flex flex-col gap-2.5">
                        <KindFieldsEditor
                          kind={kind}
                          values={draft.fields}
                          entryRefs={draft.entryFieldRefs}
                          kindsById={kindsById}
                          visibleSnapshots={visibleSnapshots}
                          batchOptions={batchDrafts
                            .filter((other) => other.tempId !== draft.tempId && other.name.trim())
                            .map((other) => ({
                              tempId: other.tempId,
                              kindId: other.kindId,
                              name: other.name,
                            }))}
                          excludeEntryId={draft.existingEntryId}
                          compact={compactMode}
                          onChangeValue={(fid, val) =>
                            updateBatchDraft(draft.tempId, (d) => ({
                              ...d,
                              fields: { ...d.fields, [fid]: val },
                            }))
                          }
                          onChangeEntryRef={(fid, tok) =>
                            updateBatchDraft(draft.tempId, (d) => ({
                              ...d,
                              entryFieldRefs: { ...(d.entryFieldRefs ?? {}), [fid]: tok },
                            }))
                          }
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                          <input
                            type="text"
                            value={draft.aliases.join(', ')}
                            onChange={(e) =>
                              updateBatchDraft(draft.tempId, (d) => ({
                                ...d,
                                aliases: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }))
                            }
                            placeholder="Aliases / titles (comma-separated)..."
                            className="flex-1 min-w-[160px] rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] outline-none"
                          />
                          {story.features.theories && (
                            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.suspected)}
                                onChange={(e) =>
                                  updateBatchDraft(draft.tempId, (d) => ({
                                    ...d,
                                    suspected: e.target.checked,
                                  }))
                                }
                                className="accent-[var(--accent)]"
                              />
                              Theory (maybe)
                            </label>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Connections Between Batch & Existing Entries */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="text-xs font-semibold text-[var(--text)]">
                  Connections ({batchLinks.length})
                </span>
              </div>
              <button
                type="button"
                onClick={addBatchLinkRow}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add connection
              </button>
            </div>

            {batchLinks.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                Connect newly discovered entries to each other or to existing entries (e.g., who
                belongs to which organization, walks which path, or owns which item).
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {batchLinks.map((lk) => {
                  const fromKindId = getRefKindId(lk.fromRef);
                  const validRels = relationTypes.filter(
                    (r) =>
                      !r.archived &&
                      (!fromKindId ||
                        r.allowedSourceKindIds.length === 0 ||
                        r.allowedSourceKindIds.includes(fromKindId)),
                  );
                  const selectedRel = relsById.get(lk.relationTypeId);
                  const allowedTargets = selectedRel?.allowedTargetKindIds ?? [];
                  const namedDrafts = batchDrafts.filter((d) => d.name.trim());
                  const validBatchTargets = namedDrafts.filter(
                    (d) =>
                      `tmp:${d.tempId}` !== lk.fromRef &&
                      (allowedTargets.length === 0 || allowedTargets.includes(d.kindId)),
                  );
                  const validExistingTargets = visibleSnapshots.filter(
                    (s) =>
                      `ent:${s.entry.id}` !== lk.fromRef &&
                      (allowedTargets.length === 0 || allowedTargets.includes(s.entry.kindId)),
                  );
                  const toKindId = getRefKindId(lk.toRef);
                  const toKind = toKindId ? kindsById.get(toKindId) : undefined;
                  const rolePresets = Array.from(
                    new Set([...(selectedRel?.rolePresets ?? []), ...(toKind?.roleOptions ?? [])]),
                  );

                  return (
                    <div
                      key={lk.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2 flex flex-col gap-1.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_0.9fr_auto] gap-1.5 items-center">
                        {/* From */}
                        <SearchableOptionSelect
                          value={lk.fromRef}
                          onChange={(nextFrom) => {
                            const nextKindId = getRefKindId(nextFrom);
                            const relStillValid =
                              selectedRel &&
                              (!nextKindId ||
                                selectedRel.allowedSourceKindIds.length === 0 ||
                                selectedRel.allowedSourceKindIds.includes(nextKindId));
                            const fallbackRel = relationTypes.find(
                              (r) =>
                                !r.archived &&
                                (!nextKindId ||
                                  r.allowedSourceKindIds.length === 0 ||
                                  r.allowedSourceKindIds.includes(nextKindId)),
                            );
                            setBatchLinks((prev) =>
                              prev.map((item) =>
                                item.id === lk.id
                                  ? {
                                      ...item,
                                      fromRef: nextFrom,
                                      relationTypeId: relStillValid
                                        ? item.relationTypeId
                                        : fallbackRel?.id ?? item.relationTypeId,
                                    }
                                  : item,
                              ),
                            );
                          }}
                          placeholder="— From —"
                          searchPlaceholder="Search source..."
                          ariaLabel="Connection source"
                          options={[
                            ...namedDrafts.map((d) => {
                              const dk = kindsById.get(d.kindId);
                              return {
                                value: `tmp:${d.tempId}`,
                                label: d.name.trim(),
                                sublabel: d.isExisting ? 'Batch' : `New · ${dk?.name ?? ''}`,
                                group: 'In this batch',
                                color: dk?.color,
                                sigil: dk?.sigil,
                              };
                            }),
                            ...visibleSnapshots
                              .filter((s) => !s.kind.isTimeline)
                              .map((s) => ({
                                value: `ent:${s.entry.id}`,
                                label: s.entry.name,
                                sublabel: s.kind.name,
                                group: 'Existing entries',
                                color: s.kind.color,
                                sigil: s.kind.sigil,
                                keywords: s.aliases.map((a) => a.name),
                              })),
                          ]}
                        />

                        {/* Relation */}
                        <SearchableOptionSelect
                          value={lk.relationTypeId}
                          onChange={(nextRelId) => {
                            if (!nextRelId) return;
                            setBatchLinks((prev) =>
                              prev.map((item) =>
                                item.id === lk.id
                                  ? { ...item, relationTypeId: nextRelId, toRef: '' }
                                  : item,
                              ),
                            );
                          }}
                          placeholder="Relation..."
                          searchPlaceholder="Search relations..."
                          ariaLabel="Connection relation"
                          options={validRels.map((r) => ({
                            value: r.id,
                            label: r.phrases[0] || r.name,
                            sublabel: r.directed ? `→ ${r.reverseName}` : '↔ mutual',
                            color: r.color,
                          }))}
                        />

                        {/* To */}
                        <SearchableOptionSelect
                          value={lk.toRef}
                          onChange={(nextTo) =>
                            setBatchLinks((prev) =>
                              prev.map((item) =>
                                item.id === lk.id ? { ...item, toRef: nextTo } : item,
                              ),
                            )
                          }
                          placeholder="— To —"
                          searchPlaceholder="Search target..."
                          ariaLabel="Connection target"
                          options={[
                            ...validBatchTargets.map((d) => {
                              const dk = kindsById.get(d.kindId);
                              return {
                                value: `tmp:${d.tempId}`,
                                label: d.name.trim(),
                                sublabel: d.isExisting ? 'Batch' : `New · ${dk?.name ?? ''}`,
                                group: 'In this batch',
                                color: dk?.color,
                                sigil: dk?.sigil,
                              };
                            }),
                            ...validExistingTargets.map((s) => ({
                              value: `ent:${s.entry.id}`,
                              label: s.entry.name,
                              sublabel: s.kind.name,
                              group: 'Existing entries',
                              color: s.kind.color,
                              sigil: s.kind.sigil,
                              keywords: s.aliases.map((a) => a.name),
                            })),
                          ]}
                        />

                        {/* Role / Level */}
                        <input
                          type="text"
                          value={lk.role}
                          onChange={(e) =>
                            setBatchLinks((prev) =>
                              prev.map((item) =>
                                item.id === lk.id ? { ...item, role: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder={`${selectedRel?.roleLabel || 'Role / Level'} (opt)`}
                          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setBatchLinks((prev) => prev.filter((item) => item.id !== lk.id))
                          }
                          aria-label="Remove connection"
                          className="p-1 text-[var(--muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {rolePresets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] text-[var(--muted)]">
                            {selectedRel?.roleLabel || 'Role'}:
                          </span>
                          {rolePresets.slice(0, 8).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setBatchLinks((prev) =>
                                  prev.map((item) =>
                                    item.id === lk.id
                                      ? { ...item, role: item.role === preset ? '' : preset }
                                      : item,
                                  ),
                                )
                              }
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                lk.role === preset
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TEXT MODE (Smart Autocomplete: Entries, Kind Fields & Relations)   */}
      {/* ================================================================== */}
      {mode === 'text' && (
        <div className="flex flex-col gap-2.5">
          {/* Sigil & Helper Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {kinds.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertAtCursor(k.sigil, 0, true)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
                  title={`${k.name} (${k.sigil})`}
                >
                  <span style={{ color: k.color }}>{k.sigil}</span>
                  {!compactMode && (
                    <span className="font-sans text-[11px] font-normal text-[var(--muted)]">
                      {k.name}
                    </span>
                  )}
                </button>
              ))}
              {story.features.theories && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertAtCursor('maybe ', 0, false)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                >
                  maybe
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowSignatureHelp((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--accent)]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Syntax
            </button>
          </div>

          {activeSignatureSpec && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
              <span className="font-mono font-semibold text-[var(--accent)]">
                {activeSignatureSpec.signature}
              </span>
              <span className="mx-2 text-[var(--muted)]">·</span>
              <span className="text-[var(--muted)]">{activeSignatureSpec.description}</span>
            </div>
          )}

          {/* Textarea with Kind-Aware Autocomplete */}
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={textValue}
              aria-label="Formula capture editor"
              onChange={(e) => {
                setTextValue(e.target.value);
                setCursorPos(e.target.selectionStart ?? e.target.value.length);
                setAutocompleteOpen(true);
              }}
              onClick={(e) => {
                const pos = e.currentTarget.selectionStart ?? textValue.length;
                setCursorPos(pos);
              }}
              onKeyUp={(e) => {
                if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
                const pos = e.currentTarget.selectionStart ?? textValue.length;
                setCursorPos(pos);
              }}
              onBlur={() => {
                window.setTimeout(() => setAutocompleteOpen(false), 120);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleApply();
                  return;
                }
                if (autocompleteSuggestions.length > 0 && autocompleteOpen) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setAutocompleteIdx((i) => (i + 1) % autocompleteSuggestions.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setAutocompleteIdx(
                      (i) => (i - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length,
                    );
                    return;
                  }
                  if (e.key === 'Tab' || e.key === 'Enter') {
                    e.preventDefault();
                    const picked =
                      autocompleteSuggestions[autocompleteIdx] ?? autocompleteSuggestions[0];
                    if (picked) {
                      insertAtCursor(picked.insert, picked.replaceLen, false);
                    }
                    return;
                  }
                }
                if (e.key === 'Escape') setAutocompleteOpen(false);
              }}
              rows={compactMode ? 4 : 6}
              placeholder={`Write quick lines or canonical formulas...\nTip: Type @Name. for Kind fields, @Name: "desc" to add a description, or @Name <verb> for relations`}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            {autocompleteSuggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Formula suggestions"
                className="absolute left-2 right-2 top-full z-20 mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg max-h-52 overflow-y-auto"
              >
                {autocompleteSuggestions.map((s, idx) => (
                  <button
                    key={s.label + s.sublabel}
                    type="button"
                    role="option"
                    aria-selected={idx === autocompleteIdx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertAtCursor(s.insert, s.replaceLen, false);
                    }}
                    onMouseEnter={() => setAutocompleteIdx(idx)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                      idx === autocompleteIdx
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="font-medium text-[var(--text)]">{s.label}</span>
                    <span className="font-mono text-[11px] text-[var(--muted)]">{s.sublabel}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {showSignatureHelp && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <code className="text-[var(--text)]">@Name: "desc"</code> — describe entry
              </div>
              <div>
                <code className="text-[var(--text)]">@Name.field = val</code> — set field
              </div>
              <div>
                <code className="text-[var(--text)]">@Name.list += val</code> — add list item
              </div>
              <div>
                <code className="text-[var(--text)]">@A +#Group as "Role"</code> — join group
              </div>
              <div>
                <code className="text-[var(--text)]">@A phrase @B as "Lvl"</code> — link entries
              </div>
              <div>
                <code className="text-[var(--text)]">!"Event" @A at %Place</code> — log event
              </div>
              <div>
                <code className="text-[var(--text)]">maybe ...</code> — log as theory
              </div>
              <div>
                <code className="text-[var(--text)]">{story.vocabulary.unitShort} 12: "Title"</code>{' '}
                — set chapter
              </div>
            </div>
          )}

          {recentFormulas.length > 0 && !textValue.trim() && !compactMode && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--muted)]">Recent:</span>
              {recentFormulas.slice(0, 4).map((f, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTextValue(f)}
                  className="max-w-[200px] truncate rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Preview & Diagnostics */}
      {plan && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text)]">
              Preview · {plan.validCount} of {plan.statements.length} ready
            </span>
            <div className="flex items-center gap-3">
              {plan.stubEntries.length > 0 && (
                <span className="text-[var(--accent)]">
                  +{plan.stubEntries.length} new{' '}
                  {plan.stubEntries.length === 1 ? 'entry' : 'entries'}
                </span>
              )}
              {mode === 'batch' && batchCompiledItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('text')}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                >
                  Edit in Text
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
            {plan.statements.map((stmt) => (
              <div
                key={stmt.statementId}
                className="flex flex-col gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-start gap-2">
                  {stmt.valid ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                  ) : stmt.diagnostics.some((d) => d.severity === 'error') ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                  )}
                  {onPeekEntry ? (
                    <ClickableFormulaText
                      text={stmt.plainPreview || stmt.rawText}
                      entries={entries}
                      kinds={kinds}
                      onClickEntry={onPeekEntry}
                      matchPlainNames
                      className="text-[var(--text)]"
                    />
                  ) : (
                    <span className="text-[var(--text)]">{stmt.plainPreview || stmt.rawText}</span>
                  )}
                </div>

                {stmt.diagnostics.map((d, di) => (
                  <div
                    key={di}
                    className={`ml-5 flex flex-col gap-1 text-[11px] ${
                      d.severity === 'error' ? 'text-[var(--danger)]' : 'text-[var(--warning)]'
                    }`}
                  >
                    <div>
                      {d.headline}
                      {d.detail ? ` — ${d.detail}` : ''}
                    </div>
                    {(d.quickFixes.length > 0 ||
                      (organicActions &&
                        isOrganicTriggerEnabled(story, 'consoleUnknownSyntax', 'console_unknown_syntax') &&
                        (d.code === 'E_UNKNOWN_SIGIL' ||
                          d.code === 'W_NEW_RELATION' ||
                          d.code === 'E_ROLE_UNASSIGNED'))) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {d.quickFixes.map((fix, fi) => (
                          <button
                            key={fi}
                            type="button"
                            onClick={() => handleQuickFix(fix, d)}
                            className="rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:opacity-90 cursor-pointer"
                          >
                            {fix.label}
                          </button>
                        ))}
                        {organicActions &&
                          isOrganicTriggerEnabled(story, 'consoleUnknownSyntax', 'console_unknown_syntax') &&
                          d.code === 'E_UNKNOWN_SIGIL' && (() => {
                            const sigilMatch = d.headline.match(/["'`]([^"'`\s])["'`]/);
                            const sigilChar = sigilMatch ? sigilMatch[1] : '';
                            return (
                              <button
                                type="button"
                                onClick={() => setMiniKindModal({ sigil: sigilChar })}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/60 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                              >
                                <Sparkles className="h-3 w-3" />
                                Create Kind {sigilChar ? `for "${sigilChar}"` : ''} in Mini-Studio…
                              </button>
                            );
                          })()}
                        {organicActions &&
                          isOrganicTriggerEnabled(story, 'consoleUnknownSyntax', 'console_unknown_syntax') &&
                          (d.code === 'W_NEW_RELATION' || d.code === 'E_ROLE_UNASSIGNED') && (() => {
                            const phraseMatch =
                              d.headline.match(/["'“]([^"'”]+)["'”]/) ??
                              d.detail?.match(/["'“]([^"'”]+)["'”]/);
                            const phraseGuess = phraseMatch ? phraseMatch[1] : '';
                            const activeRels = relationTypes.filter((r) => !r.archived);
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setMiniRelModal({ name: phraseGuess })}
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  Design {phraseGuess ? `"${phraseGuess}"` : 'Relation'} in Mini-Studio…
                                </button>
                                {d.code === 'W_NEW_RELATION' && phraseGuess && activeRels.length > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <select
                                      value={addPhraseRelId}
                                      onChange={(e) => {
                                        const rid = e.target.value;
                                        setAddPhraseRelId('');
                                        const targetRel = activeRels.find((r) => r.id === rid);
                                        if (!targetRel) return;
                                        organicActions.saveRelationAndMaybeLink({
                                          relation: {
                                            ...targetRel,
                                            phrases: Array.from(new Set([...targetRel.phrases, phraseGuess])),
                                          },
                                          isNew: false,
                                        });
                                      }}
                                      aria-label={`Add phrase ${phraseGuess} to existing relation`}
                                      className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                                    >
                                      <option value="">+ Add phrase to existing…</option>
                                      {activeRels.map((r) => (
                                        <option key={r.id} value={r.id}>
                                          {r.name}
                                        </option>
                                      ))}
                                    </select>
                                  </span>
                                )}
                              </>
                            );
                          })()}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Apply Action */}
      <div className="flex items-center justify-between gap-2 pt-1">
        {onSaveQuickNote && mode === 'text' && textValue.trim() && !editingStatement ? (
          <button
            type="button"
            onClick={() => {
              onSaveQuickNote(textValue.trim(), chapter);
              setTextValue('');
              onDraftChange?.('');
              onDone?.();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
          >
            <FileText className="h-3.5 w-3.5" />
            Save as Note
          </button>
        ) : (
          <span className="text-xs text-[var(--muted)]">
            {mode === 'text'
              ? 'Ctrl/Cmd + Enter to apply'
              : mode === 'batch'
                ? 'All entries & links apply atomically'
                : 'Atomic & undoable'}
          </span>
        )}

        <button
          type="button"
          onClick={handleApply}
          disabled={
            !plan ||
            plan.validCount === 0 ||
            (mode === 'batch' && batchBuildResult.missingEventTitle)
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          {editingStatement
            ? 'Save change'
            : plan && plan.validCount > 0
              ? `Apply ${plan.validCount}`
              : 'Apply'}
          <ChevronRight className="h-4 w-4 -mr-1" />
        </button>
      </div>
      {miniKindModal && organicActions && (
        <MiniKindEditorModal
          open={true}
          onClose={() => setMiniKindModal(null)}
          storyId={story.id}
          existingKinds={kinds}
          userKindPresets={organicActions.userKindPresets}
          initialSigil={miniKindModal.sigil}
          onSave={(newKind) => {
            organicActions.saveKindInline(newKind);
            setMiniKindModal(null);
          }}
        />
      )}

      {miniRelModal && organicActions && (
        <MiniRelationEditorModal
          open={true}
          onClose={() => setMiniRelModal(null)}
          story={story}
          kinds={kinds}
          existingRelations={relationTypes}
          userRelationPresets={organicActions.userRelationPresets}
          initialName={miniRelModal.name}
          submitLabel="Create Relation"
          onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
            organicActions.saveRelationAndMaybeLink({
              relation: rel,
              isNew: opts.isNew,
              bindRole: opts.bindRole,
              addToAtlasLocations: opts.addToAtlasLocations,
              saveAsPreset: opts.saveAsPreset,
              presetIntent: opts.presetIntent,
            });
            setMiniRelModal(null);
          }}
        />
      )}
    </div>
  );
}
