import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpNarrowWide,
  ArrowUpRight,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Download,
  Edit3,
  EyeOff,
  Filter,
  GitBranch,
  GitMerge,
  History,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Link2,
  List,
  MoreHorizontal,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import type {
  ChronicleDatabase,
  CompiledStoryIndex,
  Entry,
  FolioWidget,
  Kind,
  LogOp,
  MediaItem,
  NoteItem,
  RelationType,
  RoleHierarchyTier,
  Story,
  UnitNumber,
} from '../types/chronicle';
import {
  censorEndChapter,
  createId,
  formatChapterSpan,
  formatReference,
  formatUnitLabel,
  normalizeName,
  quoteString,
} from '../engine/normalize';
import {
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getGroupDescendants,
  getPastLinksForEntry,
  getVisibleEntrySnapshots,
  resolveMergedId,
} from '../engine/storyIndex';
import { findDependentOps } from '../engine/formulaEngine';
import { formatMergedDescriptions } from '../engine/workspaceHelpers';
import { isLocationKind } from '../utils/kindCapabilities';
import { EntryAvatar, KindIcon, MediaImage } from './KindIcon';
import { ClickableFormulaText } from './ClickableFormulaText';
import { LogStreamList } from './LogStreamList';
import { DuplicateNameHint, SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';
import { PortraitModal, type SavePortraitPayload } from './PortraitModal';
import {
  InlineFieldEditor,
  InlineRelationAdder,
  QuickAnyRelationAdder,
} from './EntrySheetInlineEditors';
import { getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { exportEntrySpoilerSafeHtml, exportEntrySpoilerSafePng } from '../utils/spoilerSafeExport';
import { loadMediaBlob } from '../data/mediaStore';
import { EntryCombobox, type ComboItem } from './EntryCombobox';
import {
  collectConnectionSectionFacets,
  computeSharedConnectionsAndPath,
  DEFAULT_SHEET_CONNECTION_FILTER,
  filterAndSortConnectionItems,
  isConnectionFilterActive,
  type SheetConnectionFilterState,
  type SheetConnectionItem,
  type SheetConnectionSort,
  type SheetFilterContext,
} from '../utils/entrySheetFilters';
import { buildDefaultLedgerColumns, DEFAULT_SCHEMA_QUERY } from '../utils/folioEngine';
import { OrgHierarchyChart, RoleLadderEditor } from './RoleHierarchyComponents';
import { StandardFilterBar } from './StandardFilterBar';
import {
  addRoleToHierarchy,
  flattenHierarchyRoles,
  getEffectiveRoleHierarchy,
  groupMembersByHierarchy,
  type HierarchyMemberItem,
  type HierarchySubGroupItem,
} from '../utils/roleHierarchy';
import {
  buildRoleUpdateFormula,
  buildSwitchAffiliationFormula,
  formatOrdinalStint,
  resolveRelationStints,
  type AffiliationStint,
} from '../utils/stintResolver';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import type { OrganicActions } from '../utils/organicResolver';
import { MiniKindEditorModal } from './MiniStudioModals';

export interface RenameEntryPayload {
  mode: 'chapter_change' | 'fix_typo';
  newName: string;
  chapter: UnitNumber;
  note?: string;
  certainty?: 'confirmed' | 'suspected';
  keepOldAsAlias: boolean;
}

interface EntrySheetViewProps {
  db: ChronicleDatabase;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  notes: NoteItem[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  entryId: string;
  organicActions?: OrganicActions;
  onBack: () => void;
  backLabel?: string;
  onPeekEntry: (id: string) => void;
  onOpenEntry: (id: string) => void;
  onOpenChapterPage: (ch: UnitNumber) => void;
  onOpenCaptureForEntry: (id: string) => void;
  onUpdateLinkRole?: (formula: string, chapter: UnitNumber) => void;
  onRunQuickFormula?: (script: string, chapter: UnitNumber) => void;
  onUpdateEntryRoleHierarchy?: (entryId: string, tiers: RoleHierarchyTier[] | null) => void;
  onEditStatement: (statementId: string, formulaText: string, chapter: UnitNumber) => void;
  onDeleteStatement: (statementId: string, cascade: boolean) => void;
  onUndoBatch?: (batchId: string) => void;
  onShowOnMap: (entryId: string) => void;
  onShowOnAtlas?: (entryId: string) => void;
  onShowOnChart: (entryId: string) => void;
  onOpenFullGallery?: (entryId: string) => void;
  onTogglePin: (entryId: string) => void;
  onToggleMinor: (entryId: string) => void;
  onRenameEntry: (entryId: string, payload: RenameEntryPayload) => void;
  onChangeEntryKind: (entryId: string, newKindId: string, fieldMap?: Record<string, string>) => void;
  onMergeEntry: (survivorId: string, absorbedId: string, chapter: UnitNumber) => void;
  onAddPicture: (entryId: string, dataUrl: string, caption: string, chapter: UnitNumber) => void;
  onSavePortrait?: (entryId: string, payload: SavePortraitPayload) => Promise<void>;
  onDeletePortrait?: (mediaId: string) => void;
  onJumpToChapter?: (chapter: UnitNumber) => void;
  onAddDescription?: (
    entryId: string,
    text: string,
    chapter: UnitNumber,
    suspected?: boolean,
  ) => void;
  onLinkIdentity?: (params: {
    sourceEntryId: string;
    targetEntryId: string | null;
    newName?: string;
    newKindId?: string;
    chapter: UnitNumber;
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  onUploadEntryCover?: (entryId: string, file: File) => void;
  onRemoveEntryCover?: (entryId: string) => void;
  onCompareEntry?: (entryId: string) => void;
  wikiTrail?: Array<{ id: string; name: string; color: string; sigil: string }>;
  onOpenFolioWithWidget?: (widget: FolioWidget, boardName?: string) => void;
}

export function EntrySheetView({
  db,
  story,
  kinds,
  relationTypes,
  entries,
  notes,
  media,
  index,
  entryId,
  organicActions,
  onBack,
  backLabel = 'Library',
  onPeekEntry,
  onOpenEntry,
  onOpenChapterPage,
  onOpenCaptureForEntry,
  onUpdateLinkRole,
  onRunQuickFormula,
  onUpdateEntryRoleHierarchy,
  onEditStatement,
  onDeleteStatement,
  onUndoBatch,
  onShowOnMap,
  onShowOnAtlas,
  onShowOnChart,
  onOpenFullGallery,
  onTogglePin,
  onToggleMinor,
  onRenameEntry,
  onChangeEntryKind,
  onMergeEntry,
  onAddPicture,
  onSavePortrait,
  onDeletePortrait,
  onJumpToChapter,
  onAddDescription,
  onLinkIdentity,
  onDeleteEntry,
  onUploadEntryCover,
  onRemoveEntryCover,
  onCompareEntry,
  wikiTrail = [],
  onOpenFolioWithWidget,
}: EntrySheetViewProps) {
  const [portraitModalOpen, setPortraitModalOpen] = useState(false);
  const [editingKindOpen, setEditingKindOpen] = useState(false);
  const [portraitModalMediaId, setPortraitModalMediaId] = useState<string | null>(null);
  const [descViewMode, setDescViewMode] = useState<'merged' | 'log'>('merged');
  const [addingDesc, setAddingDesc] = useState(false);
  const [newDescText, setNewDescText] = useState('');
  const [newDescChapter, setNewDescChapter] = useState<string>(
    String(story.liveFollow ? Math.max(index.maxChapter, story.readingChapter) : story.viewChapter),
  );
  const [newDescSuspected, setNewDescSuspected] = useState(false);
  const [expandedFieldHistory, setExpandedFieldHistory] = useState<string | null>(null);
  const [expandedRelHistory, setExpandedRelHistory] = useState<Record<string, boolean>>({});
  const [includeRolledUpIdentity, setIncludeRolledUpIdentity] = useState(false);
  const [addingIdentity, setAddingIdentity] = useState(false);
  const [identityMode, setIdentityMode] = useState<'new' | 'existing'>('new');
  const [newIdentityName, setNewIdentityName] = useState('');
  const [newIdentityKindId, setNewIdentityKindId] = useState('');
  const [existingIdentityQuery, setExistingIdentityQuery] = useState('');
  const [existingIdentityId, setExistingIdentityId] = useState('');
  const [identityChapter, setIdentityChapter] = useState<string>(
    String(story.liveFollow ? Math.max(index.maxChapter, story.readingChapter) : story.viewChapter),
  );
  const [includeSubGroups, setIncludeSubGroups] = useState(true);
  const [hideTheories, setHideTheories] = useState(false);
  const [historySortDirection, setHistorySortDirection] = useState<'asc' | 'desc'>(
    () => loadStoryPageMemory(story.id).entryHistorySortDirection ?? 'asc',
  );
  useEffect(() => {
    setHistorySortDirection(loadStoryPageMemory(story.id).entryHistorySortDirection ?? 'asc');
  }, [story.id]);
  const toggleHistorySortDirection = () => {
    setHistorySortDirection((prev) => {
      const next = prev === 'asc' ? 'desc' : 'asc';
      saveStoryPageMemoryPatch(story.id, { entryHistorySortDirection: next });
      return next;
    });
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedOverrides, setCollapsedOverrides] = useState<Record<string, boolean>>({});
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [addingUnsetFieldId, setAddingUnsetFieldId] = useState<string>('');
  const [showUnsetPicker, setShowUnsetPicker] = useState(false);
  const [addingRelKey, setAddingRelKey] = useState<string | null>(null);
  const [addingAnyRel, setAddingAnyRel] = useState(false);

  // Unified per-section list searches & schema-driven connection filters
  const [fieldsSearch, setFieldsSearch] = useState('');
  const [membersSearch, setMembersSearch] = useState('');
  const [linksSearch, setLinksSearch] = useState('');
  const [eventsSearch, setEventsSearch] = useState('');
  const [quotesSearch, setQuotesSearch] = useState('');
  const [notesSearch, setNotesSearch] = useState('');
  const [sectionFilters, setSectionFilters] = useState<Record<string, SheetConnectionFilterState>>({});
  const [sectionFilterOpen, setSectionFilterOpen] = useState<Record<string, boolean>>({});
  const [globalKindFilter, setGlobalKindFilter] = useState<string>('');
  const [pathExplorerOpen, setPathExplorerOpen] = useState(false);
  const [pathTargetId, setPathTargetId] = useState<string | null>(null);
  const [membersViewMode, setMembersViewMode] = useState<'ladder' | 'chart' | 'list'>('ladder');
  const [editingLadder, setEditingLadder] = useState(false);
  const [assigningMemberRoleId, setAssigningMemberRoleId] = useState<string | null>(null);
  const [switchingRel, setSwitchingRel] = useState<{
    sectionKey: string;
    oldTargetId: string;
    oldTargetName: string;
    oldTargetSigil: string;
    rel: RelationType;
  } | null>(null);
  const [switchNewTargetId, setSwitchNewTargetId] = useState('');
  const [switchNewRole, setSwitchNewRole] = useState('');

  useEffect(() => {
    setSectionFilters({});
    setSectionFilterOpen({});
    setGlobalKindFilter('');
    setPathTargetId(null);
    setEditingLadder(false);
    setAssigningMemberRoleId(null);
    setSwitchingRel(null);
    setSwitchNewTargetId('');
    setSwitchNewRole('');
  }, [entryId]);

  const quickFormula = onRunQuickFormula ?? onUpdateLinkRole;

  // Action dialogs
  const [renameDialog, setRenameDialog] = useState(false);
  const [renameMode, setRenameMode] = useState<'chapter_change' | 'fix_typo'>('chapter_change');
  const [renameValue, setRenameValue] = useState('');
  const [renameChapter, setRenameChapter] = useState<string>(
    String(story.liveFollow ? Math.max(index.maxChapter, story.readingChapter) : story.viewChapter),
  );
  const [renameNote, setRenameNote] = useState('');
  const [renameSuspected, setRenameSuspected] = useState(false);
  const [keepAlias, setKeepAlias] = useState(true);

  const [changeKindDialog, setChangeKindDialog] = useState(false);
  const [newKindId, setNewKindId] = useState('');
  const [kindFieldMap, setKindFieldMap] = useState<Record<string, string>>({});

  const [mergeDialog, setMergeDialog] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeChapter, setMergeChapter] = useState<string>(String(story.readingChapter));

  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteStmtConfirm, setDeleteStmtConfirm] = useState<{
    statementId: string;
    formulaText: string;
    deps: LogOp[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [portraitExportUrl, setPortraitExportUrl] = useState<string | null>(null);
  const ws = useMemo(() => getEffectiveWorkspaceSettings(story), [story]);

  const rawEntriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const entriesById = useMemo(() => {
    const resolved = new Map<string, Entry>();
    for (const e of entries) {
      const nameAt = getEntryNameAt(index, rawEntriesById, e.id, story.viewChapter, { hideTheories });
      resolved.set(e.id, nameAt && nameAt !== e.name ? { ...e, name: nameAt } : e);
    }
    return resolved;
  }, [entries, rawEntriesById, index, story.viewChapter, hideTheories]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);
  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const allStorySnapshots = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter, {
        hideTheories: false,
        showFuture: true,
      }),
    [index, entries, kinds, story.viewChapter],
  );

  const resolvedId = resolveMergedId(index, entryId, story.viewChapter);
  const snap = useMemo(
    () =>
      getEntrySnapshot(index, entriesById, kindsById, resolvedId, story.viewChapter, {
        hideTheories,
        showFuture: true,
      }),
    [index, entriesById, kindsById, resolvedId, story.viewChapter, hideTheories],
  );

  const activeLinks = useMemo(
    () => getActiveLinks(index, story.viewChapter, { hideTheories }),
    [index, story.viewChapter, hideTheories],
  );

  // Identity relations (masks / personas)
  const identityRelIds = useMemo(
    () => new Set(relationTypes.filter((r) => r.identity && !r.archived).map((r) => r.id)),
    [relationTypes],
  );

  const identityPartners = useMemo(() => {
    if (!snap) return [];
    const partners: Array<{ otherId: string; rel: RelationType; direction: 'out' | 'in'; start: UnitNumber }> = [];
    for (const l of activeLinks) {
      if (!identityRelIds.has(l.relationTypeId)) continue;
      const rel = relsById.get(l.relationTypeId);
      if (!rel) continue;
      if (l.fromId === snap.entry.id) {
        partners.push({ otherId: l.toId, rel, direction: 'out', start: l.interval.start });
      } else if (l.toId === snap.entry.id) {
        partners.push({ otherId: l.fromId, rel, direction: 'in', start: l.interval.start });
      }
    }
    return partners;
  }, [snap, activeLinks, identityRelIds, relsById]);

  const subjectIdsForRollup = useMemo(() => {
    if (!snap) return new Set<string>();
    const set = new Set<string>([snap.entry.id, ...snap.mergedFromIds]);
    if (includeRolledUpIdentity) {
      for (const p of identityPartners) set.add(p.otherId);
    }
    return set;
  }, [snap, includeRolledUpIdentity, identityPartners]);

  // Hierarchy members (for group kinds)
  const hierarchyRelIds = useMemo(
    () => new Set(relationTypes.filter((r) => r.hierarchy && !r.archived).map((r) => r.id)),
    [relationTypes],
  );

  const groupMembers = useMemo(() => {
    if (!snap || !snap.kind.isGroup) return [];
    const allDesc = getGroupDescendants(index, snap.entry.id, hierarchyRelIds, story.viewChapter);
    return includeSubGroups ? allDesc : allDesc.filter((d) => d.depth === 1);
  }, [snap, index, hierarchyRelIds, story.viewChapter, includeSubGroups]);

  // Relation-driven sections (A10.2) + past link history intervals
  const relationSections = useMemo(() => {
    if (!snap) return [];
    const pastAll = getPastLinksForEntry(index, snap.entry.id, story.viewChapter, { hideTheories });
    const sections: Array<{
      key: string;
      rel: RelationType;
      direction: 'out' | 'in';
      heading: string;
      items: Array<{
        otherId: string;
        otherName: string;
        otherKind: Kind | undefined;
        start: UnitNumber;
        end: UnitNumber | null;
        role?: string;
        certainty: 'confirmed' | 'suspected';
        fromRolledUp: boolean;
      }>;
      pastItems: Array<{
        otherId: string;
        otherName: string;
        otherKind: Kind | undefined;
        start: UnitNumber;
        end: UnitNumber;
        role?: string;
      }>;
      stints: {
        activeStints: AffiliationStint[];
        pastStints: AffiliationStint[];
        chronologicalTimeline: AffiliationStint[];
      };
    }> = [];

    for (const rel of relationTypes) {
      const isEventParticipationOnEvent =
        rel.id === story.roleMap.participation && snap.kind.isTimeline;
      if (rel.archived || (!rel.sheetSection && !isEventParticipationOnEvent) || rel.identity) continue;

      const outItems: (typeof sections)[number]['items'] = [];
      const inItems: (typeof sections)[number]['items'] = [];
      const outPast: (typeof sections)[number]['pastItems'] = [];
      const inPast: (typeof sections)[number]['pastItems'] = [];

      for (const l of activeLinks) {
        if (l.relationTypeId !== rel.id) continue;
        if (subjectIdsForRollup.has(l.fromId)) {
          const other = entriesById.get(l.toId);
          if (other && !subjectIdsForRollup.has(other.id)) {
            outItems.push({
              otherId: other.id,
              otherName: other.name,
              otherKind: kindsById.get(other.kindId),
              start: l.interval.start,
              end: censorEndChapter(l.interval.end, story.viewChapter),
              role: l.role,
              certainty: l.certainty,
              fromRolledUp: l.fromId !== snap.entry.id,
            });
          }
        } else if (subjectIdsForRollup.has(l.toId)) {
          const other = entriesById.get(l.fromId);
          if (other && !subjectIdsForRollup.has(other.id)) {
            if (!rel.directed) {
              outItems.push({
                otherId: other.id,
                otherName: other.name,
                otherKind: kindsById.get(other.kindId),
                start: l.interval.start,
                end: censorEndChapter(l.interval.end, story.viewChapter),
                role: l.role,
                certainty: l.certainty,
                fromRolledUp: l.toId !== snap.entry.id,
              });
            } else {
              inItems.push({
                otherId: other.id,
                otherName: other.name,
                otherKind: kindsById.get(other.kindId),
                start: l.interval.start,
                end: censorEndChapter(l.interval.end, story.viewChapter),
                role: l.role,
                certainty: l.certainty,
                fromRolledUp: l.toId !== snap.entry.id,
              });
            }
          }
        }
      }

      for (const p of pastAll) {
        if (p.relationTypeId !== rel.id) continue;
        if (subjectIdsForRollup.has(p.fromId)) {
          const other = entriesById.get(p.toId);
          if (other && !subjectIdsForRollup.has(other.id)) {
            outPast.push({
              otherId: other.id,
              otherName: other.name,
              otherKind: kindsById.get(other.kindId),
              start: p.start,
              end: p.end,
              role: p.role,
            });
          }
        } else if (subjectIdsForRollup.has(p.toId)) {
          const other = entriesById.get(p.fromId);
          if (other && !subjectIdsForRollup.has(other.id)) {
            const targetArr = !rel.directed ? outPast : inPast;
            targetArr.push({
              otherId: other.id,
              otherName: other.name,
              otherKind: kindsById.get(other.kindId),
              start: p.start,
              end: p.end,
              role: p.role,
            });
          }
        }
      }

      if (outItems.length > 0 || outPast.length > 0) {
        const stints = resolveRelationStints({
          index,
          subjectIds: subjectIdsForRollup,
          relationType: rel,
          direction: 'out',
          viewChapter: story.viewChapter,
          entriesById,
          kindsById,
          hideTheories,
        });
        sections.push({
          key: `${rel.id}_out`,
          rel,
          direction: 'out',
          heading: rel.sheetHeading || rel.name,
          items: outItems,
          pastItems: outPast,
          stints,
        });
      }
      if ((inItems.length > 0 || inPast.length > 0) && !(snap.kind.isGroup && rel.hierarchy)) {
        const stints = resolveRelationStints({
          index,
          subjectIds: subjectIdsForRollup,
          relationType: rel,
          direction: 'in',
          viewChapter: story.viewChapter,
          entriesById,
          kindsById,
          hideTheories,
        });
        sections.push({
          key: `${rel.id}_in`,
          rel,
          direction: 'in',
          heading: rel.sheetReverseHeading || rel.reverseName,
          items: inItems,
          pastItems: inPast,
          stints,
        });
      }
    }
    return sections;
  }, [snap, index, story.viewChapter, hideTheories, relationTypes, activeLinks, subjectIdsForRollup, entriesById, kindsById]);

  // Automatic cross-kind "Referenced By" backlinks from entry-type fields on other entries
  const referencedByGroups = useMemo(() => {
    if (!snap) return [];
    const hasAnyEntryField = kinds.some((k) =>
      k.fields.some((f) => !f.archived && f.type === 'entry'),
    );
    if (!hasAnyEntryField) return [];
    const allSnaps = getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter, {
      hideTheories,
      showFuture: false,
    });
    const byGroup = new Map<
      string,
      {
        kind: Kind;
        fieldLabel: string;
        items: Array<{ id: string; name: string; subtitle?: string }>;
      }
    >();
    for (const other of allSnaps) {
      if (other.entry.id === snap.entry.id) continue;
      for (const f of other.kind.fields) {
        if (f.archived || f.type !== 'entry') continue;
        const fv = other.fields[f.id];
        if (!fv) continue;
        const targetResolved = fv.targetId
          ? resolveMergedId(index, fv.targetId, story.viewChapter)
          : null;
        if (targetResolved !== snap.entry.id) continue;
        const key = `${other.kind.id}_${f.id}`;
        const existing = byGroup.get(key) ?? {
          kind: other.kind,
          fieldLabel: f.label,
          items: [],
        };
        const secondaryField = other.kind.fields.find(
          (sf) => !sf.archived && sf.id !== f.id && sf.showOnPeek && other.fields[sf.id],
        );
        existing.items.push({
          id: other.entry.id,
          name: other.entry.name,
          subtitle: secondaryField ? other.fields[secondaryField.id]?.value : other.summary || undefined,
        });
        byGroup.set(key, existing);
      }
    }
    return Array.from(byGroup.values()).map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [snap, index, entries, kinds, story.viewChapter, hideTheories]);

  // Events involving this entry
  const relatedEvents = useMemo(() => {
    if (!snap) return [];
    const partRelId = story.roleMap.participation;
    if (!partRelId) return [];
    const eventIds = new Set<string>();
    for (const l of activeLinks) {
      if (l.relationTypeId === partRelId && subjectIdsForRollup.has(l.fromId)) {
        eventIds.add(l.toId);
      }
    }
    return index.events
      .filter((ev) => ev.chapter <= story.viewChapter && (eventIds.has(ev.entryId) || ev.entryId === snap.entry.id))
      .sort((a, b) => a.chapter - b.chapter);
  }, [snap, story.roleMap.participation, story.viewChapter, activeLinks, subjectIdsForRollup, index.events]);

  // Mentioned notes
  const entryNotes = useMemo(() => {
    if (!snap) return [];
    return notes
      .filter(
        (n) =>
          n.storyId === story.id &&
          n.deletedAt === null &&
          n.chapter <= story.viewChapter &&
          n.mentionEntryIds.some((id) => subjectIdsForRollup.has(id)),
      )
      .sort((a, b) => b.chapter - a.chapter);
  }, [snap, notes, story.id, story.viewChapter, subjectIdsForRollup]);

  // Entry pictures grouped by chapter (chronological, spoiler-safe up to viewChapter, excluding cover banner)
  const entryMedia = useMemo(() => {
    if (!snap) return [];
    return media
      .filter(
        (m) =>
          m.storyId === story.id &&
          m.deletedAt === null &&
          m.id !== snap.entry.coverMediaId &&
          m.chapter <= story.viewChapter &&
          subjectIdsForRollup.has(m.entryId),
      )
      .sort((a, b) => a.chapter - b.chapter || a.createdAt - b.createdAt);
  }, [snap, media, story.id, story.viewChapter, subjectIdsForRollup]);

  // Resolve Cover Banner & active portrait URL for Editorial header and spoiler-safe export
  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    const item = snap?.entry.coverMediaId ? mediaById.get(snap.entry.coverMediaId) : null;
    if (!item) {
      setCoverUrl(null);
      return;
    }
    if (item.dataUrl) {
      setCoverUrl(item.dataUrl);
      return;
    }
    if (item.blobKey) {
      loadMediaBlob(item.blobKey).then((stored) => {
        if (!alive || !stored) return;
        objUrl = URL.createObjectURL(stored.blob);
        setCoverUrl(objUrl);
      });
    }
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [snap?.entry.coverMediaId, mediaById]);

  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    const item = snap?.pictureId ? mediaById.get(snap.pictureId) : null;
    if (!item) {
      setPortraitExportUrl(null);
      return;
    }
    if (item.dataUrl) {
      setPortraitExportUrl(item.dataUrl);
      return;
    }
    if (item.blobKey) {
      loadMediaBlob(item.blobKey).then((stored) => {
        if (!alive || !stored) return;
        objUrl = URL.createObjectURL(stored.blob);
        setPortraitExportUrl(objUrl);
      });
    }
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [snap?.pictureId, mediaById]);

  const hiddenFutureMediaCount = useMemo(() => {
    if (!snap) return 0;
    return media.filter(
      (m) =>
        m.storyId === story.id &&
        m.deletedAt === null &&
        m.id !== snap.entry.coverMediaId &&
        m.chapter > story.viewChapter &&
        subjectIdsForRollup.has(m.entryId),
    ).length;
  }, [snap, media, story.id, story.viewChapter, subjectIdsForRollup]);

  // Raw log ops & deduplicated statements involving this entry up to viewChapter
  const entryRawOps = useMemo(() => {
    if (!snap) return [];
    const matchedStmtIds = new Set<string>();
    for (const op of index.opsByChapter) {
      if (op.chapter > story.viewChapter) break;
      const involved =
        (op.entryId && subjectIdsForRollup.has(op.entryId)) ||
        (op.targetId && subjectIdsForRollup.has(op.targetId)) ||
        (op.payload.entryIds?.some((id) => subjectIdsForRollup.has(id)) ?? false);
      if (involved) matchedStmtIds.add(op.statementId);
    }
    return index.opsByChapter.filter(
      (op) => op.chapter <= story.viewChapter && matchedStmtIds.has(op.statementId),
    );
  }, [snap, index.opsByChapter, story.viewChapter, subjectIdsForRollup]);

  const entryLogs = useMemo(() => {
    const grouped = new Map<string, LogOp>();
    for (const op of entryRawOps) {
      if (!grouped.has(op.statementId)) grouped.set(op.statementId, op);
    }
    return Array.from(grouped.values()).sort((a, b) => a.chapter - b.chapter || a.seq - b.seq);
  }, [entryRawOps]);

  if (!snap) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center space-y-3">
        <p className="text-sm text-[var(--ink-muted)]">Entry not found.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] cursor-pointer"
        >
          Return to {backLabel}
        </button>
      </div>
    );
  }

  const heroMedia = snap.pictureId ? mediaById.get(snap.pictureId) : null;
  const notYetIntroduced = !snap.exists;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAddPicture(snap.entry.id, reader.result, file.name.replace(/\.[^.]+$/, ''), story.readingChapter);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Schema-driven filter context & At-a-Glance Dossier breakdown
  const sheetFilterCtx: SheetFilterContext = useMemo(() => {
    const snapshotsById = new Map(allStorySnapshots.map((s) => [s.entry.id, s]));
    const degreeById = new Map<string, number>();
    for (const l of activeLinks) {
      degreeById.set(l.fromId, (degreeById.get(l.fromId) ?? 0) + 1);
      degreeById.set(l.toId, (degreeById.get(l.toId) ?? 0) + 1);
    }
    return { snapshotsById, degreeById, arcs: index.arcs };
  }, [allStorySnapshots, activeLinks, index.arcs]);

  const dossierBreakdown = useMemo(() => {
    const uniqueOtherIds = new Set<string>();
    const byKind = new Map<string, { kind: Kind; count: number }>();
    const addOther = (otherId: string, otherKind?: Kind) => {
      if (uniqueOtherIds.has(otherId)) return;
      uniqueOtherIds.add(otherId);
      if (otherKind) {
        const cur = byKind.get(otherKind.id) ?? { kind: otherKind, count: 0 };
        cur.count += 1;
        byKind.set(otherKind.id, cur);
      }
    };
    for (const sec of relationSections) {
      for (const it of sec.items) addOther(it.otherId, it.otherKind);
    }
    for (const m of groupMembers) {
      const ent = entriesById.get(m.entryId);
      addOther(m.entryId, ent ? kindsById.get(ent.kindId) : undefined);
    }
    return {
      totalUnique: uniqueOtherIds.size,
      byKind: Array.from(byKind.values()).sort(
        (a, b) => b.count - a.count || a.kind.sort - b.kind.sort,
      ),
    };
  }, [relationSections, groupMembers, entriesById, kindsById]);

  const pathTargetComboItems: ComboItem[] = useMemo(
    () =>
      allStorySnapshots
        .filter((s) => s.exists && s.entry.id !== snap.entry.id)
        .map((s) => ({
          id: s.entry.id,
          name: s.name,
          aliases: s.aliases.map((a) => a.name),
          kindId: s.kind.id,
          kindName: s.kind.name,
          sigil: s.kind.sigil,
          color: s.kind.color,
          degree: sheetFilterCtx.degreeById.get(s.entry.id) ?? 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allStorySnapshots, snap.entry.id, sheetFilterCtx.degreeById],
  );

  const sharedPathResult = useMemo(() => {
    if (!pathTargetId) return null;
    return computeSharedConnectionsAndPath(
      snap.entry.id,
      pathTargetId,
      story,
      kinds,
      relationTypes,
      entries,
      index,
    );
  }, [pathTargetId, snap.entry.id, story, kinds, relationTypes, entries, index]);

  const getSectionFilter = (key: string): SheetConnectionFilterState => {
    const base = sectionFilters[key] ?? DEFAULT_SHEET_CONNECTION_FILTER;
    if (globalKindFilter && !base.kindId) {
      return { ...base, kindId: globalKindFilter };
    }
    return base;
  };

  const patchSectionFilter = (key: string, patch: Partial<SheetConnectionFilterState>) => {
    setSectionFilters((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? DEFAULT_SHEET_CONNECTION_FILTER), ...patch },
    }));
  };

  const handleOpenSectionInFolio = (title: string, relId?: string, direction?: 'out' | 'in' | 'any') => {
    if (!onOpenFolioWithWidget) return;
    const widget: FolioWidget = {
      id: createId('fw'),
      type: 'ledger',
      title,
      subtitle: `Connected to ${snap.entry.name}`,
      width: 'full',
      query: {
        ...DEFAULT_SCHEMA_QUERY,
        connectionRules: [
          {
            id: createId('cr'),
            relationTypeId: relId || null,
            direction: direction === 'out' ? 'in' : direction === 'in' ? 'out' : 'any',
            targetEntryIds: [snap.entry.id],
            targetKindIds: [],
            state: 'active',
            certainty: 'any',
            hops: 1,
          },
        ],
      },
      ledgerColumns: buildDefaultLedgerColumns(kinds, relationTypes, []),
      ledgerSortBy: 'col_degree',
      ledgerSortDir: 'desc',
    };
    onOpenFolioWithWidget(widget, `${snap.entry.name} — Connections`);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
      {/* Wiki Trail Breadcrumb Strip */}
      {wikiTrail.length > 1 && (
        <nav
          aria-label="Recently visited entries"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs text-[var(--ink-muted)] pb-0.5"
        >
          <Compass className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]" />
          {wikiTrail.map((step, idx) => {
            const isCurrent = step.id === snap.entry.id && idx === wikiTrail.length - 1;
            return (
              <React.Fragment key={`${step.id}_${idx}`}>
                {idx > 0 && (
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                )}
                {isCurrent ? (
                  <span className="font-semibold text-[var(--ink)] whitespace-nowrap">
                    {step.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenEntry(step.id)}
                    className="inline-flex items-center gap-0.5 whitespace-nowrap hover:text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <span className="font-mono-code" style={{ color: step.color }}>
                      {step.sigil}
                    </span>
                    <span>{step.name}</span>
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      )}

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[200px] sm:max-w-[280px]">{backLabel}</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenCaptureForEntry(snap.entry.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Update
          </button>

          {story.features.pictures && snap.kind.allowPortrait !== false && onSavePortrait && (
            <button
              type="button"
              onClick={() => {
                setPortraitModalMediaId(null);
                setPortraitModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Portrait
            </button>
          )}

          {story.features.map && snap.kind.linkable && (
            <button
              type="button"
              onClick={() => onShowOnMap(snap.entry.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Mindmap
            </button>
          )}

          {story.features.atlas !== false && onShowOnAtlas && (
            <button
              type="button"
              onClick={() => onShowOnAtlas(snap.entry.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KindIcon name="MapPin" className="w-3.5 h-3.5" />
              {isLocationKind(snap.kind, kinds, story, relationTypes) ? 'On Map' : 'Journey'}
            </button>
          )}

          {story.features.chart && (
            <button
              type="button"
              onClick={() => onShowOnChart(snap.entry.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Chart
            </button>
          )}

          {/* Overflow Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Entry options"
              className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg py-1.5 z-30 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onTogglePin(snap.entry.id);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <Pin className="w-4 h-4" />
                  {snap.entry.pinned ? 'Unpin entry' : 'Pin entry'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleMinor(snap.entry.id);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <EyeOff className="w-4 h-4" />
                  {snap.entry.minor ? 'Unmark as minor' : 'Mark as minor'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setRenameMode('chapter_change');
                    setRenameValue(snap.entry.name);
                    setRenameChapter(String(story.viewChapter || story.readingChapter || 1));
                    setRenameNote('');
                    setRenameSuspected(false);
                    setKeepAlias(true);
                    setRenameDialog(true);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  Edit / evolve name…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setNewKindId(snap.kind.id);
                    setChangeKindDialog(true);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <KindIcon name={snap.kind.icon} className="w-4 h-4" />
                  Change kind...
                </button>
                {onLinkIdentity && snap.kind.linkable && !snap.kind.isTimeline && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setAddingIdentity(true);
                      setNewIdentityKindId(snap.kind.id);
                      setIdentityChapter(
                        String(
                          story.liveFollow
                            ? Math.max(index.maxChapter, story.readingChapter)
                            : story.viewChapter,
                        ),
                      );
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add / link identity...
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setMergeChapter(String(story.readingChapter));
                    setMergeTargetId('');
                    setMergeDialog(true);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <GitMerge className="w-4 h-4" />
                  Merge into...
                </button>
                {story.features.pictures && snap.kind.allowPortrait !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onSavePortrait) {
                        setPortraitModalMediaId(null);
                        setPortraitModalOpen(true);
                      } else {
                        fileInputRef.current?.click();
                      }
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {heroMedia ? 'Edit / add portrait…' : 'Add portrait…'}
                  </button>
                )}
                {ws.enableEditorialBanners && onUploadEntryCover && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      coverInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    {coverUrl ? 'Change cover banner…' : 'Add cover banner…'}
                  </button>
                )}
                {onCompareEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCompareEntry(snap.entry.id);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                  >
                    <History className="w-4 h-4" />
                    Compare across {story.vocabulary.unitPlural.toLowerCase()}…
                  </button>
                )}
                <div className="my-1 border-t border-[var(--border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void exportEntrySpoilerSafePng({
                      story,
                      snapshot: snap,
                      chapter: story.viewChapter,
                      activeLinks,
                      entriesById,
                      relationTypesById: relsById,
                      portraitUrl: portraitExportUrl,
                      coverUrl,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  Export share card (.png)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void exportEntrySpoilerSafeHtml({
                      story,
                      snapshot: snap,
                      chapter: story.viewChapter,
                      activeLinks,
                      entriesById,
                      relationTypesById: relsById,
                      portraitUrl: portraitExportUrl,
                      coverUrl,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export spoiler-safe dossier (.html)
                </button>
                <div className="my-1 border-t border-[var(--border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setDeleteDialog(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete entry...
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onUploadEntryCover) onUploadEntryCover(snap.entry.id, f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {notYetIntroduced && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          This entry first appears at {formatUnitLabel(story.vocabulary.unitShort, snap.firstSeen)} (ahead of your current view {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}).
        </div>
      )}

      {/* Editorial Entry Header with optional Hero Cover Banner */}
      <header className="surface-card rounded-2xl overflow-hidden">
        {ws.enableEditorialBanners && coverUrl && (
          <div className="relative h-32 sm:h-44 w-full overflow-hidden group bg-[var(--surface-subtle)]">
            <img
              src={coverUrl}
              alt={`${snap.entry.name} banner`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
            {onUploadEntryCover && (
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface)]/92 text-[var(--ink)] border border-[var(--border)] cursor-pointer backdrop-blur-xs"
                >
                  <ImagePlus className="w-3 h-3" />
                  Change
                </button>
                {onRemoveEntryCover && (
                  <button
                    type="button"
                    onClick={() => onRemoveEntryCover(snap.entry.id)}
                    aria-label="Remove cover banner"
                    className="p-1.5 rounded-lg bg-[var(--surface)]/92 text-[var(--danger)] border border-[var(--border)] cursor-pointer backdrop-blur-xs"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
        <div className="flex items-start gap-3.5 flex-1 min-w-0">
          <EntryAvatar
            name={snap.entry.name}
            kind={snap.kind}
            mediaItem={heroMedia}
            inactive={snap.statusInactive}
            size="lg"
            editable={Boolean(story.features.pictures && snap.kind.allowPortrait !== false && onSavePortrait)}
            onClick={
              story.features.pictures && snap.kind.allowPortrait !== false && onSavePortrait
                ? () => {
                    setPortraitModalMediaId(null);
                    setPortraitModalOpen(true);
                  }
                : undefined
            }
          />
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-3xl font-semibold text-[var(--ink)] tracking-tight break-words">
                {snap.entry.name}
              </h1>
              <button
                type="button"
                aria-label="Edit entry name"
                title="Change or reveal name at a chapter"
                onClick={() => {
                  setRenameMode('chapter_change');
                  setRenameValue(snap.entry.name);
                  setRenameChapter(String(story.viewChapter || story.readingChapter || 1));
                  setRenameNote('');
                  setRenameSuspected(false);
                  setKeepAlias(true);
                  setRenameDialog(true);
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[var(--ink-muted)] hover:border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] transition-colors cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              {snap.entry.pinned && <Pin className="w-4 h-4 text-[var(--accent)] shrink-0" />}
            </div>

            <div className="flex items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[var(--ink-muted)] flex-wrap">
              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap" style={{ color: snap.kind.color }}>
                <KindIcon name={snap.kind.icon} className="w-3.5 h-3.5" />
                {snap.kind.name} ({snap.kind.sigil})
              </span>
              {organicActions && (
                <button
                  type="button"
                  onClick={() => setEditingKindOpen(true)}
                  title={`Edit ${snap.kind.name} kind, fields & ladders`}
                  aria-label={`Edit ${snap.kind.name} kind`}
                  className="inline-flex items-center gap-1 rounded-md border border-transparent px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  Edit kind
                </button>
              )}
              {snap.status && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={snap.statusInactive ? 'line-through' : 'font-medium text-[var(--ink)]'}>
                    {snap.status}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenChapterPage(snap.firstSeen)}
                className="font-mono-code tabular-nums text-xs whitespace-nowrap hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                First seen {formatUnitLabel(story.vocabulary.unitShort, snap.firstSeen)}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenChapterPage(snap.lastSeen)}
                className="font-mono-code tabular-nums text-xs whitespace-nowrap hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                Last seen {formatUnitLabel(story.vocabulary.unitShort, snap.lastSeen)}
              </button>
            </div>

            {/* Quiet chapter-aware Name History trail (zero-pill typography) */}
            {snap.nameHistory.length > 0 && (() => {
              const rawBaseEntry = rawEntriesById.get(snap.entry.id);
              const baseName = rawBaseEntry?.name ?? snap.entry.name;
              return (
                <div
                  data-testid="entry-name-history"
                  className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[var(--ink-muted)]"
                >
                  <span>Name history:</span>
                  <button
                    type="button"
                    onClick={() => onOpenChapterPage(snap.firstSeen)}
                    className="inline-flex items-center gap-1 hover:text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <span className="font-mono-code tabular-nums text-[11px]">
                      {formatUnitLabel(story.vocabulary.unitShort, snap.firstSeen)}
                    </span>
                    <span className="text-[var(--ink)]">{baseName}</span>
                  </button>
                  {snap.nameHistory.map((step) => (
                    <React.Fragment key={step.opId}>
                      <span aria-hidden="true">→</span>
                      <button
                        type="button"
                        onClick={() => onOpenChapterPage(step.chapter)}
                        title={step.evidence || undefined}
                        className={`inline-flex items-center gap-1 hover:text-[var(--accent)] hover:underline cursor-pointer ${
                          step.certainty === 'suspected' ? 'italic' : ''
                        }`}
                      >
                        <span className="font-mono-code tabular-nums text-[11px]">
                          {formatUnitLabel(story.vocabulary.unitShort, step.chapter)}
                        </span>
                        <span className="font-medium text-[var(--ink)]">{step.value}</span>
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              );
            })()}

            {snap.aliases.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                <span>Also known as:</span>
                {snap.aliases.map((al) => {
                  const rawOp = db.logs.find((l) => l.statementId === al.statementId && l.deletedAt === null);
                  return (
                    <span
                      key={al.opId}
                      className={`inline-flex items-center gap-1 ${
                        al.certainty === 'suspected' ? 'italic' : 'text-[var(--ink)]'
                      }`}
                    >
                      <span>
                        {al.name}
                        {al.ctx ? ` (${al.ctx})` : ''}
                      </span>
                      {rawOp && (
                        <button
                          type="button"
                          onClick={() => onEditStatement(rawOp.statementId, rawOp.formulaText, rawOp.chapter)}
                          aria-label={`Edit alias ${al.name}`}
                          className="text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Edit3 className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {rawOp && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteStmtConfirm({
                              statementId: rawOp.statementId,
                              formulaText: rawOp.formulaText,
                              deps: findDependentOps(db, rawOp.statementId),
                            })
                          }
                          aria-label={`Delete alias ${al.name}`}
                          className="text-[var(--ink-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {story.features.theories && (
          <button
            type="button"
            onClick={() => setHideTheories((v) => !v)}
            className="self-start text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hideTheories ? 'Show theories' : 'Hide theories'}
          </button>
        )}
        </div>
      </header>

      {/* At-a-Glance Dossier Strip + Inline Path & Shared Connections Mini-Explorer */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="font-mono-code tabular-nums font-semibold text-[var(--ink)]">
              {dossierBreakdown.totalUnique}{' '}
              <span className="font-sans font-normal text-[var(--ink-muted)]">
                linked {dossierBreakdown.totalUnique === 1 ? 'entry' : 'entries'}
              </span>
            </span>
            {dossierBreakdown.byKind.length > 0 && (
              <>
                <span className="text-[var(--border-strong)]" aria-hidden="true">|</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {dossierBreakdown.byKind.map(({ kind: k, count }) => {
                    const active = globalKindFilter === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setGlobalKindFilter(active ? '' : k.id)}
                        aria-pressed={active}
                        title={`Filter connections below by ${k.plural}`}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span className="font-mono-code font-bold" style={{ color: k.color }}>
                          {k.sigil}
                        </span>
                        <span>{k.plural}</span>
                        <span className="font-mono-code tabular-nums text-[var(--ink-muted)]">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                  {globalKindFilter && (
                    <button
                      type="button"
                      onClick={() => setGlobalKindFilter('')}
                      className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Clear kind filter
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <button
              type="button"
              onClick={toggleHistorySortDirection}
              aria-pressed={historySortDirection === 'desc'}
              aria-label={
                historySortDirection === 'desc'
                  ? 'Entry history sorted newest first. Switch to oldest first.'
                  : 'Entry history sorted oldest first. Switch to newest first.'
              }
              title="Reverse order of events, quotes, notes, field history, and log lines on this sheet"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                historySortDirection === 'desc'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              {historySortDirection === 'desc' ? (
                <>
                  <ArrowDownWideNarrow className="w-3 h-3 shrink-0" />
                  Newest first
                </>
              ) : (
                <>
                  <ArrowUpNarrowWide className="w-3 h-3 shrink-0" />
                  Oldest first
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPathExplorerOpen((v) => !v)}
              aria-expanded={pathExplorerOpen}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                pathExplorerOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              <Link2 className="w-3 h-3" />
              Path & Shared Links
            </button>
            {onOpenFolioWithWidget && dossierBreakdown.totalUnique > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleOpenSectionInFolio(`${snap.entry.name} — Connected Entries`)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap cursor-pointer"
              >
                <BarChart3 className="w-3 h-3" />
                Open in Folio
              </button>
            )}
          </div>
        </div>

        {pathExplorerOpen && (
          <div className="pt-3 border-t border-[var(--border)] space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--ink-muted)]">Compare connections with:</span>
              <div className="w-64 max-w-full">
                <EntryCombobox
                  items={pathTargetComboItems}
                  value={pathTargetId}
                  onSelect={(id) => setPathTargetId(id)}
                  allLabel="Select an entry…"
                  ariaLabel="Pick entry to find path and shared links"
                />
              </div>
              {pathTargetId && (
                <button
                  type="button"
                  onClick={() => setPathTargetId(null)}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {sharedPathResult && pathTargetId && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-3">
                <div className="space-y-1.5">
                  <div className="font-semibold text-[var(--ink)]">
                    Shortest Path ({sharedPathResult.connected ? `${sharedPathResult.pathSteps.length} hop${sharedPathResult.pathSteps.length === 1 ? '' : 's'}` : 'Not connected'})
                  </div>
                  {!sharedPathResult.connected ? (
                    <p className="text-[var(--ink-muted)]">
                      No connection path exists at {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
                    </p>
                  ) : (
                    <ol className="space-y-1">
                      {sharedPathResult.pathSteps.map((st, idx) => (
                        <li key={idx} className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onPeekEntry(st.fromId)}
                            className="font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {st.fromName}
                          </button>
                          <span className="text-[var(--ink-muted)]">→</span>
                          <span className="font-medium" style={{ color: st.relationColor }}>
                            {st.relationName}
                          </span>
                          <span className="text-[var(--ink-muted)]">→</span>
                          <button
                            type="button"
                            onClick={() => onPeekEntry(st.toId)}
                            className="font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {st.toName}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-[var(--ink)]">
                    Shared Connections ({sharedPathResult.sharedNeighbors.length})
                  </div>
                  {sharedPathResult.sharedNeighbors.length === 0 ? (
                    <p className="text-[var(--ink-muted)]">No direct shared connections yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {sharedPathResult.sharedNeighbors.map((nb) => (
                        <button
                          key={nb.entryId}
                          type="button"
                          onClick={() => onPeekEntry(nb.entryId)}
                          title={`${snap.entry.name}: ${nb.relFromA} · Target: ${nb.relFromB}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <span className="font-mono-code" style={{ color: nb.kindColor }}>
                            {nb.kindSigil}
                          </span>
                          <span>{nb.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Sheet Sections driven by Kind.sheetLayout (custom order, titles, fold, visibility) */}
      {(() => {
        const baseLayout =
          snap.kind.sheetLayout && snap.kind.sheetLayout.length > 0
            ? snap.kind.sheetLayout
            : [
                { id: 'sec_desc', type: 'description' as const, collapsed: false, hidden: false },
                { id: 'sec_fields', type: 'fields' as const, collapsed: false, hidden: false },
                { id: 'sec_id', type: 'identity' as const, collapsed: false, hidden: false },
                { id: 'sec_mem', type: 'members' as const, collapsed: false, hidden: false },
                { id: 'sec_links', type: 'links' as const, collapsed: false, hidden: false },
                { id: 'sec_events', type: 'events' as const, collapsed: false, hidden: false },
                { id: 'sec_quotes', type: 'quotes' as const, collapsed: false, hidden: false },
                { id: 'sec_notes', type: 'notes' as const, collapsed: false, hidden: false },
                { id: 'sec_pics', type: 'pictures' as const, collapsed: false, hidden: false },
                { id: 'sec_log', type: 'log' as const, collapsed: false, hidden: false },
              ];
        const configuredLayout = baseLayout.some((s) => s.type === 'identity')
          ? baseLayout
          : (() => {
              const copy = [...baseLayout];
              const fieldsIdx = copy.findIndex((s) => s.type === 'fields');
              const insertAt = fieldsIdx >= 0 ? fieldsIdx + 1 : 0;
              copy.splice(insertAt, 0, {
                id: 'sec_identity_auto',
                type: 'identity' as const,
                collapsed: false,
                hidden: false,
              });
              return copy;
            })();

        const toggleCollapsed = (secId: string, current: boolean) => {
          setCollapsedOverrides((prev) => ({ ...prev, [secId]: !current }));
        };

        const renderCard = (
          secId: string,
          title: string,
          defaultCollapsed: boolean,
          headerRight: React.ReactNode,
          body: React.ReactNode,
        ) => {
          const isCollapsed = collapsedOverrides[secId] ?? defaultCollapsed;
          return (
            <section
              key={secId}
              className="surface-card rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => toggleCollapsed(secId, isCollapsed)}
                  aria-expanded={!isCollapsed}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                  )}
                  <span>{title}</span>
                </button>
                {!isCollapsed && headerRight}
              </div>
              {!isCollapsed && body}
            </section>
          );
        };

        return configuredLayout.map((sec) => {
          if (sec.hidden || sec.type === 'header') return null;

          if (sec.type === 'description') {
            const visibleDescs = hideTheories
              ? snap.descriptionHistory.filter((d) => d.certainty !== 'suspected')
              : snap.descriptionHistory;
            const mergedDesc = formatMergedDescriptions(visibleDescs, story.vocabulary.unitShort);
            const hasMultipleDescs = visibleDescs.length > 1;
            const descOpsById = new Map(db.logs.map((l) => [l.id, l]));

            const handleSaveNewDesc = () => {
              const trimmed = newDescText.trim();
              if (!trimmed || !onAddDescription) return;
              const parsedCh = Number(newDescChapter);
              const targetCh = Number.isFinite(parsedCh) && parsedCh >= 0 ? parsedCh : story.viewChapter;
              onAddDescription(snap.entry.id, trimmed, targetCh, newDescSuspected);
              setNewDescText('');
              setNewDescSuspected(false);
              setAddingDesc(false);
            };

            return renderCard(
              sec.id,
              sec.title || 'Description',
              sec.collapsed,
              <div className="flex items-center gap-2">
                {hasMultipleDescs && (
                  <div
                    role="group"
                    aria-label="Description display mode"
                    className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => setDescViewMode('merged')}
                      aria-pressed={descViewMode === 'merged'}
                      className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                        descViewMode === 'merged'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Merged
                    </button>
                    <button
                      type="button"
                      onClick={() => setDescViewMode('log')}
                      aria-pressed={descViewMode === 'log'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                        descViewMode === 'log'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <History className="w-3 h-3" />
                      Log ({visibleDescs.length})
                    </button>
                  </div>
                )}
                {onAddDescription && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingDesc((v) => !v);
                      setNewDescChapter(
                        String(
                          story.liveFollow
                            ? Math.max(index.maxChapter, story.readingChapter)
                            : story.viewChapter,
                        ),
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                )}
              </div>,
              <div className="space-y-3">
                {addingDesc && onAddDescription && (
                  <div className="rounded-lg border border-[var(--accent)]/60 bg-[var(--canvas)] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--ink)]">
                        Add description entry
                      </span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                          <span>{story.vocabulary.unitShort}</span>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            value={newDescChapter}
                            onChange={(e) => setNewDescChapter(e.target.value)}
                            aria-label={`Description ${story.vocabulary.unitSingular.toLowerCase()} number`}
                            className="w-16 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs font-mono-code tabular-nums text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                        </label>
                        {story.features.theories && (
                          <label className="inline-flex items-center gap-1 text-[var(--ink-muted)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newDescSuspected}
                              onChange={(e) => setNewDescSuspected(e.target.checked)}
                              className="accent-[var(--accent)]"
                            />
                            Theory
                          </label>
                        )}
                      </div>
                    </div>
                    <textarea
                      value={newDescText}
                      onChange={(e) => setNewDescText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveNewDesc();
                        }
                      }}
                      rows={2}
                      autoFocus
                      placeholder={`Describe what changed or was revealed about ${snap.entry.name}...`}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingDesc(false);
                          setNewDescText('');
                        }}
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveNewDesc}
                        disabled={!newDescText.trim()}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Save description
                      </button>
                    </div>
                  </div>
                )}

                {visibleDescs.length === 0 ? (
                  <p className="text-sm text-[var(--ink-muted)] italic">
                    No description recorded as of{' '}
                    {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
                  </p>
                ) : descViewMode === 'merged' ? (
                  <p className="text-sm leading-relaxed text-[var(--ink)]">
                    {mergedDesc.segments.map((seg, idx) => (
                      <React.Fragment key={seg.opId}>
                        {idx > 0 && ' '}
                        {seg.connector && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenChapterPage(seg.chapter)}
                              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                              title={`Jump to ${formatUnitLabel(story.vocabulary.unitShort, seg.chapter)}`}
                            >
                              {seg.connector}
                            </button>
                            {', '}
                          </>
                        )}
                        <span
                          className={
                            seg.certainty === 'suspected'
                              ? 'underline decoration-dashed decoration-amber-500 underline-offset-4'
                              : ''
                          }
                        >
                          {seg.text}
                        </span>
                      </React.Fragment>
                    ))}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {visibleDescs.map((d) => {
                      const rawOp = descOpsById.get(d.opId);
                      const editFormula =
                        rawOp?.formulaText ||
                        `DESC(${formatReference(snap.kind.sigil, snap.entry.name)}, ${quoteString(d.value)})`;
                      return (
                        <div
                          key={d.opId}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 group"
                        >
                          <div className="flex items-baseline gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenChapterPage(d.chapter)}
                              className="font-mono-code text-xs font-semibold tabular-nums whitespace-nowrap text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                            >
                              {formatUnitLabel(story.vocabulary.unitShort, d.chapter)}
                            </button>
                            <p className="text-sm leading-relaxed text-[var(--ink)]">
                              {d.value}
                              {d.certainty === 'suspected' && (
                                <span className="ml-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                  (theory)
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onEditStatement(d.statementId, editFormula, d.chapter)}
                              aria-label={`Edit description from ${formatUnitLabel(story.vocabulary.unitShort, d.chapter)}`}
                              className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                              title="Edit description"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const deps = findDependentOps(db, d.statementId);
                                if (deps.length > 0) {
                                  setDeleteStmtConfirm({
                                    statementId: d.statementId,
                                    formulaText: editFormula,
                                    deps,
                                  });
                                } else {
                                  onDeleteStatement(d.statementId, false);
                                }
                              }}
                              aria-label={`Delete description from ${formatUnitLabel(story.vocabulary.unitShort, d.chapter)}`}
                              className="p-1 rounded text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                              title="Remove description"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>,
            );
          }

          if (sec.type === 'fields' || sec.type === 'field_history') {
            const hasValues =
              Object.keys(snap.fields).length > 0 || Object.keys(snap.listFields).length > 0;
            const unsetFields = snap.kind.fields.filter(
              (f) =>
                (f.type === 'list' ? !(snap.listFields[f.id]?.length) : !snap.fields[f.id]),
            );
            if (!hasValues && (!quickFormula || unsetFields.length === 0)) {
              return null;
            }
            const defaultEditCh = story.liveFollow
              ? Math.max(index.maxChapter, story.readingChapter)
              : story.viewChapter;
            const activeUnsetField = unsetFields.find((f) => f.id === addingUnsetFieldId) ?? null;

            return renderCard(
              sec.id,
              sec.title || 'Details & Progression',
              sec.collapsed,
              quickFormula && unsetFields.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowUnsetPicker((v) => !v);
                    setAddingUnsetFieldId(unsetFields[0]?.id ?? '');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Set field
                </button>
              ) : null,
              <div className="space-y-4">
                {showUnsetPicker && quickFormula && unsetFields.length > 0 && (
                  <div className="p-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--canvas)] space-y-2">
                    <SearchableOptionSelect
                      value={addingUnsetFieldId}
                      onChange={setAddingUnsetFieldId}
                      options={unsetFields.map((f) => ({
                        value: f.id,
                        label: f.label,
                        sublabel: f.type,
                      }))}
                      placeholder="Choose field to set…"
                      searchPlaceholder="Search fields…"
                      ariaLabel="Choose field to set"
                    />
                    {activeUnsetField && (
                      <InlineFieldEditor
                        story={story}
                        entry={snap.entry}
                        kind={snap.kind}
                        field={activeUnsetField}
                        currentValue=""
                        entries={entries}
                        kindsById={kindsById}
                        defaultChapter={defaultEditCh}
                        onRunQuickFormula={quickFormula}
                        onClose={() => {
                          setShowUnsetPicker(false);
                          setAddingUnsetFieldId('');
                        }}
                      />
                    )}
                  </div>
                )}

                {Object.keys(snap.fields).length + Object.keys(snap.listFields).length > 5 && (
                  <SearchInput
                    value={fieldsSearch}
                    onChange={setFieldsSearch}
                    placeholder="Filter fields by label or value…"
                    ariaLabel="Filter entry fields"
                    size="sm"
                    surface="canvas"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {Object.entries(snap.fields)
                    .filter(([fid, fData]) => {
                      const q = normalizeName(fieldsSearch);
                      if (!q) return true;
                      const fieldDef = snap.kind.fields.find((f) => f.id === fid);
                      return (
                        normalizeName(fieldDef?.label ?? fid).includes(q) ||
                        normalizeName(fData.value).includes(q)
                      );
                    })
                    .map(([fid, fData]) => {
                    const fieldDef = snap.kind.fields.find((f) => f.id === fid);
                    const label = fieldDef?.label ?? fid;
                    const isLadder = Boolean(fieldDef?.ordered && fieldDef.choices.length > 1);
                    const ladderIdx = isLadder
                      ? fieldDef!.choices.findIndex(
                          (c) => c.value.toLowerCase() === fData.value.toLowerCase(),
                        )
                      : -1;
                    const ladderPct =
                      isLadder && ladderIdx >= 0
                        ? Math.round(((ladderIdx + 1) / fieldDef!.choices.length) * 100)
                        : 0;
                    const choiceLabel =
                      fieldDef?.choices.find(
                        (c) => c.value.toLowerCase() === fData.value.toLowerCase(),
                      )?.label ?? fData.value;
                    const isHistoryOpen = expandedFieldHistory === fid;
                    const isEditingThis = editingFieldId === fid;

                    return (
                      <div
                        key={fid}
                        className={`p-3 rounded-lg border ${
                          fData.certainty === 'suspected'
                            ? 'border-dashed border-amber-400 bg-amber-50/40 dark:bg-amber-950/20'
                            : 'border-[var(--border)] bg-[var(--canvas)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--ink-muted)]">{label}</span>
                          <div className="flex items-center gap-1.5">
                            {quickFormula && fieldDef && (
                              <button
                                type="button"
                                onClick={() => setEditingFieldId(isEditingThis ? null : fid)}
                                aria-label={`Edit ${label}`}
                                title={`Edit ${label} at ${formatUnitLabel(story.vocabulary.unitShort, defaultEditCh)}`}
                                className="p-0.5 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                            {fData.history.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedFieldHistory(isHistoryOpen ? null : fid)}
                                className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <History className="w-3 h-3" />
                                {fData.history.length}
                              </button>
                            )}
                          </div>
                        </div>
                        <div
                          className={`text-sm font-semibold mt-0.5 ${
                            fData.certainty === 'suspected' ? 'italic' : ''
                          }`}
                        >
                          {(() => {
                            const refTarget =
                              fieldDef?.type === 'entry'
                                ? (fData.targetId ? entriesById.get(fData.targetId) : null) ??
                                  entries.find(
                                    (e) =>
                                      e.storyId === story.id &&
                                      e.deletedAt === null &&
                                      (!fieldDef.entryKindId || e.kindId === fieldDef.entryKindId) &&
                                      e.name.toLowerCase() === fData.value.toLowerCase(),
                                  ) ??
                                  null
                                : null;
                            if (refTarget) {
                              const refKind = kindsById.get(refTarget.kindId);
                              return (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onPeekEntry(refTarget.id)}
                                    className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                                  >
                                    {refKind && (
                                      <span
                                        className="font-mono-code text-xs"
                                        style={{ color: refKind.color }}
                                      >
                                        {refKind.sigil}
                                      </span>
                                    )}
                                    {refTarget.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenEntry(refTarget.id)}
                                    title={`Open ${refTarget.name} sheet`}
                                    className="text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                                  >
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  </button>
                                </span>
                              );
                            }
                            return choiceLabel;
                          })()}
                          {fData.certainty === 'suspected' && (
                            <span className="ml-1.5 text-xs font-normal text-amber-700 dark:text-amber-400">
                              (theory)
                            </span>
                          )}
                        </div>
                        {isLadder && ladderIdx >= 0 && (
                          <div className="mt-2 h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${ladderPct}%`, backgroundColor: snap.kind.color }}
                            />
                          </div>
                        )}
                        {isEditingThis && quickFormula && fieldDef && (
                          <InlineFieldEditor
                            story={story}
                            entry={snap.entry}
                            kind={snap.kind}
                            field={fieldDef}
                            currentValue={fData.value}
                            entries={entries}
                            kindsById={kindsById}
                            defaultChapter={defaultEditCh}
                            onRunQuickFormula={quickFormula}
                            onClose={() => setEditingFieldId(null)}
                          />
                        )}
                        {isHistoryOpen && (
                          <div className="mt-2.5 pt-2 border-t border-[var(--border)] divide-y divide-[var(--border)]/60">
                            {(historySortDirection === 'desc'
                              ? fData.history.slice().reverse()
                              : fData.history
                            ).map((h) => {
                              const histOp = db.logs.find(
                                (l) => l.statementId === h.statementId && l.deletedAt === null,
                              );
                              return (
                                <div
                                  key={h.opId}
                                  className="py-1.5 first:pt-0.5 last:pb-0 flex items-baseline gap-2.5 text-xs"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenChapterPage(h.chapter)}
                                    className="font-mono-code tabular-nums whitespace-nowrap shrink-0 min-w-[3.75rem] text-left font-medium text-[var(--accent)] hover:underline cursor-pointer"
                                  >
                                    {formatUnitLabel(story.vocabulary.unitShort, h.chapter)}
                                  </button>
                                  <div className="flex-1 min-w-0 text-left break-words leading-snug">
                                    {h.targetId && entriesById.get(h.targetId) ? (
                                      <button
                                        type="button"
                                        onClick={() => onPeekEntry(h.targetId!)}
                                        className="font-medium text-left text-[var(--accent)] hover:underline cursor-pointer"
                                      >
                                        {h.value}
                                      </button>
                                    ) : (
                                      <span className="font-medium text-[var(--ink)]">{h.value}</span>
                                    )}
                                  </div>
                                  {histOp && (
                                    <div className="flex items-center gap-0.5 shrink-0 self-start">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onEditStatement(
                                            histOp.statementId,
                                            histOp.formulaText,
                                            histOp.chapter,
                                          )
                                        }
                                        aria-label="Edit field history entry"
                                        className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDeleteStmtConfirm({
                                            statementId: histOp.statementId,
                                            formulaText: histOp.formulaText,
                                            deps: findDependentOps(db, histOp.statementId),
                                          })
                                        }
                                        aria-label="Delete field history entry"
                                        className="p-1 rounded text-[var(--ink-muted)] hover:text-red-600 hover:bg-[var(--surface-subtle)] cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {Object.entries(snap.listFields).map(([fid, items]) => {
                  if (items.length === 0) return null;
                  const fieldDef = snap.kind.fields.find((f) => f.id === fid);
                  const isAddingList = editingFieldId === `list_${fid}`;
                  return (
                    <div key={fid} className="pt-2 border-t border-[var(--border)]">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs text-[var(--ink-muted)]">
                          {fieldDef?.label ?? fid}
                        </span>
                        {quickFormula && fieldDef && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingFieldId(isAddingList ? null : `list_${fid}`)
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add
                          </button>
                        )}
                      </div>
                      <div className="text-sm text-[var(--ink)]">{items.join(' · ')}</div>
                      {isAddingList && quickFormula && fieldDef && (
                        <InlineFieldEditor
                          story={story}
                          entry={snap.entry}
                          kind={snap.kind}
                          field={fieldDef}
                          currentValue=""
                          entries={entries}
                          kindsById={kindsById}
                          defaultChapter={defaultEditCh}
                          onRunQuickFormula={quickFormula}
                          onClose={() => setEditingFieldId(null)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>,
            );
          }

          if (sec.type === 'identity') {
            const canShowIdentityCard =
              identityPartners.length > 0 ||
              addingIdentity ||
              (Boolean(onLinkIdentity) &&
                snap.kind.linkable &&
                !snap.kind.isTimeline &&
                !snap.kind.isGroup);
            if (!canShowIdentityCard) return null;

            const defaultHeading =
              identityPartners.length > 0
                ? identityPartners[0].direction === 'out'
                  ? identityPartners[0].rel.sheetHeading
                  : identityPartners[0].rel.sheetReverseHeading
                : 'Identities & Personas';

            const partnerIdSet = new Set([snap.entry.id, ...identityPartners.map((p) => p.otherId)]);
            const normIdQ = normalizeName(existingIdentityQuery);
            const existingCandidates = entries
              .filter(
                (e) =>
                  e.storyId === story.id &&
                  e.deletedAt === null &&
                  !partnerIdSet.has(e.id) &&
                  Boolean(kindsById.get(e.kindId)?.linkable) &&
                  !kindsById.get(e.kindId)?.isTimeline,
              )
              .filter((e) => !normIdQ || normalizeName(e.name).includes(normIdQ))
              .sort((a, b) => a.name.localeCompare(b.name))
              .slice(0, 20);

            const handleSaveIdentity = () => {
              if (!onLinkIdentity) return;
              const parsedCh = Number(identityChapter);
              const ch = Number.isFinite(parsedCh) && parsedCh >= 0 ? parsedCh : story.viewChapter;
              if (identityMode === 'new') {
                if (!newIdentityName.trim()) return;
                onLinkIdentity({
                  sourceEntryId: snap.entry.id,
                  targetEntryId: null,
                  newName: newIdentityName.trim(),
                  newKindId: newIdentityKindId || snap.kind.id,
                  chapter: ch,
                });
                setNewIdentityName('');
                setAddingIdentity(false);
              } else {
                if (!existingIdentityId) return;
                onLinkIdentity({
                  sourceEntryId: snap.entry.id,
                  targetEntryId: existingIdentityId,
                  chapter: ch,
                });
                setExistingIdentityId('');
                setExistingIdentityQuery('');
                setAddingIdentity(false);
              }
            };

            return renderCard(
              sec.id,
              sec.title || defaultHeading,
              sec.collapsed,
              <div className="flex flex-wrap items-center gap-2">
                {identityPartners.length > 0 && (
                  <div
                    role="group"
                    aria-label="Identity display mode"
                    className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => setIncludeRolledUpIdentity(false)}
                      aria-pressed={!includeRolledUpIdentity}
                      className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                        !includeRolledUpIdentity
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Separate
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncludeRolledUpIdentity(true)}
                      aria-pressed={includeRolledUpIdentity}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                        includeRolledUpIdentity
                          ? 'bg-[var(--accent)] text-white shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      Combined view
                    </button>
                  </div>
                )}
                {onLinkIdentity && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingIdentity((v) => !v);
                      setNewIdentityKindId(snap.kind.id);
                      setIdentityChapter(
                        String(
                          story.liveFollow
                            ? Math.max(index.maxChapter, story.readingChapter)
                            : story.viewChapter,
                        ),
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add Identity
                  </button>
                )}
              </div>,
              <div className="space-y-3">
                {identityPartners.length > 0 && (
                  <p className="text-xs text-[var(--ink-muted)]">
                    {includeRolledUpIdentity
                      ? `Combined view active: showing ${snap.entry.name} together with linked identities' links, events, and history.`
                      : `Separate mode (default): showing only facts recorded directly on ${snap.entry.name}. Switch to Combined view to inspect both together.`}
                  </p>
                )}

                {addingIdentity && onLinkIdentity && (
                  <div className="rounded-lg border border-[var(--accent)]/60 bg-[var(--canvas)] p-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setIdentityMode('new')}
                          className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                            identityMode === 'new'
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          Create new persona
                        </button>
                        <button
                          type="button"
                          onClick={() => setIdentityMode('existing')}
                          className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                            identityMode === 'existing'
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          Link existing entry
                        </button>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
                        <span>{story.vocabulary.unitShort}</span>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={identityChapter}
                          onChange={(e) => setIdentityChapter(e.target.value)}
                          aria-label="Identity link chapter"
                          className="w-16 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono-code tabular-nums text-[var(--ink)] outline-none"
                        />
                      </label>
                    </div>

                    {identityMode === 'new' ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                          <input
                            type="text"
                            value={newIdentityName}
                            onChange={(e) => setNewIdentityName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveIdentity();
                              }
                            }}
                            placeholder={`New persona / secret identity name for ${snap.entry.name}...`}
                            autoFocus
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                          <div className="w-44">
                            <SearchableOptionSelect
                              value={newIdentityKindId || snap.kind.id}
                              onChange={(v) => v && setNewIdentityKindId(v)}
                              options={kinds
                                .filter((k) => k.linkable && !k.isTimeline)
                                .map((k) => ({
                                  value: k.id,
                                  label: k.name,
                                  sigil: k.sigil,
                                  color: k.color,
                                }))}
                              allowClear={false}
                              placeholder="Kind…"
                              searchPlaceholder="Search kinds…"
                              ariaLabel="Identity entry kind"
                            />
                          </div>
                        </div>
                        <DuplicateNameHint
                          query={newIdentityName}
                          visibleSnapshots={allStorySnapshots}
                          preferredKindId={newIdentityKindId || snap.kind.id}
                          excludeEntryId={snap.entry.id}
                          actionHint="Link this existing entry instead"
                          onSelectExisting={(existing) => {
                            setIdentityMode('existing');
                            setExistingIdentityId(existing.entry.id);
                            setExistingIdentityQuery(existing.entry.name);
                          }}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <SearchInput
                          value={existingIdentityQuery}
                          onChange={setExistingIdentityQuery}
                          placeholder="Search existing entry to link as identity…"
                          ariaLabel="Search existing entry to link as identity"
                          size="sm"
                          surface="surface"
                        />
                        <div className="max-h-32 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
                          {existingCandidates.map((cand) => {
                            const ck = kindsById.get(cand.kindId);
                            const sel = existingIdentityId === cand.id;
                            return (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => setExistingIdentityId(cand.id)}
                                className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left cursor-pointer ${
                                  sel
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                    : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  {ck && (
                                    <span className="font-mono-code font-bold" style={{ color: ck.color }}>
                                      {ck.sigil}
                                    </span>
                                  )}
                                  {cand.name}
                                </span>
                                {sel && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                          {existingCandidates.length === 0 && (
                            <div className="p-2.5 text-center text-[var(--ink-muted)]">
                              No matching entries
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingIdentity(false)}
                        className="px-2.5 py-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={
                          identityMode === 'new' ? !newIdentityName.trim() : !existingIdentityId
                        }
                        onClick={handleSaveIdentity}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1 font-semibold text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {identityMode === 'new' ? 'Create & Link Identity' : 'Link Identity'}
                      </button>
                    </div>
                  </div>
                )}

                {identityPartners.length === 0 && !addingIdentity ? (
                  <p className="text-xs text-[var(--ink-muted)]">
                    No separate personas or secret identities linked yet. Linked identities keep their own separate sheets until you switch to Combined view or merge them.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {identityPartners.map((p) => {
                      const other = entriesById.get(p.otherId);
                      if (!other) return null;
                      const otherKind = kindsById.get(other.kindId);
                      return (
                        <div
                          key={p.otherId}
                          className="py-2 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenEntry(p.otherId)}
                            className="flex items-center gap-2 min-w-0 text-left hover:text-[var(--accent)] cursor-pointer"
                          >
                            {otherKind && (() => {
                              const otherSnap = getEntrySnapshot(
                                index,
                                entriesById,
                                kindsById,
                                other.id,
                                story.viewChapter,
                                { hideTheories, showFuture: true },
                              );
                              const otherPic = otherSnap?.pictureId
                                ? mediaById.get(otherSnap.pictureId) ?? null
                                : null;
                              return (
                                <EntryAvatar
                                  name={other.name}
                                  kind={otherKind}
                                  mediaItem={otherPic}
                                  size="sm"
                                />
                              );
                            })()}
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{other.name}</div>
                              <div className="text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)]">
                                {p.direction === 'out' ? p.rel.name : p.rel.reverseName || p.rel.name} ·{' '}
                                {formatChapterSpan(story.vocabulary.unitShort, p.start, null, story.viewChapter)}
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setMergeTargetId(other.id);
                                setMergeChapter(String(story.readingChapter));
                                setMergeDialog(true);
                              }}
                              title={`Permanently merge ${other.name} into ${snap.entry.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <GitMerge className="w-3 h-3" />
                              Merge...
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* When Combined view is enabled, also surface partners' descriptions right here for clarity */}
                {includeRolledUpIdentity && identityPartners.length > 0 && (() => {
                  const partnerSummaries = identityPartners
                    .map((p) => {
                      const pSnap = getEntrySnapshot(
                        index,
                        entriesById,
                        kindsById,
                        p.otherId,
                        story.viewChapter,
                        { hideTheories, showFuture: true },
                      );
                      if (!pSnap || !pSnap.description) return null;
                      return { id: p.otherId, name: pSnap.entry.name, desc: pSnap.description };
                    })
                    .filter((x): x is { id: string; name: string; desc: string } => Boolean(x));

                  if (partnerSummaries.length === 0) return null;
                  return (
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Combined identity notes
                      </div>
                      {partnerSummaries.map((ps) => (
                        <div key={ps.id} className="text-xs leading-relaxed text-[var(--ink)]">
                          <button
                            type="button"
                            onClick={() => onOpenEntry(ps.id)}
                            className="font-semibold text-[var(--accent)] hover:underline mr-1.5 cursor-pointer"
                          >
                            {ps.name}:
                          </button>
                          <span>{ps.desc}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>,
            );
          }

          if (sec.type === 'members') {
            // Strictly gated to Kinds with `isGroup` enabled
            if (!snap.kind.isGroup) return null;
            const memKey = `members_${sec.id}`;
            const memFilter = getSectionFilter(memKey);
            const latestCh = Math.max(index.maxChapter, story.readingChapter);
            const effectiveHierarchy = getEffectiveRoleHierarchy(snap.kind, snap.entry);
            const hierarchyRel =
              relationTypes.find((r) => !r.archived && r.id === story.roleMap.membership) ??
              relationTypes.find((r) => !r.archived && r.hierarchy) ??
              null;

            const memItems: SheetConnectionItem[] = groupMembers
              .map((m) => {
                const ent = entriesById.get(m.entryId);
                if (!ent) return null;
                return {
                  otherId: m.entryId,
                  otherName: ent.name,
                  otherKind: kindsById.get(ent.kindId),
                  start: sheetFilterCtx.snapshotsById.get(m.entryId)?.firstSeen ?? 0,
                  end: null,
                  role: m.role,
                  certainty: 'confirmed' as const,
                };
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            const memFacets = collectConnectionSectionFacets(memItems, [], sheetFilterCtx);
            const effectiveMemFilter: SheetConnectionFilterState = {
              ...memFilter,
              search: membersSearch || memFilter.search,
            };
            const filteredMemberItems = filterAndSortConnectionItems(
              memItems,
              [],
              effectiveMemFilter,
              sheetFilterCtx,
            );
            const memByEntryId = new Map(groupMembers.map((m) => [m.entryId, m]));
            const memActiveSecondaryCount = [
              Boolean(effectiveMemFilter.kindId),
              Boolean(effectiveMemFilter.role),
              Boolean(effectiveMemFilter.fieldId && effectiveMemFilter.fieldValue),
              effectiveMemFilter.status !== 'all',
              effectiveMemFilter.sort !== 'az',
            ].filter(Boolean).length;
            const memFilterExpanded = Boolean(sectionFilterOpen[memKey]);
            const selectedMemField = memFacets.filterableFields.find(
              (f) => f.id === effectiveMemFilter.fieldId,
            );

            // Build structured hierarchy items & direct child sub-groups (strictly Group entries)
            const hierarchyMembers: HierarchyMemberItem[] = filteredMemberItems
              .filter((item) => !item.otherKind?.isGroup)
              .map((item) => {
                const m = memByEntryId.get(item.otherId);
                const parent = m && m.depth > 1 ? entriesById.get(m.directParentId) : undefined;
                const memSnap = sheetFilterCtx.snapshotsById.get(item.otherId);
                return {
                  entryId: item.otherId,
                  name: item.otherName,
                  kindColor: item.otherKind?.color ?? 'var(--accent)',
                  kindSigil: item.otherKind?.sigil ?? '',
                  pictureId: memSnap?.pictureId ?? null,
                  role: item.role,
                  viaGroupName: parent?.name,
                };
              });

            const directSubGroups: HierarchySubGroupItem[] = groupMembers
              .filter((m) => {
                const ent = entriesById.get(m.entryId);
                const k = ent ? kindsById.get(ent.kindId) : undefined;
                return m.depth === 1 && Boolean(k?.isGroup);
              })
              .map((m) => {
                const ent = entriesById.get(m.entryId)!;
                const k = kindsById.get(ent.kindId);
                const subMemberCount = groupMembers.filter(
                  (d) => d.directParentId === m.entryId,
                ).length;
                return {
                  entryId: m.entryId,
                  name: ent.name,
                  color: k?.color ?? snap.kind.color,
                  memberCount: subMemberCount,
                };
              });

            const groupedHierarchy = groupMembersByHierarchy(
              effectiveHierarchy.tiers,
              hierarchyMembers,
            );
            const knownRoles = flattenHierarchyRoles(effectiveHierarchy.tiers);

            const handleAssignMemberRole = (member: HierarchyMemberItem, nextRole: string) => {
              if (!quickFormula || !hierarchyRel) return;
              const formula = buildRoleUpdateFormula({
                story,
                memberKindSigil: member.kindSigil,
                memberName: member.name,
                orgKindSigil: snap.kind.sigil,
                orgName: snap.entry.name,
                relationType: hierarchyRel,
                newRole: nextRole,
              });
              quickFormula(formula, latestCh);
              setAssigningMemberRoleId(null);
            };

            return renderCard(
              sec.id,
              sec.title
                ? `${sec.title} (${filteredMemberItems.length}${filteredMemberItems.length !== groupMembers.length ? ` / ${groupMembers.length}` : ''})`
                : `Members & Hierarchy (${filteredMemberItems.length}${filteredMemberItems.length !== groupMembers.length ? ` / ${groupMembers.length}` : ''})`,
              sec.collapsed,
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="tablist"
                  aria-label="Organization hierarchy view"
                  className="inline-flex rounded-md border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={membersViewMode === 'ladder'}
                    onClick={() => setMembersViewMode('ladder')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                      membersViewMode === 'ladder'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    Ladder
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={membersViewMode === 'chart'}
                    onClick={() => setMembersViewMode('chart')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                      membersViewMode === 'chart'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <GitBranch className="w-3 h-3" />
                    Org Chart
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={membersViewMode === 'list'}
                    onClick={() => setMembersViewMode('list')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                      membersViewMode === 'list'
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <List className="w-3 h-3" />
                    List
                  </button>
                </div>

                {onUpdateEntryRoleHierarchy && (
                  <button
                    type="button"
                    onClick={() => setEditingLadder((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      editingLadder
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Edit Ladder
                  </button>
                )}

                {onOpenFolioWithWidget && groupMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenSectionInFolio(
                        `${snap.entry.name} — ${sec.title || 'Members'}`,
                        story.roleMap.membership || undefined,
                        'in',
                      )
                    }
                    title="Visualize these members in Folio"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BarChart3 className="w-3 h-3" />
                    Folio
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSubGroups}
                    onChange={(e) => setIncludeSubGroups(e.target.checked)}
                  />
                  Sub-groups
                </label>
              </div>,
              <div className="space-y-3">
                {editingLadder && onUpdateEntryRoleHierarchy && (
                  <RoleLadderEditor
                    tiers={effectiveHierarchy.tiers}
                    onChange={(nextTiers) => onUpdateEntryRoleHierarchy(snap.entry.id, nextTiers)}
                    isCustomOverride={effectiveHierarchy.isCustomOverride}
                    hasKindDefault={(snap.kind.defaultRoleHierarchy?.length ?? 0) > 0}
                    onResetToDefault={() => onUpdateEntryRoleHierarchy(snap.entry.id, null)}
                    suggestedRoles={groupedHierarchy.unrankedRoleNames}
                    compact
                  />
                )}

                {groupMembers.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">No active members at this point.</p>
                ) : (
                  <>
                    {groupMembers.length >= 2 && (
                      <StandardFilterBar
                        search={membersSearch}
                        onSearchChange={setMembersSearch}
                        searchPlaceholder="Search members by name, kind, or role…"
                        searchAriaLabel="Search group members"
                        count={{ shown: filteredMemberItems.length, total: groupMembers.length }}
                        activeFilterCount={memActiveSecondaryCount}
                        filtersOpen={memFilterExpanded}
                        onToggleFilters={() =>
                          setSectionFilterOpen((prev) => ({ ...prev, [memKey]: !memFilterExpanded }))
                        }
                        onResetFilters={() => {
                          setMembersSearch('');
                          setSectionFilters((prev) => {
                            const next = { ...prev };
                            delete next[memKey];
                            return next;
                          });
                        }}
                        drawerContent={
                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                            {memFacets.kinds.length > 1 && (
                              <select
                                aria-label="Filter members by kind"
                                value={effectiveMemFilter.kindId}
                                onChange={(e) =>
                                  patchSectionFilter(memKey, { kindId: e.target.value })
                                }
                                className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)]"
                              >
                                <option value="">All kinds</option>
                                {memFacets.kinds.map((k) => (
                                  <option key={k.id} value={k.id}>
                                    {k.plural}
                                  </option>
                                ))}
                              </select>
                            )}
                            {memFacets.roles.length > 0 && (
                              <select
                                aria-label="Filter members by role"
                                value={effectiveMemFilter.role}
                                onChange={(e) =>
                                  patchSectionFilter(memKey, { role: e.target.value })
                                }
                                className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)]"
                              >
                                <option value="">All roles</option>
                                {memFacets.roles.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            )}
                            {memFacets.filterableFields.length > 0 && (
                              <>
                                <select
                                  aria-label="Filter members by custom field"
                                  value={effectiveMemFilter.fieldId}
                                  onChange={(e) =>
                                    patchSectionFilter(memKey, {
                                      fieldId: e.target.value,
                                      fieldValue: '',
                                    })
                                  }
                                  className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)]"
                                >
                                  <option value="">Any field…</option>
                                  {memFacets.filterableFields.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                                {selectedMemField && (
                                  <select
                                    aria-label={`Filter members by ${selectedMemField.label} value`}
                                    value={effectiveMemFilter.fieldValue}
                                    onChange={(e) =>
                                      patchSectionFilter(memKey, { fieldValue: e.target.value })
                                    }
                                    className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)]"
                                  >
                                    <option value="">Any value</option>
                                    {selectedMemField.values.map((v) => (
                                      <option key={v} value={v}>
                                        {v}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </>
                            )}
                            <select
                              aria-label="Filter members by status"
                              value={effectiveMemFilter.status}
                              onChange={(e) =>
                                patchSectionFilter(memKey, {
                                  status: e.target.value as SheetConnectionFilterState['status'],
                                })
                              }
                              className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)]"
                            >
                              <option value="all">All statuses</option>
                              <option value="active">Active only</option>
                              <option value="inactive">Inactive only</option>
                            </select>
                            <select
                              aria-label="Sort members"
                              value={effectiveMemFilter.sort}
                              onChange={(e) =>
                                patchSectionFilter(memKey, {
                                  sort: e.target.value as SheetConnectionSort,
                                })
                              }
                              className="w-full sm:w-auto min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-xs text-[var(--ink)] sm:ml-auto"
                            >
                              <option value="az">Sort: A–Z</option>
                              <option value="most_connected">Sort: Most connected</option>
                              <option value="recent">Sort: Recently updated</option>
                              <option value="first_joined">Sort: First seen</option>
                              <option value="role">Sort: Role</option>
                            </select>
                          </div>
                        }
                      />
                    )}

                    {filteredMemberItems.length === 0 ? (
                      <p className="text-xs text-[var(--ink-muted)] py-2">
                        No members match your current filters.
                      </p>
                    ) : membersViewMode === 'chart' ? (
                      <OrgHierarchyChart
                        orgId={snap.entry.id}
                        orgName={snap.entry.name}
                        orgColor={snap.kind.color}
                        tiers={effectiveHierarchy.tiers}
                        members={hierarchyMembers}
                        subGroups={includeSubGroups ? directSubGroups : []}
                        onOpenEntry={onOpenEntry}
                        onPeekEntry={onPeekEntry}
                      />
                    ) : membersViewMode === 'ladder' && effectiveHierarchy.tiers.length > 0 ? (
                      <div className="space-y-2.5">
                        {groupedHierarchy.groupedTiers.map((gt) => (
                          <div
                            key={gt.tierId}
                            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] overflow-hidden"
                          >
                            <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5 bg-[var(--surface-2)]/50">
                              <span className="text-[11px] font-mono tabular-nums font-medium text-[var(--ink-muted)]">
                                Tier {gt.tierIndex + 1}
                                {gt.buckets.length > 1 ? ` · ${gt.buckets.length} peer roles` : ''}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
                                {gt.buckets.reduce((acc, b) => acc + b.members.length, 0)} members
                              </span>
                            </div>

                            <div
                              className={`grid grid-cols-1 ${
                                gt.buckets.length >= 3
                                  ? 'md:grid-cols-3'
                                  : gt.buckets.length === 2
                                    ? 'sm:grid-cols-2'
                                    : ''
                              } divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]`}
                            >
                              {gt.buckets.map((bucket) => (
                                <div key={bucket.role} className="p-2.5 space-y-1.5 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-[var(--ink)] truncate">
                                      {bucket.role}
                                    </span>
                                    <span className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)] shrink-0">
                                      {bucket.members.length}
                                    </span>
                                  </div>

                                  {bucket.members.length === 0 ? (
                                    <p className="text-[11px] text-[var(--ink-muted)]">Vacant</p>
                                  ) : (
                                    <div className="space-y-1">
                                      {bucket.members.map((member) => {
                                        const memSnap = sheetFilterCtx.snapshotsById.get(
                                          member.entryId,
                                        );
                                        const isAssigning = assigningMemberRoleId === member.entryId;
                                        return (
                                          <div
                                            key={member.entryId}
                                            className="flex items-center justify-between gap-1.5 rounded-md px-1.5 py-1 hover:bg-[var(--surface)] transition-colors"
                                          >
                                            <button
                                              type="button"
                                              onClick={() => onPeekEntry(member.entryId)}
                                              className="flex items-center gap-1.5 min-w-0 text-left text-xs text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
                                            >
                                              <span
                                                className="font-mono-code shrink-0"
                                                style={{ color: member.kindColor }}
                                              >
                                                {member.kindSigil}
                                              </span>
                                              <span
                                                className={`font-medium truncate ${
                                                  memSnap?.statusInactive
                                                    ? 'line-through opacity-70'
                                                    : ''
                                                }`}
                                              >
                                                {member.name}
                                              </span>
                                              {member.viaGroupName && (
                                                <span className="text-[10px] text-[var(--ink-muted)] truncate">
                                                  via {member.viaGroupName}
                                                </span>
                                              )}
                                            </button>

                                            {quickFormula && hierarchyRel && knownRoles.length > 0 && (
                                              isAssigning ? (
                                                <select
                                                  aria-label={`Assign role for ${member.name}`}
                                                  autoFocus
                                                  defaultValue={member.role ?? ''}
                                                  onBlur={() => setAssigningMemberRoleId(null)}
                                                  onChange={(e) =>
                                                    handleAssignMemberRole(member, e.target.value)
                                                  }
                                                  className="rounded border border-[var(--accent)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)] max-w-[130px]"
                                                >
                                                  {knownRoles.map((kr) => (
                                                    <option key={kr} value={kr}>
                                                      {kr}
                                                    </option>
                                                  ))}
                                                </select>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setAssigningMemberRoleId(member.entryId)
                                                  }
                                                  title={`Change ${member.name}'s role`}
                                                  aria-label={`Change role for ${member.name}`}
                                                  className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] shrink-0 cursor-pointer"
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                              )
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}

                        {groupedHierarchy.unranked.length > 0 && (
                          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--canvas)] p-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--ink-muted)]">
                                Other / Unranked ({groupedHierarchy.unranked.length})
                              </span>
                              {onUpdateEntryRoleHierarchy &&
                                groupedHierarchy.unrankedRoleNames.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {groupedHierarchy.unrankedRoleNames.map((ur) => (
                                      <button
                                        key={ur}
                                        type="button"
                                        onClick={() =>
                                          onUpdateEntryRoleHierarchy(
                                            snap.entry.id,
                                            addRoleToHierarchy(effectiveHierarchy.tiers, ur),
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                                      >
                                        <Plus className="w-2.5 h-2.5" />
                                        Add “{ur}” to ladder
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>
                            <div className="divide-y divide-[var(--border)]">
                              {groupedHierarchy.unranked.map((member) => {
                                const isAssigning = assigningMemberRoleId === member.entryId;
                                return (
                                  <div
                                    key={member.entryId}
                                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onPeekEntry(member.entryId)}
                                      className="flex items-center gap-1.5 min-w-0 text-left hover:text-[var(--accent)] cursor-pointer"
                                    >
                                      <span
                                        className="font-mono-code shrink-0"
                                        style={{ color: member.kindColor }}
                                      >
                                        {member.kindSigil}
                                      </span>
                                      <span className="font-medium truncate">{member.name}</span>
                                      {member.role && (
                                        <span className="text-[var(--ink-muted)] truncate">
                                          · {member.role}
                                        </span>
                                      )}
                                    </button>
                                    {quickFormula && hierarchyRel && knownRoles.length > 0 && (
                                      isAssigning ? (
                                        <select
                                          aria-label={`Assign ladder role for ${member.name}`}
                                          autoFocus
                                          defaultValue=""
                                          onBlur={() => setAssigningMemberRoleId(null)}
                                          onChange={(e) => {
                                            if (e.target.value) {
                                              handleAssignMemberRole(member, e.target.value);
                                            }
                                          }}
                                          className="rounded border border-[var(--accent)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                                        >
                                          <option value="">Pick role…</option>
                                          {knownRoles.map((kr) => (
                                            <option key={kr} value={kr}>
                                              {kr}
                                            </option>
                                          ))}
                                        </select>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setAssigningMemberRoleId(member.entryId)}
                                          className="text-[11px] text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                                        >
                                          Assign role
                                        </button>
                                      )
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {includeSubGroups && directSubGroups.length > 0 && (
                          <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                            <span>Sub-groups:</span>
                            {directSubGroups.map((sg) => (
                              <button
                                key={sg.entryId}
                                type="button"
                                onClick={() => onOpenEntry(sg.entryId)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                <GitBranch className="w-3 h-3" style={{ color: sg.color }} />
                                {sg.name}
                                <span className="font-mono tabular-nums text-[10px] text-[var(--ink-muted)]">
                                  ({sg.memberCount})
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {membersViewMode === 'ladder' &&
                          effectiveHierarchy.tiers.length === 0 &&
                          onUpdateEntryRoleHierarchy && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink-muted)]">
                              <span>
                                No role hierarchy ladder set for {snap.entry.name} yet.
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingLadder(true)}
                                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Build role ladder
                              </button>
                            </div>
                          )}
                        <div className="divide-y divide-[var(--border)]">
                          {filteredMemberItems.map((item) => {
                            const m = memByEntryId.get(item.otherId);
                            const parent = m ? entriesById.get(m.directParentId) : undefined;
                            const memSnap = sheetFilterCtx.snapshotsById.get(item.otherId);
                            return (
                              <button
                                key={item.otherId}
                                type="button"
                                onClick={() => onPeekEntry(item.otherId)}
                                className="w-full py-2 flex items-center justify-between gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                              >
                                <div className="flex items-center gap-2 text-sm min-w-0">
                                  {item.otherKind && (
                                    <span
                                      className="font-mono-code text-xs shrink-0"
                                      style={{ color: item.otherKind.color }}
                                    >
                                      {item.otherKind.sigil}
                                    </span>
                                  )}
                                  <span
                                    className={`font-medium truncate ${
                                      memSnap?.statusInactive ? 'line-through opacity-70' : ''
                                    }`}
                                  >
                                    {item.otherName}
                                  </span>
                                  {item.role && (
                                    <span className="text-xs text-[var(--ink-muted)] truncate">
                                      · {item.role}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0 text-xs text-[var(--ink-muted)]">
                                  {m && m.depth > 1 && parent && <span>via {parent.name}</span>}
                                  {memSnap?.status && (
                                    <span className="text-[11px]">{memSnap.status}</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>,
            );
          }

          if (sec.type === 'links') {
            if (relationSections.length === 0 && referencedByGroups.length === 0 && !quickFormula) {
              return null;
            }
            const latestCh = Math.max(index.maxChapter, story.readingChapter);
            const lq = normalizeName(linksSearch);
            const totalConnCount =
              relationSections.reduce((sum, s) => sum + s.items.length + s.pastItems.length, 0) +
              referencedByGroups.reduce((sum, g) => sum + g.items.length, 0);
            const filteredRelationSections = lq
              ? relationSections
                  .map((rsec) => {
                    const headingMatches =
                      normalizeName(rsec.heading).includes(lq) ||
                      normalizeName(rsec.rel.name).includes(lq);
                    if (headingMatches) return rsec;
                    return {
                      ...rsec,
                      items: rsec.items.filter(
                        (it) =>
                          normalizeName(it.otherName).includes(lq) ||
                          (it.role ? normalizeName(it.role).includes(lq) : false),
                      ),
                      pastItems: rsec.pastItems.filter(
                        (it) =>
                          normalizeName(it.otherName).includes(lq) ||
                          (it.role ? normalizeName(it.role).includes(lq) : false),
                      ),
                    };
                  })
                  .filter((rsec) => rsec.items.length > 0 || rsec.pastItems.length > 0)
              : relationSections;
            const filteredRefGroups = lq
              ? referencedByGroups
                  .map((grp) => {
                    if (
                      normalizeName(grp.kind.plural).includes(lq) ||
                      normalizeName(grp.fieldLabel).includes(lq)
                    ) {
                      return grp;
                    }
                    return {
                      ...grp,
                      items: grp.items.filter(
                        (it) =>
                          normalizeName(it.name).includes(lq) ||
                          (it.subtitle ? normalizeName(it.subtitle).includes(lq) : false),
                      ),
                    };
                  })
                  .filter((grp) => grp.items.length > 0)
              : referencedByGroups;

            const renderRelationCards = () => (
              <div className="space-y-4">
                {(quickFormula || totalConnCount > 3) && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {totalConnCount > 3 ? (
                      <SearchInput
                        value={linksSearch}
                        onChange={setLinksSearch}
                        placeholder="Search connections by entry, relation, or role…"
                        ariaLabel="Search entry connections"
                        size="sm"
                        surface="surface"
                        className="flex-1 min-w-[200px] max-w-sm"
                      />
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">
                        {relationSections.length === 0 ? 'No links yet.' : 'Quick link'}
                      </span>
                    )}
                    {quickFormula && (
                      <button
                        type="button"
                        onClick={() => setAddingAnyRel((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add link
                      </button>
                    )}
                  </div>
                )}

                {addingAnyRel && quickFormula && (
                  <QuickAnyRelationAdder
                    story={story}
                    entry={snap.entry}
                    kind={snap.kind}
                    relationTypes={relationTypes}
                    entries={entries}
                    kindsById={kindsById}
                    defaultChapter={latestCh}
                    onRunQuickFormula={quickFormula}
                    onClose={() => setAddingAnyRel(false)}
                  />
                )}

                {lq && filteredRelationSections.length === 0 && filteredRefGroups.length === 0 && (
                  <p className="rounded-xl border border-dashed border-[var(--border)] py-5 text-center text-xs text-[var(--ink-muted)]">
                    No connections match “{linksSearch}”.
                  </p>
                )}

                {filteredRelationSections.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredRelationSections.map((rsec) => {
                      const histOpen = Boolean(expandedRelHistory[rsec.key]);
                      const isAddingHere = addingRelKey === rsec.key;
                      const secFilter = getSectionFilter(rsec.key);
                      const totalSecCount = rsec.items.length + rsec.pastItems.length;
                      const facets = collectConnectionSectionFacets(
                        rsec.items,
                        rsec.pastItems,
                        sheetFilterCtx,
                      );
                      const displayedItems = filterAndSortConnectionItems(
                        rsec.items,
                        rsec.pastItems,
                        secFilter,
                        sheetFilterCtx,
                      );
                      const secFilterActive = isConnectionFilterActive(secFilter);
                      const secFilterOpen =
                        Boolean(sectionFilterOpen[rsec.key]) || secFilterActive;
                      const selectedField = facets.filterableFields.find(
                        (f) => f.id === secFilter.fieldId,
                      );

                      return (
                        <section
                          key={rsec.key}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: rsec.rel.color }}
                              />
                              <h2 className="text-sm font-semibold text-[var(--ink)] truncate">
                                {rsec.heading}
                              </h2>
                              <span className="text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)] shrink-0">
                                ({displayedItems.length}
                                {displayedItems.length !== rsec.items.length &&
                                secFilter.temporal === 'current'
                                  ? `/${rsec.items.length}`
                                  : ''}
                                )
                              </span>
                              {rsec.rel.roleLabel && (
                                <span className="text-[11px] text-[var(--ink-muted)] truncate hidden sm:inline">
                                  · {rsec.rel.roleLabel}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {totalSecCount >= 3 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSectionFilterOpen((prev) => ({
                                      ...prev,
                                      [rsec.key]: !secFilterOpen,
                                    }))
                                  }
                                  title="Filter & sort connections"
                                  aria-label={`Filter ${rsec.heading}`}
                                  className={`p-1 rounded-md cursor-pointer ${
                                    secFilterActive
                                      ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                                  }`}
                                >
                                  <Filter className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onOpenFolioWithWidget && rsec.items.length >= 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenSectionInFolio(
                                      `${snap.entry.name} — ${rsec.heading}`,
                                      rsec.rel.id,
                                      rsec.direction,
                                    )
                                  }
                                  title={`Visualize ${rsec.heading} in Folio`}
                                  aria-label={`Visualize ${rsec.heading} in Folio`}
                                  className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <BarChart3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {quickFormula && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAddingRelKey(isAddingHere ? null : rsec.key)
                                  }
                                  aria-label={`Add to ${rsec.heading}`}
                                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Add
                                </button>
                              )}
                              {(rsec.stints.pastStints.length > 0 ||
                                rsec.stints.chronologicalTimeline.length > rsec.items.length) &&
                                secFilter.temporal === 'current' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedRelHistory((prev) => ({
                                        ...prev,
                                        [rsec.key]: !prev[rsec.key],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer shrink-0"
                                  >
                                    <History className="w-3 h-3" />
                                    {histOpen
                                      ? 'Hide history'
                                      : `History (${rsec.stints.chronologicalTimeline.length})`}
                                  </button>
                                )}
                            </div>
                          </div>

                          {/* Per-Section Schema-Driven Filter & Sort Bar */}
                          {secFilterOpen && (
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-2 space-y-1.5 text-[11px]">
                              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  value={secFilter.search}
                                  onChange={(e) =>
                                    patchSectionFilter(rsec.key, { search: e.target.value })
                                  }
                                  placeholder="Filter name or role…"
                                  aria-label={`Search ${rsec.heading}`}
                                  className="col-span-2 sm:flex-1 sm:min-w-[120px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 sm:py-1 text-[11px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                                />
                                {facets.kinds.length > 1 && (
                                  <select
                                    aria-label={`Filter ${rsec.heading} by kind`}
                                    value={secFilter.kindId}
                                    onChange={(e) =>
                                      patchSectionFilter(rsec.key, { kindId: e.target.value })
                                    }
                                    className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-1 text-[11px] text-[var(--ink)]"
                                  >
                                    <option value="">All kinds</option>
                                    {facets.kinds.map((k) => (
                                      <option key={k.id} value={k.id}>
                                        {k.plural}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {facets.roles.length > 0 && (
                                  <select
                                    aria-label={`Filter ${rsec.heading} by role`}
                                    value={secFilter.role}
                                    onChange={(e) =>
                                      patchSectionFilter(rsec.key, { role: e.target.value })
                                    }
                                    className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-1 text-[11px] text-[var(--ink)]"
                                  >
                                    <option value="">All roles</option>
                                    {facets.roles.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {rsec.pastItems.length > 0 && (
                                  <select
                                    aria-label={`Filter ${rsec.heading} by time`}
                                    value={secFilter.temporal}
                                    onChange={(e) =>
                                      patchSectionFilter(rsec.key, {
                                        temporal: e.target
                                          .value as SheetConnectionFilterState['temporal'],
                                      })
                                    }
                                    className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-1 text-[11px] text-[var(--ink)]"
                                  >
                                    <option value="current">Current</option>
                                    <option value="past">Past only</option>
                                    <option value="all">Current + Past</option>
                                  </select>
                                )}
                                <select
                                  aria-label={`Filter ${rsec.heading} by status`}
                                  value={secFilter.status}
                                  onChange={(e) =>
                                    patchSectionFilter(rsec.key, {
                                      status: e.target
                                        .value as SheetConnectionFilterState['status'],
                                    })
                                  }
                                  className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-1 text-[11px] text-[var(--ink)]"
                                >
                                  <option value="all">Any status</option>
                                  <option value="active">Active</option>
                                  <option value="inactive">Inactive</option>
                                </select>
                                <select
                                  aria-label={`Sort ${rsec.heading}`}
                                  value={secFilter.sort}
                                  onChange={(e) =>
                                    patchSectionFilter(rsec.key, {
                                      sort: e.target.value as SheetConnectionSort,
                                    })
                                  }
                                  className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-1 text-[11px] text-[var(--ink)]"
                                >
                                  <option value="az">Sort: A–Z</option>
                                  <option value="recent">Sort: Recent</option>
                                  <option value="first_joined">Sort: First linked</option>
                                  <option value="role">Sort: Role</option>
                                  <option value="most_connected">Sort: Most connected</option>
                                </select>
                              </div>
                              {(facets.filterableFields.length > 0 ||
                                index.arcs.length > 0 ||
                                secFilterActive) && (
                                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                                  {facets.filterableFields.length > 0 && (
                                    <>
                                      <select
                                        aria-label={`Filter ${rsec.heading} by field`}
                                        value={secFilter.fieldId}
                                        onChange={(e) =>
                                          patchSectionFilter(rsec.key, {
                                            fieldId: e.target.value,
                                            fieldValue: '',
                                          })
                                        }
                                        className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-0.5 text-[11px] text-[var(--ink)]"
                                      >
                                        <option value="">Custom field…</option>
                                        {facets.filterableFields.map((f) => (
                                          <option key={f.id} value={f.id}>
                                            {f.label}
                                          </option>
                                        ))}
                                      </select>
                                      {selectedField && (
                                        <select
                                          aria-label={`Filter ${rsec.heading} by ${selectedField.label}`}
                                          value={secFilter.fieldValue}
                                          onChange={(e) =>
                                            patchSectionFilter(rsec.key, {
                                              fieldValue: e.target.value,
                                            })
                                          }
                                          className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-0.5 text-[11px] text-[var(--ink)]"
                                        >
                                          <option value="">Any value</option>
                                          {selectedField.values.map((v) => (
                                            <option key={v} value={v}>
                                              {v}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                    </>
                                  )}
                                  {index.arcs.length > 0 && (
                                    <select
                                      aria-label={`Filter ${rsec.heading} by arc`}
                                      value={secFilter.arcId}
                                      onChange={(e) =>
                                        patchSectionFilter(rsec.key, { arcId: e.target.value })
                                      }
                                      className="w-full sm:w-auto min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1.5 sm:py-0.5 text-[11px] text-[var(--ink)]"
                                    >
                                      <option value="">All {story.vocabulary.arcPlural.toLowerCase()}</option>
                                      {index.arcs.map((a) => (
                                        <option key={a.id} value={a.id}>
                                          {a.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  {secFilterActive && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSectionFilters((prev) => {
                                          const next = { ...prev };
                                          delete next[rsec.key];
                                          return next;
                                        })
                                      }
                                      className="ml-auto inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Reset
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {isAddingHere && quickFormula && (
                            <InlineRelationAdder
                              story={story}
                              entry={snap.entry}
                              kind={snap.kind}
                              rel={rsec.rel}
                              direction={rsec.direction}
                              entries={entries}
                              kindsById={kindsById}
                              defaultChapter={latestCh}
                              onRunQuickFormula={quickFormula}
                              onClose={() => setAddingRelKey(null)}
                            />
                          )}

                          {/* Inline One-Click Switch Panel */}
                          {switchingRel &&
                            switchingRel.sectionKey === rsec.key &&
                            quickFormula && (() => {
                              const switchCandidates = entries
                                .filter((e) => {
                                  if (
                                    e.deletedAt !== null ||
                                    e.id === snap.entry.id ||
                                    e.id === switchingRel.oldTargetId
                                  ) {
                                    return false;
                                  }
                                  if (
                                    switchingRel.rel.allowedTargetKindIds.length > 0 &&
                                    !switchingRel.rel.allowedTargetKindIds.includes(e.kindId)
                                  ) {
                                    return false;
                                  }
                                  return true;
                                })
                                .sort((a, b) => a.name.localeCompare(b.name));
                              const selectedNew = switchNewTargetId
                                ? entriesById.get(switchNewTargetId)
                                : undefined;
                              const selectedNewKind = selectedNew
                                ? kindsById.get(selectedNew.kindId)
                                : undefined;
                              return (
                                <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--canvas)] p-2.5 space-y-2 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-[var(--ink)] truncate">
                                      Switch from <span className="font-semibold">{switchingRel.oldTargetName}</span> to…
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSwitchingRel(null);
                                        setSwitchNewTargetId('');
                                        setSwitchNewRole('');
                                      }}
                                      aria-label="Cancel switch"
                                      className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex flex-col sm:flex-row gap-1.5">
                                    <select
                                      aria-label="New affiliation target"
                                      value={switchNewTargetId}
                                      onChange={(e) => setSwitchNewTargetId(e.target.value)}
                                      className="flex-1 min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)]"
                                    >
                                      <option value="">Choose new target…</option>
                                      {switchCandidates.map((cand) => {
                                        const ck = kindsById.get(cand.kindId);
                                        return (
                                          <option key={cand.id} value={cand.id}>
                                            {ck?.sigil ?? ''}
                                            {cand.name}
                                          </option>
                                        );
                                      })}
                                    </select>
                                    <input
                                      type="text"
                                      value={switchNewRole}
                                      onChange={(e) => setSwitchNewRole(e.target.value)}
                                      placeholder={rsec.rel.roleLabel || 'Role (optional)'}
                                      aria-label="New role for switch"
                                      className="sm:w-32 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                                    />
                                    <button
                                      type="button"
                                      disabled={!selectedNew}
                                      onClick={() => {
                                        if (!selectedNew) return;
                                        const script = buildSwitchAffiliationFormula({
                                          story,
                                          subjectRef: formatReference(
                                            snap.kind.sigil,
                                            snap.entry.name,
                                          ),
                                          oldTargetRef: formatReference(
                                            switchingRel.oldTargetSigil,
                                            switchingRel.oldTargetName,
                                          ),
                                          newTargetRef: formatReference(
                                            selectedNewKind?.sigil ?? '',
                                            selectedNew.name,
                                          ),
                                          relationType: switchingRel.rel,
                                          newRole: switchNewRole,
                                        });
                                        quickFormula(script, latestCh);
                                        setSwitchingRel(null);
                                        setSwitchNewTargetId('');
                                        setSwitchNewRole('');
                                      }}
                                      className="inline-flex items-center justify-center gap-1 rounded bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      <ArrowLeftRight className="w-3 h-3" />
                                      Switch at {formatUnitLabel(story.vocabulary.unitShort, latestCh)}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}

                          {displayedItems.length > 0 ? (
                            <div className="divide-y divide-[var(--border)]">
                              {displayedItems.map((item) => {
                                const targetSnap = sheetFilterCtx.snapshotsById.get(item.otherId);
                                const activeStint = !item.isPast
                                  ? rsec.stints.activeStints.find((s) => s.otherId === item.otherId)
                                  : undefined;
                                const roleProgression =
                                  activeStint && activeStint.roleSteps.length > 1
                                    ? activeStint.roleSteps.map((rs) => rs.role).join(' → ')
                                    : item.role;
                                const effectiveStart = activeStint ? activeStint.start : item.start;

                                return (
                                  <div
                                    key={`${item.otherId}_${item.start}_${item.role ?? ''}_${item.isPast ? 'p' : 'c'}`}
                                    className={`py-2 flex items-start justify-between gap-2 ${
                                      item.certainty === 'suspected' ? 'italic' : ''
                                    } ${item.isPast ? 'opacity-75' : ''}`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onPeekEntry(item.otherId)}
                                      className="min-w-0 flex-1 text-left hover:text-[var(--accent)] cursor-pointer space-y-0.5"
                                    >
                                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                                        <span
                                          className={`text-sm font-medium ${
                                            targetSnap?.statusInactive
                                              ? 'line-through opacity-75'
                                              : ''
                                          }`}
                                        >
                                          <span
                                            className="font-mono-code mr-0.5"
                                            style={{ color: item.otherKind?.color }}
                                          >
                                            {item.otherKind?.sigil}
                                          </span>
                                          {item.otherName}
                                        </span>
                                        {roleProgression && (
                                          <span className="text-xs font-medium text-[var(--ink-muted)]">
                                            · {roleProgression}
                                          </span>
                                        )}
                                        {item.isPast && (
                                          <span className="text-[11px] text-[var(--ink-muted)]">
                                            (past)
                                          </span>
                                        )}
                                        {item.certainty === 'suspected' && (
                                          <span className="text-xs text-amber-700 dark:text-amber-400">
                                            (theory)
                                          </span>
                                        )}
                                      </div>

                                      {(activeStint?.isRejoin ||
                                        (activeStint &&
                                          activeStint.concurrentWithNames.length > 0)) && (
                                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--ink-muted)]">
                                          {activeStint.isRejoin && (
                                            <span className="font-medium text-[var(--accent)]">
                                              {formatOrdinalStint(activeStint.stintNumber)} · Rejoined{' '}
                                              {formatUnitLabel(
                                                story.vocabulary.unitShort,
                                                activeStint.start,
                                              )}
                                            </span>
                                          )}
                                          {activeStint.concurrentWithNames.length > 0 && (
                                            <span className="truncate">
                                              Also in {activeStint.concurrentWithNames.slice(0, 2).join(', ')}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </button>

                                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                      <span className="text-xs font-mono-code tabular-nums whitespace-nowrap text-[var(--ink-muted)]">
                                        {formatChapterSpan(
                                          story.vocabulary.unitShort,
                                          effectiveStart,
                                          item.end,
                                          story.viewChapter,
                                        )}
                                      </span>
                                      {!item.isPast && rsec.direction === 'out' && quickFormula && (
                                        <button
                                          type="button"
                                          title={`Switch from ${item.otherName} to another target`}
                                          aria-label={`Switch from ${item.otherName}`}
                                          onClick={() => {
                                            setSwitchingRel({
                                              sectionKey: rsec.key,
                                              oldTargetId: item.otherId,
                                              oldTargetName: item.otherName,
                                              oldTargetSigil: item.otherKind?.sigil ?? '',
                                              rel: rsec.rel,
                                            });
                                            setSwitchNewTargetId('');
                                            setSwitchNewRole('');
                                          }}
                                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] whitespace-nowrap cursor-pointer"
                                        >
                                          <ArrowLeftRight className="w-3 h-3" />
                                          <span className="hidden sm:inline">Switch</span>
                                        </button>
                                      )}
                                      {!item.isPast && rsec.direction === 'out' && onUpdateLinkRole && (
                                        <button
                                          type="button"
                                          title={`Update ${rsec.rel.roleLabel || 'role/level'} on this link`}
                                          aria-label={`Update ${item.otherName} link`}
                                          onClick={() => {
                                            const srcRef = formatReference(
                                              snap.kind.sigil,
                                              snap.entry.name,
                                            );
                                            const tgtRef = formatReference(
                                              item.otherKind?.sigil ?? '',
                                              item.otherName,
                                            );
                                            const phrase = rsec.rel.phrases[0] || rsec.rel.name;
                                            onUpdateLinkRole(
                                              `${srcRef} ${phrase} ${tgtRef} as "${item.role ?? ''}"`,
                                              latestCh,
                                            );
                                          }}
                                          className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-[var(--ink-muted)]">
                              {secFilterActive
                                ? 'No connections match these filters.'
                                : `No active links at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.`}
                            </p>
                          )}

                          {histOpen &&
                            secFilter.temporal === 'current' &&
                            rsec.stints.chronologicalTimeline.length > 0 && (
                              <div className="pt-2.5 border-t border-dashed border-[var(--border)] space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                                  <span>Full tenure timeline</span>
                                  <span className="font-mono tabular-nums">
                                    {rsec.stints.chronologicalTimeline.length} stints
                                  </span>
                                </div>
                                <div className="space-y-1">
                                  {(historySortDirection === 'desc'
                                    ? rsec.stints.chronologicalTimeline.slice().reverse()
                                    : rsec.stints.chronologicalTimeline
                                  ).map((stint) => {
                                    const roleTrail =
                                      stint.roleSteps.length > 0
                                        ? stint.roleSteps.map((rs) => rs.role).join(' → ')
                                        : stint.currentRole;
                                    return (
                                      <button
                                        key={stint.id}
                                        type="button"
                                        onClick={() => onPeekEntry(stint.otherId)}
                                        className="w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer space-y-0.5"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="truncate font-medium text-[var(--ink)]">
                                            <span
                                              className="font-mono-code mr-0.5"
                                              style={{ color: stint.otherKind?.color }}
                                            >
                                              {stint.otherKind?.sigil}
                                            </span>
                                            {stint.otherName}
                                            {stint.totalStintsWithTarget > 1 && (
                                              <span className="ml-1.5 text-[11px] font-normal text-[var(--accent)]">
                                                · {formatOrdinalStint(stint.stintNumber)}
                                                {stint.isRejoin ? ' · Rejoined' : ''}
                                              </span>
                                            )}
                                            {stint.isActive && (
                                              <span className="ml-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                                · Current
                                              </span>
                                            )}
                                          </span>
                                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                                            {formatChapterSpan(
                                              story.vocabulary.unitShort,
                                              stint.start,
                                              stint.end,
                                              story.viewChapter,
                                            )}
                                          </span>
                                        </div>
                                        {(roleTrail || stint.switchedToName) && (
                                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--ink-muted)]">
                                            {roleTrail && <span>{roleTrail}</span>}
                                            {stint.switchedToName && (
                                              <span>→ Switched to {stint.switchedToName}</span>
                                            )}
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                        </section>
                      );
                    })}
                  </div>
                )}

                {filteredRefGroups.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredRefGroups.map((grp) => (
                      <section
                        key={`${grp.kind.id}_${grp.fieldLabel}`}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-semibold text-[var(--ink)]">
                            {grp.kind.plural}{' '}
                            <span className="text-xs font-normal text-[var(--ink-muted)]">
                              (via {grp.fieldLabel})
                            </span>
                          </h2>
                          <span className="text-xs font-mono-code tabular-nums text-[var(--ink-muted)]">
                            {grp.items.length}
                          </span>
                        </div>
                        <div className="divide-y divide-[var(--border)]">
                          {grp.items.map((refItem) => (
                            <button
                              key={refItem.id}
                              type="button"
                              onClick={() => onPeekEntry(refItem.id)}
                              className="w-full py-2 flex items-center justify-between gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                            >
                              <span className="text-sm font-medium truncate">
                                <span
                                  className="font-mono-code mr-1"
                                  style={{ color: grp.kind.color }}
                                >
                                  {grp.kind.sigil}
                                </span>
                                {refItem.name}
                              </span>
                              {refItem.subtitle && (
                                <span className="text-xs text-[var(--ink-muted)] truncate max-w-[180px]">
                                  {refItem.subtitle}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            );

            const isCollapsed = collapsedOverrides[sec.id] ?? sec.collapsed;
            if (isCollapsed || sec.title) {
              return renderCard(
                sec.id,
                sec.title || 'Connections',
                sec.collapsed,
                null,
                renderRelationCards(),
              );
            }
            return <div key={sec.id}>{renderRelationCards()}</div>;
          }

          if (sec.type === 'events') {
            if (relatedEvents.length === 0) return null;
            const eq = normalizeName(eventsSearch);
            const filteredEvents = (eq
              ? relatedEvents.filter((ev) => {
                  const locName = ev.atId ? entriesById.get(ev.atId)?.name ?? '' : '';
                  return (
                    normalizeName(ev.title).includes(eq) ||
                    normalizeName(locName).includes(eq) ||
                    (ev.timeLabel ? normalizeName(ev.timeLabel).includes(eq) : false) ||
                    String(ev.chapter).includes(eq)
                  );
                })
              : relatedEvents
            )
              .slice()
              .sort((a, b) =>
                historySortDirection === 'desc' ? b.chapter - a.chapter : a.chapter - b.chapter,
              );
            return renderCard(
              sec.id,
              sec.title || `Events (${relatedEvents.length})`,
              sec.collapsed,
              relatedEvents.length > 3 ? (
                <SearchInput
                  value={eventsSearch}
                  onChange={setEventsSearch}
                  placeholder="Filter events…"
                  ariaLabel="Filter entry events"
                  size="sm"
                  surface="canvas"
                  className="w-44"
                  count={{ shown: filteredEvents.length, total: relatedEvents.length }}
                />
              ) : null,
              filteredEvents.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No events match “{eventsSearch}”.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]" data-testid="entry-events-list">
                  {filteredEvents.map((ev) => (
                    <div
                      key={ev.opId}
                      data-entry-event-ch={ev.chapter}
                      className="py-2 flex items-baseline justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenChapterPage(ev.chapter)}
                          className="font-mono-code tabular-nums whitespace-nowrap text-xs text-[var(--accent)] hover:underline mr-2 cursor-pointer"
                        >
                          {formatUnitLabel(story.vocabulary.unitShort, ev.chapter)}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEntry(ev.entryId)}
                          className="text-sm font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline text-left cursor-pointer"
                        >
                          {ev.title}
                        </button>
                        {ev.atId && entriesById.get(ev.atId) && (
                          <span className="text-xs text-[var(--ink-muted)] ml-2">
                            at{' '}
                            <button
                              type="button"
                              onClick={() => onPeekEntry(ev.atId!)}
                              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {entriesById.get(ev.atId)!.name}
                            </button>
                          </span>
                        )}
                      </div>
                      {ev.timeLabel && (
                        <span className="text-xs text-[var(--ink-muted)] shrink-0">{ev.timeLabel}</span>
                      )}
                    </div>
                  ))}
                </div>
              ),
            );
          }

          if (sec.type === 'quotes') {
            if (snap.quotes.length === 0) return null;
            const qq = normalizeName(quotesSearch);
            const filteredQuotes = (qq
              ? snap.quotes.filter(
                  (q) => normalizeName(q.text).includes(qq) || String(q.chapter).includes(qq),
                )
              : snap.quotes
            )
              .slice()
              .sort((a, b) =>
                historySortDirection === 'desc' ? b.chapter - a.chapter : a.chapter - b.chapter,
              );
            return renderCard(
              sec.id,
              sec.title || `Quotes (${snap.quotes.length})`,
              sec.collapsed,
              snap.quotes.length > 2 ? (
                <SearchInput
                  value={quotesSearch}
                  onChange={setQuotesSearch}
                  placeholder="Filter quotes…"
                  ariaLabel="Filter entry quotes"
                  size="sm"
                  surface="canvas"
                  className="w-44"
                  count={{ shown: filteredQuotes.length, total: snap.quotes.length }}
                />
              ) : null,
              filteredQuotes.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No quotes match “{quotesSearch}”.</p>
              ) : (
                <div className="space-y-2">
                  {filteredQuotes.map((q) => {
                    const quoteOp = db.logs.find(
                      (l) => l.statementId === q.statementId && l.deletedAt === null,
                    );
                    return (
                      <blockquote
                        key={q.opId}
                        className="p-3 rounded-lg bg-[var(--canvas)] border border-[var(--border)] text-sm flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="italic text-[var(--ink)]">“{q.text}”</p>
                          <div className="mt-1 text-xs text-[var(--ink-muted)] font-mono-code tabular-nums">
                            <button
                              type="button"
                              onClick={() => onOpenChapterPage(q.chapter)}
                              className="text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {formatUnitLabel(story.vocabulary.unitShort, q.chapter)}
                            </button>
                            {q.page !== undefined ? ` · p. ${q.page}` : ''}
                          </div>
                        </div>
                        {quoteOp && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onEditStatement(quoteOp.statementId, quoteOp.formulaText, quoteOp.chapter)
                              }
                              aria-label="Edit quote"
                              className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteStmtConfirm({
                                  statementId: quoteOp.statementId,
                                  formulaText: quoteOp.formulaText,
                                  deps: findDependentOps(db, quoteOp.statementId),
                                })
                              }
                              aria-label="Delete quote"
                              className="p-1 text-[var(--ink-muted)] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </blockquote>
                    );
                  })}
                </div>
              ),
            );
          }

          if (sec.type === 'notes') {
            const totalNotesCount = snap.logNotes.length + entryNotes.length;
            if (totalNotesCount === 0) return null;
            const nq = normalizeName(notesSearch);
            const filteredLogNotes = (nq
              ? snap.logNotes.filter(
                  (n) => normalizeName(n.text).includes(nq) || String(n.chapter).includes(nq),
                )
              : snap.logNotes
            )
              .slice()
              .sort((a, b) =>
                historySortDirection === 'desc' ? b.chapter - a.chapter : a.chapter - b.chapter,
              );
            const filteredEntryNotes = (nq
              ? entryNotes.filter(
                  (n) => normalizeName(n.text).includes(nq) || String(n.chapter).includes(nq),
                )
              : entryNotes
            )
              .slice()
              .sort((a, b) =>
                historySortDirection === 'desc' ? b.chapter - a.chapter : a.chapter - b.chapter,
              );
            return renderCard(
              sec.id,
              sec.title || `Notes (${totalNotesCount})`,
              sec.collapsed,
              totalNotesCount > 2 ? (
                <SearchInput
                  value={notesSearch}
                  onChange={setNotesSearch}
                  placeholder="Filter notes…"
                  ariaLabel="Filter entry notes"
                  size="sm"
                  surface="canvas"
                  className="w-44"
                  count={{
                    shown: filteredLogNotes.length + filteredEntryNotes.length,
                    total: totalNotesCount,
                  }}
                />
              ) : null,
              filteredLogNotes.length + filteredEntryNotes.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No notes match “{notesSearch}”.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {filteredLogNotes.map((n) => (
                    <div key={n.opId} className="py-2 text-sm flex items-baseline gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenChapterPage(n.chapter)}
                        className="font-mono-code tabular-nums whitespace-nowrap text-xs text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                      >
                        {formatUnitLabel(story.vocabulary.unitShort, n.chapter)}
                      </button>
                      <span className="min-w-0 break-words">
                        <ClickableFormulaText
                          text={n.text}
                          entries={entries}
                          kinds={kinds}
                          onClickEntry={onPeekEntry}
                        />
                      </span>
                    </div>
                  ))}
                  {filteredEntryNotes.map((n) => (
                    <div key={n.id} className="py-2 text-sm flex items-baseline gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenChapterPage(n.chapter)}
                        className="font-mono-code tabular-nums whitespace-nowrap text-xs text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                      >
                        {formatUnitLabel(story.vocabulary.unitShort, n.chapter)}
                      </button>
                      <span className="min-w-0 break-words">
                        <ClickableFormulaText
                          text={n.text}
                          entries={entries}
                          kinds={kinds}
                          onClickEntry={onPeekEntry}
                        />
                      </span>
                    </div>
                  ))}
                </div>
              ),
            );
          }

          if (sec.type === 'pictures') {
            if (!story.features.pictures || snap.kind.allowPortrait === false || entryMedia.length === 0) return null;
            return renderCard(
              sec.id,
              sec.title || 'Portraits & Pictures',
              sec.collapsed,
              <button
                type="button"
                onClick={() => {
                  if (onSavePortrait) {
                    setPortraitModalMediaId(null);
                    setPortraitModalOpen(true);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {onSavePortrait ? 'Add / Edit' : `Add at ${formatUnitLabel(story.vocabulary.unitShort, story.readingChapter)}`}
              </button>,
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(historySortDirection === 'desc'
                  ? entryMedia.slice().reverse()
                  : entryMedia
                ).map((m) => {
                  const isActive = m.id === snap.pictureId;
                  return (
                    <figure key={m.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!onSavePortrait) return;
                          setPortraitModalMediaId(m.id);
                          setPortraitModalOpen(true);
                        }}
                        className={`relative block w-full aspect-square rounded-lg overflow-hidden border bg-[var(--surface-subtle)] transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25'
                            : 'border-[var(--border)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <MediaImage
                          blobKey={m.blobKey}
                          dataUrl={m.dataUrl}
                          focalX={m.focalX}
                          focalY={m.focalY}
                          alt={m.caption || snap.entry.name}
                        />
                        {isActive && (
                          <span className="absolute top-1.5 left-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9.5px] font-semibold text-white shadow-xs">
                            Active
                          </span>
                        )}
                      </button>
                      <figcaption className="text-xs text-[var(--ink-muted)] truncate font-mono-code tabular-nums">
                        {m.chapter === 0
                          ? 'All (Ch 0)'
                          : formatUnitLabel(story.vocabulary.unitShort, m.chapter)}
                        {m.caption ? ` · ${m.caption}` : ''}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>,
            );
          }

          if (sec.type === 'log') {
            return renderCard(
              sec.id,
              sec.title ? `${sec.title} (${entryLogs.length})` : `History Log (${entryLogs.length})`,
              sec.collapsed,
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleHistorySortDirection}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                >
                  {historySortDirection === 'desc' ? (
                    <>
                      <ArrowDownWideNarrow className="w-3 h-3 text-[var(--accent)]" />
                      Newest first
                    </>
                  ) : (
                    <>
                      <ArrowUpNarrowWide className="w-3 h-3 text-[var(--ink-muted)]" />
                      Oldest first
                    </>
                  )}
                </button>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Up to {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                </span>
              </div>,
              <LogStreamList
                db={db}
                story={story}
                kinds={kinds}
                entries={Array.from(entriesById.values())}
                ops={entryRawOps}
                currentEntryId={snap.entry.id}
                includeRolledUpIdentity={includeRolledUpIdentity}
                defaultSort={historySortDirection === 'desc' ? 'chapter_desc' : 'chapter_asc'}
                initialPageSize={50}
                emptyMessage={`No log lines recorded for ${snap.entry.name} up to ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.`}
                onOpenEntry={onOpenEntry}
                onOpenChapterPage={onOpenChapterPage}
                onEditStatement={onEditStatement}
                onDeleteStatement={onDeleteStatement}
                onUndoBatch={onUndoBatch}
              />,
            );
          }

          return null;
        });
      })()}

      {/* Dialog: Edit / Evolve Entry Name (Chapter-Aware or Typo Fix) */}
      {renameDialog && (() => {
        const parsedCh = renameChapter.trim() === '' ? NaN : Number(renameChapter);
        const chapterInvalid =
          renameMode === 'chapter_change' && (!Number.isFinite(parsedCh) || parsedCh < 0);
        const rawBaseEntry = rawEntriesById.get(snap.entry.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-[1px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Edit entry name"
              className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-xl"
            >
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                  Edit Name
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Log a spoiler-safe name reveal at a specific {story.vocabulary.unitSingular.toLowerCase()}, or fix a typo across all {story.vocabulary.unitPlural.toLowerCase()}.
                </p>
              </div>

              {/* Mode Selector */}
              <div
                role="tablist"
                aria-label="Rename mode"
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={renameMode === 'chapter_change'}
                  onClick={() => setRenameMode('chapter_change')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    renameMode === 'chapter_change'
                      ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs border border-[var(--border)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Log Name Change
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={renameMode === 'fix_typo'}
                  onClick={() => {
                    setRenameMode('fix_typo');
                    if (rawBaseEntry) setRenameValue(rawBaseEntry.name);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    renameMode === 'fix_typo'
                      ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs border border-[var(--border)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Fix Typo Everywhere
                </button>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--ink-muted)]">
                    {renameMode === 'chapter_change' ? 'New display name' : 'Base entry name'}
                  </span>
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    placeholder="e.g. Wilk, Nopperabo…"
                    aria-label="New name"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                </label>

                {renameMode === 'chapter_change' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-[var(--ink-muted)]">
                          Starting at {story.vocabulary.unitSingular}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={renameChapter}
                          onChange={(e) => setRenameChapter(e.target.value)}
                          aria-label="Rename chapter"
                          className="w-full px-3 py-2 text-xs font-mono-code tabular-nums rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                      </label>
                      <label className="flex items-end pb-2 gap-2 text-xs text-[var(--ink)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={renameSuspected}
                          onChange={(e) => setRenameSuspected(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        <span>Theory / suspected</span>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[var(--ink-muted)]">
                        Reason / Note (optional)
                      </span>
                      <input
                        type="text"
                        value={renameNote}
                        onChange={(e) => setRenameNote(e.target.value)}
                        placeholder="e.g. True name revealed, Took new title…"
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                  </>
                )}

                <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={keepAlias}
                    onChange={(e) => setKeepAlias(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Also keep “{snap.entry.name}” as a searchable alias</span>
                </label>
              </div>

              {snap.nameHistory.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-[11px] text-[var(--ink-muted)] space-y-1">
                  <div className="font-semibold text-[var(--ink)]">
                    Recorded name timeline (up to {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)})
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span>
                      {formatUnitLabel(story.vocabulary.unitShort, snap.firstSeen)} {rawBaseEntry?.name}
                    </span>
                    {snap.nameHistory.map((step) => (
                      <React.Fragment key={step.opId}>
                        <span aria-hidden="true">→</span>
                        <span>
                          {formatUnitLabel(story.vocabulary.unitShort, step.chapter)} {step.value}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRenameDialog(false)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!renameValue.trim() || chapterInvalid}
                  onClick={() => {
                    const nextName = renameValue.trim();
                    if (!nextName || chapterInvalid) return;
                    onRenameEntry(snap.entry.id, {
                      mode: renameMode,
                      newName: nextName,
                      chapter: Number.isFinite(parsedCh) ? parsedCh : story.viewChapter || 1,
                      note: renameNote.trim() || undefined,
                      certainty: renameSuspected ? 'suspected' : 'confirmed',
                      keepOldAsAlias: keepAlias,
                    });
                    setRenameDialog(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {renameMode === 'chapter_change'
                    ? `Log Name at ${formatUnitLabel(story.vocabulary.unitShort, Number.isFinite(parsedCh) ? parsedCh : story.viewChapter || 1)}`
                    : 'Save Base Name'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dialog: Change Kind with Field-Mapping Wizard (A8.3) */}
      {changeKindDialog && (() => {
        const targetKind = kinds.find((k) => k.id === newKindId) ?? null;
        const existingFieldKeys = Array.from(
          new Set([...Object.keys(snap.fields), ...Object.keys(snap.listFields)]),
        );
        return (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 max-h-[85vh] overflow-y-auto">
              <h3 className="font-display text-lg font-semibold">Change Kind</h3>
              <p className="text-xs text-[var(--ink-muted)]">
                History stays intact because operations reference entry IDs, never kind names.
              </p>
              <div className="space-y-1.5">
                {kinds.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setNewKindId(k.id);
                      const autoMap: Record<string, string> = {};
                      for (const fk of existingFieldKeys) {
                        const match = k.fields.find(
                          (tf) => !tf.archived && (tf.id === fk || tf.label.toLowerCase() === fk.toLowerCase()),
                        );
                        autoMap[fk] = match ? match.id : '__keep__';
                      }
                      setKindFieldMap(autoMap);
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between cursor-pointer ${
                      newKindId === k.id
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10 font-medium'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <span>
                      <span className="font-mono-code font-bold mr-2" style={{ color: k.color }}>
                        {k.sigil}
                      </span>
                      {k.name}
                    </span>
                    {newKindId === k.id && <Check className="w-4 h-4 text-[var(--accent)]" />}
                  </button>
                ))}
              </div>

              {targetKind && targetKind.id !== snap.kind.id && existingFieldKeys.length > 0 && (
                <div className="pt-3 border-t border-[var(--border)] space-y-2">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Map Existing Fields to {targetKind.name}
                  </div>
                  <div className="space-y-1.5">
                    {existingFieldKeys.map((fk) => {
                      const oldField = snap.kind.fields.find((f) => f.id === fk);
                      return (
                        <div key={fk} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
                          <span className="truncate font-medium text-[var(--ink)]">
                            {oldField?.label ?? fk}
                          </span>
                          <span className="text-[var(--ink-muted)]">→</span>
                          <SearchableOptionSelect
                            value={kindFieldMap[fk] ?? '__keep__'}
                            onChange={(v) =>
                              setKindFieldMap((prev) => ({ ...prev, [fk]: v || '__keep__' }))
                            }
                            options={[
                              { value: '__keep__', label: 'Keep as custom field' },
                              ...targetKind.fields
                                .filter((tf) => !tf.archived)
                                .map((tf) => ({
                                  value: tf.id,
                                  label: tf.label,
                                  sublabel: tf.type,
                                })),
                            ]}
                            allowClear={false}
                            placeholder="Map field…"
                            searchPlaceholder="Search target fields…"
                            ariaLabel={`Map ${oldField?.label ?? fk} to field`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChangeKindDialog(false)}
                  className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (newKindId && newKindId !== snap.kind.id) {
                      onChangeEntryKind(snap.entry.id, newKindId, kindFieldMap);
                    }
                    setChangeKindDialog(false);
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-white cursor-pointer"
                >
                  Apply Kind
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Dialog: Soft Merge */}
      {mergeDialog && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold">Soft Merge “{snap.entry.name}”</h3>
            <p className="text-xs text-[var(--ink-muted)]">
              From the reveal {story.vocabulary.unitSingular.toLowerCase()} onward, both entries merge cleanly while staying separate in earlier chapters. Reversible by deleting the MERGE log line.
            </p>
            <div className="space-y-3">
              <div className="space-y-1">
                <span className="text-xs font-medium">Surviving entry</span>
                <SearchableOptionSelect
                  options={entries
                    .filter((e) => e.storyId === story.id && e.deletedAt === null && e.id !== snap.entry.id)
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((e) => {
                      const k = kindsById.get(e.kindId);
                      return {
                        value: e.id,
                        label: e.name,
                        sigil: k?.sigil,
                        color: k?.color,
                        sublabel: k?.name,
                      };
                    })}
                  value={mergeTargetId}
                  onChange={setMergeTargetId}
                  placeholder="Select surviving entry..."
                  searchPlaceholder="Search entries..."
                  ariaLabel="Surviving entry"
                />
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium">
                  Reveal {story.vocabulary.unitSingular.toLowerCase()}
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={mergeChapter}
                  onChange={(e) => setMergeChapter(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-code rounded-lg border border-[var(--border)] bg-[var(--canvas)]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeDialog(false)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!mergeTargetId}
                onClick={() => {
                  const ch = Number(mergeChapter);
                  if (mergeTargetId && !Number.isNaN(ch)) {
                    onMergeEntry(mergeTargetId, snap.entry.id, ch);
                    setMergeDialog(false);
                    onOpenEntry(mergeTargetId);
                  }
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-white disabled:opacity-40 cursor-pointer"
              >
                Merge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog: Delete Statement Dependency Check */}
      {deleteStmtConfirm && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold">Delete Log Line</h3>
            <p className="font-mono-code text-xs p-2.5 rounded bg-[var(--canvas)] border border-[var(--border)]">
              {deleteStmtConfirm.formulaText}
            </p>
            {deleteStmtConfirm.deps.length > 0 ? (
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-medium">
                  {deleteStmtConfirm.deps.length} other log operation(s) depend on an entry created by this line.
                </p>
                <p>Deleting will move this line and its dependent lines to the Recently Deleted bin.</p>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                This line will be moved to the Recently Deleted bin where it can be restored anytime.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStmtConfirm(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStatement(deleteStmtConfirm.statementId, deleteStmtConfirm.deps.length > 0);
                  setDeleteStmtConfirm(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white cursor-pointer"
              >
                {deleteStmtConfirm.deps.length > 0 ? 'Delete With Dependents' : 'Move to Bin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog: Delete Entry */}
      {deleteDialog && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold">Delete “{snap.entry.name}”?</h3>
            <p className="text-xs text-[var(--ink-muted)]">
              This will move {snap.entry.name} and its {entryLogs.length} log line(s), {entryNotes.length} note mention(s), and {entryMedia.length} picture(s) to the Recently Deleted bin (recoverable for {db.settings.binRetentionDays} days).
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDialog(false)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[var(--border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEntry(snap.entry.id);
                  setDeleteDialog(false);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white cursor-pointer"
              >
                Move to Bin
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Portrait Picker & Focal Point Editor */}
      {onSavePortrait && (
        <PortraitModal
          open={portraitModalOpen}
          onClose={() => {
            setPortraitModalOpen(false);
            setPortraitModalMediaId(null);
          }}
          story={story}
          entry={snap.entry}
          kind={snap.kind}
          entryMedia={entryMedia}
          activeMediaId={snap.pictureId}
          initialSelectedMediaId={portraitModalMediaId}
          hiddenFutureCount={hiddenFutureMediaCount}
          settings={db.settings}
          onSavePortrait={(payload) => onSavePortrait(snap.entry.id, payload)}
          onDeletePortrait={(mediaId) => onDeletePortrait?.(mediaId)}
          onJumpToChapter={onJumpToChapter}
          onOpenFullGallery={onOpenFullGallery}
        />
      )}
      {editingKindOpen && organicActions && (
        <MiniKindEditorModal
          key={snap.kind.id}
          open={true}
          onClose={() => setEditingKindOpen(false)}
          storyId={story.id}
          existingKinds={kinds}
          userKindPresets={organicActions.userKindPresets}
          initialKind={snap.kind}
          organicActions={organicActions}
          onAfterDelete={() => {
            setEditingKindOpen(false);
            onBack();
          }}
          onSave={(savedKind) => {
            organicActions.saveKindInline(savedKind);
            setEditingKindOpen(false);
          }}
        />
      )}
    </div>
  );
}
