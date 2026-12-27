/**
 * Chronicle v3 Core Data Models
 * Follows Amendment A1 (Zero-Literal Rule): no genre, kind, field, status, or relation literals here.
 */

export type UnitNumber = number; // REAL value: 0 = prologue, 12.5 = interlude

export type ThemeMode = 'light' | 'sepia' | 'dark' | 'amoled';

export type ColorVibrancy = 'soft' | 'balanced' | 'vivid';
export type BadgeStyle = 'tint' | 'outline' | 'solid';
export type MapBackdropStyle = 'original' | 'muted' | 'parchment' | 'night';
export type TerritoryCartoStyle = 'classic' | 'parchment' | 'outline' | 'contrast';
export type TerritoryColorMode = 'custom' | 'faction' | 'kind';
export type TerritoryFillPattern = 'solid' | 'hatch' | 'dots';

export interface StoryAppearanceConfig {
  paletteId?: string;
  accentColor?: string;
  useStoryAccent?: boolean;
}

export type AppRoute =
  | 'overview'
  | 'library'
  | 'entry'
  | 'chapter'
  | 'capture'
  | 'logs'
  | 'inbox'
  | 'console'
  | 'map'
  | 'atlas'
  | 'gallery'
  | 'folio'
  | 'chart'
  | 'dump'
  | 'settings';

export type MapNodeShape =
  | 'circle'
  | 'rounded'
  | 'square'
  | 'diamond'
  | 'hexagon'
  | 'pentagon'
  | 'octagon'
  | 'triangle'
  | 'star'
  | 'shield';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export type FieldType = 'text' | 'number' | 'choice' | 'list' | 'entry' | 'date';

export type LadderDirection = 'lowest_first' | 'highest_first';

export type RelationCardinality = 'many' | 'one_per_source' | 'one_per_target';

export type RoleName = 'membership' | 'ownership' | 'location' | 'participation';

export type Certainty = 'confirmed' | 'suspected';

export type OpSource = 'tap' | 'text' | 'selection' | 'note' | 'ai';

export type EntryDetailLevel = 'names' | 'facts' | 'full';

export interface StoryVocabulary {
  unitSingular: string;
  unitPlural: string;
  unitShort: string;
  arcSingular: string;
  arcPlural: string;
}

export interface StoryFeatures {
  arcs: boolean;
  journal: boolean;
  pictures: boolean;
  quotes: boolean;
  theories: boolean;
  inbox: boolean;
  map: boolean;
  atlas?: boolean;
  chart: boolean;
}

export interface RoleMap {
  membership: string | null;
  ownership: string | null;
  location: string | null;
  participation: string | null;
}

export interface AiSettings {
  entryDetailLevel: EntryDetailLevel;
  tokenBudget: number;
  evidenceRequired: boolean;
  keepPastedText: boolean;
}

export interface RecapCounterConfig {
  id: string;
  label: string;
  kindId: string;
  fieldId?: string;
  fieldValue?: string;
}

export interface RecapBlocksConfig {
  continueReading: boolean;
  recentChapters: boolean;
  recentChanges: boolean;
  inboxCount: boolean;
  counters: RecapCounterConfig[];
}

export type CapturePresetMode = 'new_entry' | 'multi_pick' | 'formula';

export type MultiPickAction = 'present' | 'link_to_target' | 'event';

export interface PresetConnectionDraft {
  relationTypeId: string;
  targetEntryId: string;
  role: string;
}

export interface CapturePreset {
  id: string;
  name: string;
  description?: string;
  color: string;
  mode: CapturePresetMode;
  kindId?: string;
  defaultDescription?: string;
  defaultAliases?: string;
  defaultFields?: Record<string, string>;
  defaultConnections?: PresetConnectionDraft[];
  suspected?: boolean;
  filterKindId?: string;
  multiAction?: MultiPickAction;
  relationTypeId?: string;
  targetEntryId?: string;
  defaultRole?: string;
  formulaTemplate?: string;
}

export interface SavedLibraryView {
  id: string;
  name: string;
  kindId: string | null;
  filterText: string;
  sortMode: 'on_stage' | 'recent' | 'az' | 'first_seen';
  groupBy: string;
  hideTheories: boolean;
  hideInactive: boolean;
  hideMinor: boolean;
  pinnedOnly: boolean;
  viewStyle?: 'cards' | 'compact' | 'table' | 'board';
}

export interface CustomShortcutRole {
  id: string;
  name: string;
  kindId?: string | null;
  relationTypeId?: string | null;
  defaultRole?: string;
  color?: string;
}

export interface StoryNavConfig {
  mobileTabs?: string[];
  desktopTabs?: string[];
  defaultRoute?: string;
  hiddenTools?: string[];
}

