import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CloudFog,
  Columns3,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  GitMerge,
  Hand,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Network,
  Orbit,
  PinOff,
  Plus,
  RefreshCw,
  Route,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  ActiveLinkView,
  AppSettings,
  ColorVibrancy,
  CompiledStoryIndex,
  Entry,
  FogOfWarMode,
  Kind,
  LayoutPosition,
  MapNodeShape,
  MediaItem,
  OrganicIntent,
  RelationPreset,
  RelationType,
  Story,
  StoryWorkspaceSettings,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  findShortestPath,
  getActiveLinks,
  getGroupDescendants,
  getVisibleEntrySnapshots,
  resolveMergedId,
} from '../engine/storyIndex';
import {
  computeClusteredLayout,
  extractFieldRefEdges,
  type ClusterBubbleLayout,
  type FieldRefEdge,
} from '../engine/workspaceHelpers';
import {
  buildRelationFromPreset,
  expandRelationAllowedKinds,
  inferOrganicIntentFromKinds,
  isOrganicTriggerEnabled,
  resolveOrganicRelation,
  type OrganicActions,
} from '../utils/organicResolver';
import { EntryAvatar } from './KindIcon';
import { EntryCombobox } from './EntryCombobox';
import { MiniRelationEditorModal, type MiniRelationSaveOptions } from './MiniStudioModals';
import { OrganicSuggestionCard, type OrganicPairItem } from './OrganicSuggestionCard';
import { SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';
import { InlineStylePopover } from './SmartColorPicker';
import { adaptColorForTheme } from '../utils/appearancePalettes';
import { getCachedObjectUrl, resolveMediaObjectUrl } from '../data/mediaStore';
import { useMapViewport, MIN_ZOOM, MAX_ZOOM } from '../hooks/useMapViewport';
import {
  detectSystemReducedMotion,
  interpolateCamera,
  interpolateNodePositions,
  resolveEffectiveMotion,
  stepInertiaVelocity,
} from '../utils/motionEngine';
import { resolveMindmapNodeLabelVisibility } from '../utils/mindmapLabelLod';
import {
  clientToViewportCenter,
  computePinchCamera,
  createPanAnchor,
  getDistance,
  getMidpoint,
  zoomCameraAtFocalPoint,
  type Point2D,
  type ViewportCamera,
} from '../utils/viewportZoom';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import { usePersistentState } from '../hooks/usePersistentState';
import {
  getEffectiveWorkspaceSettings,
  isEntryDiscoveredAt,
  shouldShowFutureNodesOnMindmap,
} from '../utils/temporalAnalytics';
import {
  computeAdaptiveColumnsLayout,
  computeAdaptiveRadialLayout,
  DEFAULT_MINDMAP_SPACING_CONFIG,
  resolveNodeOverlaps,
} from '../utils/mindmapLayoutEngine';

interface MindmapViewProps {
  compact?: boolean;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media?: MediaItem[];
  layouts: LayoutPosition[];
  index: CompiledStoryIndex;
  initialFocusEntryId?: string | null;
  initialKindFilterId?: string | null;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry?: (entryId: string) => void;
  onOpenCaptureForEntry?: (entryId: string) => void;
  onSaveLayoutPositions: (positions: LayoutPosition[]) => void;
  onUpdateWorkspaceSettings?: (patch: Partial<StoryWorkspaceSettings>) => void;
  settings?: AppSettings;
  storyColors?: string[];
  onSaveRelation?: (rel: RelationType, isNew: boolean) => void;
  onAutoStyleRelationsSemantic?: () => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  organicActions?: OrganicActions;
}

interface NodePos {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned: boolean;
}

type LayoutMode = 'force' | 'radial' | 'columns';
type FloatingPanel = 'none' | 'filters' | 'path' | 'groups' | 'spacing' | 'mobileOptions';
type ConnectionFilterMode = 'all' | 'unlinked' | 'at_least_1' | 'at_least_2' | 'at_least_3' | 'custom';

interface PersistedMapView {
  initialized: boolean;
  layoutMode: LayoutMode;
  focusEntryId: string | null;
  focusHops: number;
  clusterKindId: string;
  clusterEdgeMode: 'show' | 'hide' | 'bubble_only';
  clusterDepth: 'direct' | 'nested';
  showClusterOthers: boolean;
  showLinks: boolean;
  includeFieldRefs: boolean;
  hideIsolated: boolean;
  connectionFilterMode?: ConnectionFilterMode;
  minConnections: number;
  hideTheories: boolean;
  hideInactive: boolean;
  hideMinor: boolean;
  mergeIdentity: boolean;
  showEdgeLabels: boolean;
  hiddenKindIds: string[];
  hiddenRelIds: string[];
  spacingScale?: number;
  ringGapScale?: number;
  preventOverlap?: boolean;
  staggerDenseRings?: boolean;
}

const DEFAULT_PERSISTED_MAP_VIEW: PersistedMapView = {
  initialized: false,
  layoutMode: 'radial',
  focusEntryId: null,
  focusHops: 1,
  clusterKindId: '',
  clusterEdgeMode: 'hide',
  clusterDepth: 'nested',
  showClusterOthers: false,
  showLinks: true,
  includeFieldRefs: true,
  hideIsolated: true,
  connectionFilterMode: undefined,
  minConnections: 2,
  hideTheories: false,
  hideInactive: false,
  hideMinor: false,
  mergeIdentity: false,
  showEdgeLabels: false,
  hiddenKindIds: [],
  hiddenRelIds: [],
  spacingScale: DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale,
  ringGapScale: DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale,
  preventOverlap: DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap,
  staggerDenseRings: DEFAULT_MINDMAP_SPACING_CONFIG.staggerDenseRings,
};

interface ScreenRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function rectsOverlap(a: ScreenRect, b: ScreenRect): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

function drawNodeShape(
  ctx: CanvasRenderingContext2D,
  shape: MapNodeShape,
  x: number,
  y: number,
  r: number,
) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const w = r * 2.3;
    const h = r * 1.65;
    const rad = h / 2;
    const left = x - w / 2;
    const top = y - h / 2;
    ctx.moveTo(left + rad, top);
    ctx.lineTo(left + w - rad, top);
    ctx.arcTo(left + w, top, left + w, top + rad, rad);
    ctx.arcTo(left + w, top + h, left + w - rad, top + h, rad);
    ctx.lineTo(left + rad, top + h);
    ctx.arcTo(left, top + h, left, top + rad, rad);
    ctx.arcTo(left, top, left + rad, top, rad);
  } else if (shape === 'square') {
    const rad = 5;
    const left = x - r;
    const top = y - r;
    const size = r * 2;
    ctx.moveTo(left + rad, top);
    ctx.lineTo(left + size - rad, top);
    ctx.quadraticCurveTo(left + size, top, left + size, top + rad);
    ctx.lineTo(left + size, top + size - rad);
    ctx.quadraticCurveTo(left + size, top + size, left + size - rad, top + size);
    ctx.lineTo(left + rad, top + size);
    ctx.quadraticCurveTo(left, top + size, left, top + size - rad);
    ctx.lineTo(left, top + rad);
    ctx.quadraticCurveTo(left, top, left + rad, top);
  } else if (shape === 'diamond') {
    ctx.moveTo(x, y - r * 1.18);
    ctx.lineTo(x + r * 1.18, y);
    ctx.lineTo(x, y + r * 1.18);
    ctx.lineTo(x - r * 1.18, y);
  } else if (shape === 'triangle') {
    const rad = r * 1.22;
    for (let i = 0; i < 3; i++) {
      const angle = (Math.PI * 2 * i) / 3 - Math.PI / 2;
      const px = x + rad * Math.cos(angle);
      const py = y + rad * Math.sin(angle) + r * 0.14;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else if (shape === 'pentagon') {
    const rad = r * 1.14;
    for (let i = 0; i < 5; i++) {
      const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const px = x + rad * Math.cos(angle);
      const py = y + rad * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else if (shape === 'octagon') {
    const rad = r * 1.08;
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + Math.PI / 8;
      const px = x + rad * Math.cos(angle);
      const py = y + rad * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else if (shape === 'star') {
    const outer = r * 1.22;
    const inner = r * 0.58;
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? outer : inner;
      const angle = (Math.PI * i) / 5 - Math.PI / 2;
      const px = x + rad * Math.cos(angle);
      const py = y + rad * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else if (shape === 'shield') {
    const topY = y - r * 1.08;
    const shoulderY = y - r * 0.65;
    const midY = y + r * 0.15;
    const botY = y + r * 1.18;
    const halfW = r * 0.98;
    ctx.moveTo(x, topY);
    ctx.lineTo(x + halfW, shoulderY);
    ctx.lineTo(x + halfW, midY);
    ctx.quadraticCurveTo(x + halfW * 0.85, y + r * 0.85, x, botY);
    ctx.quadraticCurveTo(x - halfW * 0.85, y + r * 0.85, x - halfW, midY);
    ctx.lineTo(x - halfW, shoulderY);
  } else {
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const px = x + r * 1.1 * Math.cos(angle);
      const py = y + r * 1.1 * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focalX = 50,
  focalY = 50,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || !dw || !dh) return;
  const targetRatio = dw / dh;
  const imgRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = Math.max(0, Math.min(iw - sw, (iw - sw) * (focalX / 100)));
  } else {
    sh = iw / targetRatio;
    sy = Math.max(0, Math.min(ih - sh, (ih - sh) * (focalY / 100)));
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export function MindmapView({
  story,
  kinds,
  relationTypes,
  entries,
  media = [],
  layouts,
  index,
  initialFocusEntryId = null,
  initialKindFilterId = null,
  onPeekEntry,
  onOpenEntry,
  onOpenCaptureForEntry,
  onSaveLayoutPositions,
  onUpdateWorkspaceSettings,
  settings,
  storyColors = [],
  onSaveRelation,
  onAutoStyleRelationsSemantic,
  onUpdateSettings,
  compact = false,
  organicActions,
}: MindmapViewProps) {
  const themeMode = settings?.theme ?? 'light';
  const colorVibrancy = settings?.colorVibrancy ?? 'balanced';
  const autoDarkContrast = settings?.autoDarkContrast !== false;
  const [stylingRelId, setStylingRelId] = useState<string | null>(null);
  const stylingRel = useMemo(
    () => (stylingRelId ? relationTypes.find((r) => r.id === stylingRelId) ?? null : null),
    [stylingRelId, relationTypes],
  );
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [organicConnect, setOrganicConnect] = useState<{
    sourceId: string;
    targetId: string;
    intent: OrganicIntent;
  } | null>(null);
  const [mindmapMiniRel, setMindmapMiniRel] = useState<{
    mode: 'preset' | 'expand' | 'blank';
    relation: RelationType | null;
    preset: RelationPreset | null;
    intent: OrganicIntent;
    sourceKindId: string | null;
    targetKindId: string | null;
    selectedItems: OrganicPairItem[];
    chapter: UnitNumber;
    rememberPreference: boolean;
  } | null>(null);

  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );
  const portraitCacheRef = useRef<
    Map<string, { src: string; img: HTMLImageElement; ready: boolean }>
  >(new Map());
  const drawCanvasRef = useRef<() => void>(() => {});
  const pendingDrawRafRef = useRef<number | null>(null);
  const scheduleCanvasDraw = useCallback(() => {
    if (pendingDrawRafRef.current !== null) return;
    pendingDrawRafRef.current = requestAnimationFrame(() => {
      pendingDrawRafRef.current = null;
      drawCanvasRef.current();
    });
  }, []);
  const labelWidthCacheRef = useRef<Map<string, number>>(new Map());
  const dotPatternCacheRef = useRef<{
    key: string;
    pattern: CanvasPattern | null;
  }>({ key: '', pattern: null });
  const [, setPinVersion] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const nativeFsEnteredRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setMoreMenuOpen(false);
    const el = document.documentElement;
    if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
      el.requestFullscreen()
        .then(() => {
          nativeFsEnteredRef.current = true;
        })
        .catch(() => {
          // Fallback to full-viewport fixed portal inside iframes
          nativeFsEnteredRef.current = false;
        });
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (nativeFsEnteredRef.current && document.fullscreenElement) {
      nativeFsEnteredRef.current = false;
      document.exitFullscreen().catch(() => {});
    } else {
      nativeFsEnteredRef.current = false;
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && nativeFsEnteredRef.current) {
        nativeFsEnteredRef.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.dataset.mindmapFullscreen = 'true';
    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.documentElement.dataset.mindmapFullscreen;
    };
  }, [isFullscreen]);

  // Per-story persisted view preferences (stores HIDDEN kind & relation ids so new ones show by default)
  const [prefs, setPrefs] = usePersistentState<PersistedMapView>(
    `chronicle.map.${story.id}`,
    DEFAULT_PERSISTED_MAP_VIEW,
  );

  const patchPrefs = useCallback(
    (patch: Partial<PersistedMapView> | ((prev: PersistedMapView) => PersistedMapView)) => {
      setPrefs((prev) =>
        typeof patch === 'function'
          ? patch({ ...DEFAULT_PERSISTED_MAP_VIEW, ...prev })
          : { ...DEFAULT_PERSISTED_MAP_VIEW, ...prev, ...patch },
      );
    },
    [setPrefs],
  );

  const safePrefs = useMemo<PersistedMapView>(
    () => ({ ...DEFAULT_PERSISTED_MAP_VIEW, ...prefs }),
    [prefs],
  );

  // Transient UI state (floating panels — only one open at a time, never push canvas)
  const [openPanel, setOpenPanel] = useState<FloatingPanel>('none');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [spotlightGroupIds, setSpotlightGroupIds] = useState<Set<string>>(new Set());
  const [spotlightBridgesOnly, setSpotlightBridgesOnly] = useState(false);
  const [spotlightOverlapOnly, setSpotlightOverlapOnly] = useState(false);
  const [isolateSpotlight, setIsolateSpotlight] = useState(false);
  const [spotlightQuery, setSpotlightQuery] = useState('');
  const [relFilterQuery, setRelFilterQuery] = useState('');
  const [kindFilterQuery, setKindFilterQuery] = useState('');
  const [pathFromId, setPathFromId] = useState<string | null>(null);
  const [pathToId, setPathToId] = useState<string | null>(null);
  const savedMindmapMem = useMemo(
    () => loadStoryPageMemory(story.id).mindmapCamera,
    [story.id],
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => initialFocusEntryId ?? savedMindmapMem?.selectedNodeId ?? null,
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null);
  const [panOnlyMode, setPanOnlyMode] = useState(false);
  const [themeTick, setThemeTick] = useState(0);

  // Destructure persisted values for readability
  const {
    layoutMode,
    focusEntryId,
    focusHops,
    clusterKindId,
    clusterEdgeMode,
    clusterDepth,
    showClusterOthers,
    showLinks,
    includeFieldRefs,
    hideIsolated,
    connectionFilterMode,
    minConnections,
    hideTheories,
    hideInactive,
    hideMinor,
    mergeIdentity,
    showEdgeLabels,
    hiddenKindIds,
    hiddenRelIds,
  } = safePrefs;
  const spacingScale = safePrefs.spacingScale ?? DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale;
  const ringGapScale = safePrefs.ringGapScale ?? DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale;
  const preventOverlap = safePrefs.preventOverlap ?? DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap;
  const staggerDenseRings =
    safePrefs.staggerDenseRings ?? DEFAULT_MINDMAP_SPACING_CONFIG.staggerDenseRings;

  const effectiveConnectionFilter: ConnectionFilterMode =
    connectionFilterMode ?? (hideIsolated ? 'at_least_1' : 'all');

  const motionProfile = useMemo(
    () => resolveEffectiveMotion(settings?.motion, detectSystemReducedMotion()),
    [settings?.motion],
  );
  const motionProfileRef = useRef(motionProfile);
  motionProfileRef.current = motionProfile;

  // Animation RAF handles (camera fly-to, layout morph, kinetic pan inertia, hover/path edge shimmer)
  const cameraAnimRafRef = useRef<number | null>(null);
  const morphAnimRafRef = useRef<number | null>(null);
  const inertiaRafRef = useRef<number | null>(null);
  const hasInitialLayoutRef = useRef(false);
  const panVelocityRef = useRef<{ vx: number; vy: number; lastX: number; lastY: number; lastTime: number }>({
    vx: 0,
    vy: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });
  const flowPhaseRef = useRef(0);

  const cancelCameraMotion = useCallback(() => {
    if (cameraAnimRafRef.current !== null) {
      cancelAnimationFrame(cameraAnimRafRef.current);
      cameraAnimRafRef.current = null;
    }
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelCameraMotion();
      if (morphAnimRafRef.current !== null) {
        cancelAnimationFrame(morphAnimRafRef.current);
        morphAnimRafRef.current = null;
      }
      if (pendingDrawRafRef.current !== null) {
        cancelAnimationFrame(pendingDrawRafRef.current);
        pendingDrawRafRef.current = null;
      }
    };
  }, [cancelCameraMotion]);

  // Redraw canvas whenever theme / accent / corner attributes change on <html>
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setThemeTick((t) => t + 1);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-corners'],
    });
    return () => observer.disconnect();
  }, []);

  // Close floating panels, overflow menu, or fullscreen on Escape or outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openPanel !== 'none' || moreMenuOpen) {
          setOpenPanel('none');
          setMoreMenuOpen(false);
        } else if (isFullscreen) {
          exitFullscreen();
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [openPanel, moreMenuOpen, isFullscreen, exitFullscreen]);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);

  const hiddenKindSet = useMemo(() => new Set(hiddenKindIds), [hiddenKindIds]);
  const hiddenRelSet = useMemo(() => new Set(hiddenRelIds), [hiddenRelIds]);

  const selectedKindIds = useMemo(
    () => new Set(kinds.filter((k) => k.linkable && !hiddenKindSet.has(k.id)).map((k) => k.id)),
    [kinds, hiddenKindSet],
  );

  const selectedRelIds = useMemo(
    () =>
      new Set(
        relationTypes
          .filter((r) => !r.archived && r.showOnMap && !hiddenRelSet.has(r.id))
          .map((r) => r.id),
      ),
    [relationTypes, hiddenRelSet],
  );

  const allLinkableEntries = useMemo(
    () =>
      entries.filter((e) => {
        if (e.storyId !== story.id || e.deletedAt !== null) return false;
        const k = kindsById.get(e.kindId);
        return Boolean(k && k.linkable);
      }),
    [entries, story.id, kindsById],
  );

  const fogMode: FogOfWarMode = getEffectiveWorkspaceSettings(story).fogOfWarMode;
  const cycleFogMode = () => {
    const order: FogOfWarMode[] = ['off', 'dim', 'hide'];
    const next = order[(order.indexOf(fogMode) + 1) % order.length];
    onUpdateWorkspaceSettings?.({ fogOfWarMode: next });
  };

  // Visible snapshots at current viewChapter (chapter-accurate by default; respects Fog of War & Show Future setting)
  const showFutureNodes = shouldShowFutureNodesOnMindmap(
    fogMode,
    Boolean(settings?.showFutureEntries),
  );
  const visibleSnapshots = useMemo(
    () =>
      getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter, {
        showFuture: showFutureNodes,
      }).filter((snap) => {
        if (hideInactive && snap.statusInactive) return false;
        if (hideMinor && snap.entry.minor) return false;
        return true;
      }),
    [index, entries, kinds, story.viewChapter, showFutureNodes, hideInactive, hideMinor],
  );

  const snapshotsById = useMemo(
    () => new Map(visibleSnapshots.map((s) => [s.entry.id, s])),
    [visibleSnapshots],
  );

  // Preload active chapter portraits into HTMLImageElements so Mindmap canvas renders them cleanly
  useEffect(() => {
    let cancelled = false;
    const cache = portraitCacheRef.current;

    const loadIntoCache = (mediaId: string, src: string) => {
      if (!src || cancelled) return;
      const existing = cache.get(mediaId);
      if (existing && existing.src === src) return;
      const img = new Image();
      const record = { src, img, ready: false };
      cache.set(mediaId, record);
      img.onload = () => {
        if (cancelled) return;
        record.ready = true;
        scheduleCanvasDraw();
      };
      img.src = src;
    };

    for (const snap of visibleSnapshots) {
      if (!snap.pictureId) continue;
      if (snap.kind.allowPortrait === false || snap.kind.showPortraitOnMindmap === false) continue;
      const m = mediaById.get(snap.pictureId);
      if (!m) continue;
      const cachedUrl = m.blobKey ? getCachedObjectUrl(m.blobKey) || m.dataUrl : m.dataUrl;
      if (cachedUrl) {
        loadIntoCache(m.id, cachedUrl);
      } else if (m.blobKey) {
        void resolveMediaObjectUrl(m.blobKey).then((resolved) => {
          if (resolved && !cancelled) loadIntoCache(m.id, resolved);
        });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [visibleSnapshots, mediaById]);

  const baseVisibleIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const snap of visibleSnapshots) {
      if (selectedKindIds.has(snap.entry.kindId)) {
        s.add(snap.entry.id);
      }
    }
    return s;
  }, [visibleSnapshots, selectedKindIds]);

  // Active links at viewChapter
  const rawActiveLinks = useMemo(
    () =>
      getActiveLinks(index, story.viewChapter, {
        relationTypeIds: selectedRelIds,
        hideTheories,
      }),
    [index, story.viewChapter, selectedRelIds, hideTheories],
  );

  // Identity merge map when mergeIdentity is enabled
  const identityMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!mergeIdentity) return map;
    const identityRelIds = new Set(
      relationTypes.filter((r) => r.identity && !r.archived).map((r) => r.id),
    );
    const allAtCh = getActiveLinks(index, story.viewChapter, { hideTheories });
    for (const lk of allAtCh) {
      if (identityRelIds.has(lk.relationTypeId)) {
        map.set(lk.fromId, lk.toId);
      }
    }
    return map;
  }, [mergeIdentity, relationTypes, index, story.viewChapter, hideTheories]);

  const resolveNodeId = useCallback(
    (id: string): string => {
      const merged = resolveMergedId(index, id, story.viewChapter);
      if (!mergeIdentity) return merged;
      let curr = merged;
      const seen = new Set<string>();
      while (identityMap.has(curr) && !seen.has(curr)) {
        seen.add(curr);
        curr = identityMap.get(curr)!;
      }
      return curr;
    },
    [index, story.viewChapter, mergeIdentity, identityMap],
  );

  const mappedLinks = useMemo(() => {
    const out: ActiveLinkView[] = [];
    for (const lk of rawActiveLinks) {
      const fromId = resolveNodeId(lk.fromId);
      const toId = resolveNodeId(lk.toId);
      if (fromId === toId) continue;
      if (!baseVisibleIdSet.has(fromId) || !baseVisibleIdSet.has(toId)) continue;
      out.push({ ...lk, fromId, toId });
    }
    return out;
  }, [rawActiveLinks, resolveNodeId, baseVisibleIdSet]);

  // Cross-kind entry-type field edges
  const fieldRefEdges = useMemo<FieldRefEdge[]>(() => {
    if (!includeFieldRefs) return [];
    const raw = extractFieldRefEdges(visibleSnapshots, baseVisibleIdSet, entries, story.id);
    return raw
      .map((e) => ({
        ...e,
        fromId: resolveNodeId(e.fromId),
        toId: resolveNodeId(e.toId),
      }))
      .filter((e) => e.fromId !== e.toId && baseVisibleIdSet.has(e.fromId) && baseVisibleIdSet.has(e.toId));
  }, [includeFieldRefs, visibleSnapshots, baseVisibleIdSet, entries, story.id, resolveNodeId]);

  // Combined edge adjacency
  const allCombinedEdges = useMemo(
    () => [
      ...mappedLinks.map((l) => ({ fromId: l.fromId, toId: l.toId })),
      ...fieldRefEdges.map((f) => ({ fromId: f.fromId, toId: f.toId })),
    ],
    [mappedLinks, fieldRefEdges],
  );

  const degreeById = useMemo(() => {
    const deg = new Map<string, number>();
    for (const e of allCombinedEdges) {
      deg.set(e.fromId, (deg.get(e.fromId) ?? 0) + 1);
      deg.set(e.toId, (deg.get(e.toId) ?? 0) + 1);
    }
    return deg;
  }, [allCombinedEdges]);

  const connectedIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const e of allCombinedEdges) {
      s.add(e.fromId);
      s.add(e.toId);
    }
    return s;
  }, [allCombinedEdges]);

  // Find the most connected visible linkable entry for first-open default focus
  const mostConnectedEntryId = useMemo(() => {
    let bestId: string | null = null;
    let bestDeg = -1;
    for (const snap of visibleSnapshots) {
      if (!snap.kind.linkable) continue;
      const d = degreeById.get(snap.entry.id) ?? 0;
      if (d > bestDeg) {
        bestDeg = d;
        bestId = snap.entry.id;
      }
    }
    return bestId;
  }, [visibleSnapshots, degreeById]);

  // First-open initialization per story: focus the most connected entry (1 hop, radial)
  useEffect(() => {
    if (safePrefs.initialized) return;
    if (initialFocusEntryId || initialKindFilterId) return;
    if (!mostConnectedEntryId) return;
    patchPrefs({
      initialized: true,
      focusEntryId: mostConnectedEntryId,
      focusHops: 1,
      layoutMode: 'radial',
    });
    setSelectedNodeId(null);
  }, [safePrefs.initialized, initialFocusEntryId, initialKindFilterId, mostConnectedEntryId, patchPrefs]);

  // Opening the map from an entry or a kind overrides the saved focus / filter
  const appliedOverrideRef = useRef<string | null>(null);
  useEffect(() => {
    const sig = `${story.id}|${initialFocusEntryId ?? ''}|${initialKindFilterId ?? ''}`;
    if (!initialFocusEntryId && !initialKindFilterId) {
      appliedOverrideRef.current = null;
      return;
    }
    if (appliedOverrideRef.current === sig) return;
    appliedOverrideRef.current = sig;

    if (initialFocusEntryId) {
      const targetKindId = entriesById.get(initialFocusEntryId)?.kindId;
      patchPrefs((prev) => ({
        ...prev,
        initialized: true,
        focusEntryId: initialFocusEntryId,
        focusHops: 1,
        layoutMode: 'radial',
        clusterKindId: '',
        hiddenKindIds: targetKindId
          ? prev.hiddenKindIds.filter((id) => id !== targetKindId)
          : prev.hiddenKindIds,
      }));
      setSelectedNodeId(initialFocusEntryId);
    } else if (initialKindFilterId) {
      const hiddenOthers = kinds
        .filter((k) => k.linkable && k.id !== initialKindFilterId)
        .map((k) => k.id);
      patchPrefs({
        initialized: true,
        focusEntryId: null,
        layoutMode: 'force',
        clusterKindId: '',
        hiddenKindIds: hiddenOthers,
      });
      setSelectedNodeId(null);
    }
  }, [story.id, initialFocusEntryId, initialKindFilterId, entriesById, kinds, patchPrefs]);

  // Clear transient path & spotlight selections when story changes
  useEffect(() => {
    setPathFromId(null);
    setPathToId(null);
    setOpenPanel('none');
    setSpotlightGroupIds(new Set());
    setSpotlightBridgesOnly(false);
    setSpotlightOverlapOnly(false);
    setIsolateSpotlight(false);
    setSpotlightQuery('');
  }, [story.id]);

  // Guard: if saved focus entry no longer exists (e.g., deleted or ahead of chapter), clear gracefully
  const effectiveFocusEntryId = useMemo(() => {
    if (!focusEntryId) return null;
    return snapshotsById.has(focusEntryId) ? focusEntryId : null;
  }, [focusEntryId, snapshotsById]);

  // Focus mode N-hop neighborhood
  const focusAllowedIds = useMemo(() => {
    if (!effectiveFocusEntryId) return null;
    const root = resolveNodeId(effectiveFocusEntryId);
    const allowed = new Set<string>([root]);
    let frontier = new Set<string>([root]);
    const maxHops = Math.max(1, focusHops);
    for (let hop = 0; hop < maxHops && frontier.size > 0; hop++) {
      const next = new Set<string>();
      for (const e of allCombinedEdges) {
        if (frontier.has(e.fromId) && !allowed.has(e.toId)) {
          allowed.add(e.toId);
          next.add(e.toId);
        }
        if (frontier.has(e.toId) && !allowed.has(e.fromId)) {
          allowed.add(e.fromId);
          next.add(e.fromId);
        }
      }
      frontier = next;
    }
    return allowed;
  }, [effectiveFocusEntryId, focusHops, allCombinedEdges, resolveNodeId]);

  // Count how many unlinked entries are currently hidden on the whole map
  const hiddenUnlinkedCount = useMemo(() => {
    if (effectiveConnectionFilter !== 'at_least_1' || effectiveFocusEntryId || clusterKindId) return 0;
    let count = 0;
    for (const entry of allLinkableEntries) {
      if (mergeIdentity && identityMap.has(entry.id)) continue;
      if (!baseVisibleIdSet.has(entry.id)) continue;
      if (!connectedIdSet.has(entry.id) && entry.id !== selectedNodeId) {
        count++;
      }
    }
    return count;
  }, [
    effectiveConnectionFilter,
    effectiveFocusEntryId,
    clusterKindId,
    allLinkableEntries,
    mergeIdentity,
    identityMap,
    baseVisibleIdSet,
    connectedIdSet,
    selectedNodeId,
  ]);

  // Base visible node IDs (before optional cluster member-only or group-spotlight filtering)
  const baseRenderedNodeIds = useMemo(() => {
    const out: string[] = [];
    for (const entry of allLinkableEntries) {
      if (mergeIdentity && identityMap.has(entry.id)) continue;
      if (!baseVisibleIdSet.has(entry.id)) continue;
      if (focusAllowedIds && !focusAllowedIds.has(entry.id)) continue;

      const deg = degreeById.get(entry.id) ?? 0;
      const isPinnedTarget = entry.id === effectiveFocusEntryId || entry.id === selectedNodeId;
      if (effectiveConnectionFilter === 'unlinked') {
        if (deg > 0) continue;
      } else if (effectiveConnectionFilter === 'at_least_1') {
        if (deg < 1 && !isPinnedTarget) continue;
      } else if (effectiveConnectionFilter === 'at_least_2') {
        if (deg < 2 && !isPinnedTarget) continue;
      } else if (effectiveConnectionFilter === 'at_least_3') {
        if (deg < 3 && !isPinnedTarget) continue;
      } else if (effectiveConnectionFilter === 'custom') {
        const threshold = Math.max(0, Number.isFinite(minConnections) ? minConnections : 0);
        if (deg < threshold && !isPinnedTarget) continue;
      }

      out.push(entry.id);
    }
    return out;
  }, [
    allLinkableEntries,
    mergeIdentity,
    identityMap,
    baseVisibleIdSet,
    focusAllowedIds,
    degreeById,
    effectiveConnectionFilter,
    minConnections,
    effectiveFocusEntryId,
    selectedNodeId,
  ]);

  const baseRenderedNodeIdSet = useMemo(() => new Set(baseRenderedNodeIds), [baseRenderedNodeIds]);

  // Reset group spotlight whenever cluster kind changes
  useEffect(() => {
    setSpotlightGroupIds(new Set());
    setSpotlightBridgesOnly(false);
    setSpotlightOverlapOnly(false);
    setIsolateSpotlight(false);
  }, [clusterKindId, story.id]);

  // Cluster groups & memberships
  const clusterGroups = useMemo(() => {
    if (!clusterKindId) return [];
    const hierarchyRelIds = new Set<string>();
    if (story.roleMap.membership) hierarchyRelIds.add(story.roleMap.membership);
    for (const r of relationTypes) {
      if (r.hierarchy && !r.archived) hierarchyRelIds.add(r.id);
    }

    const groupEntries = entries.filter(
      (e) =>
        e.storyId === story.id &&
        e.deletedAt === null &&
        e.kindId === clusterKindId &&
        baseRenderedNodeIdSet.has(e.id),
    );

    const bubbles: Array<{ groupId: string; groupEntry: Entry; memberIds: string[]; depthScore: number }> = [];
    for (const grp of groupEntries) {
      let memberIds: string[];
      if (clusterDepth === 'nested' && hierarchyRelIds.size > 0) {
        const desc = getGroupDescendants(index, grp.id, hierarchyRelIds, story.viewChapter);
        memberIds = desc
          .map((d) => resolveNodeId(d.entryId))
          .filter((id) => baseRenderedNodeIdSet.has(id));
      } else {
        memberIds = rawActiveLinks
          .filter((lk) => hierarchyRelIds.has(lk.relationTypeId) && lk.toId === grp.id)
          .map((lk) => resolveNodeId(lk.fromId))
          .filter((id) => baseRenderedNodeIdSet.has(id));
      }

      const uniqueMembers = Array.from(
        new Set(clusterEdgeMode === 'bubble_only' ? memberIds : [grp.id, ...memberIds]),
      );
      if (uniqueMembers.length === 0) continue;
      bubbles.push({
        groupId: grp.id,
        groupEntry: grp,
        memberIds: uniqueMembers,
        depthScore: uniqueMembers.length,
      });
    }

    return bubbles.sort((a, b) => b.depthScore - a.depthScore);
  }, [
    clusterKindId,
    clusterDepth,
    clusterEdgeMode,
    story.id,
    story.roleMap.membership,
    story.viewChapter,
    relationTypes,
    entries,
    index,
    rawActiveLinks,
    baseRenderedNodeIdSet,
    resolveNodeId,
  ]);

  const clusteredGroupIdSet = useMemo(
    () => new Set(clusterGroups.map((g) => g.groupId)),
    [clusterGroups],
  );

  // Set of all nodes that belong to at least one cluster group
  const clusterMemberUniverse = useMemo(() => {
    const s = new Set<string>();
    for (const g of clusterGroups) {
      if (g.memberIds.some((id) => id !== g.groupId)) {
        if (clusterEdgeMode !== 'bubble_only') s.add(g.groupId);
        for (const mid of g.memberIds) s.add(mid);
      }
    }
    return s;
  }, [clusterGroups, clusterEdgeMode]);

  const clusterAncestorMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const parent of clusterGroups) {
      for (const child of clusterGroups) {
        if (parent.groupId === child.groupId) continue;
        if (parent.memberIds.includes(child.groupId)) {
          const ancestors = map.get(child.groupId) ?? new Set<string>();
          ancestors.add(parent.groupId);
          map.set(child.groupId, ancestors);
        }
      }
    }
    return map;
  }, [clusterGroups]);

  const nodeGroupMembershipMap = useMemo(() => {
    const raw = new Map<string, string[]>();
    for (const grp of clusterGroups) {
      for (const mid of grp.memberIds) {
        if (mid === grp.groupId) continue;
        const arr = raw.get(mid) ?? [];
        if (!arr.includes(grp.groupId)) arr.push(grp.groupId);
        raw.set(mid, arr);
      }
    }
    const specific = new Map<string, string[]>();
    for (const [nodeId, gids] of raw.entries()) {
      const pruned = gids.filter((gid) => {
        return !gids.some((other) => other !== gid && clusterAncestorMap.get(other)?.has(gid));
      });
      specific.set(nodeId, pruned);
    }
    return specific;
  }, [clusterGroups, clusterAncestorMap]);

  const bridgeNodeCount = useMemo(() => {
    let count = 0;
    for (const groups of nodeGroupMembershipMap.values()) {
      if (groups.length >= 2) count++;
    }
    return count;
  }, [nodeGroupMembershipMap]);

  const spotlightNodeSet = useMemo(() => {
    if (!clusterKindId) return null;
    if (spotlightBridgesOnly) {
      const s = new Set<string>();
      for (const [nodeId, groups] of nodeGroupMembershipMap.entries()) {
        if (groups.length >= 2) {
          s.add(nodeId);
          for (const gid of groups) s.add(gid);
        }
      }
      return s;
    }
    if (spotlightGroupIds.size === 0) return null;

    const selectedGroups = clusterGroups.filter((g) => spotlightGroupIds.has(g.groupId));
    if (selectedGroups.length === 0) return null;

    if (spotlightOverlapOnly && selectedGroups.length >= 2) {
      const s = new Set<string>();
      for (const g of selectedGroups) s.add(g.groupId);
      const groupSets = selectedGroups.map((g) => new Set(g.memberIds));
      for (const id of baseRenderedNodeIds) {
        if (groupSets.every((gs) => gs.has(id))) s.add(id);
      }
      return s;
    }

    const s = new Set<string>();
    for (const g of selectedGroups) {
      s.add(g.groupId);
      for (const mid of g.memberIds) s.add(mid);
    }
    return s;
  }, [
    clusterKindId,
    spotlightBridgesOnly,
    spotlightGroupIds,
    spotlightOverlapOnly,
    nodeGroupMembershipMap,
    clusterGroups,
    baseRenderedNodeIds,
  ]);

  // Active hovered or selected group member set (for cluster-only edge drawing)
  const activeClusterEdgeNodeSet = useMemo(() => {
    if (!clusterKindId) return null;
    const s = new Set<string>();
    const activeGids = new Set<string>(spotlightGroupIds);
    if (hoveredGroupId) activeGids.add(hoveredGroupId);
    if (activeGids.size === 0 && !spotlightBridgesOnly) return s;

    if (spotlightBridgesOnly) {
      for (const [nodeId, groups] of nodeGroupMembershipMap.entries()) {
        if (groups.length >= 2) {
          s.add(nodeId);
          for (const gid of groups) s.add(gid);
        }
      }
    }
    for (const g of clusterGroups) {
      if (activeGids.has(g.groupId)) {
        s.add(g.groupId);
        for (const mid of g.memberIds) s.add(mid);
      }
    }
    return s;
  }, [clusterKindId, spotlightGroupIds, hoveredGroupId, spotlightBridgesOnly, nodeGroupMembershipMap, clusterGroups]);

  // Final rendered node IDs: in Clusters mode, draw only members inside bubbles unless "Show others" is on
  const renderedNodeIds = useMemo(() => {
    let list = baseRenderedNodeIds;
    if (clusterKindId && !showClusterOthers && clusterMemberUniverse.size > 0) {
      list = list.filter((id) => clusterMemberUniverse.has(id));
    }
    if (isolateSpotlight && spotlightNodeSet) {
      list = list.filter((id) => spotlightNodeSet.has(id));
    }
    return list;
  }, [
    baseRenderedNodeIds,
    clusterKindId,
    showClusterOthers,
    clusterMemberUniverse,
    isolateSpotlight,
    spotlightNodeSet,
  ]);

  const hiddenClusterOthersCount = useMemo(() => {
    if (!clusterKindId || showClusterOthers || clusterMemberUniverse.size === 0) return 0;
    return baseRenderedNodeIds.filter((id) => !clusterMemberUniverse.has(id)).length;
  }, [clusterKindId, showClusterOthers, clusterMemberUniverse, baseRenderedNodeIds]);

  const renderedNodeIdSet = useMemo(() => new Set(renderedNodeIds), [renderedNodeIds]);

  const renderedLinks = useMemo(
    () => mappedLinks.filter((l) => renderedNodeIdSet.has(l.fromId) && renderedNodeIdSet.has(l.toId)),
    [mappedLinks, renderedNodeIdSet],
  );

  const renderedFieldEdges = useMemo(
    () => fieldRefEdges.filter((f) => renderedNodeIdSet.has(f.fromId) && renderedNodeIdSet.has(f.toId)),
    [fieldRefEdges, renderedNodeIdSet],
  );

  // Top 12 most connected nodes among currently rendered nodes (always labeled on Whole map)
  const top12ConnectedSet = useMemo(() => {
    const sorted = renderedNodeIds
      .slice()
      .sort((a, b) => (degreeById.get(b) ?? 0) - (degreeById.get(a) ?? 0));
    return new Set(sorted.slice(0, 12));
  }, [renderedNodeIds, degreeById]);

  // Active spatial cluster layout
  const activeClusterGroups = useMemo(() => {
    if (!clusterKindId) return [];
    const candidateGroups = clusterGroups.filter(
      (g) =>
        (!isolateSpotlight ||
          spotlightGroupIds.size === 0 ||
          spotlightGroupIds.has(g.groupId) ||
          spotlightBridgesOnly) &&
        g.memberIds.some((id) => id !== g.groupId && renderedNodeIdSet.has(id)),
    );
    const activeGroupIds = new Set(candidateGroups.map((g) => g.groupId));

    return candidateGroups
      .map((g) => ({
        groupId: g.groupId,
        memberIds: g.memberIds.filter((id) => {
          if (!renderedNodeIdSet.has(id)) return false;
          if (id === g.groupId) return true;
          const hasActiveChildContainingMember = candidateGroups.some(
            (other) =>
              other.groupId !== g.groupId &&
              activeGroupIds.has(other.groupId) &&
              clusterAncestorMap.get(other.groupId)?.has(g.groupId) &&
              other.memberIds.includes(id),
          );
          return !hasActiveChildContainingMember;
        }),
      }))
      .filter((g) => g.memberIds.length > 0);
  }, [
    clusterKindId,
    clusterGroups,
    clusterAncestorMap,
    isolateSpotlight,
    spotlightGroupIds,
    spotlightBridgesOnly,
    renderedNodeIdSet,
  ]);

  const clusterLayoutResult = useMemo(() => {
    if (!clusterKindId || activeClusterGroups.length === 0) return null;
    return computeClusteredLayout(renderedNodeIds, activeClusterGroups, allCombinedEdges);
  }, [clusterKindId, activeClusterGroups, renderedNodeIds, allCombinedEdges]);

  const renderedClusterBubblesRef = useRef<ClusterBubbleLayout[]>([]);
  const radialHopDepthRef = useRef<Map<string, number>>(new Map());
  const radialMaxHopRef = useRef<number>(0);

  // Connection finder shortest path
  const shortestPath = useMemo(() => {
    if (!pathFromId || !pathToId || pathFromId === pathToId) return null;
    return findShortestPath(index, pathFromId, pathToId, story.viewChapter, {
      hideTheories,
    });
  }, [pathFromId, pathToId, index, story.viewChapter, hideTheories]);

  const pathHighlightLinks = useMemo(() => {
    const s = new Set<string>();
    if (shortestPath) {
      for (const step of shortestPath) s.add(step.link.interval.id);
    }
    return s;
  }, [shortestPath]);

  const pathHighlightNodes = useMemo(() => {
    const s = new Set<string>();
    if (shortestPath && pathFromId && pathToId) {
      s.add(resolveNodeId(pathFromId));
      s.add(resolveNodeId(pathToId));
      for (const step of shortestPath) {
        s.add(resolveNodeId(step.link.fromId));
        s.add(resolveNodeId(step.link.toId));
      }
    }
    return s;
  }, [shortestPath, pathFromId, pathToId, resolveNodeId]);

  // Positions & Camera
  const positionsRef = useRef<Map<string, NodePos>>(new Map());
  const [camera, setCamera] = useState<ViewportCamera>(() => {
    const c = !initialFocusEntryId ? savedMindmapMem?.camera : undefined;
    if (
      c &&
      Number.isFinite(c.x) &&
      Number.isFinite(c.y) &&
      Number.isFinite(c.zoom) &&
      c.zoom >= MIN_ZOOM &&
      c.zoom <= MAX_ZOOM
    ) {
      return c;
    }
    return { x: 0, y: 0, zoom: 1 };
  });
  const cameraRef = useRef<ViewportCamera>(camera);
  cameraRef.current = camera;
  const skipInitialAutoFitRef = useRef<boolean>(
    Boolean(!initialFocusEntryId && savedMindmapMem?.camera),
  );

  // Persist Mindmap camera & selected node per story
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveStoryPageMemoryPatch(story.id, {
        mindmapCamera: {
          camera,
          selectedNodeId,
        },
      });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [story.id, camera, selectedNodeId]);

  const { size, pinchingRef } = useMapViewport(containerRef, canvasRef, setCamera);

  const animateCameraTo = useCallback(
    (target: { x: number; y: number; zoom: number }, durationOverrideMs?: number) => {
      cancelCameraMotion();
      const durationMs = durationOverrideMs ?? motionProfileRef.current.cameraFlyMs;
      const start = { ...cameraRef.current };
      const dist =
        Math.hypot(target.x - start.x, target.y - start.y) +
        Math.abs(target.zoom - start.zoom) * 160;
      if (durationMs <= 0 || dist < 1) {
        cameraRef.current = target;
        setCamera(target);
        return;
      }
      const startedAt = performance.now();
      const step = (now: number) => {
        const rawT = Math.min(1, (now - startedAt) / durationMs);
        const nextCam = interpolateCamera(start, target, rawT);
        cameraRef.current = nextCam;
        setCamera(nextCam);
        if (rawT < 1) {
          cameraAnimRafRef.current = requestAnimationFrame(step);
        } else {
          cameraAnimRafRef.current = null;
        }
      };
      cameraAnimRafRef.current = requestAnimationFrame(step);
    },
    [cancelCameraMotion],
  );

  const commitPositionsSmoothly = useCallback(
    (nextMap: Map<string, NodePos>, allowMorph = true, deferDraw = false) => {
      if (morphAnimRafRef.current !== null) {
        cancelAnimationFrame(morphAnimRafRef.current);
        morphAnimRafRef.current = null;
      }
      const durationMs = motionProfileRef.current.nodeMorphMs;
      const prevMap = positionsRef.current;
      const shouldMorph =
        allowMorph &&
        hasInitialLayoutRef.current &&
        durationMs > 0 &&
        prevMap.size > 0 &&
        nextMap.size <= 320;
      hasInitialLayoutRef.current = true;

      if (!shouldMorph) {
        positionsRef.current = nextMap;
        if (!deferDraw) {
          scheduleCanvasDraw();
        }
        return;
      }

      const fromPts = new Map<string, { x: number; y: number }>();
      for (const [id, p] of prevMap.entries()) {
        fromPts.set(id, { x: p.x, y: p.y });
      }
      const toPts = new Map<string, { x: number; y: number }>();
      for (const [id, p] of nextMap.entries()) {
        toPts.set(id, { x: p.x, y: p.y });
      }

      const startedAt = performance.now();
      const step = (now: number) => {
        const rawT = Math.min(1, (now - startedAt) / durationMs);
        const morphed = interpolateNodePositions(fromPts, toPts, rawT);
        const frameMap = new Map<string, NodePos>();
        for (const [id, targetPos] of nextMap.entries()) {
          const pt = morphed.get(id) ?? targetPos;
          frameMap.set(id, {
            ...targetPos,
            x: pt.x,
            y: pt.y,
          });
        }
        positionsRef.current = frameMap;
        drawCanvasRef.current();
        if (rawT < 1) {
          morphAnimRafRef.current = requestAnimationFrame(step);
        } else {
          positionsRef.current = nextMap;
          drawCanvasRef.current();
          morphAnimRafRef.current = null;
        }
      };
      morphAnimRafRef.current = requestAnimationFrame(step);
    },
    [scheduleCanvasDraw],
  );

  const fitCameraToNodes = useCallback(
    (nodeIds: string[], instant = false) => {
      const container = containerRef.current;
      if (!container || nodeIds.length === 0) {
        animateCameraTo({ x: 0, y: 0, zoom: 1 }, instant ? 0 : undefined);
        return;
      }
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const posMap = positionsRef.current;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let count = 0;

      for (const id of nodeIds) {
        const p = posMap.get(id);
        if (!p) continue;
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
        count++;
      }

      // Include cluster bubble bounds so group rings & labels fit cleanly inside viewport
      if (clusterLayoutResult && layoutMode === 'force') {
        for (const b of clusterLayoutResult.bubbles) {
          minX = Math.min(minX, b.cx - b.radius);
          maxX = Math.max(maxX, b.cx + b.radius);
          minY = Math.min(minY, b.cy - b.radius - 20);
          maxY = Math.max(maxY, b.cy + b.radius);
          count++;
        }
      }

      if (count === 0) return;

      const pad = 90;
      const spanX = Math.max(180, maxX - minX + pad * 2);
      const spanY = Math.max(160, maxY - minY + pad * 2);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const inspectorReserve = selectedNodeId && rect.width > 640 ? 280 : 0;
      const availW = Math.max(240, rect.width - inspectorReserve);
      const availH = Math.max(220, rect.height);
      const zoom = Math.max(MIN_ZOOM, Math.min(1.35, Math.min(availW / spanX, availH / spanY)));

      animateCameraTo(
        {
          x: -cx * zoom - (inspectorReserve ? inspectorReserve * 0.42 : 0),
          y: -cy * zoom,
          zoom,
        },
        instant ? 0 : undefined,
      );
    },
    [selectedNodeId, clusterLayoutResult, layoutMode, animateCameraTo],
  );

  const panToNode = useCallback(
    (nodeId: string, desiredZoom?: number) => {
      const p = positionsRef.current.get(nodeId);
      if (!p) return;
      const prev = cameraRef.current;
      const z = desiredZoom ?? Math.max(prev.zoom, 1.05);
      animateCameraTo({
        x: -p.x * z - 90,
        y: -p.y * z,
        zoom: z,
      });
    },
    [animateCameraTo],
  );

  const forceLayoutCacheKeyRef = useRef<string>('');
  const lastStructuralLayoutKeyRef = useRef<string>('');
  const prevRenderedNodeCountRef = useRef<number>(0);

  const applyLayout = useCallback(
    (mode: LayoutMode, forceReset = false, allowMorph = true, deferDraw = false) => {
      const spacingConfig = {
        spacingScale,
        ringGapScale,
        preventOverlap,
        staggerDenseRings,
        overlapIterations: allowMorph ? 44 : 10,
      };

      if (clusterLayoutResult && mode === 'force') {
        const rawClusterPts = new Map<string, { x: number; y: number }>();
        for (const [id, pt] of clusterLayoutResult.positions.entries()) {
          rawClusterPts.set(id, { x: pt.x * Math.max(0.85, spacingScale / 1.2), y: pt.y * Math.max(0.85, spacingScale / 1.2) });
        }
        const resolvedPts = preventOverlap
          ? resolveNodeOverlaps(rawClusterPts, {
              minDistX: 98 * spacingScale,
              minDistY: 66 * spacingScale,
              iterations: allowMorph ? 28 : 10,
            })
          : rawClusterPts;
        const nextMap = new Map(positionsRef.current);
        for (const [id, pt] of resolvedPts.entries()) {
          nextMap.set(id, { x: pt.x, y: pt.y, vx: 0, vy: 0, pinned: false });
        }
        radialHopDepthRef.current = new Map();
        radialMaxHopRef.current = 0;
        commitPositionsSmoothly(nextMap, allowMorph, deferDraw);
        return;
      }

      if (mode === 'radial') {
        const root = effectiveFocusEntryId || selectedNodeId || mostConnectedEntryId || null;
        const { positions: pts, hopDepth, maxHop } = computeAdaptiveRadialLayout(
          renderedNodeIds,
          allCombinedEdges,
          root ? resolveNodeId(root) : null,
          spacingConfig,
        );
        radialHopDepthRef.current = hopDepth;
        radialMaxHopRef.current = maxHop;
        const nextMap = new Map(positionsRef.current);
        for (const [id, pt] of pts.entries()) {
          nextMap.set(id, { x: pt.x, y: pt.y, vx: 0, vy: 0, pinned: false });
        }
        commitPositionsSmoothly(nextMap, allowMorph, deferDraw);
        return;
      }

      if (mode === 'columns') {
        const activeEntries = renderedNodeIds
          .map((id) => entriesById.get(id))
          .filter((e): e is Entry => Boolean(e));
        const pts = computeAdaptiveColumnsLayout(
          activeEntries,
          kinds,
          allCombinedEdges,
          spacingConfig,
        );
        radialHopDepthRef.current = new Map();
        radialMaxHopRef.current = 0;
        const nextMap = new Map(positionsRef.current);
        for (const [id, pt] of pts.entries()) {
          nextMap.set(id, { x: pt.x, y: pt.y, vx: 0, vy: 0, pinned: false });
        }
        commitPositionsSmoothly(nextMap, allowMorph, deferDraw);
        return;
      }

      // Whole map force-directed layout: positions are computed once across allLinkableEntries
      // so scrubbing the chapter slider reveals/hides nodes at stable coordinates in 0ms.
      const forceCacheKey = `${story.id}|${allLinkableEntries.length}|${spacingScale}|${preventOverlap}|${layouts.length}`;
      if (
        !forceReset &&
        forceLayoutCacheKeyRef.current === forceCacheKey &&
        positionsRef.current.size >= allLinkableEntries.length &&
        renderedNodeIds.every((id) => positionsRef.current.has(id))
      ) {
        return;
      }

      radialHopDepthRef.current = new Map();
      radialMaxHopRef.current = 0;
      const savedMap = new Map(
        layouts.filter((l) => l.storyId === story.id).map((l) => [l.entryId, l]),
      );
      const posMap = forceReset ? new Map<string, NodePos>() : new Map(positionsRef.current);

      const n = allLinkableEntries.length;
      allLinkableEntries.forEach((entry, idx) => {
        if (!forceReset && posMap.has(entry.id)) return;
        const saved = !forceReset ? savedMap.get(entry.id) : undefined;
        if (saved) {
          posMap.set(entry.id, { x: saved.x, y: saved.y, vx: 0, vy: 0, pinned: saved.pinned });
        } else {
          const angle = idx * 2.39996;
          const spread = (n > 60 ? 128 : 96) * spacingScale;
          const radius = 90 * spacingScale + Math.sqrt(idx + 1) * spread;
          posMap.set(entry.id, {
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius,
            vx: 0,
            vy: 0,
            pinned: false,
          });
        }
      });

      const allStoryLinks = getActiveLinks(index, Math.max(story.readingChapter, index.maxChapter));
      const allEdgesForForce = [
        ...allStoryLinks.map((l) => ({ fromId: l.fromId, toId: l.toId })),
        ...fieldRefEdges.map((f) => ({ fromId: f.fromId, toId: f.toId })),
      ];
      const ids = allLinkableEntries.map((e) => e.id);
      const iterations = n > 250 ? 25 : 95;
      const repulsionCutoff = 480 * Math.max(1, spacingScale);
      const repulsionStrength = 15500 * spacingScale * spacingScale;

      for (let iter = 0; iter < iterations; iter++) {
        for (let i = 0; i < ids.length; i++) {
          const a = posMap.get(ids[i])!;
          for (let j = i + 1; j < ids.length; j++) {
            const b = posMap.get(ids[j])!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy + 1;
            const dist = Math.sqrt(distSq);
            if (dist > repulsionCutoff) continue;
            const force = repulsionStrength / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            if (!a.pinned) {
              a.vx -= fx;
              a.vy -= fy;
            }
            if (!b.pinned) {
              b.vx += fx;
              b.vy += fy;
            }
          }
        }

        for (const lk of allEdgesForForce) {
          const a = posMap.get(lk.fromId);
          const b = posMap.get(lk.toId);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetDist = (n > 60 ? 230 : 190) * spacingScale;
          const force = (dist - targetDist) * 0.04;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!a.pinned) {
            a.vx += fx;
            a.vy += fy;
          }
          if (!b.pinned) {
            b.vx -= fx;
            b.vy -= fy;
          }
        }

        for (const id of ids) {
          const p = posMap.get(id)!;
          if (p.pinned) continue;
          p.vx = (p.vx - p.x * 0.008) * 0.78;
          p.vy = (p.vy - p.y * 0.008) * 0.78;
          p.x += Math.max(-28, Math.min(28, p.vx));
          p.y += Math.max(-28, Math.min(28, p.vy));
        }
      }

      if (preventOverlap && renderedNodeIds.length > 1) {
        const subsetPts = new Map<string, { x: number; y: number }>();
        const pinnedIds = new Set<string>();
        for (const id of renderedNodeIds) {
          const p = posMap.get(id);
          if (!p) continue;
          subsetPts.set(id, { x: p.x, y: p.y });
          if (p.pinned) pinnedIds.add(id);
        }
        const separated = resolveNodeOverlaps(subsetPts, {
          minDistX: 112 * spacingScale,
          minDistY: 74 * spacingScale,
          pinnedIds,
          iterations: 32,
        });
        for (const [id, pt] of separated.entries()) {
          const p = posMap.get(id);
          if (p && !p.pinned) {
            p.x = pt.x;
            p.y = pt.y;
          }
        }
      }

      forceLayoutCacheKeyRef.current = forceCacheKey;
      commitPositionsSmoothly(posMap, allowMorph && forceReset, deferDraw);
    },
    [
      allLinkableEntries,
      allCombinedEdges,
      clusterLayoutResult,
      commitPositionsSmoothly,
      effectiveFocusEntryId,
      entriesById,
      fieldRefEdges,
      index,
      kinds,
      layouts,
      mostConnectedEntryId,
      preventOverlap,
      renderedNodeIds,
      resolveNodeId,
      ringGapScale,
      selectedNodeId,
      spacingScale,
      staggerDenseRings,
      story.id,
      story.readingChapter,
    ],
  );

  // Recompute layout & fit cleanly when layout mode, clusters, focus entry, spacing, or visible nodes change.
  // When ONLY the chapter slider moves (structuralKey unchanged), avoid force-resetting, morph-looping, or
  // yanking the camera so chapter-by-chapter real-time scrubbing stays instant at 60fps.
  useEffect(() => {
    const spotlightSig = Array.from(spotlightGroupIds).sort().join(',');
    const structuralKey = [
      story.id,
      layoutMode,
      clusterKindId,
      clusterDepth,
      clusterEdgeMode,
      showClusterOthers ? 1 : 0,
      isolateSpotlight ? 1 : 0,
      spotlightSig,
      spotlightBridgesOnly ? 1 : 0,
      spotlightOverlapOnly ? 1 : 0,
      effectiveFocusEntryId ?? '',
      focusHops,
      hideIsolated ? 1 : 0,
      includeFieldRefs ? 1 : 0,
      spacingScale,
      ringGapScale,
      preventOverlap ? 1 : 0,
      staggerDenseRings ? 1 : 0,
    ].join('|');

    const structuralChanged = lastStructuralLayoutKeyRef.current !== structuralKey;
    const prevCount = prevRenderedNodeCountRef.current;
    lastStructuralLayoutKeyRef.current = structuralKey;
    prevRenderedNodeCountRef.current = renderedNodeIds.length;

    const isForceReset =
      structuralChanged &&
      (layoutMode !== 'force' ||
        Boolean(clusterKindId) ||
        spacingScale !== DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale ||
        preventOverlap !== DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap);

    applyLayout(layoutMode, isForceReset, structuralChanged, !structuralChanged);

    if (skipInitialAutoFitRef.current) {
      skipInitialAutoFitRef.current = false;
      return;
    }
    const shouldAutoFit = structuralChanged || (prevCount === 0 && renderedNodeIds.length > 0);
    if (!shouldAutoFit) return;

    const timer = window.setTimeout(() => {
      fitCameraToNodes(renderedNodeIds, !structuralChanged);
    }, 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    story.id,
    layoutMode,
    clusterKindId,
    clusterDepth,
    clusterEdgeMode,
    showClusterOthers,
    isolateSpotlight,
    spotlightGroupIds,
    spotlightBridgesOnly,
    spotlightOverlapOnly,
    effectiveFocusEntryId,
    focusHops,
    hideIsolated,
    includeFieldRefs,
    spacingScale,
    ringGapScale,
    preventOverlap,
    staggerDenseRings,
    renderedNodeIds.join('|'),
  ]);

  // Refit mindmap viewport smoothly when toggling fullscreen
  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitCameraToNodes(renderedNodeIds);
    }, 65);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

  // Active highlight anchor
  // Living directional edge shimmer loop while hovering a node or viewing a Path Finder chain
  const shouldRunEdgeFlow =
    motionProfile.allowAmbient &&
    motionProfile.flowCycleMs > 0 &&
    (Boolean(hoveredNodeId) || pathHighlightNodes.size > 0);

  useEffect(() => {
    if (!shouldRunEdgeFlow) return;
    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const cycle = Math.max(500, motionProfileRef.current.flowCycleMs || 1600);
      flowPhaseRef.current = (flowPhaseRef.current + (dt / cycle) * 32) % 32;
      drawCanvasRef.current();
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [shouldRunEdgeFlow]);

  const highlightAnchorId = hoveredNodeId || selectedNodeId;
  const highlightNeighborSet = useMemo(() => {
    if (!highlightAnchorId) return null;
    const s = new Set<string>([highlightAnchorId]);
    for (const lk of renderedLinks) {
      if (lk.fromId === highlightAnchorId) s.add(lk.toId);
      if (lk.toId === highlightAnchorId) s.add(lk.fromId);
    }
    for (const fe of renderedFieldEdges) {
      if (fe.fromId === highlightAnchorId) s.add(fe.toId);
      if (fe.toId === highlightAnchorId) s.add(fe.fromId);
    }
    return s;
  }, [highlightAnchorId, renderedLinks, renderedFieldEdges]);

  // Helper: node radius grows with connection count on Whole map (and slightly everywhere)
  const getNodeRadius = useCallback(
    (id: string, isSelected: boolean, isFocused: boolean, isPathNode: boolean, isHovered: boolean) => {
      const deg = degreeById.get(id) ?? 0;
      const degreeBoost = !effectiveFocusEntryId && layoutMode === 'force'
        ? Math.min(12, Math.sqrt(deg) * 2.5)
        : Math.min(5, Math.sqrt(deg) * 1.1);
      const base = 13 + degreeBoost;
      if (isSelected || isFocused || isPathNode) return base + 3.5;
      if (isHovered) return base + 2;
      return base;
    },
    [degreeById, effectiveFocusEntryId, layoutMode],
  );

  // Cached theme tokens (avoids calling getComputedStyle on every single frame)
  const themeColors = useMemo(() => {
    if (typeof document === 'undefined') {
      return {
        bgColor: '#FAF7F2',
        textColor: '#1C1917',
        mutedColor: '#78716C',
        surfaceColor: '#FFFFFF',
        borderColor: '#E7E5E4',
      };
    }
    const styles = getComputedStyle(document.documentElement);
    return {
      bgColor: styles.getPropertyValue('--canvas-bg').trim() || '#FAF7F2',
      textColor: styles.getPropertyValue('--text').trim() || '#1C1917',
      mutedColor: styles.getPropertyValue('--muted').trim() || '#78716C',
      surfaceColor: styles.getPropertyValue('--surface').trim() || '#FFFFFF',
      borderColor: styles.getPropertyValue('--border').trim() || '#E7E5E4',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeMode, themeTick]);

  // Cached color adapter per theme (O(1) lookup per node & edge instead of per-frame hex/HSL math)
  const getAdaptedColor = useMemo(() => {
    const cache = new Map<string, string>();
    return (hex: string): string => {
      let adapted = cache.get(hex);
      if (adapted === undefined) {
        adapted = adaptColorForTheme(hex, themeMode, colorVibrancy, autoDarkContrast);
        cache.set(hex, adapted);
      }
      return adapted;
    };
  }, [themeMode, colorVibrancy, autoDarkContrast]);

  // Draw Canvas (imperative callback invoked once per render effect and directly by RAF/drag/portrait callbacks)
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = size.width > 0 ? size.width : container.clientWidth;
    const height = size.height > 0 ? size.height : container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.max(1, Math.floor(width * dpr));
    const pxH = Math.max(1, Math.floor(height * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { bgColor, textColor, mutedColor, surfaceColor, borderColor } = themeColors;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);

    // Subtle dot grid via cached CanvasPattern (1 fillRect instead of 1,600+ per frame)
    const gridSpacing = Math.round(28 * camera.zoom);
    if (gridSpacing >= 12) {
      const patternKey = `${gridSpacing}|${borderColor}`;
      let pat = dotPatternCacheRef.current.key === patternKey ? dotPatternCacheRef.current.pattern : null;
      if (dotPatternCacheRef.current.key !== patternKey && typeof document !== 'undefined') {
        const tile = document.createElement('canvas');
        tile.width = gridSpacing;
        tile.height = gridSpacing;
        const tctx = tile.getContext('2d');
        if (tctx) {
          tctx.fillStyle = borderColor;
          tctx.fillRect(0, 0, 1.3, 1.3);
        }
        pat = ctx.createPattern(tile, 'repeat');
        dotPatternCacheRef.current = { key: patternKey, pattern: pat };
      }
      if (pat) {
        const offsetX = (((width / 2 + camera.x) % gridSpacing) + gridSpacing) % gridSpacing;
        const offsetY = (((height / 2 + camera.y) % gridSpacing) + gridSpacing) % gridSpacing;
        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.fillStyle = pat;
        ctx.fillRect(-offsetX, -offsetY, width + gridSpacing, height + gridSpacing);
        ctx.restore();
      }
    }

    ctx.translate(width / 2 + camera.x, height / 2 + camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    // Visible world bounds (with generous margin for labels/curves) for lossless offscreen culling
    const cullPad = 140 / Math.max(0.08, camera.zoom);
    const viewMinX = (-width / 2 - camera.x) / camera.zoom - cullPad;
    const viewMaxX = (width / 2 - camera.x) / camera.zoom + cullPad;
    const viewMinY = (-height / 2 - camera.y) / camera.zoom - cullPad;
    const viewMaxY = (height / 2 - camera.y) / camera.zoom + cullPad;

    const posMap = positionsRef.current;
    // Scale screen-constant glyphs smoothly across the expanded 5%–600% zoom range
    const invZoom = 1 / Math.max(0.08, Math.min(2.2, camera.zoom));
    const isWholeMap = !effectiveFocusEntryId && !clusterKindId && layoutMode === 'force';
    const isClusterMode = Boolean(clusterLayoutResult && layoutMode === 'force');

    // Constant screen-size font measurements (11px on screen)
    const labelFontWorld = 11 * invZoom;
    const boldLabelFontWorld = 12 * invZoom;
    const edgeLabelFontWorld = 10 * invZoom;
    const groupTitleFontWorld = 12 * invZoom;
    const colHeaderFontWorld = 13 * invZoom;

    // 0. Column headers in 'columns' layout mode (constant screen size)
    if (layoutMode === 'columns') {
      const boundsByKind = new Map<string, { minX: number; maxX: number; minY: number; count: number }>();
      for (const id of renderedNodeIds) {
        const entry = entriesById.get(id);
        const pt = posMap.get(id);
        if (!entry || !pt) continue;
        const curr = boundsByKind.get(entry.kindId) ?? {
          minX: pt.x,
          maxX: pt.x,
          minY: pt.y,
          count: 0,
        };
        curr.minX = Math.min(curr.minX, pt.x);
        curr.maxX = Math.max(curr.maxX, pt.x);
        curr.minY = Math.min(curr.minY, pt.y);
        curr.count += 1;
        boundsByKind.set(entry.kindId, curr);
      }
      for (const [kindId, b] of boundsByKind.entries()) {
        const k = kindsById.get(kindId);
        if (!k) continue;
        const cx = (b.minX + b.maxX) / 2;
        ctx.save();
        ctx.font = `700 ${colHeaderFontWorld}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = k.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${k.sigil} ${k.plural} (${b.count})`, cx, b.minY - 28 * invZoom);
        ctx.restore();
      }
    }

    // 1. Cluster Bubbles + Multi-Group Bridge Tethers
    const drawnBubbles: ClusterBubbleLayout[] = [];
    const bubbleByGroupId = new Map<string, ClusterBubbleLayout>();
    const hasSpotlight = Boolean(spotlightNodeSet && !isolateSpotlight);

    if (isClusterMode && clusterLayoutResult) {
      for (const b of clusterLayoutResult.bubbles) {
        const grpEntry = entriesById.get(b.groupId);
        if (!grpEntry) continue;
        const gk = kindsById.get(grpEntry.kindId);
        const col = gk?.color ?? '#4F46E5';
        const isGroupHovered = hoveredGroupId === b.groupId;
        const isGroupSpotlit =
          spotlightGroupIds.has(b.groupId) ||
          isGroupHovered ||
          (spotlightBridgesOnly &&
            clusterLayoutResult.bridgeNodes.some((bn) => bn.groupIds.includes(b.groupId)));
        const bubbleAlpha = hasSpotlight ? (isGroupSpotlit ? 1 : 0.25) : 1;

        drawnBubbles.push(b);
        bubbleByGroupId.set(b.groupId, b);

        ctx.save();
        ctx.globalAlpha = bubbleAlpha;
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = isGroupSpotlit ? `${col}22` : `${col}12`;
        ctx.fill();
        ctx.setLineDash(isGroupSpotlit ? [] : [6 * invZoom, 5 * invZoom]);
        ctx.strokeStyle = isGroupSpotlit ? col : `${col}78`;
        ctx.lineWidth = (isGroupSpotlit ? 2.2 : 1.4) * invZoom;
        ctx.stroke();

        // Group name at constant screen size
        const memberCount = Math.max(0, b.allMemberIds.filter((id) => id !== b.groupId).length);
        const titleText = `${grpEntry.name} (${memberCount})`;
        ctx.setLineDash([]);
        ctx.font = `700 ${groupTitleFontWorld}px "Plus Jakarta Sans", sans-serif`;
        const tw = ctx.measureText(titleText).width;
        const padX = 6 * invZoom;
        const boxH = 18 * invZoom;
        ctx.fillStyle = `${bgColor}EE`;
        ctx.fillRect(b.cx - tw / 2 - padX, b.cy - b.radius - boxH * 0.65, tw + padX * 2, boxH);
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(titleText, b.cx, b.cy - b.radius - boxH * 0.15);
        ctx.restore();
      }

      // Draw subtle bridge tethers for multi-group nodes
      for (const bn of clusterLayoutResult.bridgeNodes) {
        const pt = posMap.get(bn.nodeId);
        if (!pt) continue;
        const isBridgeSpotlit = !hasSpotlight || (spotlightNodeSet?.has(bn.nodeId) ?? false);
        for (const gid of bn.groupIds) {
          const b = bubbleByGroupId.get(gid);
          const grpEntry = entriesById.get(gid);
          if (!b || !grpEntry) continue;
          const gk = kindsById.get(grpEntry.kindId);
          const col = gk?.color ?? '#4F46E5';
          const angle = Math.atan2(pt.y - b.cy, pt.x - b.cx);
          const edgeX = b.cx + Math.cos(angle) * b.radius;
          const edgeY = b.cy + Math.sin(angle) * b.radius;

          ctx.save();
          ctx.globalAlpha = isBridgeSpotlit ? 0.5 : 0.1;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.4 * invZoom;
          ctx.setLineDash([4 * invZoom, 4 * invZoom]);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(edgeX, edgeY);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    renderedClusterBubblesRef.current = drawnBubbles;

    // 2. Count parallel edges per node pair
    const pairTotals = new Map<string, number>();
    const pairSeen = new Map<string, number>();
    const pairKey = (u: string, v: string) => (u < v ? `${u}::${v}` : `${v}::${u}`);

    const visibleRelationEdges = renderedLinks.filter((lk) => {
      const rel = relsById.get(lk.relationTypeId);
      if (!rel) return false;
      if (
        clusterKindId &&
        clusterEdgeMode !== 'show' &&
        (lk.relationTypeId === story.roleMap.membership || rel.hierarchy) &&
        (clusteredGroupIdSet.has(lk.toId) || clusteredGroupIdSet.has(lk.fromId))
      ) {
        return false;
      }
      if (
        clusterKindId &&
        clusterEdgeMode === 'bubble_only' &&
        (clusteredGroupIdSet.has(lk.fromId) || clusteredGroupIdSet.has(lk.toId))
      ) {
        return false;
      }
      return true;
    });

    for (const lk of visibleRelationEdges) {
      const k = pairKey(lk.fromId, lk.toId);
      pairTotals.set(k, (pairTotals.get(k) ?? 0) + 1);
    }
    for (const fe of renderedFieldEdges) {
      const k = pairKey(fe.fromId, fe.toId);
      pairTotals.set(k, (pairTotals.get(k) ?? 0) + 1);
    }

    const hasPath = pathHighlightLinks.size > 0;
    const hasAnchor = Boolean(highlightAnchorId);

    const drawCurvedEdge = (
      fromId: string,
      toId: string,
      color: string,
      label: string,
      opts: {
        directed: boolean;
        lineStyle: 'solid' | 'dashed' | 'dotted';
        isPathEdge: boolean;
        isAnchorEdge: boolean;
        suspected?: boolean;
      },
    ) => {
      // In Clusters mode: draw edges ONLY for hovered/selected group, hovered/selected node, or path
      if (isClusterMode && !opts.isPathEdge && !opts.isAnchorEdge) {
        const groupActive =
          activeClusterEdgeNodeSet &&
          activeClusterEdgeNodeSet.size > 0 &&
          (activeClusterEdgeNodeSet.has(fromId) || activeClusterEdgeNodeSet.has(toId));
        if (!groupActive) return;
      }

      const a = posMap.get(fromId);
      const b = posMap.get(toId);
      if (!a || !b) return;

      const k = pairKey(fromId, toId);
      const total = pairTotals.get(k) ?? 1;
      const idx = pairSeen.get(k) ?? 0;
      pairSeen.set(k, idx + 1);

      if (
        (a.x < viewMinX && b.x < viewMinX) ||
        (a.x > viewMaxX && b.x > viewMaxX) ||
        (a.y < viewMinY && b.y < viewMinY) ||
        (a.y > viewMaxY && b.y > viewMaxY)
      ) {
        return;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const curveOffset = total > 1 ? (idx - (total - 1) / 2) * 28 : 0;
      const cx = (a.x + b.x) / 2 + nx * curveOffset;
      const cy = (a.y + b.y) / 2 + ny * curveOffset;

      const inSpotlightEdge =
        !hasSpotlight ||
        ((spotlightNodeSet?.has(fromId) ?? false) && (spotlightNodeSet?.has(toId) ?? false));

      let alpha: number;
      if (hasPath) {
        alpha = opts.isPathEdge ? 1 : 0.1;
      } else if (hasSpotlight && !inSpotlightEdge) {
        alpha = 0.08;
      } else if (hasAnchor) {
        alpha = opts.isAnchorEdge ? 1 : 0.1;
      } else if (isWholeMap) {
        // Whole map: 18% opacity by default, full only for hovered/selected
        alpha = 0.18;
      } else {
        alpha = opts.suspected ? 0.45 : 0.72;
      }

      if (
        fogMode === 'dim' &&
        (!isEntryDiscoveredAt(index, fromId, story.viewChapter) ||
          !isEntryDiscoveredAt(index, toId, story.viewChapter))
      ) {
        alpha = Math.min(alpha, 0.14);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = (opts.isPathEdge ? 2.8 : opts.isAnchorEdge ? 2.2 : 1.35) * Math.min(1.6, Math.max(0.75, invZoom * 0.85));
      if (opts.lineStyle === 'dashed' || opts.suspected) {
        ctx.setLineDash([6 * invZoom, 4 * invZoom]);
      } else if (opts.lineStyle === 'dotted') {
        ctx.setLineDash([2 * invZoom, 4 * invZoom]);
      }

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (curveOffset !== 0) {
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      } else {
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Living directional pulse shimmer on highlighted hovered/path edges
      if (
        motionProfileRef.current.allowAmbient &&
        motionProfileRef.current.flowCycleMs > 0 &&
        (opts.isPathEdge || (opts.isAnchorEdge && Boolean(hoveredNodeId)))
      ) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha * 0.92);
        ctx.strokeStyle = opts.isPathEdge ? '#FFFFFF' : color;
        ctx.lineWidth = (opts.isPathEdge ? 2.1 : 1.7) * Math.min(1.5, Math.max(0.75, invZoom * 0.8));
        ctx.setLineDash([7 * invZoom, 14 * invZoom]);
        ctx.lineDashOffset = -flowPhaseRef.current * invZoom;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (curveOffset !== 0) {
          ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        } else {
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (opts.directed) {
        const angle = Math.atan2(b.y - cy, b.x - cx);
        const targetR = getNodeRadius(
          toId,
          selectedNodeId === toId,
          effectiveFocusEntryId === toId,
          pathHighlightNodes.has(toId),
          hoveredNodeId === toId,
        );
        const r = targetR + 3;
        const tipX = b.x - Math.cos(angle) * r;
        const tipY = b.y - Math.sin(angle) * r;
        const arrowLen = Math.min(11, 7 * Math.max(0.85, invZoom * 0.75));
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - arrowLen * Math.cos(angle - 0.42), tipY - arrowLen * Math.sin(angle - 0.42));
        ctx.lineTo(tipX - arrowLen * Math.cos(angle + 0.42), tipY - arrowLen * Math.sin(angle + 0.42));
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      }

      const shouldShowLabel =
        opts.isPathEdge ||
        opts.isAnchorEdge ||
        (showEdgeLabels && (!hasAnchor || opts.isAnchorEdge) && inSpotlightEdge) ||
        (camera.zoom >= 1.25 && renderedNodeIds.length <= 45 && inSpotlightEdge && !isWholeMap);

      if (shouldShowLabel && label) {
        const lx = curveOffset !== 0 ? 0.25 * a.x + 0.5 * cx + 0.25 * b.x : (a.x + b.x) / 2;
        const ly = curveOffset !== 0 ? 0.25 * a.y + 0.5 * cy + 0.25 * b.y : (a.y + b.y) / 2;
        ctx.font = `500 ${edgeLabelFontWorld}px "Plus Jakarta Sans", sans-serif`;
        const tw = ctx.measureText(label).width;
        const padX = 3 * invZoom;
        const boxH = 13 * invZoom;
        ctx.fillStyle = bgColor;
        ctx.fillRect(lx - tw / 2 - padX, ly - boxH / 2, tw + padX * 2, boxH);
        ctx.fillStyle = opts.isPathEdge || opts.isAnchorEdge ? textColor : mutedColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx, ly);
      }

      ctx.restore();
    };

    // Draw field-ref and relation edges only when Links toggle is ON
    if (showLinks) {
      // Draw field-ref edges first
      for (const fe of renderedFieldEdges) {
        const isAnchorEdge =
          Boolean(highlightAnchorId) &&
          (fe.fromId === highlightAnchorId || fe.toId === highlightAnchorId);
        const adaptedFieldColor = getAdaptedColor(fe.color);
        drawCurvedEdge(fe.fromId, fe.toId, adaptedFieldColor, fe.fieldLabel, {
          directed: true,
          lineStyle: 'dotted',
          isPathEdge: false,
          isAnchorEdge,
        });
      }

      // Draw relation edges
      for (const lk of visibleRelationEdges) {
        const rel = relsById.get(lk.relationTypeId)!;
        const isPathEdge = pathHighlightLinks.has(lk.interval.id);
        const isAnchorEdge =
          Boolean(highlightAnchorId) &&
          (lk.fromId === highlightAnchorId || lk.toId === highlightAnchorId);
        const adaptedRelColor = getAdaptedColor(rel.color);
        drawCurvedEdge(lk.fromId, lk.toId, adaptedRelColor, lk.role ? lk.role : rel.name, {
          directed: rel.directed,
          lineStyle: rel.lineStyle,
          isPathEdge,
          isAnchorEdge,
          suspected: lk.certainty === 'suspected',
        });
      }
    }

    // 3. Draw Nodes first, then Labels in a dedicated collision-checked pass (constant screen size!)
    const nodesToLabel: Array<{
      id: string;
      entry: Entry;
      pos: NodePos;
      radius: number;
      alpha: number;
      priority: number;
      forceShow: boolean;
      bold: boolean;
    }> = [];

    const maxHop = radialMaxHopRef.current;
    const hideOuterRingLabels =
      layoutMode === 'radial' && Boolean(effectiveFocusEntryId) && renderedNodeIds.length > 40 && maxHop >= 2;

    for (const id of renderedNodeIds) {
      if (clusterKindId && clusterEdgeMode === 'bubble_only' && clusteredGroupIdSet.has(id)) {
        continue;
      }
      const entry = entriesById.get(id);
      const pos = posMap.get(id);
      if (!entry || !pos) continue;
      if (pos.x < viewMinX || pos.x > viewMaxX || pos.y < viewMinY || pos.y > viewMaxY) {
        continue;
      }
      const kind = kindsById.get(entry.kindId);
      if (!kind) continue;

      const isPathNode = pathHighlightNodes.has(id);
      const isFocused = effectiveFocusEntryId === id;
      const isSelected = selectedNodeId === id;
      const isHovered = hoveredNodeId === id;
      const isNeighbor = highlightNeighborSet ? highlightNeighborSet.has(id) : true;
      const inSpotlight = !hasSpotlight || (spotlightNodeSet?.has(id) ?? false);
      const bridgeGroups = clusterKindId ? nodeGroupMembershipMap.get(id) : undefined;
      const isBridge = Boolean(bridgeGroups && bridgeGroups.length >= 2);
      const radius = getNodeRadius(id, isSelected, isFocused, isPathNode, isHovered);

      let alpha = 1;
      if (hasPath) alpha = isPathNode ? 1 : 0.2;
      else if (hasSpotlight && !inSpotlight) alpha = 0.14;
      else if (hasAnchor) alpha = isNeighbor ? 1 : 0.22;

      if (fogMode === 'dim' && !isEntryDiscoveredAt(index, id, story.viewChapter)) {
        alpha = Math.min(alpha, 0.28);
      }

      ctx.save();
      ctx.globalAlpha = alpha;

      const adaptedKindColor = getAdaptedColor(kind.color);

      if (isPathNode || isFocused || isSelected || isHovered) {
        drawNodeShape(ctx, kind.shape, pos.x, pos.y, radius + 5);
        ctx.fillStyle = `${adaptedKindColor}30`;
        ctx.fill();
      }

      const nodeSnap = snapshotsById.get(id);
      const nodeMedia = nodeSnap?.pictureId ? mediaById.get(nodeSnap.pictureId) ?? null : null;
      const cachedPortrait =
        nodeMedia && kind.allowPortrait !== false && kind.showPortraitOnMindmap !== false
          ? portraitCacheRef.current.get(nodeMedia.id)
          : null;

      drawNodeShape(ctx, kind.shape, pos.x, pos.y, radius);
      ctx.fillStyle = surfaceColor;
      ctx.fill();

      if (cachedPortrait?.ready && nodeMedia) {
        ctx.save();
        drawNodeShape(ctx, kind.shape, pos.x, pos.y, radius);
        ctx.clip();
        drawCoverImage(
          ctx,
          cachedPortrait.img,
          pos.x - radius,
          pos.y - radius,
          radius * 2,
          radius * 2,
          nodeMedia.focalX ?? 50,
          nodeMedia.focalY ?? 50,
        );
        ctx.restore();
      } else {
        const initials = entry.name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('');
        ctx.font = `700 ${Math.max(9.5, radius * 0.62)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = adaptedKindColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, pos.x, pos.y);
      }

      drawNodeShape(ctx, kind.shape, pos.x, pos.y, radius);
      ctx.lineWidth = isSelected || isPathNode || isFocused ? 3.2 : isBridge ? 2.6 : 2.2;
      ctx.strokeStyle = adaptedKindColor;
      ctx.stroke();

      if (isBridge && bridgeGroups) {
        const bx = pos.x + radius * 0.78;
        const by = pos.y - radius * 0.78;
        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = '#4F46E5';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = surfaceColor;
        ctx.stroke();
        ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(bridgeGroups.length), bx, by + 0.5);
      }

      ctx.restore();

      // Determine label eligibility using clean zoomed-out cluster & whole-map LOD
      const deg = degreeById.get(id) ?? 0;
      const isTop12 = top12ConnectedSet.has(id);
      const nodeHop = radialHopDepthRef.current.get(id) ?? 0;
      const isOuterRing = hideOuterRingLabels && nodeHop === maxHop;
      const isInCluster = Boolean(isClusterMode && clusterMemberUniverse.has(id));

      const { eligible, forceShow } = resolveMindmapNodeLabelVisibility({
        zoom: camera.zoom,
        isWholeMap,
        isClusterMode,
        isInCluster,
        inSpotlight,
        isOuterRing,
        isTop12,
        isHovered,
        isSelected,
        isFocused,
        isPathNode,
        hasAnchor,
        isNeighbor,
      });

      if (eligible) {
        const priority =
          (isHovered ? 1_000_000 : 0) +
          (isSelected || isFocused ? 500_000 : 0) +
          (isPathNode ? 250_000 : 0) +
          (isTop12 && isWholeMap ? 100_000 : 0) +
          deg * 10;
        nodesToLabel.push({
          id,
          entry,
          pos,
          radius,
          alpha,
          priority,
          forceShow,
          bold: isSelected || isFocused || isHovered || (isWholeMap && isTop12),
        });
      }
    }

    // 4. Draw labels sorted by priority with screen-space overlap avoidance at constant 11px screen size
    nodesToLabel.sort((a, b) => b.priority - a.priority);
    const placedRects: ScreenRect[] = [];

    const labelWidthCache = labelWidthCacheRef.current;
    for (const item of nodesToLabel) {
      const fontWorld = item.bold ? boldLabelFontWorld : labelFontWorld;
      const cacheKey = `${item.bold ? 'b' : 'n'}:${item.entry.name}`;
      let baseW12 = labelWidthCache.get(cacheKey);
      if (baseW12 === undefined) {
        ctx.font = `${item.bold ? 700 : 600} 12px "Plus Jakarta Sans", sans-serif`;
        baseW12 = ctx.measureText(item.entry.name).width;
        if (labelWidthCache.size > 1500) labelWidthCache.clear();
        labelWidthCache.set(cacheKey, baseW12);
      }
      const twWorld = baseW12 * (fontWorld / 12);
      const padXWorld = 4 * invZoom;
      const boxHWorld = 15 * invZoom;
      const topWorld = item.pos.y + item.radius + 3 * invZoom;

      // Project label rect to screen pixels for accurate overlap checks
      const screenCx = width / 2 + camera.x + item.pos.x * camera.zoom;
      const screenTop = height / 2 + camera.y + topWorld * camera.zoom;
      const screenHalfW = ((twWorld + padXWorld * 2) * camera.zoom) / 2 + 2;
      const screenH = boxHWorld * camera.zoom + 2;

      const candidateRect: ScreenRect = {
        x1: screenCx - screenHalfW,
        y1: screenTop,
        x2: screenCx + screenHalfW,
        y2: screenTop + screenH,
      };

      if (!item.forceShow && placedRects.some((r) => rectsOverlap(r, candidateRect))) {
        continue;
      }
      placedRects.push(candidateRect);

      ctx.save();
      ctx.globalAlpha = item.alpha;
      ctx.font = `${item.bold ? 700 : 600} ${fontWorld}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = `${bgColor}E6`;
      ctx.fillRect(
        item.pos.x - twWorld / 2 - padXWorld,
        topWorld,
        twWorld + padXWorld * 2,
        boxHWorld,
      );
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.entry.name, item.pos.x, topWorld + boxHWorld / 2);
      ctx.restore();
    }

    ctx.restore();
  }, [
    themeColors,
    getAdaptedColor,
    camera,
    layoutMode,
    renderedNodeIds,
    renderedLinks,
    renderedFieldEdges,
    entriesById,
    kindsById,
    relsById,
    snapshotsById,
    mediaById,
    effectiveFocusEntryId,
    selectedNodeId,
    hoveredNodeId,
    hoveredGroupId,
    highlightAnchorId,
    highlightNeighborSet,
    clusterLayoutResult,
    clusterKindId,
    clusterEdgeMode,
    clusteredGroupIdSet,
    activeClusterEdgeNodeSet,
    spotlightNodeSet,
    spotlightGroupIds,
    spotlightBridgesOnly,
    isolateSpotlight,
    nodeGroupMembershipMap,
    story.roleMap.membership,
    story.viewChapter,
    fogMode,
    index,
    pathHighlightLinks,
    pathHighlightNodes,
    showLinks,
    showEdgeLabels,
    degreeById,
    top12ConnectedSet,
    getNodeRadius,
    size,
  ]);

  drawCanvasRef.current = drawCanvas;

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // Pointer interactions
  const interactionRef = useRef<{
    mode: 'none' | 'pan' | 'dragNode';
    nodeId: string | null;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({
    mode: 'none',
    nodeId: null,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
  });

  // Unified multi-pointer tracking for silky smooth 1-finger pan/drag AND 2-finger pinch
  // with exact midpoint anchoring and zero-jump 2->1 finger handoff.
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const pinchGestureRef = useRef<{
    startCam: ViewportCamera;
    startMid: Point2D;
    startDist: number;
  } | null>(null);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const cam = cameraRef.current;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - rect.width / 2 - cam.x) / cam.zoom,
      y: (sy - rect.height / 2 - cam.y) / cam.zoom,
    };
  };

  const hitTestNode = (wx: number, wy: number): string | null => {
    const posMap = positionsRef.current;
    const cam = cameraRef.current;
    for (let i = renderedNodeIds.length - 1; i >= 0; i--) {
      const id = renderedNodeIds[i];
      if (clusterKindId && clusterEdgeMode === 'bubble_only' && clusteredGroupIdSet.has(id)) continue;
      const p = posMap.get(id);
      if (!p) continue;
      const r = getNodeRadius(id, false, false, false, false);
      if (Math.hypot(wx - p.x, wy - p.y) <= Math.max(r + 6, 15 / Math.max(0.12, cam.zoom))) return id;
    }
    return null;
  };

  const hitTestBubble = (wx: number, wy: number): string | null => {
    const hit = renderedClusterBubblesRef.current.find(
      (b) => Math.hypot(wx - b.cx, wy - b.cy) <= b.radius,
    );
    return hit ? hit.groupId : null;
  };

  const startPinchFromPointers = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    const p1 = clientToViewportCenter(pts[0].x, pts[0].y, rect);
    const p2 = clientToViewportCenter(pts[1].x, pts[1].y, rect);
    pinchingRef.current = true;
    pinchGestureRef.current = {
      startCam: { ...cameraRef.current },
      startMid: getMidpoint(p1, p2),
      startDist: getDistance(p1, p2),
    };
    interactionRef.current.mode = 'none';
    interactionRef.current.nodeId = null;
    interactionRef.current.moved = true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelCameraMotion();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture support
    }

    if (activePointersRef.current.size >= 2) {
      startPinchFromPointers();
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY);
    const hitId = hitTestNode(world.x, world.y);
    const cam = cameraRef.current;
    panVelocityRef.current = {
      vx: 0,
      vy: 0,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
    };
    interactionRef.current = {
      mode: hitId && !panOnlyMode ? 'dragNode' : 'pan',
      nodeId: hitId,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cam.x,
      camStartY: cam.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch zoom + simultaneous pan anchored cleanly to finger midpoint
    if (activePointersRef.current.size >= 2) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!pinchGestureRef.current) {
        startPinchFromPointers();
        return;
      }
      const pts = Array.from(activePointersRef.current.values());
      const rect = canvas.getBoundingClientRect();
      const p1 = clientToViewportCenter(pts[0].x, pts[0].y, rect);
      const p2 = clientToViewportCenter(pts[1].x, pts[1].y, rect);
      const nextCam = computePinchCamera(
        pinchGestureRef.current.startCam,
        pinchGestureRef.current.startMid,
        pinchGestureRef.current.startDist,
        getMidpoint(p1, p2),
        getDistance(p1, p2),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      cameraRef.current = nextCam;
      setCamera(nextCam);
      return;
    }

    const st = interactionRef.current;
    if (pinchingRef.current) return;
    if (st.mode === 'none') {
      if (e.pointerType === 'mouse') {
        const world = screenToWorld(e.clientX, e.clientY);
        const hit = hitTestNode(world.x, world.y);
        if (hit !== hoveredNodeId) setHoveredNodeId(hit);
        if (clusterKindId) {
          const bHit = hitTestBubble(world.x, world.y);
          if (bHit !== hoveredGroupId) setHoveredGroupId(bHit);
        } else if (hoveredGroupId !== null) {
          setHoveredGroupId(null);
        }
      }
      return;
    }
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 4) st.moved = true;

    if (st.mode === 'pan') {
      const now = performance.now();
      const pv = panVelocityRef.current;
      const dt = Math.max(4, now - pv.lastTime);
      const instVx = ((e.clientX - pv.lastX) / dt) * 16.667;
      const instVy = ((e.clientY - pv.lastY) / dt) * 16.667;
      pv.vx = pv.vx * 0.45 + instVx * 0.55;
      pv.vy = pv.vy * 0.45 + instVy * 0.55;
      pv.lastX = e.clientX;
      pv.lastY = e.clientY;
      pv.lastTime = now;

      const nextCam = {
        ...cameraRef.current,
        x: st.camStartX + dx,
        y: st.camStartY + dy,
      };
      cameraRef.current = nextCam;
      setCamera(nextCam);
    } else if (st.mode === 'dragNode' && st.nodeId) {
      const world = screenToWorld(e.clientX, e.clientY);
      const pos = positionsRef.current.get(st.nodeId);
      if (pos) {
        pos.x = world.x;
        pos.y = world.y;
        pos.pinned = true;
        scheduleCanvasDraw();
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer was not captured
    }

    // Smooth 2->1 finger handoff: re-anchor pan directly to the remaining finger with ZERO jump
    if (pinchingRef.current) {
      if (activePointersRef.current.size >= 2) {
        startPinchFromPointers();
        return;
      }
      pinchingRef.current = false;
      pinchGestureRef.current = null;
      if (activePointersRef.current.size === 1) {
        const remaining = Array.from(activePointersRef.current.values())[0];
        const anchor = createPanAnchor(remaining, cameraRef.current);
        interactionRef.current = {
          mode: 'pan',
          nodeId: null,
          startX: anchor.startX,
          startY: anchor.startY,
          camStartX: anchor.origX,
          camStartY: anchor.origY,
          moved: true,
        };
      } else {
        interactionRef.current.mode = 'none';
        interactionRef.current.nodeId = null;
      }
      return;
    }

    const st = interactionRef.current;
    if (!cancelled) {
      if (st.mode === 'dragNode' && st.nodeId) {
        if (!st.moved) {
          if (connectSourceId && connectSourceId !== st.nodeId && organicActions) {
            const srcEntry = entriesById.get(connectSourceId);
            const tgtEntry = entriesById.get(st.nodeId);
            const srcKind = srcEntry ? kindsById.get(srcEntry.kindId) : null;
            const tgtKind = tgtEntry ? kindsById.get(tgtEntry.kindId) : null;
            const intent = inferOrganicIntentFromKinds(srcKind, tgtKind, {
              allKinds: kinds,
              story,
              relationTypes,
            });
            setOrganicConnect({ sourceId: connectSourceId, targetId: st.nodeId, intent });
            setConnectSourceId(null);
          } else {
            setSelectedNodeId(st.nodeId);
          }
        } else {
          const pos = positionsRef.current.get(st.nodeId);
          if (pos) {
            onSaveLayoutPositions([
              {
                storyId: story.id,
                entryId: st.nodeId,
                x: pos.x,
                y: pos.y,
                pinned: true,
              },
            ]);
          }
        }
      } else if (st.mode === 'pan' && st.moved) {
        // Gentle kinetic pan inertia on release when Canvas Physics is enabled
        const mp = motionProfileRef.current;
        const pv = panVelocityRef.current;
        const staleMs = performance.now() - pv.lastTime;
        if (
          mp.allowCanvasPhysics &&
          mp.inertiaFriction > 0 &&
          staleMs < 90 &&
          Math.hypot(pv.vx, pv.vy) > mp.inertiaMinVelocity * 3
        ) {
          let vx = Math.max(-42, Math.min(42, pv.vx));
          let vy = Math.max(-42, Math.min(42, pv.vy));
          let prevTime = performance.now();
          const glide = (now: number) => {
            const dt = Math.min(48, now - prevTime);
            prevTime = now;
            const stepped = stepInertiaVelocity(
              vx,
              vy,
              dt,
              motionProfileRef.current.inertiaFriction,
              motionProfileRef.current.inertiaMinVelocity,
            );
            if (stepped.done) {
              inertiaRafRef.current = null;
              return;
            }
            vx = stepped.vx;
            vy = stepped.vy;
            const nextCam = {
              ...cameraRef.current,
              x: cameraRef.current.x + stepped.dx,
              y: cameraRef.current.y + stepped.dy,
            };
            cameraRef.current = nextCam;
            setCamera(nextCam);
            inertiaRafRef.current = requestAnimationFrame(glide);
          };
          inertiaRafRef.current = requestAnimationFrame(glide);
        }
      } else if (st.mode === 'pan' && !st.moved) {
        if (st.nodeId) {
          if (connectSourceId && connectSourceId !== st.nodeId && organicActions) {
            const srcEntry = entriesById.get(connectSourceId);
            const tgtEntry = entriesById.get(st.nodeId);
            const srcKind = srcEntry ? kindsById.get(srcEntry.kindId) : null;
            const tgtKind = tgtEntry ? kindsById.get(tgtEntry.kindId) : null;
            const intent = inferOrganicIntentFromKinds(srcKind, tgtKind, {
              allKinds: kinds,
              story,
              relationTypes,
            });
            setOrganicConnect({ sourceId: connectSourceId, targetId: st.nodeId, intent });
            setConnectSourceId(null);
          } else {
            setSelectedNodeId(st.nodeId);
          }
        } else {
          const world = screenToWorld(e.clientX, e.clientY);
          const hitGroupId = hitTestBubble(world.x, world.y);
          if (hitGroupId) {
            setSpotlightBridgesOnly(false);
            setSpotlightGroupIds((prev) => {
              const next = new Set(prev);
              if (next.has(hitGroupId) && next.size === 1) {
                next.clear();
              } else {
                next.clear();
                next.add(hitGroupId);
              }
              return next;
            });
          } else {
            setSelectedNodeId(null);
          }
        }
      }
    }
    interactionRef.current.mode = 'none';
    interactionRef.current.nodeId = null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    finishPointer(e, false);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    finishPointer(e, true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    const hitId = hitTestNode(world.x, world.y);
    if (hitId) {
      patchPrefs({ focusEntryId: hitId, layoutMode: 'radial', clusterKindId: '' });
      setSelectedNodeId(hitId);
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${story.name.toLowerCase().replace(/\s+/g, '-')}-map-ch${story.viewChapter}.png`;
    a.click();
  };

  // Selected node inspector data
  const selectedSnapshot = selectedNodeId ? snapshotsById.get(selectedNodeId) ?? null : null;
  const selectedConnections = useMemo(() => {
    if (!selectedNodeId) return [];
    const items: Array<{
      key: string;
      otherId: string;
      otherName: string;
      otherKind: Kind | undefined;
      verb: string;
      role?: string;
      color: string;
      isFieldRef?: boolean;
    }> = [];

    for (const lk of mappedLinks) {
      if (lk.fromId !== selectedNodeId && lk.toId !== selectedNodeId) continue;
      const rel = relsById.get(lk.relationTypeId);
      const forward = lk.fromId === selectedNodeId;
      const otherId = forward ? lk.toId : lk.fromId;
      const other = entriesById.get(otherId);
      if (!other || !rel) continue;
      items.push({
        key: `${lk.interval.id}_${forward ? 'o' : 'i'}`,
        otherId,
        otherName: other.name,
        otherKind: kindsById.get(other.kindId),
        verb: forward ? rel.name : rel.reverseName || rel.name,
        role: lk.role,
        color: rel.color,
      });
    }
    for (const fe of fieldRefEdges) {
      if (fe.fromId !== selectedNodeId && fe.toId !== selectedNodeId) continue;
      const forward = fe.fromId === selectedNodeId;
      const otherId = forward ? fe.toId : fe.fromId;
      const other = entriesById.get(otherId);
      if (!other) continue;
      items.push({
        key: fe.id,
        otherId,
        otherName: other.name,
        otherKind: kindsById.get(other.kindId),
        verb: forward ? fe.fieldLabel : `via ${fe.fieldLabel}`,
        color: fe.color,
        isFieldRef: true,
      });
    }
    return items;
  }, [selectedNodeId, mappedLinks, fieldRefEdges, relsById, entriesById, kindsById]);

  const comboItems = useMemo(() => {
    return visibleSnapshots
      .filter((x) => x.kind.linkable)
      .map((x) => ({
        id: x.entry.id,
        name: x.entry.name,
        aliases: x.aliases.map((al) => al.name),
        kindId: x.entry.kindId,
        kindName: x.kind.name,
        sigil: x.kind.sigil,
        color: x.kind.color,
        degree: degreeById.get(x.entry.id) ?? 0,
      }));
  }, [visibleSnapshots, degreeById]);

  const groupKinds = kinds.filter((k) => k.isGroup);
  const selectedPos = selectedNodeId ? positionsRef.current.get(selectedNodeId) : null;

  const togglePanel = (target: FloatingPanel) => {
    setOpenPanel((curr) => (curr === target ? 'none' : target));
    setMoreMenuOpen(false);
  };

  const toggleHiddenKind = (kindId: string) => {
    patchPrefs((prev) => {
      const exists = prev.hiddenKindIds.includes(kindId);
      return {
        ...prev,
        hiddenKindIds: exists
          ? prev.hiddenKindIds.filter((id) => id !== kindId)
          : [...prev.hiddenKindIds, kindId],
      };
    });
  };

  const toggleHiddenRel = (relId: string) => {
    patchPrefs((prev) => {
      const exists = prev.hiddenRelIds.includes(relId);
      return {
        ...prev,
        hiddenRelIds: exists
          ? prev.hiddenRelIds.filter((id) => id !== relId)
          : [...prev.hiddenRelIds, relId],
      };
    });
  };

  const selectLayoutMode = (mode: LayoutMode) => {
    if (mode === 'force') {
      // "Whole map" clears focus
      patchPrefs({ layoutMode: 'force', focusEntryId: null });
    } else if (mode === 'radial') {
      const nextFocus = effectiveFocusEntryId || selectedNodeId || mostConnectedEntryId;
      patchPrefs({
        layoutMode: 'radial',
        focusEntryId: nextFocus,
        clusterKindId: '',
      });
    } else {
      patchPrefs({ layoutMode: 'columns', clusterKindId: '' });
    }
  };

  const eligibleClusterGroups = useMemo(
    () =>
      clusterGroups.filter(
        (g) => g.memberIds.some((id) => id !== g.groupId) || spotlightGroupIds.has(g.groupId),
      ),
    [clusterGroups, spotlightGroupIds],
  );

  const hasCustomFilters =
    hiddenKindIds.length > 0 ||
    hiddenRelIds.length > 0 ||
    !showLinks ||
    showEdgeLabels ||
    hideTheories ||
    hideInactive ||
    hideMinor ||
    mergeIdentity ||
    !includeFieldRefs ||
    effectiveConnectionFilter !== 'at_least_1';

  const hasCustomSpacing =
    Math.abs(spacingScale - DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale) > 0.01 ||
    Math.abs(ringGapScale - DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale) > 0.01 ||
    preventOverlap !== DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap ||
    staggerDenseRings !== DEFAULT_MINDMAP_SPACING_CONFIG.staggerDenseRings;

  const mindmapRootContent = (
    <div
      ref={rootRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[60] h-[100dvh] w-[100vw] bg-[var(--canvas)] p-3 flex flex-col gap-2 overflow-hidden'
          : 'flex flex-1 min-h-0 flex-col gap-2'
      }
    >
      {/* Header */}
      <div className={`${compact && !isFullscreen ? 'hidden' : 'hidden sm:flex'} flex-wrap items-center justify-between gap-2`}>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-xl font-semibold text-[var(--ink)] whitespace-nowrap">
            Mindmap
          </h1>
          <span className="text-xs text-[var(--muted)] font-mono-code tabular-nums whitespace-nowrap">
            {renderedNodeIds.length} nodes · {renderedLinks.length + renderedFieldEdges.length} links ·{' '}
            {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
          </span>
        </div>
      </div>

      {/* Single-Row Toolbar (under 640px: search + Options only) */}
      <div className={`flex items-center gap-1.5 ${compact ? 'pr-12' : ''}`}>
        {/* Layout Mode Segmented Control (desktop/tablet >=640px) */}
        <div
          role="group"
          aria-label="Graph layout mode"
          className="hidden sm:inline-flex shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => selectLayoutMode('force')}
            aria-pressed={layoutMode === 'force' && !effectiveFocusEntryId}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap cursor-pointer ${
              layoutMode === 'force' && !effectiveFocusEntryId
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            {clusterKindId ? 'Clusters' : 'Whole map'}
          </button>
          <button
            type="button"
            onClick={() => selectLayoutMode('radial')}
            aria-pressed={layoutMode === 'radial'}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap cursor-pointer ${
              layoutMode === 'radial'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Orbit className="h-3.5 w-3.5" />
            Around one
          </button>
          <button
            type="button"
            onClick={() => selectLayoutMode('columns')}
            aria-pressed={layoutMode === 'columns'}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap cursor-pointer ${
              layoutMode === 'columns'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Columns
          </button>
        </div>

        {/* Search / Focus EntryCombobox (always visible; flex-1 on mobile) */}
        <div className="flex-1 min-w-0 sm:flex-none [&>div]:w-full sm:[&>div]:w-56">
          <EntryCombobox
            ariaLabel="Find an entry"
            allLabel="Whole map, or search…"
            value={effectiveFocusEntryId}
            items={comboItems}
            onSelect={(id) => {
              const kindId = id ? entriesById.get(id)?.kindId : null;
              patchPrefs((prev) => ({
                ...prev,
                initialized: true,
                focusEntryId: id,
                layoutMode: id ? 'radial' : 'force',
                clusterKindId: id ? '' : prev.clusterKindId,
                hiddenKindIds: kindId
                  ? prev.hiddenKindIds.filter((k) => k !== kindId)
                  : prev.hiddenKindIds,
              }));
              setSelectedNodeId(id);
            }}
          />
        </div>

        {/* Hops picker when focused (>=640px; no separate Reset button) */}
        {effectiveFocusEntryId && (
          <select
            value={focusHops}
            onChange={(e) => patchPrefs({ focusHops: Number(e.target.value) })}
            aria-label="Focus hops"
            className="hidden sm:block shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text)] outline-none cursor-pointer"
          >
            <option value={1}>1 hop</option>
            <option value={2}>2 hops</option>
            <option value={3}>3 hops</option>
            <option value={4}>4 hops</option>
            <option value={5}>5 hops</option>
            <option value={6}>6 hops</option>
            <option value={99}>All connected</option>
          </select>
        )}

        {/* Cluster by Group Kind (>=640px) */}
        {groupKinds.length > 0 && (
          <div className="hidden sm:block shrink-0 w-40">
            <SearchableOptionSelect
              value={clusterKindId}
              onChange={(nextCluster) => {
                setSpotlightQuery('');
                patchPrefs({
                  clusterKindId: nextCluster,
                  layoutMode: nextCluster ? 'force' : layoutMode,
                  focusEntryId: nextCluster ? null : effectiveFocusEntryId,
                });
                setOpenPanel(nextCluster ? 'groups' : 'none');
              }}
              placeholder="Clusters: Off"
              searchPlaceholder="Search group kinds…"
              ariaLabel="Cluster by group"
              options={groupKinds.map((gk) => ({
                value: gk.id,
                label: `Cluster: ${gk.plural}`,
                sigil: gk.sigil,
                color: gk.color,
              }))}
            />
          </div>
        )}

        {/* Groups button when clustering is active (>=640px) */}
        {clusterKindId && eligibleClusterGroups.length > 0 && (
          <button
            type="button"
            onClick={() => togglePanel('groups')}
            aria-pressed={openPanel === 'groups'}
            className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              openPanel === 'groups' || spotlightGroupIds.size > 0 || spotlightBridgesOnly
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Groups ({eligibleClusterGroups.length})
          </button>
        )}

        {/* Path button (>=640px) */}
        <button
          type="button"
          onClick={() => togglePanel('path')}
          aria-pressed={openPanel === 'path'}
          className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
            openPanel === 'path' || (pathFromId && pathToId)
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          <Route className="h-3.5 w-3.5" />
          Path
        </button>

        {/* View & Filters button (>=640px) */}
        <button
          type="button"
          onClick={() => togglePanel('filters')}
          aria-pressed={openPanel === 'filters'}
          className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
            openPanel === 'filters' || hasCustomFilters
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          Filters
        </button>

        {/* Spacing & Anti-Cluster Settings button (>=640px) */}
        <button
          type="button"
          onClick={() => togglePanel('spacing')}
          aria-pressed={openPanel === 'spacing'}
          title="Node distance, ring spread & anti-cluster settings"
          className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
            openPanel === 'spacing' || hasCustomSpacing
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Spacing
        </button>

        {/* Fullscreen toggle + Overflow "⋯" menu (>=640px) */}
        <div className="hidden sm:flex items-center gap-1.5 ml-auto shrink-0">
          <button
            type="button"
            onClick={() => (isFullscreen ? exitFullscreen() : enterFullscreen())}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Open mindmap fullscreen'}
            title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Open mindmap fullscreen'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              isFullscreen
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          <div ref={moreMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="More map actions"
              aria-expanded={moreMenuOpen}
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {moreMenuOpen && (
              <div className="absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    applyLayout(layoutMode, true);
                    window.setTimeout(() => fitCameraToNodes(renderedNodeIds), 20);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[var(--muted)]" />
                  Re-layout
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handleExportPng();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--muted)]" />
                  Export PNG
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile (<640px) Fullscreen + Options buttons */}
        <button
          type="button"
          onClick={() => (isFullscreen ? exitFullscreen() : enterFullscreen())}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className={`inline-flex sm:hidden shrink-0 items-center justify-center rounded-lg border p-1.5 cursor-pointer ${
            isFullscreen
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => togglePanel('mobileOptions')}
          aria-pressed={openPanel !== 'none'}
          className={`inline-flex sm:hidden shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
            openPanel !== 'none'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Options
        </button>
      </div>

      {/* Interactive Canvas Container (all panels float inside — never push or resize canvas!) */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 rounded-2xl border border-[var(--border)] bg-[var(--canvas-bg)] overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onPointerLeave={() => {
            setHoveredNodeId(null);
            setHoveredGroupId(null);
          }}
          onPointerCancel={handlePointerCancel}
          className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Connection filter status chip (e.g. "N unlinked hidden · Show all" or "Unlinked only · Show all") */}
        {openPanel === 'none' &&
          (hiddenUnlinkedCount > 0 ||
            effectiveConnectionFilter === 'unlinked' ||
            effectiveConnectionFilter === 'at_least_2' ||
            effectiveConnectionFilter === 'at_least_3' ||
            effectiveConnectionFilter === 'custom') && (
            <button
              type="button"
              onClick={() => patchPrefs({ connectionFilterMode: 'all', hideIsolated: false })}
              className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1 text-xs font-medium text-[var(--muted)] shadow-xs hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            >
              <EyeOff className="h-3 w-3" />
              <span>
                {effectiveConnectionFilter === 'unlinked'
                  ? 'Showing unlinked only (0 links)'
                  : effectiveConnectionFilter === 'at_least_2'
                    ? 'Showing ≥ 2 links'
                    : effectiveConnectionFilter === 'at_least_3'
                      ? 'Showing ≥ 3 links'
                      : effectiveConnectionFilter === 'custom'
                        ? `Showing ≥ ${minConnections} links`
                        : `${hiddenUnlinkedCount} unlinked hidden`}
              </span>
              <span className="font-semibold text-[var(--accent)]">· Show all</span>
            </button>
          )}

        {/* Cluster "Show others" quick chip when non-members are hidden */}
        {openPanel === 'none' && clusterKindId && hiddenClusterOthersCount > 0 && (
          <button
            type="button"
            onClick={() => patchPrefs({ showClusterOthers: true })}
            className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1 text-xs font-medium text-[var(--muted)] shadow-xs hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
          >
            <Eye className="h-3 w-3" />
            <span>{hiddenClusterOthersCount} outside groups</span>
            <span className="font-semibold text-[var(--accent)]">· Show others</span>
          </button>
        )}

        {/* Floating Panel: Mobile Options (<640px) */}
        {openPanel === 'mobileOptions' && (
          <div
            role="dialog"
            aria-label="Map options"
            className="absolute top-3 left-3 right-3 z-20 max-h-[60%] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]/98 p-3 shadow-xl text-xs flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text)]">Map Options</span>
              <button
                type="button"
                onClick={() => setOpenPanel('none')}
                aria-label="Close options"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
              <button
                type="button"
                onClick={() => selectLayoutMode('force')}
                className={`rounded-md py-1.5 font-medium cursor-pointer ${
                  layoutMode === 'force' && !effectiveFocusEntryId
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                Whole map
              </button>
              <button
                type="button"
                onClick={() => selectLayoutMode('radial')}
                className={`rounded-md py-1.5 font-medium cursor-pointer ${
                  layoutMode === 'radial'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                Around one
              </button>
              <button
                type="button"
                onClick={() => selectLayoutMode('columns')}
                className={`rounded-md py-1.5 font-medium cursor-pointer ${
                  layoutMode === 'columns'
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                Columns
              </button>
            </div>

            {effectiveFocusEntryId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--muted)]">Distance</span>
                <select
                  value={focusHops}
                  onChange={(e) => patchPrefs({ focusHops: Number(e.target.value) })}
                  aria-label="Focus hops mobile"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)]"
                >
                  <option value={1}>1 hop</option>
                  <option value={2}>2 hops</option>
                  <option value={3}>3 hops</option>
                  <option value={4}>4 hops</option>
                  <option value={5}>5 hops</option>
                  <option value={6}>6 hops</option>
                  <option value={99}>All connected</option>
                </select>
              </div>
            )}

            {groupKinds.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--muted)]">Cluster by</span>
                <SearchableOptionSelect
                  value={clusterKindId}
                  onChange={(nextCluster) => {
                    patchPrefs({
                      clusterKindId: nextCluster,
                      layoutMode: nextCluster ? 'force' : layoutMode,
                      focusEntryId: nextCluster ? null : effectiveFocusEntryId,
                    });
                    if (nextCluster) setOpenPanel('groups');
                  }}
                  placeholder="Off"
                  searchPlaceholder="Search group kinds…"
                  ariaLabel="Cluster by group mobile"
                  className="w-40"
                  options={groupKinds.map((gk) => ({
                    value: gk.id,
                    label: gk.plural,
                    sigil: gk.sigil,
                    color: gk.color,
                  }))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setOpenPanel('filters')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-2 font-medium text-[var(--text)] cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" />
                Filters
              </button>
              <button
                type="button"
                onClick={() => setOpenPanel('path')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-2 font-medium text-[var(--text)] cursor-pointer"
              >
                <Route className="h-3.5 w-3.5" />
                Find Path
              </button>
              {clusterKindId && eligibleClusterGroups.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenPanel('groups')}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] py-2 font-medium text-[var(--accent)] cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" />
                  Groups ({eligibleClusterGroups.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenPanel('spacing')}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-2 font-medium text-[var(--text)] cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Spacing & Anti-Cluster
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenPanel('none');
                  applyLayout(layoutMode, true);
                  window.setTimeout(() => fitCameraToNodes(renderedNodeIds), 20);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-1.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-layout
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenPanel('none');
                  handleExportPng();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-1.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export PNG
              </button>
            </div>
          </div>
        )}

        {/* Floating Panel: Layout Spacing & Anti-Cluster Controls */}
        {openPanel === 'spacing' && (
          <div
            role="dialog"
            aria-label="Layout spacing and anti-cluster settings"
            className="absolute top-3 left-3 z-20 w-[min(340px,calc(100%-1.5rem))] rounded-xl border border-[var(--border)] bg-[var(--surface)]/98 p-3.5 shadow-xl backdrop-blur-sm text-xs flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Layout & Spacing</span>
              </div>
              <button
                type="button"
                onClick={() => setOpenPanel('none')}
                aria-label="Close spacing settings"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Distance between nodes spectrum */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="mindmap-distance-slider" className="font-medium text-[var(--text)]">
                  Distance between nodes
                </label>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--accent)]">
                  {Math.round(spacingScale * 100)}%
                </span>
              </div>
              <input
                id="mindmap-distance-slider"
                type="range"
                min={0.6}
                max={2.4}
                step={0.1}
                value={spacingScale}
                onChange={(e) => patchPrefs({ spacingScale: Number(e.target.value) })}
                aria-label="Distance between nodes"
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[var(--muted)]">
                <span>Compact</span>
                <span>Balanced</span>
                <span>Spacious</span>
              </div>
            </div>

            {/* Ring spread spectrum (especially helpful for Around One) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="mindmap-ring-spread-slider" className="font-medium text-[var(--text)]">
                  Ring spread (Around one)
                </label>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--accent)]">
                  {Math.round(ringGapScale * 100)}%
                </span>
              </div>
              <input
                id="mindmap-ring-spread-slider"
                type="range"
                min={0.7}
                max={2.0}
                step={0.1}
                value={ringGapScale}
                onChange={(e) => patchPrefs({ ringGapScale: Number(e.target.value) })}
                aria-label="Ring spread"
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[var(--muted)]">
                <span>Closer rings</span>
                <span>Wider rings</span>
              </div>
            </div>

            {/* Anti-cluster toggles */}
            <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preventOverlap}
                  onChange={(e) => patchPrefs({ preventOverlap: e.target.checked })}
                  className="mt-0.5 accent-[var(--accent)] cursor-pointer"
                />
                <span>
                  <span className="block font-medium text-[var(--text)]">
                    Prevent overlapping nodes
                  </span>
                  <span className="block text-[10px] text-[var(--muted)]">
                    Automatically separates crowded nodes and labels so nothing stacks unreadable.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={staggerDenseRings}
                  onChange={(e) => patchPrefs({ staggerDenseRings: e.target.checked })}
                  className="mt-0.5 accent-[var(--accent)] cursor-pointer"
                />
                <span>
                  <span className="block font-medium text-[var(--text)]">
                    Stagger crowded rings
                  </span>
                  <span className="block text-[10px] text-[var(--muted)]">
                    Splits dense hubs (like Klein) into neat multi-band rings instead of one tight circle.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
              <button
                type="button"
                onClick={() =>
                  patchPrefs({
                    spacingScale: DEFAULT_MINDMAP_SPACING_CONFIG.spacingScale,
                    ringGapScale: DEFAULT_MINDMAP_SPACING_CONFIG.ringGapScale,
                    preventOverlap: DEFAULT_MINDMAP_SPACING_CONFIG.preventOverlap,
                    staggerDenseRings: DEFAULT_MINDMAP_SPACING_CONFIG.staggerDenseRings,
                  })
                }
                className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Reset defaults
              </button>
              <button
                type="button"
                onClick={() => fitCameraToNodes(renderedNodeIds)}
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Fit to view
              </button>
            </div>
          </div>
        )}

        {/* Floating Panel: Cluster Groups (scrollable, max 60% height, never resizes canvas) */}
        {openPanel === 'groups' && clusterKindId && eligibleClusterGroups.length > 0 && (() => {
          const normSpotQ = normalizeName(spotlightQuery);
          const filteredGroups = normSpotQ
            ? eligibleClusterGroups.filter((g) => normalizeName(g.groupEntry.name).includes(normSpotQ))
            : eligibleClusterGroups;

          return (
            <div
              role="dialog"
              aria-label="Cluster groups"
              className="absolute top-3 left-3 z-20 w-[min(460px,calc(100%-1.5rem))] max-h-[60%] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]/98 p-3 shadow-xl backdrop-blur-sm text-xs flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                  <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Groups ({eligibleClusterGroups.length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showClusterOthers}
                      onChange={(e) => patchPrefs({ showClusterOthers: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Show others
                  </label>
                  <button
                    type="button"
                    onClick={() => setOpenPanel('none')}
                    aria-label="Close groups panel"
                    className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <SearchInput
                  value={spotlightQuery}
                  onChange={setSpotlightQuery}
                  placeholder="Search groups…"
                  ariaLabel="Search spotlight groups"
                  size="sm"
                  surface="surface-2"
                  className="flex-1 min-w-[140px]"
                  count={{ shown: filteredGroups.length, total: eligibleClusterGroups.length }}
                />

                {bridgeNodeCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={spotlightBridgesOnly}
                    onClick={() => {
                      setSpotlightBridgesOnly((v) => !v);
                      setSpotlightGroupIds(new Set());
                      setSpotlightOverlapOnly(false);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      spotlightBridgesOnly
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-dashed border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    Multi-group ({bridgeNodeCount})
                  </button>
                )}

                {(spotlightGroupIds.size > 0 || spotlightBridgesOnly) && (
                  <>
                    {spotlightGroupIds.size >= 2 && !spotlightBridgesOnly && (
                      <button
                        type="button"
                        aria-pressed={spotlightOverlapOnly}
                        onClick={() => setSpotlightOverlapOnly((v) => !v)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                          spotlightOverlapOnly
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] text-[var(--muted)]'
                        }`}
                      >
                        Shared only
                      </button>
                    )}
                    <button
                      type="button"
                      aria-pressed={isolateSpotlight}
                      onClick={() => setIsolateSpotlight((v) => !v)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        isolateSpotlight
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] text-[var(--muted)]'
                      }`}
                    >
                      Isolate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSpotlightGroupIds(new Set());
                        setSpotlightBridgesOnly(false);
                        setSpotlightOverlapOnly(false);
                        setIsolateSpotlight(false);
                      }}
                      className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] px-1 cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {filteredGroups.map((g) => {
                  const active = spotlightGroupIds.has(g.groupId) && !spotlightBridgesOnly;
                  const count = Math.max(0, g.memberIds.filter((id) => id !== g.groupId).length);
                  return (
                    <button
                      key={g.groupId}
                      type="button"
                      aria-pressed={active}
                      onMouseEnter={() => setHoveredGroupId(g.groupId)}
                      onMouseLeave={() => setHoveredGroupId(null)}
                      onClick={() => {
                        setSpotlightBridgesOnly(false);
                        setSpotlightGroupIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(g.groupId)) next.delete(g.groupId);
                          else next.add(g.groupId);
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <span>{g.groupEntry.name}</span>
                      <span
                        className={`tabular-nums text-[10px] ${
                          active ? 'text-white/80' : 'text-[var(--muted)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
                {filteredGroups.length === 0 && (
                  <span className="text-[11px] text-[var(--muted)] py-0.5">
                    No groups match “{spotlightQuery}”.
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* Floating Panel: View & Filters (scrollable, max 60% height, never resizes canvas) */}
        {openPanel === 'filters' && (
          <div
            role="dialog"
            aria-label="View and Filters"
            className="absolute top-3 left-3 z-20 w-[min(520px,calc(100%-1.5rem))] max-h-[60%] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]/98 p-3.5 shadow-xl backdrop-blur-sm flex flex-col gap-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text)]">View & Filters</span>
              <button
                type="button"
                onClick={() => setOpenPanel('none')}
                aria-label="Close filters"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Display Toggles */}
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--border)]">
              <button
                type="button"
                onClick={() => patchPrefs({ showLinks: !showLinks })}
                aria-pressed={showLinks}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium cursor-pointer ${
                  showLinks
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                {showLinks ? <Link2 className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                {showLinks ? 'Links: On' : 'Links: Off'}
              </button>
              <button
                type="button"
                onClick={() => patchPrefs({ includeFieldRefs: !includeFieldRefs })}
                aria-pressed={includeFieldRefs}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium cursor-pointer ${
                  includeFieldRefs
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text)]'
                }`}
              >
                <Link2 className="h-3 w-3" />
                Field Links
              </button>
              <button
                type="button"
                onClick={() => patchPrefs({ showEdgeLabels: !showEdgeLabels })}
                aria-pressed={showEdgeLabels}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium cursor-pointer ${
                  showEdgeLabels
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text)]'
                }`}
              >
                Edge Labels
              </button>
              <button
                type="button"
                onClick={() => patchPrefs({ mergeIdentity: !mergeIdentity })}
                aria-pressed={mergeIdentity}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium cursor-pointer ${
                  mergeIdentity
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                <GitMerge className="h-3 w-3" />
                Merge Identities
              </button>
            </div>

            {/* Color Intensity & Semantic Relation Styling */}
            {(onUpdateSettings || onAutoStyleRelationsSemantic) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
                {onUpdateSettings && (
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-semibold text-[var(--muted)]">Colors:</span>
                    <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
                      {(
                        [
                          ['soft', 'Soft'],
                          ['balanced', 'Balanced'],
                          ['vivid', 'Vivid'],
                        ] as Array<[ColorVibrancy, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => onUpdateSettings({ colorVibrancy: val })}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                            colorVibrancy === val
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {onAutoStyleRelationsSemantic && (
                  <button
                    type="button"
                    onClick={onAutoStyleRelationsSemantic}
                    title="Auto-color and dash/dot relations by meaning (Allies, Rivals, Mystery…)"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                    Auto-Style Relations
                  </button>
                )}
              </div>
            )}

            {/* Connection Count Filter */}
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--border)]">
              <span className="font-semibold text-[var(--muted)] mr-1">Connections:</span>
              <select
                value={effectiveConnectionFilter}
                onChange={(e) => {
                  const next = e.target.value as ConnectionFilterMode;
                  if (next === 'unlinked') {
                    patchPrefs({
                      connectionFilterMode: next,
                      hideIsolated: false,
                      focusEntryId: null,
                      layoutMode: 'force',
                      clusterKindId: '',
                    });
                  } else {
                    patchPrefs({
                      connectionFilterMode: next,
                      hideIsolated: next === 'at_least_1',
                    });
                  }
                }}
                aria-label="Filter nodes by connection count"
                className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs font-medium text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                <option value="all">All nodes (0+)</option>
                <option value="at_least_1">At least 1 connection</option>
                <option value="unlinked">No connections (0)</option>
                <option value="at_least_2">At least 2 connections</option>
                <option value="at_least_3">Hubs (3+ connections)</option>
                <option value="custom">Custom minimum...</option>
              </select>
              {effectiveConnectionFilter === 'custom' && (
                <label className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
                  <span>Min:</span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={minConnections}
                    onChange={(e) =>
                      patchPrefs({
                        minConnections: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                      })
                    }
                    aria-label="Minimum connection count"
                    className="w-14 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--muted)]">Kinds:</span>
                <button
                  type="button"
                  onClick={() => patchPrefs({ hiddenKindIds: [] })}
                  className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchPrefs({
                      hiddenKindIds: kinds.filter((k) => k.linkable).map((k) => k.id),
                    })
                  }
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] hover:underline cursor-pointer"
                >
                  None
                </button>
                <SearchInput
                  value={kindFilterQuery}
                  onChange={setKindFilterQuery}
                  placeholder="Filter kinds…"
                  ariaLabel="Filter kinds on map"
                  size="sm"
                  surface="surface-2"
                  className="ml-auto min-w-[140px]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {kinds
                  .filter((k) => k.linkable)
                  .filter(
                    (k) =>
                      !kindFilterQuery.trim() ||
                      normalizeName(k.name).includes(normalizeName(kindFilterQuery)) ||
                      normalizeName(k.plural).includes(normalizeName(kindFilterQuery)),
                  )
                  .map((k) => {
                    const on = selectedKindIds.has(k.id);
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => toggleHiddenKind(k.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium cursor-pointer ${
                          on
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                            : 'border-[var(--border)] text-[var(--muted)] opacity-60'
                        }`}
                      >
                        <span className="font-mono-code font-bold" style={{ color: k.color }}>
                          {k.sigil}
                        </span>
                        {k.plural}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--muted)]">Relations:</span>
                <button
                  type="button"
                  onClick={() => patchPrefs({ hiddenRelIds: [] })}
                  className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchPrefs({
                      hiddenRelIds: relationTypes.filter((r) => !r.archived).map((r) => r.id),
                    })
                  }
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] hover:underline cursor-pointer"
                >
                  None
                </button>
                <SearchInput
                  value={relFilterQuery}
                  onChange={setRelFilterQuery}
                  placeholder="Filter relations…"
                  ariaLabel="Filter relation types"
                  size="sm"
                  surface="surface-2"
                  className="ml-auto min-w-[140px]"
                />
              </div>
              <div className="relative flex flex-wrap items-center gap-1.5">
                {relationTypes
                  .filter((r) => !r.archived && r.showOnMap)
                  .filter(
                    (r) =>
                      !relFilterQuery.trim() ||
                      normalizeName(r.name).includes(normalizeName(relFilterQuery)),
                  )
                  .map((r) => {
                    const on = selectedRelIds.has(r.id);
                    const adaptedColor = adaptColorForTheme(
                      r.color,
                      themeMode,
                      colorVibrancy,
                      autoDarkContrast,
                    );
                    const dash =
                      r.lineStyle === 'dashed' ? '4 2.5' : r.lineStyle === 'dotted' ? '1.5 2.5' : undefined;
                    return (
                      <div
                        key={r.id}
                        className={`inline-flex items-center rounded-md border font-medium ${
                          on
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                            : 'border-[var(--border)] text-[var(--muted)] opacity-60'
                        }`}
                      >
                        {onSaveRelation ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStylingRelId((prev) => (prev === r.id ? null : r.id));
                            }}
                            title={`Edit "${r.name}" color & line style`}
                            aria-label={`Style ${r.name} relation`}
                            className="pl-1.5 pr-1 py-1 inline-flex items-center cursor-pointer group"
                          >
                            <svg width="16" height="8" viewBox="0 0 16 8" className="shrink-0">
                              <line
                                x1="1"
                                y1="4"
                                x2="15"
                                y2="4"
                                stroke={adaptedColor}
                                strokeWidth="2.5"
                                strokeDasharray={dash}
                                strokeLinecap="round"
                              />
                            </svg>
                          </button>
                        ) : (
                          <span className="pl-2 inline-flex items-center">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: adaptedColor }}
                            />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleHiddenRel(r.id)}
                          className="pr-2 pl-1 py-1 cursor-pointer"
                        >
                          {r.name}
                        </button>
                      </div>
                    );
                  })}
                {stylingRel && onSaveRelation && (
                  <InlineStylePopover
                    open
                    placement="inline"
                    title={stylingRel.name}
                    subtitle="Color & line style on Mindmap"
                    color={stylingRel.color}
                    storyColors={storyColors}
                    lineStyle={stylingRel.lineStyle}
                    directed={stylingRel.directed}
                    onChangeColor={(hex) => onSaveRelation({ ...stylingRel, color: hex }, false)}
                    onChangeLineStyle={(lineStyle) =>
                      onSaveRelation({ ...stylingRel, lineStyle }, false)
                    }
                    onClose={() => setStylingRelId(null)}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border)]">
              {story.features.theories && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={hideTheories}
                    onChange={(e) => patchPrefs({ hideTheories: e.target.checked })}
                    className="accent-[var(--accent)]"
                  />
                  Hide theories
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={hideInactive}
                  onChange={(e) => patchPrefs({ hideInactive: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Active only
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={hideMinor}
                  onChange={(e) => patchPrefs({ hideMinor: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Hide minor
              </label>
              {clusterKindId && (
                <div className="flex flex-wrap items-center gap-1.5 w-full pt-1">
                  <select
                    value={clusterEdgeMode}
                    onChange={(e) =>
                      patchPrefs({
                        clusterEdgeMode: e.target.value as 'show' | 'hide' | 'bubble_only',
                      })
                    }
                    aria-label="Cluster membership edge mode"
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)]"
                  >
                    <option value="hide">Cluster: Hide member lines</option>
                    <option value="show">Cluster: Show member lines</option>
                    <option value="bubble_only">Cluster: Bubble only</option>
                  </select>
                  <select
                    value={clusterDepth}
                    onChange={(e) =>
                      patchPrefs({ clusterDepth: e.target.value as 'direct' | 'nested' })
                    }
                    aria-label="Cluster nesting depth"
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)]"
                  >
                    <option value="nested">Nested groups</option>
                    <option value="direct">Direct only</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Panel: Connection Path Finder with two EntryCombobox fields */}
        {openPanel === 'path' && (
          <div
            role="dialog"
            aria-label="Connection path finder"
            className="absolute top-3 left-3 z-20 w-[min(560px,calc(100%-1.5rem))] max-h-[60%] overflow-y-auto rounded-xl border border-[var(--accent)] bg-[var(--surface)]/98 p-3.5 shadow-xl backdrop-blur-sm flex flex-col gap-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text)]">Find Connection Path</span>
              <button
                type="button"
                onClick={() => setOpenPanel('none')}
                aria-label="Close path finder"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <EntryCombobox
                items={comboItems}
                value={pathFromId}
                onSelect={setPathFromId}
                allLabel="From entry…"
                ariaLabel="First entry for connection finder"
              />
              <span className="text-[var(--muted)]">to</span>
              <EntryCombobox
                items={comboItems}
                value={pathToId}
                onSelect={setPathToId}
                allLabel="To entry…"
                ariaLabel="Second entry for connection finder"
              />
              {(pathFromId || pathToId) && (
                <button
                  type="button"
                  onClick={() => {
                    setPathFromId(null);
                    setPathToId(null);
                  }}
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {pathFromId && pathToId && pathFromId !== pathToId && (
              <div className="text-xs text-[var(--text)] pt-2 border-t border-[var(--border)]">
                {shortestPath && shortestPath.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--accent)]">
                      {shortestPath.length} {shortestPath.length === 1 ? 'hop' : 'hops'}:
                    </span>
                    {shortestPath.map((step, i) => {
                      const a = entriesById.get(step.forward ? step.link.fromId : step.link.toId);
                      const b = entriesById.get(step.forward ? step.link.toId : step.link.fromId);
                      const rel = relsById.get(step.link.relationTypeId);
                      const verb = step.forward ? rel?.name : rel?.reverseName || rel?.name;
                      return (
                        <span key={i} className="inline-flex items-center gap-1">
                          {i === 0 && a && (
                            <button
                              type="button"
                              onClick={() => onPeekEntry(a.id)}
                              className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {a.name}
                            </button>
                          )}
                          <span className="text-[var(--muted)]">
                            → {step.link.role ? `${verb} (${step.link.role})` : verb} →
                          </span>
                          {b && (
                            <button
                              type="button"
                              onClick={() => onPeekEntry(b.id)}
                              className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {b.name}
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-[var(--muted)]">
                    No active connection found as of{' '}
                    {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Selected Node Inspector Overlay */}
        {selectedSnapshot && (
          <aside
            aria-label="Selected node details"
            className="absolute top-3 right-3 bottom-16 w-72 max-w-[calc(100%-1.5rem)] rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xs shadow-md flex flex-col overflow-hidden z-10"
          >
            <div className="p-3 border-b border-[var(--border)] flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <EntryAvatar
                  name={selectedSnapshot.entry.name}
                  kind={selectedSnapshot.kind}
                  mediaItem={selectedSnapshot.pictureId ? mediaById.get(selectedSnapshot.pictureId) : null}
                  disablePortrait={selectedSnapshot.kind.showPortraitOnMindmap === false}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text)] truncate">
                    {selectedSnapshot.entry.name}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] truncate">
                    {selectedSnapshot.kind.name}
                    {selectedSnapshot.status ? ` · ${selectedSnapshot.status}` : ''}
                    {` · Ch ${selectedSnapshot.lastSeen}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close inspector"
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] rounded cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="p-3 space-y-3 overflow-y-auto flex-1 text-xs">
              {selectedSnapshot.summary && (
                <p className="text-[var(--muted)] leading-relaxed line-clamp-3">
                  {selectedSnapshot.summary}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    patchPrefs({
                      focusEntryId: selectedSnapshot.entry.id,
                      focusHops: 1,
                      layoutMode: 'radial',
                      clusterKindId: '',
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Crosshair className="h-3 w-3 text-[var(--accent)]" />
                  Focus 1-hop
                </button>
                <button
                  type="button"
                  onClick={() => {
                    patchPrefs({
                      focusEntryId: selectedSnapshot.entry.id,
                      focusHops: 2,
                      layoutMode: 'radial',
                      clusterKindId: '',
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  2-hop
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenEntry
                      ? onOpenEntry(selectedSnapshot.entry.id)
                      : onPeekEntry(selectedSnapshot.entry.id)
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-white hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open Sheet
                </button>
                {organicActions &&
                  isOrganicTriggerEnabled(story, 'mindmapConnect', 'mindmap_connect') && (
                    <button
                      type="button"
                      onClick={() => {
                        setConnectSourceId(selectedSnapshot.entry.id);
                        setOrganicConnect(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                    >
                      <Link2 className="h-3 w-3" />
                      Link to…
                    </button>
                  )}
                {onOpenCaptureForEntry && (
                  <button
                    type="button"
                    onClick={() => onOpenCaptureForEntry(selectedSnapshot.entry.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Zap className="h-3 w-3 text-[var(--accent)]" />
                    Update
                  </button>
                )}
                {selectedPos?.pinned && (
                  <button
                    type="button"
                    onClick={() => {
                      selectedPos.pinned = false;
                      setPinVersion((v) => v + 1);
                      scheduleCanvasDraw();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <PinOff className="h-3 w-3" />
                    Unpin
                  </button>
                )}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                <div className="text-[11px] font-semibold text-[var(--muted)]">
                  Connections ({selectedConnections.length})
                </div>
                {selectedConnections.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    No active links in the current filter.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {selectedConnections.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(c.otherId);
                          panToNode(c.otherId);
                        }}
                        className="w-full py-1.5 flex items-center justify-between gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text)]">
                            <span
                              className="font-mono-code mr-1"
                              style={{ color: c.otherKind?.color }}
                            >
                              {c.otherKind?.sigil}
                            </span>
                            {c.otherName}
                          </div>
                          <div className="truncate text-[10px] text-[var(--muted)]">
                            {c.verb}
                            {c.role ? ` · ${c.role}` : ''}
                            {c.isFieldRef ? ' · field' : ''}
                          </div>
                        </div>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--muted)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Floating Pan Mode + Fog of War + Zoom & Fit Controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setPanOnlyMode((v) => !v)}
            aria-pressed={panOnlyMode}
            aria-label={
              panOnlyMode
                ? 'Pan mode active — nodes locked while moving'
                : 'Enable pan-only mode (move map freely without dragging nodes)'
            }
            title={
              panOnlyMode
                ? 'Pan mode ON — drag anywhere to move map without dragging nodes (click to unlock nodes)'
                : 'Pan mode — drag anywhere without accidentally moving nodes'
            }
            className={`chronicle-tactile inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
              panOnlyMode
                ? 'bg-[var(--accent)] text-white shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{panOnlyMode ? 'Pan on' : 'Pan'}</span>
          </button>
          {onUpdateWorkspaceSettings && (
            <button
              type="button"
              onClick={cycleFogMode}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                fogMode !== 'off'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
              }`}
              aria-label={`Chapter Fog of War: ${fogMode}`}
              title={
                fogMode === 'dim'
                  ? 'Chapter Fog of War (Dim) — ghosting undiscovered future nodes at 28% opacity (click to cycle)'
                  : fogMode === 'hide'
                    ? 'Chapter Fog of War (Hide) — strictly hiding undiscovered entries until debut (click to cycle)'
                    : 'Chapter Fog of War (Off) — following chapter timeline (click to cycle Dim / Hide)'
              }
            >
              <CloudFog className="h-3.5 w-3.5" />
              <span className="hidden sm:inline capitalize">{fogMode === 'off' ? 'Fog' : fogMode}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              animateCameraTo(
                zoomCameraAtFocalPoint(
                  cameraRef.current,
                  cameraRef.current.zoom / 1.32,
                  0,
                  0,
                  MIN_ZOOM,
                  MAX_ZOOM,
                ),
                Math.min(220, motionProfile.cameraFlyMs),
              )
            }
            className="chronicle-tactile rounded-lg p-1.5 text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              animateCameraTo(
                zoomCameraAtFocalPoint(cameraRef.current, 1, 0, 0, MIN_ZOOM, MAX_ZOOM),
                Math.min(240, motionProfile.cameraFlyMs),
              )
            }
            title="Reset zoom to 100%"
            aria-label={`Current zoom ${Math.round(camera.zoom * 100)}%, tap to reset to 100%`}
            className="chronicle-tactile px-1.5 py-1 rounded text-[11px] font-mono-code tabular-nums text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            {Math.round(camera.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() =>
              animateCameraTo(
                zoomCameraAtFocalPoint(
                  cameraRef.current,
                  cameraRef.current.zoom * 1.32,
                  0,
                  0,
                  MIN_ZOOM,
                  MAX_ZOOM,
                ),
                Math.min(220, motionProfile.cameraFlyMs),
              )
            }
            className="chronicle-tactile rounded-lg p-1.5 text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => fitCameraToNodes(renderedNodeIds)}
            className="chronicle-tactile rounded-lg p-1.5 text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
            aria-label="Fit graph to view"
            title="Fit all visible nodes to view"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Active Connect Mode Banner */}
        {connectSourceId && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--surface)]/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
            <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>
              Tap any node to link from{' '}
              <strong>{entriesById.get(connectSourceId)?.name ?? 'entry'}</strong>
            </span>
            <button
              type="button"
              onClick={() => setConnectSourceId(null)}
              className="ml-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Organic Node-to-Node Link Suggestion Card */}
        {organicConnect && organicActions && (() => {
          const srcEntry = entriesById.get(organicConnect.sourceId);
          const tgtEntry = entriesById.get(organicConnect.targetId);
          if (!srcEntry || !tgtEntry) return null;
          const srcKind = kindsById.get(srcEntry.kindId) ?? null;
          const tgtKind = kindsById.get(tgtEntry.kindId) ?? null;
          const resolution = resolveOrganicRelation({
            story,
            kinds,
            relationTypes,
            entries,
            index,
            intent: organicConnect.intent,
            sourceKindId: srcEntry.kindId,
            targetKindId: tgtEntry.kindId,
            userRelationPresets: organicActions.userRelationPresets,
            chapter: story.viewChapter,
          });
          const item: OrganicPairItem = {
            id: `${srcEntry.id}__${tgtEntry.id}`,
            sourceId: srcEntry.id,
            sourceName: srcEntry.name,
            sourceKind: srcKind,
            targetId: tgtEntry.id,
            targetName: tgtEntry.name,
            targetKind: tgtKind,
          };

          return (
            <div className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-5 z-40 flex justify-end pointer-events-none">
              <OrganicSuggestionCard
                className="pointer-events-auto"
                story={story}
                relationTypes={relationTypes}
                resolution={resolution}
                headline={`Link "${srcEntry.name}" → "${tgtEntry.name}"`}
                subtitle="Automatically matched to your story's relations — or customize in Mini-Studio."
                items={[item]}
                defaultChapter={story.viewChapter}
                dismissKey="mindmap_connect"
                onConfirmExisting={({ relation, expandKinds, selectedItems, chapter, rememberPreference }) => {
                  const nextRel = expandKinds
                    ? expandRelationAllowedKinds(relation, srcEntry.kindId, tgtEntry.kindId)
                    : relation;
                  organicActions.saveRelationAndMaybeLink({
                    relation: nextRel,
                    isNew: false,
                    rememberIntent: rememberPreference ? organicConnect.intent : null,
                    linksToCreate: selectedItems.map((it) => ({
                      sourceId: it.sourceId,
                      targetId: it.targetId,
                      chapter,
                    })),
                  });
                  setOrganicConnect(null);
                }}
                onConfirmCreatePreset={({ preset, selectedItems, chapter, rememberPreference }) => {
                  const built = buildRelationFromPreset(preset, story.id, relationTypes, {
                    sourceKindId: srcEntry.kindId,
                    targetKindId: tgtEntry.kindId,
                    scopeToKinds: true,
                  });
                  organicActions.saveRelationAndMaybeLink({
                    relation: built,
                    isNew: true,
                    bindRole: preset.roleHint ?? null,
                    addToAtlasLocations: Boolean(preset.atlasLocationHint),
                    rememberIntent: rememberPreference ? organicConnect.intent : null,
                    linksToCreate: selectedItems.map((it) => ({
                      sourceId: it.sourceId,
                      targetId: it.targetId,
                      chapter,
                    })),
                  });
                  setOrganicConnect(null);
                }}
                onOpenMiniStudio={({ mode: m, relation, preset, selectedItems, chapter, rememberPreference }) => {
                  const initialRel =
                    m === 'expand' && relation
                      ? expandRelationAllowedKinds(relation, srcEntry.kindId, tgtEntry.kindId)
                      : null;
                  setMindmapMiniRel({
                    mode: m,
                    relation: initialRel,
                    preset: m === 'preset' ? preset ?? resolution.recommendedPreset : null,
                    intent: organicConnect.intent,
                    sourceKindId: srcEntry.kindId,
                    targetKindId: tgtEntry.kindId,
                    selectedItems,
                    chapter,
                    rememberPreference,
                  });
                  setOrganicConnect(null);
                }}
                onDismiss={() => setOrganicConnect(null)}
                onSilenceKey={(key) => {
                  organicActions.dismissSuggestionKey(key);
                  setOrganicConnect(null);
                }}
              />
            </div>
          );
        })()}

        {mindmapMiniRel && organicActions && (
          <MiniRelationEditorModal
            open={true}
            onClose={() => setMindmapMiniRel(null)}
            story={story}
            kinds={kinds}
            existingRelations={relationTypes}
            userRelationPresets={organicActions.userRelationPresets}
            initialRelation={mindmapMiniRel.relation}
            initialPreset={mindmapMiniRel.preset}
            contextSourceKindId={mindmapMiniRel.sourceKindId}
            contextTargetKindId={mindmapMiniRel.targetKindId}
            contextIntent={mindmapMiniRel.intent}
            submitLabel="Save & Connect"
            onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
              organicActions.saveRelationAndMaybeLink({
                relation: rel,
                isNew: opts.isNew,
                bindRole: opts.bindRole,
                addToAtlasLocations: opts.addToAtlasLocations,
                saveAsPreset: opts.saveAsPreset,
                presetIntent: opts.presetIntent ?? mindmapMiniRel.intent,
                rememberIntent: mindmapMiniRel.rememberPreference ? mindmapMiniRel.intent : null,
                linksToCreate: mindmapMiniRel.selectedItems.map((it) => ({
                  sourceId: it.sourceId,
                  targetId: it.targetId,
                  chapter: mindmapMiniRel.chapter,
                })),
              });
              setMindmapMiniRel(null);
            }}
          />
        )}

        {/* Minimal Helper Legend */}
        <div className="pointer-events-none hidden sm:block absolute bottom-3 left-3 rounded-lg bg-[var(--surface)]/95 px-2.5 py-1 text-[11px] text-[var(--muted)] border border-[var(--border)]">
          {panOnlyMode
            ? 'Pan mode — drag anywhere to move map · Click node to inspect · Scroll to zoom'
            : 'Click node to inspect · Double-click to focus · Drag node to pin · Scroll to zoom'}
        </div>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(mindmapRootContent, document.body);
  }

  return mindmapRootContent;
}