export interface ConsoleMacro {
  id: string;
  trigger: string;
  command: string;
  description?: string;
}

export type AuditSensitivity = 'strict' | 'balanced' | 'exploratory';

export interface MathConsoleSettings {
  sensitivity: AuditSensitivity;
  enableContinuityAudit: boolean;
  enableDuplicateAudit: boolean;
  enableLinkPrediction: boolean;
  enableWorkspaceUpgrades: boolean;
  autoAcceptThreshold: number;
  macros: ConsoleMacro[];
}

export type ProposalOrigin = 'console' | 'story_audit' | 'app_advisor' | 'ai_dump';

export type ProposalCategory =
  | 'console_command'
  | 'console_bulk'
  | 'temporal_paradox'
  | 'duplicate_identity'
  | 'link_prediction'
  | 'phrase_promotion'
  | 'shortcut_suggestion'
  | 'role_mapping'
  | 'library_grouping'
  | 'nav_optimization';

export type AppActionPayload =
  | {
      type: 'add_relation_phrase';
      relationTypeId: string;
      phrase: string;
    }
  | {
      type: 'add_custom_shortcut';
      shortcut: CustomShortcutRole;
    }
  | {
      type: 'set_role_map';
      role: RoleName;
      relationTypeId: string;
    }
  | {
      type: 'enable_relation_library_group';
      relationTypeId: string;
    }
  | {
      type: 'update_mobile_tabs';
      mobileTabs: string[];
    };

export interface ProposalLearningSignal {
  category: ProposalCategory;
  phraseTokens?: string[];
  relationTypeId?: string;
  fieldId?: string;
  entryIds?: string[];
  ruleKey?: string;
}

export interface InboxProposal {
  id: string;
  storyId: string;
  kind: 'formula' | 'app_action';
  origin: ProposalOrigin;
  category: ProposalCategory;
  title: string;
  explanation: string;
  confidence: number; // 0..100
  chapter: UnitNumber;
  formulas?: string[];
  appAction?: AppActionPayload;
  evidence?: string;
  ruleKey?: string;
  learningSignal: ProposalLearningSignal;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  resolvedAt: number | null;
}

export interface CategoryFeedbackStats {
  accepted: number;
  modified: number;
  rejected: number;
}

export interface MathEngineMemory {
  categoryStats: Partial<Record<ProposalCategory, CategoryFeedbackStats>>;
  /** Maps normalized phrase token -> { relationTypeId -> learned weight } */
  tokenRelationWeights: Record<string, Record<string, number>>;
  /** Maps normalized phrase token -> { fieldId -> learned weight } */
  tokenFieldWeights: Record<string, Record<string, number>>;
  /** Maps entryId -> decayed salience score from queries & accepted proposals */
  entitySalience: Record<string, number>;
  /** Dismissed audit/advisor rule keys so rejected suggestions stay quiet */
  dismissedRuleKeys: Record<string, number>;
  /** Recent console command history (most recent first) */
  commandHistory: string[];
  totalInteractions: number;
  updatedAt: number;
}

export interface AppAdaptiveMemory {
  routeVisits: Record<string, number>;
  kindViews: Record<string, number>;
  consoleQueriesRun: number;
  proposalsAccepted: number;
  proposalsModified: number;
  proposalsRejected: number;
  updatedAt: number;
}

export interface AtlasSettings {
  /** Custom RelationType IDs that count as being at / moving to a location. Empty = auto-detect from roleMap.location + relations targeting location kinds. */
  locationRelationIds?: string[];
  /** Include timeline events that have an atId location when tracing character journeys. Defaults to true. */
  includeEventsInJourney?: boolean;
  defaultPinSize?: 'sm' | 'md' | 'lg';
  /** Pin visual style: full icon/portrait marker or sleek minimal map dot */
  pinStyle?: 'icon' | 'dot';
  /** Global multiplier for all pin dots (0.25..3.5, default 1) */
  pinSizeScale?: number;
  /** Global multiplier for all pin & territory name labels (0.4..3.0, default 1) */
  labelSizeScale?: number;
  /** Global default fill opacity for drawn territories (0..1, default 0.22) */
  territoryFillOpacity?: number;
  /** Global border stroke width in px for drawn territories (0.5..10, default 2.5) */
  territoryBorderWidth?: number;
  /** Global map artwork image opacity (0.1..1, default 1) */
  mapImageOpacity?: number;
  /** Global pin & marker opacity (0..1, default 1) */
  pinOpacity?: number;
  /** Global visibility toggle for map labels (defaults to true) */
  showLabels?: boolean;
  showPortraitsOnPins?: boolean;
  showOccupantsOnPins?: boolean;
  /** Show live portrait badges for characters on the map (defaults to true) */
  showOccupantPortraitsOnMap?: boolean;
  journeyLineColor?: string;
  showJourneyChapterLabels?: boolean;
  /** When enabled, allows pinning any entry Kind onto a map, not only Place/Setting kinds. */
  allowAnyKindPins?: boolean;
  /** Visual filter applied to the map artwork so pins & territories stand out effortlessly */
  mapBackdrop?: MapBackdropStyle;
  /** Cartographic visual preset for drawn territories */
  territoryStyle?: TerritoryCartoStyle;
  /** Dynamic territory color lens: custom pin colors, controlling faction/group, or place kind */
  territoryColorMode?: TerritoryColorMode;
}

export type OrganicIntent =
  | 'location_containment'
  | 'location_presence'
  | 'membership'
  | 'ownership'
  | 'adjacency'
  | 'participation'
  | 'social'
  | 'general';

export interface OrganicSettings {
  enabled: boolean;
  atlasContainment: boolean;
  atlasTerritoryBatch: boolean;
  atlasPinMove: boolean;
  atlasBorderAdjacent: boolean;
  atlasDetailMap: boolean;
  mindmapConnect: boolean;
  libraryBulkGroup: boolean;
  consoleUnknownSyntax: boolean;
  eventChartLink: boolean;
  defaultMapLinkChapter: 'current' | 'zero';
  /** Remembers the user's chosen existing RelationType ID for a given organic intent */
  preferredRelationsByIntent: Partial<Record<OrganicIntent, string>>;
  /** Silenced suggestion keys (e.g. "atlas_containment", "atlas_border", or specific pair keys) */
  dismissedKeys: Record<string, number>;
}

export type FogOfWarMode = 'off' | 'dim' | 'hide';
export type LibraryViewMode = 'cards' | 'table' | 'board';
export type EntryOpenMode = 'peek' | 'full';

export interface OverviewWidgetsConfig {
  heroBanner: boolean;
  recap: boolean;
  chapterCast: boolean;
  quickMap: boolean;
  pinnedFavorites: boolean;
  recentChanges: boolean;
  spotlight?: boolean;
  pinnedFolio?: boolean;
}

export interface StoryWorkspaceSettings {
  spoilerLocked: boolean;
  spoilerMaxChapter: UnitNumber | null;
  fogOfWarMode: FogOfWarMode;
  defaultOpenBehavior: EntryOpenMode;
  enableHoverPreviews: boolean;
  enableEditorialBanners: boolean;
  libraryViewByKind: Record<string, LibraryViewMode>;
  boardGroupByKind: Record<string, string>;
  recapLookbackChapters: number;
  overviewWidgets: OverviewWidgetsConfig;
  storyCoverMediaId?: string | null;
  swimlaneKindIds?: string[];
}

// ============================================================================
// Schema-Agnostic Query, Folio (Charts & Ledgers) & Saved Console Query Models
// ============================================================================

export type SchemaFieldOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'in'
  | 'gte'
  | 'lte'
  | 'is_set'
  | 'is_empty';

export interface SchemaFieldRule {
  id: string;
  fieldId: string;
  operator: SchemaFieldOperator;
  value?: string;
  values?: string[];
  targetEntryId?: string;
}

export interface SchemaConnectionRule {
  id: string;
  /** Empty / null means ANY relation type in this story */
  relationTypeId: string | null;
  direction: 'any' | 'out' | 'in';
  /** Match if connected to any of these specific entries (empty = any target) */
  targetEntryIds: string[];
  /** Match if connected to any entry of these Kind IDs (empty = any kind) */
  targetKindIds: string[];
  /** Optional role substring filter */
  role?: string;
  /** Active at chapter, past/ended by chapter, or either */
  state: 'active' | 'past' | 'any';
  certainty: 'any' | 'confirmed' | 'suspected';
  hops: 1 | 2;
  /** When true, excludes entries matching this connection */
  negate?: boolean;
}

export interface SchemaQuerySpec {
  /** Empty = all Kinds in the story */
  kindIds: string[];
  searchText?: string;
  /** How multiple field & connection rules combine */
  combinator: 'all' | 'any';
  fieldRules: SchemaFieldRule[];
  connectionRules: SchemaConnectionRule[];
  statusFilter: 'all' | 'active' | 'inactive';
  certaintyFilter: 'all' | 'confirmed' | 'suspected';
  pinnedOnly?: boolean;
  excludeMinor?: boolean;
  arcId?: string | null;
  /** When set, restricts results to these specific entry IDs (e.g. from Console/Sheet jump) */
  explicitEntryIds?: string[];
}

export type FolioDimensionKind =
  | 'kind'
  | 'status'
  | 'first_seen_arc'
  | 'field'
  | 'relation';

export interface FolioDimensionSpec {
  type: FolioDimensionKind;
  fieldId?: string;
  relationTypeId?: string;
  direction?: 'any' | 'out' | 'in';
}

export type FolioMetricKind =
  | 'count'
  | 'degree'
  | 'relation_count'
  | 'appearances'
  | 'field_sum'
  | 'field_avg'
  | 'field_max'
  | 'field_min';

export interface FolioMetricSpec {
  type: FolioMetricKind;
  fieldId?: string;
  relationTypeId?: string;
}

export interface FolioLedgerColumn {
  id: string;
  kind: 'entry' | 'kind' | 'status' | 'field' | 'relation' | 'degree' | 'first_seen' | 'last_seen' | 'appearances';
  label?: string;
  fieldId?: string;
  relationTypeId?: string;
  direction?: 'any' | 'out' | 'in';
}

export type FolioWidgetType =
  | 'pie'
  | 'donut'
  | 'bar'
  | 'hbar'
  | 'ledger'
  | 'evolution'
  | 'matrix'
  | 'kpi'
  | 'leaderboard'
  | 'note';

export interface FolioWidget {
  id: string;
  type: FolioWidgetType;
  title: string;
  subtitle?: string;
  width: 'half' | 'full';
  /** Optional chapter freeze pin (null = follows live Chapter Slider & Spoiler Lock) */
  chapterPin?: UnitNumber | null;
  pinnedToOverview?: boolean;
  query: SchemaQuerySpec;
  /** Grouping dimension for Pie/Donut/Bar/Matrix rows/Ledger groupBy */
  groupBy?: FolioDimensionSpec;
  /** Optional secondary dimension for Stacked Bar or Matrix columns */
  secondaryGroupBy?: FolioDimensionSpec;
  metric?: FolioMetricSpec;
  /** Ledger configuration */
  ledgerColumns?: FolioLedgerColumn[];
  ledgerSortBy?: string;
  ledgerSortDir?: 'asc' | 'desc';
  ledgerGroupBy?: FolioDimensionSpec | null;
  /** Evolution chart configuration */
  evolutionMode?: 'cumulative_entries' | 'active_entries' | 'links_to_targets' | 'field_trajectory';
  evolutionTargetIds?: string[];
  evolutionFieldId?: string;
  /** Max slices / bars / leaderboard rows */
  limit?: number;
  /** Freeform editorial note text for 'note' widget */
  noteText?: string;
}

export interface FolioFolder {
  id: string;
  storyId: string;
  name: string;
  color?: string;
  sort: number;
  createdAt: number;
}

export interface FolioBoard {
  id: string;
  storyId: string;
  folderId: string | null;
  name: string;
  description?: string;
  pinned?: boolean;
  crossFilterEnabled?: boolean;
  widgets: FolioWidget[];
  createdAt: number;
  updatedAt: number;
}

export interface SavedConsoleQuery {
  id: string;
  name: string;
  prompt: string;
  pinned?: boolean;
  createdAt: number;
}

export interface Story {
  id: string;
  name: string;
  emoji: string;
  color: string;
  readingChapter: UnitNumber;
  viewChapter: UnitNumber;
  liveFollow: boolean;
  totalChapters: number | null;
  archived: boolean;
  createdAt: number;
  vocabulary: StoryVocabulary;
  features: StoryFeatures;
  roleMap: RoleMap;
  aiNotes: string;
  aiPromptTemplate: string | null;
  aiPromptHistory: string[];
  aiSettings: AiSettings;
  recapConfig: RecapBlocksConfig;
  capturePresets?: CapturePreset[];
  savedViews?: SavedLibraryView[];
  customShortcuts?: CustomShortcutRole[];
  navConfig?: StoryNavConfig;
  atlasSettings?: AtlasSettings;
  organicSettings?: OrganicSettings;
  workspaceSettings?: StoryWorkspaceSettings;
  appearance?: StoryAppearanceConfig;
  proposals?: InboxProposal[];
  mathMemory?: MathEngineMemory;
  mathSettings?: MathConsoleSettings;
  folioFolders?: FolioFolder[];
  folioBoards?: FolioBoard[];
  savedConsoleQueries?: SavedConsoleQuery[];
  templateOrigin: string;
  deletedAt: number | null;
}

export interface LadderChoice {
  value: string;
  label?: string;
}

export interface KindField {
  id: string;
  label: string;
  type: FieldType;
  choices: LadderChoice[];
  ordered: boolean;
  direction: LadderDirection;
  entryKindId: string | null;
  tracked: boolean;
  showOnPeek: boolean;
  showOnCapture: boolean;
  groupBy: boolean;
  aiHint: string;
  archived: boolean;
}

export type SheetSectionType =
  | 'header'
  | 'description'
  | 'fields'
  | 'field_history'
  | 'identity'
  | 'links'
  | 'members'
  | 'events'
  | 'notes'
  | 'quotes'
  | 'pictures'
  | 'log';

export interface SheetSectionConfig {
  id: string;
  type: SheetSectionType;
  title?: string;
  relationTypeId?: string;
  direction?: 'out' | 'in' | 'both';
  fieldId?: string;
  hidden: boolean;
  collapsed: boolean;
}

export type PeekItemType = 'status' | 'summary' | 'field' | 'relation' | 'last_seen' | 'role';

export interface PeekItemConfig {
  type: PeekItemType;
  fieldId?: string;
  relationTypeId?: string;
  direction?: 'out' | 'in' | 'both';
  label?: string;
}

export type PortraitFrameShape = 'inherit' | 'circle' | 'rounded' | 'square' | 'tall';

export interface RoleHierarchyTier {
  id: string;
  label?: string;
  roles: string[];
}

export interface Kind {
  id: string;
  storyId: string;
  name: string;
  plural: string;
  icon: string;
  color: string;
  shape: MapNodeShape;
  sigil: string;
  nature: 'physical' | 'abstract';
  isGroup: boolean;
  linkable: boolean;
  isTimeline: boolean;
  /** Marks this Kind as a Place / Setting kind usable anywhere locations are picked */
  isLocation?: boolean;
  /** Enables profile portraits on sheets of this Kind (defaults to true) */
  allowPortrait?: boolean;
  /** Customizes portrait framing shape for this Kind */
  portraitShape?: PortraitFrameShape;
  /** Shows portraits on Library rows for this Kind (defaults to true) */
  showPortraitInLibrary?: boolean;
  /** Shows portraits inside Mindmap nodes for this Kind (defaults to true) */
  showPortraitOnMindmap?: boolean;
  fields: KindField[];
  statusFieldId: string | null;
  summaryFieldId: string | null;
  librarySubtitleFieldId: string | null;
  inactiveValues: string[];
  roleOptions: string[];
  /** Default internal role hierarchy ladder (used strictly when isGroup is true) */
  defaultRoleHierarchy?: RoleHierarchyTier[];
  captureLayout: string[]; // ordered action ids
  sheetLayout: SheetSectionConfig[];
  peekLayout: PeekItemConfig[];
  aiHint: string;
  sort: number;
  hiddenInLibrary?: boolean;
  /** Soft-deleted timestamp so binned entries can restore their Kind without becoming orphans */
  deletedAt?: number | null;
}

export interface RelationType {
  id: string;
  storyId: string;
  code: string;
  name: string;
  reverseName: string;
  directed: boolean;
  color: string;
  lineStyle: LineStyle;
  allowedSourceKindIds: string[];
  allowedTargetKindIds: string[];
  phrases: string[];
  cardinality: RelationCardinality;
  exclusiveSet: string | null;
  hierarchy: boolean;
  identity: boolean;
  sheetSection: boolean;
  sheetHeading: string;
  sheetReverseHeading: string;
  showOnMap: boolean;
  showOnCapture: boolean;
  /** Allows grouping Library cards by this relation even if not in roleMap */
  groupInLibrary?: boolean;
  captureLabel: string;
  roleLabel?: string;
  rolePresets?: string[];
  aiHint: string;
  archived: boolean;
}

export interface Entry {
  id: string;
  storyId: string;
  kindId: string;
  name: string;
  pinned: boolean;
  minor: boolean;
  coverMediaId?: string | null;
  /** Optional per-group custom role hierarchy override (null/undefined inherits Kind default) */
  roleHierarchy?: RoleHierarchyTier[] | null;
  createdAt: number;
  deletedAt: number | null;
}

export type OpType =
  | 'NEW'
  | 'DESC'
  | 'SET'
  | 'ADD'
  | 'DROP'
  | 'ALIAS'
  | 'RENAME'
  | 'LINK'
  | 'UNLINK'
  | 'MERGE'
  | 'EVENT'
  | 'QUOTE'
  | 'NOTE'
  | 'PICTURE'
  | 'CONFIRM'
  | 'SEEN'
  | 'CHAPTER'
  | 'ARC';

export interface LogPayload {
  text?: string;
  fieldId?: string;
  key?: string;
  value?: string;
  name?: string;
  ctx?: string;
  byId?: string;
  relationTypeId?: string;
  targetId?: string;
  role?: string;
  note?: string;
  certainty?: Certainty;
  absorbedId?: string;
  title?: string;
  summary?: string;
  timeLabel?: string;
  timeKey?: number;
  atId?: string;
  until?: number;
  page?: number;
  mediaId?: string;
  from?: number;
  to?: number;
  arcName?: string;
  confirmOp?: OpType;
  evidence?: string;
  // For SEEN when multi-entry or subject-bound
  entryIds?: string[];
}

export interface LogOp {
  id: string;
  storyId: string;
  chapter: UnitNumber;
  seq: number;
  sub: number;
  batchId: string;
  statementId: string;
  op: OpType;
  entryId: string | null;
  targetId: string | null;
  payload: LogPayload;
  source: OpSource;
  formulaText: string;
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
}

export interface NoteItem {
  id: string;
  storyId: string;
  chapter: UnitNumber;
  text: string;
  source: 'quick' | 'share' | 'selection' | 'composer';
  sourceApp: string | null;
  status: 'inbox' | 'processed';
  mentionEntryIds: string[];
  createdAt: number;
  processedAt: number | null;
  deletedAt: number | null;
}

export interface MediaItem {
  id: string;
  storyId: string;
  entryId: string;
  chapter: UnitNumber;
  /** Inline dataUrl for legacy or export-bundled images; empty when stored externally via blobKey */
  dataUrl: string;
  /** Key in dedicated IndexedDB blob store and/or linked local media folder */
  blobKey?: string;
  mimeType?: string;
  byteSize?: number;
  width?: number;
  height?: number;
  /** Focal point X percentage (0..100, default 50) for smart portrait framing */
  focalX?: number;
  /** Focal point Y percentage (0..100, default 50) for smart portrait framing */
  focalY?: number;
  caption: string;
  createdAt: number;
  deletedAt: number | null;
}

export interface StoryMapPin {
  id: string;
  entryId: string;
  /** Distinguishes a point Location Pin from a drawn Territory region (defaults to 'point') */
  kind?: 'point' | 'territory';
  /** Normalized X coordinate (0..100%) on the map image (pin center or territory label/journey anchor) */
  x: number;
  /** Normalized Y coordinate (0..100%) on the map image (pin center or territory label/journey anchor) */
  y: number;
  /** Normalized polygon vertices (0..100%) when kind === 'territory' */
  polygon?: Array<{ x: number; y: number }>;
  labelOverride?: string;
  colorOverride?: string;
  size?: 'sm' | 'md' | 'lg';
  /** Optional individual dot size multiplier (0.35..3.0) applied on top of global pinSizeScale */
  dotScale?: number;
  /** Optional individual label size multiplier (0.4..3.0) applied on top of global labelSizeScale */
  labelScale?: number;
  /** Optional per-territory fill opacity override (0..0.8) */
  fillOpacity?: number;
  /** Optional territory border dash style */
  borderStyle?: LineStyle;
  /** Optional territory fill texture (solid, diagonal hatch, stipple dots) */
  fillPattern?: TerritoryFillPattern;
  /** When true, one-click Auto-Color preserves this territory's manually chosen color */
  colorLocked?: boolean;
  /** Optional sub-map ID so clicking this pin can drill into a detailed map */
  linkedMapId?: string | null;
  note?: string;
}

export interface StoryMap {
  id: string;
  storyId: string;
  name: string;
  description?: string;
  imageBlobKey?: string;
  imageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageByteSize?: number;
  pins: StoryMapPin[];
  sort: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface LayoutPosition {
  storyId: string;
  entryId: string;
  x: number;
  y: number;
  pinned: boolean;
}

export interface StoryTemplate {
  id: string;
  name: string;
  description: string;
  badge?: string;
  builtIn: boolean;
  vocabulary: StoryVocabulary;
  features: StoryFeatures;
  kinds: Omit<Kind, 'storyId'>[];
  relationTypes: Omit<RelationType, 'storyId'>[];
  roleMap: RoleMap;
  aiNotes: string;
  recapConfig: RecapBlocksConfig;
  capturePresets?: CapturePreset[];
  deletedAt: number | null;
}

export interface KindPreset {
  id: string;
  label: string;
  description: string;
  kind: Omit<Kind, 'id' | 'storyId' | 'sort'>;
}

export interface RelationPreset {
  id: string;
  label: string;
  description: string;
  intent: OrganicIntent;
  builtIn?: boolean;
  roleHint?: RoleName | null;
  atlasLocationHint?: boolean;
  relation: Omit<
    RelationType,
    'id' | 'storyId' | 'allowedSourceKindIds' | 'allowedTargetKindIds' | 'archived'
  >;
}

// Diagnostics & Formula Engine types
export type DiagnosticSeverity = 'error' | 'warning';

export interface QuickFix {
  label: string;
  kind:
    | 'replace_text'
    | 'create_entry'
    | 'use_existing'
    | 'use_existing_and_alias'
    | 'acknowledge_relation'
    | 'assign_role'
    | 'enable_feature';
  payload: Record<string, string>;
}

export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  headline: string;
  detail?: string;
  statementIndex: number;
  rangeStart?: number;
  rangeEnd?: number;
  quickFixes: QuickFix[];
}

export interface PlannedStubEntry {
  tempId: string;
  kindId: string;
  name: string;
  chapter: UnitNumber;
}

export interface PlannedNewRelation {
  tempId: string;
  name: string;
  directed: boolean;
}

export interface PlannedStatement {
  index: number;
  statementId: string;
  chapter: UnitNumber;
  rawText: string;
  canonicalText: string;
  plainPreview: string;
  evidence?: string;
  ops: Omit<LogOp, 'id' | 'storyId' | 'seq' | 'sub' | 'batchId' | 'createdAt' | 'editedAt' | 'deletedAt'>[];
  diagnostics: Diagnostic[];
  valid: boolean;
  needsAcknowledgement?: boolean;
}

export interface ExecutionPlan {
  statements: PlannedStatement[];
  stubEntries: PlannedStubEntry[];
  newRelations: PlannedNewRelation[];
  diagnostics: Diagnostic[];
  hasErrors: boolean;
  validCount: number;
}

// Compiled Story Index & Snapshot View types
export interface VersionedValue<T> {
  chapter: UnitNumber;
  seq: number;
  sub: number;
  opId: string;
  statementId: string;
  value: T;
  certainty: Certainty;
  evidence?: string;
  targetId?: string;
}

export interface AliasRecord {
  name: string;
  chapter: UnitNumber;
  seq: number;
  opId: string;
  statementId: string;
  ctx?: string;
  byId?: string;
  certainty: Certainty;
}

export interface LinkInterval {
  id: string;
  opId: string;
  statementId: string;
  fromId: string;
  toId: string;
  relationTypeId: string;
  start: UnitNumber;
  startSeq: number;
  end: UnitNumber | null;
  endSeq: number | null;
  endOpId: string | null;
  /** Distinguishes leaving/unlinking from an in-place role/note change */
  endReason?: 'unlinked' | 'role_change' | null;
  role?: string;
  note?: string;
  certaintyTimeline: Array<{ chapter: UnitNumber; seq: number; certainty: Certainty }>;
  evidence?: string;
}

export interface MergeRecord {
  opId: string;
  statementId: string;
  survivorId: string;
  absorbedId: string;
  chapter: UnitNumber;
  seq: number;
}

export interface ChapterJournalEntry {
  chapter: UnitNumber;
  title: string;
  summary?: string;
  opId: string;
  statementId: string;
}

export interface ArcRecord {
  id: string;
  opId: string;
  statementId: string;
  name: string;
  from: UnitNumber;
  to: UnitNumber;
  color: string;
}

export interface EventRecord {
  entryId: string;
  opId: string;
  statementId: string;
  chapter: UnitNumber;
  title: string;
  atId?: string;
  timeLabel?: string;
  timeKey?: number;
  until?: UnitNumber;
  note?: string;
}

export interface QuoteRecord {
  opId: string;
  statementId: string;
  entryId: string;
  chapter: UnitNumber;
  text: string;
  page?: number;
}

export interface LogNoteRecord {
  opId: string;
  statementId: string;
  entryId: string;
  chapter: UnitNumber;
  text: string;
}

export interface EntryTimeline {
  entryId: string;
  firstSeen: UnitNumber;
  names: VersionedValue<string>[];
  descriptions: VersionedValue<string>[];
  aliases: AliasRecord[];
  fields: Record<string, VersionedValue<string>[]>;
  listFields: Record<string, Array<{ chapter: UnitNumber; seq: number; sub: number; op: 'ADD' | 'DROP' | 'SET'; value: string; opId: string; statementId: string; certainty: Certainty }>>;
  pictures: VersionedValue<string>[];
  seenChapters: UnitNumber[];
  quotes: QuoteRecord[];
  logNotes: LogNoteRecord[];
  opIds: string[];
}

export interface CompiledStoryIndex {
  storyId: string;
  builtAt: number;
  buildMs: number;
  maxChapter: UnitNumber;
  entryTimelines: Map<string, EntryTimeline>;
  linkIntervals: LinkInterval[];
  linksByFrom: Map<string, LinkInterval[]>;
  linksByTo: Map<string, LinkInterval[]>;
  merges: MergeRecord[];
  chapters: Map<UnitNumber, ChapterJournalEntry>;
  arcs: ArcRecord[];
  events: EventRecord[];
  opsByChapter: LogOp[]; // active ops sorted by (chapter, seq, sub)
}

export interface EntrySnapshot {
  entry: Entry;
  kind: Kind;
  exists: boolean;
  name: string;
  nameHistory: VersionedValue<string>[];
  firstSeen: UnitNumber;
  lastSeen: UnitNumber;
  description: string;
  descriptionHistory: VersionedValue<string>[];
  aliases: AliasRecord[];
  fields: Record<string, { value: string; certainty: Certainty; targetId?: string; history: VersionedValue<string>[] }>;
  listFields: Record<string, string[]>;
  status: string | null;
  statusInactive: boolean;
  summary: string;
  pictureId: string | null;
  quotes: QuoteRecord[];
  logNotes: LogNoteRecord[];
  mergedFromIds: string[];
}

export interface ActiveLinkView {
  interval: LinkInterval;
  fromId: string;
  toId: string;
  relationTypeId: string;
  certainty: Certainty;
  role?: string;
  note?: string;
}

export interface DumpQualityMetric {
  id: string;
  storyId: string;
  timestamp: number;
  appliedUnedited: number;
  appliedEdited: number;
  rejected: number;
}

export type MotionLevel = 'off' | 'subtle' | 'smooth' | 'expressive';
export type MotionSpeed = 'crisp' | 'natural' | 'relaxed';

export interface MotionAreaToggles {
  /** Directional route transitions, drawers, modals, and popovers */
  navigation: boolean;
  /** Tactile press feedback, card lifts, and smooth color cross-fades */
  microInteractions: boolean;
  /** Mindmap & Atlas smooth camera fly-to, layout morphing, and pan inertia */
  canvasPhysics: boolean;
  /** Capped Library card stagger, SVG journey/edge flow shimmer, target radar ripple, chapter pop */
  ambient: boolean;
}

export interface MotionSettings {
  level: MotionLevel;
  speed: MotionSpeed;
  respectSystemReducedMotion: boolean;
  haptics: boolean;
  areas: MotionAreaToggles;
}

export type FloatingArrowShape = 'tab' | 'pill' | 'circle' | 'bookmark' | 'chevron';
export type FloatingArrowSize = 'xs' | 'sm' | 'md' | 'lg';

export interface PurgedStoryTombstone {
  storyId: string;
  title: string;
  templateOrigin?: string | null;
  purgedAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  accentColor?: string;
  cornerStyle?: 'sharp' | 'balanced' | 'soft';
  density?: 'comfortable' | 'compact';
  fontStyle?: 'editorial' | 'modern' | 'mono';
  colorVibrancy?: ColorVibrancy;
  badgeStyle?: BadgeStyle;
  /** Automatically lift deep kind/relation colors in Dark & AMOLED modes for readability (default true) */
  autoDarkContrast?: boolean;
  /** Motion & feel customization (presets, speed, per-area toggles, reduced motion, haptics) */
  motion?: MotionSettings;
  showFutureEntries: boolean;
  binRetentionDays: number;
  floatingArrowEnabled: boolean;
  floatingArrowSide: 'left' | 'right';
  floatingArrowYPercent: number;
  floatingArrowCompact: boolean;
  floatingArrowOpacity: number;
  floatingArrowShape?: FloatingArrowShape;
  floatingArrowSize?: FloatingArrowSize;
  floatingArrowColor?: string;
  aiLastTestedAt: number | null;
  aiLastTestOk: boolean;
  /** Max pixel dimension for compressed portraits (default 512) */
  mediaMaxPortraitPx?: number;
  /** Max pixel dimension for compressed story maps (default 2200) */
  mediaMaxMapPx?: number;
  /** WebP/JPEG compression quality 0.5..0.95 (default 0.82) */
  mediaQuality?: number;
  /** Whether JSON story/DB backups inline image data (default false to keep backups small) */
  mediaIncludeInExport?: boolean;
  /** Display name of currently linked local media folder (File System Access API) */
  mediaFolderName?: string | null;
  /** Built-in showcase seed origins dismissed/deleted by the user so updates never re-seed them */
  dismissedSeedOrigins?: string[];
  /** Synced tombstones for permanently deleted stories so cloud/GitHub & other devices remove them cleanly */
  purgedStoryTombstones?: PurgedStoryTombstone[];
  /** Timestamp (ms) of the user's last manual full/story backup download */
  lastBackupAt?: number | null;
  /** Format of the user's last manual backup download */
  lastBackupFormat?: 'zip' | 'json' | 'story_zip' | 'story_json' | null;
}

export interface ChronicleDatabase {
  version: number;
  activeStoryId: string;
  stories: Story[];
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  logs: LogOp[];
  notes: NoteItem[];
  media: MediaItem[];
  storyMaps?: StoryMap[];
  layouts: LayoutPosition[];
  userTemplates: StoryTemplate[];
  userKindPresets?: KindPreset[];
  userRelationPresets?: RelationPreset[];
  recentFormulas: Record<string, string[]>;
  drafts: Record<string, string>;
  dumpMetrics: DumpQualityMetric[];
  appMemory?: AppAdaptiveMemory;
  settings: AppSettings;
}
