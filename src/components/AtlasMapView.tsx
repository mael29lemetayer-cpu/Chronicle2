import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudFog,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  Footprints,
  ImagePlus,
  Layers,
  Magnet,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Move,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Pentagon,
  Plus,
  RotateCcw,
  Route as RouteIcon,
  Search,
  Settings,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppSettings,
  AtlasSettings,
  CompiledStoryIndex,
  Entry,
  FogOfWarMode,
  Kind,
  LineStyle,
  MediaItem,
  OrganicIntent,
  RelationPreset,
  RelationType,
  Story,
  StoryMap,
  StoryMapPin,
  StoryWorkspaceSettings,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatUnitLabel, normalizeName } from '../engine/normalize';
import { getActiveLinks, getEntryNameAt, getEntrySnapshot } from '../engine/storyIndex';
import {
  canPopCustomizeUndo,
  clearCustomizeUndo,
  createCustomizeUndo,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizePinAppearance,
} from '../utils/customizeHelpers';
import {
  compressImageFile,
  formatBytes,
  saveMediaBlob,
  type CompressedImageResult,
} from '../data/mediaStore';
import { useMediaUrl } from '../hooks/useMediaUrl';
import {
  computeEntryJourney,
  computePinOccupantsAtChapter,
  getPinnableLocationEntries,
  resolveLocationRelationIds,
  type EntryJourneyResult,
  type MapPinOccupant,
} from '../utils/atlasJourney';
import { getLocationKindIds } from '../utils/kindCapabilities';
import {
  arePolygonsEqual,
  canUndoPolygon,
  clonePolygon,
  commitPolygonChange,
  computePolygonCentroid,
  createPolygonHistory,
  isPointInPolygon,
  isPolygonInsidePolygon,
  pointDistance,
  polygonAreaPercent,
  polygonsShareBorder,
  simplifyPolygon,
  smoothPolygon,
  snapPointToTerritories,
  territoryToSvgPath,
  undoPolygonChange,
  type MapPoint,
  type PolygonHistoryState,
  type SnapResult,
} from '../utils/mapGeometry';
import {
  buildRelationFromPreset,
  expandRelationAllowedKinds,
  getEffectiveOrganicSettings,
  isOrganicTriggerEnabled,
  resolveOrganicRelation,
  type OrganicActions,
} from '../utils/organicResolver';
import { AtlasDisplayPopover } from './AtlasDisplayPopover';
import {
  getAtlasLayerMeta,
  getNextAtlasLayerMode,
  isPinVisibleInLayerMode,
  normalizeAtlasLayerMode,
  type AtlasLayerMode,
} from '../utils/atlasLayerCycle';
import { ChapterSliderBar } from './ChapterSliderBar';
import { EntryAvatar, KindIcon, MediaImage } from './KindIcon';
import { MiniRelationEditorModal, type MiniRelationSaveOptions } from './MiniStudioModals';
import { OrganicSuggestionCard, type OrganicPairItem } from './OrganicSuggestionCard';
import { SearchableOptionSelect } from './SearchablePickers';
import { SmartColorPicker } from './SmartColorPicker';
import { ModalSheet, SearchInput } from './UiPrimitives';
import {
  adaptColorForTheme,
  autoColorTerritories,
  collectStoryUsedColors,
  getCartographicTerritoryMetrics,
  getMapBackdropFilter,
  getStoryPaletteById,
  resolveTerritoryFactionInfo,
} from '../utils/appearancePalettes';
import {
  getEffectiveWorkspaceSettings,
  isEntryDiscoveredAt,
} from '../utils/temporalAnalytics';
import {
  ATLAS_MAX_ZOOM,
  ATLAS_MIN_ZOOM,
  clampAtlasPan,
  clientToViewportCenter,
  computePinchCamera,
  createPanAnchor,
  getDistance,
  getMidpoint,
  wheelDeltaToZoomFactor,
  zoomCameraAtFocalPoint,
  type Point2D,
  type ViewportCamera,
} from '../utils/viewportZoom';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import {
  detectSystemReducedMotion,
  interpolateCamera,
  resolveEffectiveMotion,
  stepInertiaVelocity,
} from '../utils/motionEngine';

interface AtlasMapViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  maps: StoryMap[];
  index: CompiledStoryIndex;
  settings: AppSettings;
  focusEntryId?: string | null;
  onClearFocusEntry?: () => void;
  focusMapId?: string | null;
  onClearFocusMap?: () => void;
  onCreateMap: (map: StoryMap) => void;
  onUpdateMap: (mapId: string, updater: (prev: StoryMap) => StoryMap) => void;
  onDeleteMap: (mapId: string) => void;
  onChangeViewChapter: (chapter: UnitNumber, liveFollow: boolean) => void;
  onOpenChapterPage?: (chapter: UnitNumber) => void;
  onUpdateAtlasSettings?: (patch: Partial<AtlasSettings>) => void;
  onUpdateWorkspaceSettings?: (patch: Partial<StoryWorkspaceSettings>) => void;
  onOpenEntry: (entryId: string) => void;
  onPeekEntry: (entryId: string) => void;
  onOpenAtlasSettings?: () => void;
  organicActions?: OrganicActions;
}

type AtlasMode = 'explore' | 'place' | 'draw' | 'move' | 'edit_vertices';

function isTerritoryPin(pin: StoryMapPin): boolean {
  return pin.kind === 'territory' && Array.isArray(pin.polygon) && pin.polygon.length >= 3;
}

function borderDashForStyle(style?: LineStyle): string | undefined {
  if (style === 'dashed') return '7 4';
  if (style === 'dotted') return '2 4';
  return undefined;
}

function MapImageLayer({
  map,
  backdropFilter,
  imageOpacity = 1,
  onAspectRatio,
}: {
  map: StoryMap;
  backdropFilter?: string;
  imageOpacity?: number;
  onAspectRatio?: (ratio: number) => void;
}) {
  const src = useMediaUrl(map.imageBlobKey, map.imageDataUrl);
  if (!src) {
    return (
      <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center gap-2 bg-[var(--surface-subtle)] text-[var(--ink-muted)] p-8 text-center">
        <MapIcon className="w-10 h-10 opacity-40" />
        <p className="text-sm font-medium text-[var(--ink)]">Map image not found on this device</p>
        <p className="text-xs max-w-sm">
          Upload or reconnect the map image via Edit Map (all your pins and territories are safely preserved).
        </p>
      </div>
    );
  }
  const safeOpacity = Math.max(0.1, Math.min(1, Number.isFinite(imageOpacity) ? imageOpacity : 1));
  const imgStyle: React.CSSProperties = {
    opacity: safeOpacity,
    ...(backdropFilter && backdropFilter !== 'none' ? { filter: backdropFilter } : {}),
  };
  return (
    <img
      src={src}
      alt={map.name}
      draggable={false}
      style={imgStyle}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          onAspectRatio?.(img.naturalWidth / img.naturalHeight);
        }
      }}
      className="block w-full h-auto select-none pointer-events-none transition-[filter,opacity] duration-200"
    />
  );
}

export function AtlasMapView({
  story,
  kinds,
  relationTypes,
  entries,
  media,
  maps,
  index,
  settings,
  focusEntryId,
  onClearFocusEntry,
  focusMapId,
  onClearFocusMap,
  onCreateMap,
  onUpdateMap,
  onDeleteMap,
  onChangeViewChapter,
  onOpenChapterPage,
  onUpdateAtlasSettings,
  onUpdateWorkspaceSettings,
  onOpenEntry,
  onPeekEntry,
  onOpenAtlasSettings,
  organicActions,
}: AtlasMapViewProps) {
  const activeMaps = useMemo(
    () =>
      maps
        .filter((m) => m.storyId === story.id && m.deletedAt === null)
        .sort((a, b) => a.sort - b.sort || a.createdAt - b.createdAt),
    [maps, story.id],
  );

  const savedAtlas = useMemo(() => loadStoryPageMemory(story.id).atlas ?? {}, [story.id]);

  const [activeMapId, setActiveMapId] = useState<string>(() => {
    if (focusMapId && activeMaps.some((m) => m.id === focusMapId)) {
      return focusMapId;
    }
    if (savedAtlas.activeMapId && activeMaps.some((m) => m.id === savedAtlas.activeMapId)) {
      return savedAtlas.activeMapId;
    }
    return activeMaps[0]?.id ?? '';
  });

  useEffect(() => {
    if (!focusMapId) return;
    if (activeMaps.some((m) => m.id === focusMapId)) {
      setActiveMapId(focusMapId);
      onClearFocusMap?.();
    }
  }, [focusMapId, activeMaps, onClearFocusMap]);
  const [mapReturnStack, setMapReturnStack] = useState<Array<{ mapId: string; mapName: string }>>(
    () =>
      Array.isArray(savedAtlas.mapReturnStack)
        ? savedAtlas.mapReturnStack.filter((item) => activeMaps.some((m) => m.id === item.mapId))
        : [],
  );
  const [detailMapPrompt, setDetailMapPrompt] = useState<{
    newMapId: string;
    newMapName: string;
    parentMapId: string;
    parentMapName: string;
    pinId: string;
    pinLabel: string;
  } | null>(null);
  const [organicPrompt, setOrganicPrompt] = useState<{
    intent: OrganicIntent;
    headline: string;
    subtitle?: string;
    items: OrganicPairItem[];
    nestedTargetIds?: string[];
    activeNestedTargetId?: string;
    previousTarget?: { entryId: string; name: string } | null;
    dismissKey: string;
    sourceKindId: string | null;
    targetKindId: string | null;
  } | null>(null);
  const [miniRelModal, setMiniRelModal] = useState<{
    open: boolean;
    mode: 'preset' | 'expand' | 'blank';
    relation: RelationType | null;
    preset: RelationPreset | null;
    intent: OrganicIntent;
    sourceKindId: string | null;
    targetKindId: string | null;
    selectedItems: OrganicPairItem[];
    chapter: UnitNumber;
    rememberPreference: boolean;
    unlinkPreviousTargetId?: string | null;
  } | null>(null);

  const activeMap = useMemo(
    () => activeMaps.find((m) => m.id === activeMapId) ?? activeMaps[0] ?? null,
    [activeMaps, activeMapId],
  );

  useEffect(() => {
    if (activeMap && activeMap.id !== activeMapId) {
      setActiveMapId(activeMap.id);
    }
  }, [activeMap, activeMapId]);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const entriesById = useMemo(() => {
    const active = entries.filter((e) => e.deletedAt === null);
    const raw = new Map(active.map((e) => [e.id, e]));
    const resolved = new Map<string, Entry>();
    for (const e of active) {
      const nameAt = getEntryNameAt(index, raw, e.id, story.viewChapter);
      resolved.set(e.id, nameAt && nameAt !== e.name ? { ...e, name: nameAt } : e);
    }
    return resolved;
  }, [entries, index, story.viewChapter]);
  const mediaById = useMemo(
    () => new Map(media.filter((m) => m.deletedAt === null).map((m) => [m.id, m])),
    [media],
  );

  // Local fallback for atlasSettings if parent doesn't supply updater
  const [localAtlasOverride, setLocalAtlasOverride] = useState<Partial<AtlasSettings>>({});
  const effectiveAtlasSettings = useMemo<AtlasSettings>(
    () => ({ ...story.atlasSettings, ...localAtlasOverride }),
    [story.atlasSettings, localAtlasOverride],
  );
  const updateAtlasSettings = (patch: Partial<AtlasSettings>) => {
    if (onUpdateAtlasSettings) {
      onUpdateAtlasSettings(patch);
    } else {
      setLocalAtlasOverride((prev) => ({ ...prev, ...patch }));
    }
    // When adjusting the global Territory Fill slider, clear stale per-territory
    // fillOpacity overrides on the active map so every territory responds immediately.
    if (
      patch.territoryFillOpacity !== undefined &&
      activeMap &&
      activeMap.pins.some((p) => isTerritoryPin(p) && p.fillOpacity !== undefined)
    ) {
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: prev.pins.map((p) =>
          isTerritoryPin(p) && p.fillOpacity !== undefined
            ? { ...p, fillOpacity: undefined }
            : p,
        ),
        updatedAt: Date.now(),
      }));
    }
  };

  // Global display preferences (live-updated via Display popover)
  const pinStyle = effectiveAtlasSettings.pinStyle ?? 'icon';
  const pinSizeScale = effectiveAtlasSettings.pinSizeScale ?? 1;
  const labelSizeScale = effectiveAtlasSettings.labelSizeScale ?? 1;
  const territoryFillOpacity = effectiveAtlasSettings.territoryFillOpacity ?? 0.22;
  const territoryBorderWidth = effectiveAtlasSettings.territoryBorderWidth ?? 2.5;
  const mapImageOpacity = effectiveAtlasSettings.mapImageOpacity ?? 1;
  const pinOpacity = effectiveAtlasSettings.pinOpacity ?? 1;
  const mapBackdrop = effectiveAtlasSettings.mapBackdrop ?? 'original';
  const territoryStyle = effectiveAtlasSettings.territoryStyle ?? 'classic';
  const territoryColorMode = effectiveAtlasSettings.territoryColorMode ?? 'custom';
  const showLabels = effectiveAtlasSettings.showLabels !== false;
  const showPortraitsOnPins = effectiveAtlasSettings.showPortraitsOnPins !== false;
  const showOccupantPortraitsOnMap = effectiveAtlasSettings.showOccupantPortraitsOnMap !== false;
  const showOccupantsOnPins = effectiveAtlasSettings.showOccupantsOnPins !== false;
  const showJourneyChapterLabels = effectiveAtlasSettings.showJourneyChapterLabels !== false;
  const defaultPinSize = effectiveAtlasSettings.defaultPinSize ?? 'md';

  const storyPalette = useMemo(
    () => getStoryPaletteById(story.appearance?.paletteId),
    [story.appearance?.paletteId],
  );
  const storyColors = useMemo(
    () => collectStoryUsedColors(kinds, relationTypes, activeMaps),
    [kinds, relationTypes, activeMaps],
  );
  const backdropFilter = useMemo(
    () => getMapBackdropFilter(mapBackdrop, settings.theme),
    [mapBackdrop, settings.theme],
  );

  // Interactive Modes, True Edge-to-Edge Fullscreen & Mobile Drawers
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsTopBarOpen, setFsTopBarOpen] = useState(false);
  const [fsDrawerOpen, setFsDrawerOpen] = useState(false);
  const [fsSliderOpen, setFsSliderOpen] = useState(false);
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  // Filters (restored per story)
  const [pinSearch, setPinSearch] = useState(() => savedAtlas.pinSearch ?? '');
  const [pinPickerSearch, setPinPickerSearch] = useState('');
  const [kindFilterId, setKindFilterId] = useState<string>(() => savedAtlas.kindFilterId ?? '');
  const [pinTypeFilter, setPinTypeFilter] = useState<AtlasLayerMode>(
    () => normalizeAtlasLayerMode(savedAtlas.pinTypeFilter),
  );
  const layerMeta = getAtlasLayerMeta(pinTypeFilter);
  const cyclePinTypeFilter = useCallback(() => {
    setPinTypeFilter((prev) => getNextAtlasLayerMode(prev));
  }, []);
  const [occupiedOnly, setOccupiedOnly] = useState(() => Boolean(savedAtlas.occupiedOnly));
  const [hideTheories, setHideTheories] = useState(() => Boolean(savedAtlas.hideTheories));
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Journey Tracer state
  const [trackedEntryIds, setTrackedEntryIds] = useState<string[]>(() =>
    Array.isArray(savedAtlas.trackedEntryIds) ? savedAtlas.trackedEntryIds : [],
  );
  const [journeyOnlyMode, setJourneyOnlyMode] = useState(() => Boolean(savedAtlas.journeyOnlyMode));

  // Pinning, Territory Drawing & Vertex Editing state
  const [mode, setMode] = useState<AtlasMode>('explore');
  const [pendingEntryToPlaceId, setPendingEntryToPlaceId] = useState<string>('');
  const [pendingClickCoords, setPendingClickCoords] = useState<MapPoint | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(
    () => savedAtlas.selectedPinId ?? null,
  );
  const [hoveredTerritoryId, setHoveredTerritoryId] = useState<string | null>(null);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [pinCustomizeUndo, setPinCustomizeUndo] = useState(() =>
    createCustomizeUndo<StoryMapPin>(30),
  );

  useEffect(() => {
    setPinCustomizeUndo((prev) => (prev.past.length > 0 ? clearCustomizeUndo(prev) : prev));
  }, [editingPinId]);

  // Territory Drawing state (backed by immutable polygon history so Undo reverses Smooth/Simplify/Freehand/Points)
  const [drawTool, setDrawTool] = useState<'polygon' | 'freehand'>('polygon');
  const [snapToBorders, setSnapToBorders] = useState(true);
  const [draftHistory, setDraftHistory] = useState<PolygonHistoryState>(() => createPolygonHistory());
  const draftPoints = draftHistory.present;
  const canUndoDraft = canUndoPolygon(draftHistory);
  const [hoverSnap, setHoverSnap] = useState<SnapResult | null>(null);
  const [redrawingPinId, setRedrawingPinId] = useState<string | null>(null);
  const [pendingTerritoryPolygon, setPendingTerritoryPolygon] = useState<MapPoint[] | null>(null);
  const freehandActiveRef = useRef(false);
  const freehandRawRef = useRef<MapPoint[]>([]);
  const freehandBaseHistoryRef = useRef<PolygonHistoryState | null>(null);

  // Territory Vertex Editing state
  const [editingVertexPinId, setEditingVertexPinId] = useState<string | null>(null);
  const [editVertexPast, setEditVertexPast] = useState<MapPoint[][]>([]);
  const [removeVertexMode, setRemoveVertexMode] = useState(false);
  const [vertexPreview, setVertexPreview] = useState<{
    pinId: string;
    index: number;
    x: number;
    y: number;
  } | null>(null);
  const draggingVertexRef = useRef<{ pinId: string; index: number } | null>(null);
  const vertexPreviewRef = useRef<{ pinId: string; index: number; x: number; y: number } | null>(null);

  // Map Create / Edit modal state
  const [mapModalMode, setMapModalMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [mapNameDraft, setMapNameDraft] = useState('');
  const [mapDescDraft, setMapDescDraft] = useState('');
  const [mapCompressed, setMapCompressed] = useState<CompressedImageResult | null>(null);
  const [mapCompressing, setMapCompressing] = useState(false);
  const [mapModalError, setMapModalError] = useState<string | null>(null);
  const mapFileInputRef = useRef<HTMLInputElement | null>(null);

  // Unified Pan & Zoom camera (smooth cursor-anchored wheel + multi-pointer pinch with zero jump)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState<ViewportCamera>(() => {
    const c = savedAtlas.camera;
    if (
      c &&
      Number.isFinite(c.x) &&
      Number.isFinite(c.y) &&
      Number.isFinite(c.zoom) &&
      c.zoom >= ATLAS_MIN_ZOOM &&
      c.zoom <= ATLAS_MAX_ZOOM
    ) {
      return c;
    }
    return { x: 0, y: 0, zoom: 1 };
  });
  const cameraRef = useRef<ViewportCamera>(camera);
  cameraRef.current = camera;
  const lastLoadedMapIdRef = useRef<string | undefined>(activeMap?.id);
  const zoom = camera.zoom;
  const pan = { x: camera.x, y: camera.y };

  const [isGesturing, setIsGesturing] = useState(false);
  const [isCameraAnimating, setIsCameraAnimating] = useState(false);
  const [ripplePin, setRipplePin] = useState<{
    x: number;
    y: number;
    color: string;
    key: number;
  } | null>(null);
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const pinchStateRef = useRef<{
    startCam: ViewportCamera;
    startMid: Point2D;
    startDist: number;
  } | null>(null);
  const panAnchorRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const gestureMovedRef = useRef(false);

  // Resolved Motion & Feel profile for Atlas Maps
  const motionProfile = useMemo(
    () => resolveEffectiveMotion(settings.motion, detectSystemReducedMotion()),
    [settings.motion],
  );
  const motionProfileRef = useRef(motionProfile);
  motionProfileRef.current = motionProfile;

  // rAF handles for camera fly-to & kinetic pan inertia
  const flyRafRef = useRef<number | null>(null);
  const inertiaRafRef = useRef<number | null>(null);
  const panVelocityRef = useRef<{ vx: number; vy: number; lastX: number; lastY: number; lastTs: number }>({
    vx: 0,
    vy: 0,
    lastX: 0,
    lastY: 0,
    lastTs: 0,
  });

  const cancelAtlasCameraMotion = useCallback(() => {
    if (flyRafRef.current != null) {
      window.cancelAnimationFrame(flyRafRef.current);
      flyRafRef.current = null;
    }
    if (inertiaRafRef.current != null) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    setIsCameraAnimating(false);
  }, []);

  useEffect(() => () => cancelAtlasCameraMotion(), [cancelAtlasCameraMotion]);

  const [dragPreviewPos, setDragPreviewPos] = useState<{ pinId: string; x: number; y: number } | null>(
    null,
  );
  const draggingPinIdRef = useRef<string | null>(null);
  const dragPreviewPosRef = useRef<{ pinId: string; x: number; y: number } | null>(null);

  const clampCameraForViewport = useCallback((next: ViewportCamera): ViewportCamera => {
    const vp = viewportRef.current;
    const st = stageRef.current;
    if (vp && st) {
      const vpRect = vp.getBoundingClientRect();
      const baseW = st.offsetWidth || vpRect.width;
      const baseH = st.offsetHeight || vpRect.height;
      const safePan = clampAtlasPan(
        { x: next.x, y: next.y },
        next.zoom,
        vpRect.width,
        vpRect.height,
        baseW,
        baseH,
      );
      return { x: safePan.x, y: safePan.y, zoom: next.zoom };
    }
    return next;
  }, []);

  const applyCamera = useCallback(
    (next: ViewportCamera) => {
      const clamped = clampCameraForViewport(next);
      cameraRef.current = clamped;
      setCamera(clamped);
    },
    [clampCameraForViewport],
  );

  const flyAtlasToCamera = useCallback(
    (target: ViewportCamera, durationOverrideMs?: number) => {
      cancelAtlasCameraMotion();
      const clampedTarget = clampCameraForViewport(target);
      const profile = motionProfileRef.current;
      const duration =
        durationOverrideMs !== undefined
          ? profile.allowCanvasPhysics
            ? durationOverrideMs
            : 0
          : profile.allowCanvasPhysics
            ? profile.cameraFlyMs
            : 0;

      if (duration <= 0) {
        cameraRef.current = clampedTarget;
        setCamera(clampedTarget);
        return;
      }

      const from = { ...cameraRef.current };
      const dist =
        Math.hypot(clampedTarget.x - from.x, clampedTarget.y - from.y) +
        Math.abs(clampedTarget.zoom - from.zoom) * 140;
      if (dist < 1.5) {
        cameraRef.current = clampedTarget;
        setCamera(clampedTarget);
        return;
      }

      const startTs = performance.now();
      setIsCameraAnimating(true);
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTs) / duration);
        const frameCam = clampCameraForViewport(interpolateCamera(from, clampedTarget, progress));
        cameraRef.current = frameCam;
        setCamera(frameCam);
        if (progress < 1) {
          flyRafRef.current = window.requestAnimationFrame(step);
        } else {
          flyRafRef.current = null;
          setIsCameraAnimating(false);
        }
      };
      flyRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelAtlasCameraMotion, clampCameraForViewport],
  );

  const startAtlasPanInertia = useCallback(
    (vx: number, vy: number) => {
      const profile = motionProfileRef.current;
      if (!profile.allowCanvasPhysics || profile.inertiaFriction <= 0) return;
      if (Math.hypot(vx, vy) < 1.2) return;
      cancelAtlasCameraMotion();
      let curVx = vx;
      let curVy = vy;
      let lastTs = performance.now();
      setIsCameraAnimating(true);
      const tick = (now: number) => {
        const dt = Math.min(48, Math.max(4, now - lastTs));
        lastTs = now;
        const stepped = stepInertiaVelocity(
          curVx,
          curVy,
          dt,
          profile.inertiaFriction,
          profile.inertiaMinVelocity,
        );
        curVx = stepped.vx;
        curVy = stepped.vy;
        const prev = cameraRef.current;
        const next = clampCameraForViewport({
          ...prev,
          x: prev.x + stepped.dx,
          y: prev.y + stepped.dy,
        });
        const moved = Math.hypot(next.x - prev.x, next.y - prev.y);
        cameraRef.current = next;
        setCamera(next);
        if (!stepped.done && moved > 0.12) {
          inertiaRafRef.current = window.requestAnimationFrame(tick);
        } else {
          inertiaRafRef.current = null;
          setIsCameraAnimating(false);
        }
      };
      inertiaRafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAtlasCameraMotion, clampCameraForViewport],
  );

  const focusAndFlyToPin = useCallback(
    (pin: StoryMapPin, opts?: { minZoom?: number }) => {
      setSelectedPinId(pin.id);
      const vp = viewportRef.current;
      const st = stageRef.current;
      const entry = entriesById.get(pin.entryId);
      const kind = entry ? kindsById.get(entry.kindId) : null;
      const accentColor = pin.colorOverride || kind?.color || '#4F46E5';

      if (motionProfileRef.current.allowAmbient) {
        setRipplePin({ x: pin.x, y: pin.y, color: accentColor, key: Date.now() });
      }

      if (!vp || !st) return;
      const baseW = st.offsetWidth || vp.getBoundingClientRect().width;
      const baseH = st.offsetHeight || vp.getBoundingClientRect().height;
      const desiredZoom = Math.min(
        ATLAS_MAX_ZOOM,
        Math.max(cameraRef.current.zoom, opts?.minZoom ?? (isTerritoryPin(pin) ? 1.45 : 1.85)),
      );
      const dx = ((pin.x - 50) / 100) * baseW;
      const dy = ((pin.y - 50) / 100) * baseH;
      flyAtlasToCamera({
        x: -dx * desiredZoom,
        y: -dy * desiredZoom,
        zoom: desiredZoom,
      });
    },
    [entriesById, flyAtlasToCamera, kindsById],
  );

  const zoomAtlasByFactor = (factor: number) => {
    const next = zoomCameraAtFocalPoint(
      cameraRef.current,
      cameraRef.current.zoom * factor,
      0,
      0,
      ATLAS_MIN_ZOOM,
      ATLAS_MAX_ZOOM,
    );
    flyAtlasToCamera(next, Math.min(260, motionProfileRef.current.cameraFlyMs));
  };

  const nativeFsEnteredRef = useRef(false);

  const enterFullscreen = () => {
    setFsTopBarOpen(false);
    setFsDrawerOpen(false);
    setFsSliderOpen(false);
    setDisplayPopoverOpen(false);
    setMobileToolsOpen(false);
    setIsFullscreen(true);
    try {
      const docEl = document.documentElement;
      if (docEl.requestFullscreen && !document.fullscreenElement) {
        void docEl
          .requestFullscreen()
          .then(() => {
            nativeFsEnteredRef.current = true;
          })
          .catch(() => {
            nativeFsEnteredRef.current = false;
          });
      }
    } catch {
      nativeFsEnteredRef.current = false;
    }
  };

  const exitFullscreen = () => {
    nativeFsEnteredRef.current = false;
    setIsFullscreen(false);
    setFsTopBarOpen(false);
    setFsDrawerOpen(false);
    setFsSliderOpen(false);
    setDisplayPopoverOpen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  // Lock background scroll, tag documentElement for Peek drawer alignment & keep native fullscreen in sync
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.dataset.atlasFullscreen = 'true';
    const onFsChange = () => {
      if (!document.fullscreenElement && nativeFsEnteredRef.current) {
        nativeFsEnteredRef.current = false;
        setIsFullscreen(false);
        setFsTopBarOpen(false);
        setFsDrawerOpen(false);
        setFsSliderOpen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.documentElement.dataset.atlasFullscreen;
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreen]);

  // Native non-passive cursor-anchored wheel zoom + Safari pinch-zoom guard
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !activeMap) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAtlasCameraMotion();
      const rect = el.getBoundingClientRect();
      const focal = clientToViewportCenter(e.clientX, e.clientY, rect);
      const factor = wheelDeltaToZoomFactor(e.deltaY, e.deltaMode, e.ctrlKey);
      const next = zoomCameraAtFocalPoint(
        cameraRef.current,
        cameraRef.current.zoom * factor,
        focal.x,
        focal.y,
        ATLAS_MIN_ZOOM,
        ATLAS_MAX_ZOOM,
      );
      const st = stageRef.current;
      const baseW = st?.offsetWidth || rect.width;
      const baseH = st?.offsetHeight || rect.height;
      const safePan = clampAtlasPan(
        { x: next.x, y: next.y },
        next.zoom,
        rect.width,
        rect.height,
        baseW,
        baseH,
      );
      const finalCam = { x: safePan.x, y: safePan.y, zoom: next.zoom };
      cameraRef.current = finalCam;
      setCamera(finalCam);
    };
    const onTouchMoveGuard = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMoveGuard, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('touchmove', onTouchMoveGuard);
    };
  }, [activeMap, isFullscreen]);

  // Reset camera & active touch/pointer gesture state cleanly only when user switches to a different map
  useEffect(() => {
    if (lastLoadedMapIdRef.current === activeMap?.id) return;
    lastLoadedMapIdRef.current = activeMap?.id;
    const resetCam: ViewportCamera = { x: 0, y: 0, zoom: 1 };
    cameraRef.current = resetCam;
    setCamera(resetCam);
    activePointersRef.current.clear();
    pinchStateRef.current = null;
    panAnchorRef.current = null;
    gestureMovedRef.current = false;
    setIsGesturing(false);
  }, [activeMap?.id]);

  // Persist Atlas state per story (debounced lightly for smooth pan/zoom)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveStoryPageMemoryPatch(story.id, {
        atlas: {
          activeMapId,
          camera,
          trackedEntryIds,
          journeyOnlyMode,
          pinSearch,
          selectedPinId,
          kindFilterId,
          pinTypeFilter,
          occupiedOnly,
          hideTheories,
          mapReturnStack,
        },
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    story.id,
    activeMapId,
    camera,
    trackedEntryIds,
    journeyOnlyMode,
    pinSearch,
    selectedPinId,
    kindFilterId,
    pinTypeFilter,
    occupiedOnly,
    hideTheories,
    mapReturnStack,
  ]);

  // Clean up temporary preview ObjectURL
  useEffect(() => {
    return () => {
      if (mapCompressed?.objectUrl) {
        try {
          URL.revokeObjectURL(mapCompressed.objectUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [mapCompressed]);

  // Handle incoming focusEntryId (e.g. clicking "On Map" or "Journey" from an Entry Sheet)
  useEffect(() => {
    if (!focusEntryId) return;
    const targetEntry = entriesById.get(focusEntryId);
    if (!targetEntry) return;
    const locKindIds = getLocationKindIds(kinds, story, relationTypes);
    const isLoc = locKindIds.has(targetEntry.kindId);

    if (isLoc) {
      const foundMap = activeMaps.find((m) => m.pins.some((p) => p.entryId === focusEntryId));
      if (foundMap) {
        setActiveMapId(foundMap.id);
        const pin = foundMap.pins.find((p) => p.entryId === focusEntryId);
        if (pin) setSelectedPinId(pin.id);
      } else if (activeMap) {
        setMode('place');
        setPendingEntryToPlaceId(focusEntryId);
      }
    } else {
      setTrackedEntryIds((prev) => (prev.includes(focusEntryId) ? prev : [...prev, focusEntryId]));
      setJourneyOnlyMode(true);
    }
    onClearFocusEntry?.();
  }, [focusEntryId, entriesById, kinds, story, relationTypes, activeMaps, activeMap, onClearFocusEntry]);

  const pinnableEntries = useMemo(
    () => getPinnableLocationEntries(story, kinds, entries, relationTypes),
    [story, kinds, entries, relationTypes],
  );

  const pinnableKinds = useMemo(() => {
    const ids = new Set(pinnableEntries.map((e) => e.kindId));
    return kinds.filter((k) => ids.has(k.id));
  }, [pinnableEntries, kinds]);

  const pinnedEntryIdSet = useMemo(
    () => new Set((activeMap?.pins ?? []).map((p) => p.entryId)),
    [activeMap],
  );

  const allPinnableOptions = useMemo(() => {
    return pinnableEntries
      .slice()
      .sort((a, b) => {
        const aPinned = pinnedEntryIdSet.has(a.id) ? 1 : 0;
        const bPinned = pinnedEntryIdSet.has(b.id) ? 1 : 0;
        if (aPinned !== bPinned) return aPinned - bPinned;
        return a.name.localeCompare(b.name);
      })
      .map((e) => {
        const k = kindsById.get(e.kindId);
        const alreadyPinned = pinnedEntryIdSet.has(e.id);
        return {
          value: e.id,
          label: e.name,
          sublabel: alreadyPinned ? `${k?.name ?? 'Place'} · move here` : k?.name,
          sigil: k?.sigil,
          color: k?.color,
        };
      });
  }, [pinnableEntries, pinnedEntryIdSet, kindsById]);

  const filteredPinPickerEntries = useMemo(() => {
    const q = normalizeName(pinPickerSearch);
    return pinnableEntries
      .slice()
      .sort((a, b) => {
        const aPinned = pinnedEntryIdSet.has(a.id) ? 1 : 0;
        const bPinned = pinnedEntryIdSet.has(b.id) ? 1 : 0;
        if (aPinned !== bPinned) return aPinned - bPinned;
        return a.name.localeCompare(b.name);
      })
      .filter((e) => {
        if (!q) return true;
        const k = kindsById.get(e.kindId);
        return (
          normalizeName(e.name).includes(q) ||
          (k && normalizeName(k.name).includes(q))
        );
      });
  }, [pinnableEntries, pinnedEntryIdSet, pinPickerSearch, kindsById]);

  const trackableEntryOptions = useMemo(() => {
    const locIds = getLocationKindIds(kinds, story, relationTypes);
    const timelineIds = new Set(kinds.filter((k) => k.isTimeline).map((k) => k.id));
    return entries
      .filter(
        (e) =>
          e.storyId === story.id &&
          e.deletedAt === null &&
          !locIds.has(e.kindId) &&
          !timelineIds.has(e.kindId),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => {
        const k = kindsById.get(e.kindId);
        return {
          value: e.id,
          label: e.name,
          sublabel: k?.name,
          sigil: k?.sigil,
          color: k?.color,
        };
      });
  }, [entries, story, kinds, relationTypes, kindsById]);

  const locationRelIds = useMemo(
    () => resolveLocationRelationIds(story, kinds, relationTypes),
    [story, kinds, relationTypes],
  );

  const occupantsByLocationId = useMemo(() => {
    if (!activeMap) return new Map<string, MapPinOccupant[]>();
    return computePinOccupantsAtChapter({
      map: activeMap,
      story,
      kinds,
      relationTypes,
      entries,
      index,
      viewChapter: story.viewChapter,
      hideTheories,
    });
  }, [activeMap, story, kinds, relationTypes, entries, index, hideTheories]);

  const journeys: EntryJourneyResult[] = useMemo(() => {
    return trackedEntryIds.map((eid) =>
      computeEntryJourney({
        entryId: eid,
        map: activeMap,
        story,
        kinds,
        relationTypes,
        entries,
        index,
        upToChapter: story.viewChapter,
        hideTheories,
      }),
    );
  }, [trackedEntryIds, activeMap, story, kinds, relationTypes, entries, index, hideTheories]);

  const journeyPinIds = useMemo(() => {
    const ids = new Set<string>();
    for (const j of journeys) {
      for (const s of j.onMapStops) {
        if (s.pin) ids.add(s.pin.id);
      }
    }
    return ids;
  }, [journeys]);

  const fogMode: FogOfWarMode = getEffectiveWorkspaceSettings(story).fogOfWarMode;
  const cycleFogMode = () => {
    const order: FogOfWarMode[] = ['off', 'dim', 'hide'];
    const next = order[(order.indexOf(fogMode) + 1) % order.length];
    onUpdateWorkspaceSettings?.({ fogOfWarMode: next });
  };

  const visiblePins = useMemo(() => {
    if (!activeMap) return [];
    const q = normalizeName(pinSearch);
    return activeMap.pins.filter((pin) => {
      const entry = entriesById.get(pin.entryId);
      if (!entry) return false;
      if (fogMode === 'hide' && !isEntryDiscoveredAt(index, pin.entryId, story.viewChapter)) {
        return false;
      }
      const isTerr = isTerritoryPin(pin);
      if (!isPinVisibleInLayerMode(isTerr, pinTypeFilter)) return false;
      if (journeyOnlyMode && trackedEntryIds.length > 0 && !journeyPinIds.has(pin.id)) {
        return false;
      }
      if (kindFilterId && entry.kindId !== kindFilterId) return false;
      if (occupiedOnly && (occupantsByLocationId.get(pin.entryId)?.length ?? 0) === 0) {
        return false;
      }
      if (q) {
        const label = normalizeName(pin.labelOverride || entry.name);
        const note = normalizeName(pin.note || '');
        if (!label.includes(q) && !note.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeMap,
    entriesById,
    fogMode,
    index,
    story.viewChapter,
    pinTypeFilter,
    journeyOnlyMode,
    trackedEntryIds.length,
    journeyPinIds,
    kindFilterId,
    occupiedOnly,
    occupantsByLocationId,
    pinSearch,
  ]);

  // Split visiblePins into Territories (sorted largest-first so smaller nested regions sit on top & are clickable!) and Point Pins
  const visibleTerritories = useMemo(() => {
    return visiblePins
      .filter(isTerritoryPin)
      .slice()
      .sort(
        (a, b) =>
          polygonAreaPercent(b.polygon ?? []) - polygonAreaPercent(a.polygon ?? []),
      );
  }, [visiblePins]);

  const visiblePointPins = useMemo(
    () => visiblePins.filter((p) => !isTerritoryPin(p)),
    [visiblePins],
  );

  // Political / Faction territory lens (computed live at current chapter)
  const territoryFactionMap = useMemo(() => {
    const out = new Map<string, { factionId: string; factionName: string; color: string }>();
    if (territoryColorMode !== 'faction' || visibleTerritories.length === 0) return out;
    const activeLinks = getActiveLinks(index, story.viewChapter, { hideTheories });
    for (const terr of visibleTerritories) {
      const info = resolveTerritoryFactionInfo(
        terr.entryId,
        activeLinks,
        entriesById,
        kindsById,
        story,
        storyPalette.territoryColors,
      );
      if (info) out.set(terr.id, info);
    }
    return out;
  }, [
    territoryColorMode,
    visibleTerritories,
    index,
    story,
    hideTheories,
    entriesById,
    kindsById,
    storyPalette.territoryColors,
  ]);

  const factionLegendItems = useMemo(() => {
    if (territoryColorMode !== 'faction' || territoryFactionMap.size === 0) return [];
    const byId = new Map<string, { factionId: string; factionName: string; color: string; count: number }>();
    for (const info of territoryFactionMap.values()) {
      const existing = byId.get(info.factionId);
      if (existing) {
        existing.count += 1;
      } else {
        byId.set(info.factionId, { ...info, count: 1 });
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.count - a.count || a.factionName.localeCompare(b.factionName));
  }, [territoryColorMode, territoryFactionMap]);

  const resolvePinDisplayColor = (pin: StoryMapPin, kindColor?: string): string => {
    let raw = kindColor || '#4F46E5';
    if (isTerritoryPin(pin)) {
      if (territoryColorMode === 'faction') {
        const fInfo = territoryFactionMap.get(pin.id);
        raw = fInfo?.color ?? '#64748B';
      } else if (territoryColorMode === 'kind') {
        raw = kindColor || '#4F46E5';
      } else {
        raw = pin.colorOverride || kindColor || '#4F46E5';
      }
    } else {
      raw = pin.colorOverride || kindColor || '#4F46E5';
    }
    return adaptColorForTheme(
      raw,
      settings.theme,
      settings.colorVibrancy ?? 'balanced',
      settings.autoDarkContrast !== false,
    );
  };

  const handleAutoColorTerritories = () => {
    if (!activeMap) return;
    onUpdateMap(activeMap.id, (prev) => ({
      ...prev,
      pins: autoColorTerritories(prev.pins, storyPalette.territoryColors, true),
      updatedAt: Date.now(),
    }));
    if (territoryColorMode !== 'custom') {
      updateAtlasSettings({ territoryColorMode: 'custom' });
    }
  };

  // Neighbor polygons used by Magnetic Border Snapping
  const neighborPolygons = useMemo<MapPoint[][]>(() => {
    if (!activeMap) return [];
    const excludeId = mode === 'edit_vertices' ? editingVertexPinId : redrawingPinId;
    return activeMap.pins
      .filter((p) => isTerritoryPin(p) && p.id !== excludeId)
      .map((p) => p.polygon!);
  }, [activeMap, mode, editingVertexPinId, redrawingPinId]);

  const selectedPin = useMemo(
    () => activeMap?.pins.find((p) => p.id === selectedPinId) ?? null,
    [activeMap, selectedPinId],
  );
  const selectedPinEntry = selectedPin ? entriesById.get(selectedPin.entryId) ?? null : null;
  const selectedPinKind = selectedPinEntry ? kindsById.get(selectedPinEntry.kindId) ?? null : null;
  const selectedPinSnap = useMemo(() => {
    if (!selectedPinEntry) return null;
    return getEntrySnapshot(index, entriesById, kindsById, selectedPinEntry.id, story.viewChapter, {
      hideTheories,
      showFuture: true,
    });
  }, [selectedPinEntry, index, entriesById, kindsById, story.viewChapter, hideTheories]);

  const editingVertexPin = useMemo(
    () => activeMap?.pins.find((p) => p.id === editingVertexPinId) ?? null,
    [activeMap, editingVertexPinId],
  );

  const getEntryMedia = (eid: string): MediaItem | null => {
    const snap = getEntrySnapshot(index, entriesById, kindsById, eid, story.viewChapter, {
      hideTheories,
      showFuture: true,
    });
    return snap?.pictureId ? mediaById.get(snap.pictureId) ?? null : null;
  };

  // Keep pendingTerritoryPolygon synced when user clicks Smooth, Simplify, or Undo after pressing Finish
  useEffect(() => {
    if (!pendingTerritoryPolygon) return;
    if (draftPoints.length < 3) {
      setPendingTerritoryPolygon(null);
    } else if (!arePolygonsEqual(pendingTerritoryPolygon, draftPoints)) {
      setPendingTerritoryPolygon(draftPoints);
    }
  }, [draftPoints, pendingTerritoryPolygon]);

  const resetDraftPolygon = () => {
    freehandActiveRef.current = false;
    freehandRawRef.current = [];
    freehandBaseHistoryRef.current = null;
    setDraftHistory(createPolygonHistory());
  };

  const commitDraftPolygon = (updater: (prev: MapPoint[]) => MapPoint[]) => {
    setDraftHistory((prevHist) => commitPolygonChange(prevHist, updater(prevHist.present)));
  };

  const handleUndoDraft = () => {
    setDraftHistory((prevHist) => undoPolygonChange(prevHist));
  };

  const enterEditVertices = (pinId: string) => {
    setEditingVertexPinId(pinId);
    setEditVertexPast([]);
    setRemoveVertexMode(false);
    draggingVertexRef.current = null;
    vertexPreviewRef.current = null;
    setVertexPreview(null);
    setMode('edit_vertices');
  };

  const applyEditVertexPolygon = (pinId: string, updater: (poly: MapPoint[]) => MapPoint[]) => {
    if (!activeMap) return;
    const targetPin = activeMap.pins.find((p) => p.id === pinId);
    if (!targetPin?.polygon) return;
    const prevPoly = targetPin.polygon;
    const nextPoly = updater(prevPoly);
    if (nextPoly.length < 3 || arePolygonsEqual(prevPoly, nextPoly)) return;
    const snapshot = clonePolygon(prevPoly);
    setEditVertexPast((past) => {
      const nextPast = [...past, snapshot];
      return nextPast.length > 50 ? nextPast.slice(nextPast.length - 50) : nextPast;
    });
    onUpdateMap(activeMap.id, (prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === pinId ? { ...p, polygon: clonePolygon(nextPoly) } : p)),
      updatedAt: Date.now(),
    }));
  };

  const handleUndoVertexEdit = () => {
    if (!activeMap || !editingVertexPinId || editVertexPast.length === 0) return;
    const restored = editVertexPast[editVertexPast.length - 1];
    setEditVertexPast((past) => past.slice(0, -1));
    draggingVertexRef.current = null;
    vertexPreviewRef.current = null;
    setVertexPreview(null);
    onUpdateMap(activeMap.id, (prev) => ({
      ...prev,
      pins: prev.pins.map((p) =>
        p.id === editingVertexPinId ? { ...p, polygon: clonePolygon(restored) } : p,
      ),
      updatedAt: Date.now(),
    }));
  };

  // Keyboard shortcuts for Drawing / Editing Territory Borders / Fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      const isUndoKey =
        e.key === 'Backspace' ||
        ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && !e.shiftKey);

      if (e.key === 'Escape') {
        if (mode === 'draw') {
          resetDraftPolygon();
          setPendingTerritoryPolygon(null);
          setRedrawingPinId(null);
          setHoverSnap(null);
          setMode('explore');
          return;
        }
        if (mode === 'edit_vertices') {
          setEditingVertexPinId(null);
          setEditVertexPast([]);
          setRemoveVertexMode(false);
          setMode('explore');
          return;
        }
        if (mode === 'place' || mode === 'move') {
          setPendingClickCoords(null);
          setMode('explore');
          return;
        }
        if (
          isFullscreen &&
          !editingPinId &&
          !displayPopoverOpen &&
          !pendingClickCoords &&
          !pendingTerritoryPolygon &&
          !detailMapPrompt &&
          mapModalMode === 'closed' &&
          !document.querySelector('[role="dialog"]')
        ) {
          exitFullscreen();
        }
      } else if (mode === 'draw' && isUndoKey) {
        if (canUndoDraft) {
          e.preventDefault();
          e.stopImmediatePropagation();
          handleUndoDraft();
        }
      } else if (mode === 'edit_vertices' && isUndoKey) {
        if (editVertexPast.length > 0) {
          e.preventDefault();
          e.stopImmediatePropagation();
          handleUndoVertexEdit();
        }
      } else if (mode === 'draw' && e.key === 'Enter' && draftPoints.length >= 3) {
        e.preventDefault();
        finishDraftTerritory(draftPoints);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // Map modal handlers
  const openCreateMapModal = () => {
    setMapModalMode('create');
    setMapNameDraft('');
    setMapDescDraft('');
    setMapCompressed(null);
    setMapModalError(null);
  };

  const openEditMapModal = () => {
    if (!activeMap) return;
    setMapModalMode('edit');
    setMapNameDraft(activeMap.name);
    setMapDescDraft(activeMap.description ?? '');
    setMapCompressed(null);
    setMapModalError(null);
  };

  const handleMapImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMapModalError('Please choose an image file (PNG, JPEG, WebP).');
      return;
    }
    setMapCompressing(true);
    setMapModalError(null);
    try {
      const res = await compressImageFile(file, {
        maxPx: settings.mediaMaxMapPx ?? 2200,
        quality: settings.mediaQuality ?? 0.82,
      });
      setMapCompressed(res);
      if (!mapNameDraft.trim()) {
        setMapNameDraft(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      setMapModalError('Could not load that image. Try a different file.');
    } finally {
      setMapCompressing(false);
    }
  };

  const handleSaveMapModal = async () => {
    const name = mapNameDraft.trim();
    if (!name) {
      setMapModalError('Give this map a name first.');
      return;
    }
    const now = Date.now();
    if (mapModalMode === 'create') {
      if (!mapCompressed) {
        setMapModalError('Upload a map image first.');
        return;
      }
      const mapId = createId('map');
      const blobKey = `atlas_${mapId}`;
      await saveMediaBlob(blobKey, mapCompressed.blob, {
        mimeType: mapCompressed.mimeType,
        width: mapCompressed.width,
        height: mapCompressed.height,
      });
      const newMap: StoryMap = {
        id: mapId,
        storyId: story.id,
        name,
        description: mapDescDraft.trim() || undefined,
        imageBlobKey: blobKey,
        imageWidth: mapCompressed.width,
        imageHeight: mapCompressed.height,
        imageByteSize: mapCompressed.byteSize,
        pins: [],
        sort: activeMaps.length,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      onCreateMap(newMap);
      setActiveMapId(mapId);
      const resetCam = { x: 0, y: 0, zoom: 1 };
      cameraRef.current = resetCam;
      setCamera(resetCam);
      setMapModalMode('closed');

      // Organic detail-map suggestion: if the new map's name matches an existing pinned entry on another map
      if (isOrganicTriggerEnabled(story, 'atlasDetailMap', 'atlas_detail_map')) {
        const normNew = normalizeName(newMap.name);
        if (normNew.length >= 3) {
          outer: for (const otherMap of activeMaps) {
            for (const pin of otherMap.pins) {
              if (pin.linkedMapId) continue;
              const ent = entriesById.get(pin.entryId);
              if (!ent) continue;
              const normPin = normalizeName(pin.labelOverride || ent.name);
              const normEnt = normalizeName(ent.name);
              if (
                normPin === normNew ||
                normEnt === normNew ||
                (normEnt.length >= 4 && normNew.includes(normEnt)) ||
                (normNew.length >= 4 && normEnt.includes(normNew))
              ) {
                setDetailMapPrompt({
                  newMapId: mapId,
                  newMapName: newMap.name,
                  parentMapId: otherMap.id,
                  parentMapName: otherMap.name,
                  pinId: pin.id,
                  pinLabel: pin.labelOverride || ent.name,
                });
                break outer;
              }
            }
          }
        }
      }
    } else if (mapModalMode === 'edit' && activeMap) {
      let nextBlobKey = activeMap.imageBlobKey;
      let nextW = activeMap.imageWidth;
      let nextH = activeMap.imageHeight;
      let nextBytes = activeMap.imageByteSize;
      if (mapCompressed) {
        const blobKey = `atlas_${activeMap.id}_${now}`;
        await saveMediaBlob(blobKey, mapCompressed.blob, {
          mimeType: mapCompressed.mimeType,
          width: mapCompressed.width,
          height: mapCompressed.height,
        });
        nextBlobKey = blobKey;
        nextW = mapCompressed.width;
        nextH = mapCompressed.height;
        nextBytes = mapCompressed.byteSize;
      }
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        name,
        description: mapDescDraft.trim() || undefined,
        imageBlobKey: nextBlobKey,
        imageWidth: nextW,
        imageHeight: nextH,
        imageByteSize: nextBytes,
        updatedAt: now,
      }));
      setMapModalMode('closed');
    }
  };

  const resetViewport = () => {
    flyAtlasToCamera({ x: 0, y: 0, zoom: 1 });
  };

  const exitSpecialModes = () => {
    setMode('explore');
    setPendingClickCoords(null);
    setPendingTerritoryPolygon(null);
    resetDraftPolygon();
    setHoverSnap(null);
    setRedrawingPinId(null);
    setEditingVertexPinId(null);
    setEditVertexPast([]);
    setRemoveVertexMode(false);
  };

  const clientToPercent = (clientX: number, clientY: number): MapPoint | null => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0.4, Math.min(99.6, Number((((clientX - rect.left) / rect.width) * 100).toFixed(2))));
    const y = Math.max(0.4, Math.min(99.6, Number((((clientY - rect.top) / rect.height) * 100).toFixed(2))));
    return { x, y };
  };

  const applySnapIfEnabled = (raw: MapPoint): SnapResult => {
    if (!snapToBorders || neighborPolygons.length === 0) {
      return { x: raw.x, y: raw.y, snapped: null };
    }
    const vThresh = 1.65 / Math.sqrt(Math.max(0.7, zoom));
    const eThresh = 1.15 / Math.sqrt(Math.max(0.7, zoom));
    return snapPointToTerritories(raw, neighborPolygons, vThresh, eThresh);
  };

  const defaultOrganicChapter = useMemo(() => {
    const cfg = getEffectiveOrganicSettings(story);
    return cfg.defaultMapLinkChapter === 'zero' ? 0 : story.viewChapter;
  }, [story]);

  const findEnclosingTerritories = (
    mapPins: StoryMapPin[],
    pt: MapPoint,
    excludeEntryId: string,
  ): StoryMapPin[] => {
    return mapPins
      .filter(
        (p) =>
          p.entryId !== excludeEntryId &&
          p.kind === 'territory' &&
          p.polygon &&
          p.polygon.length >= 3 &&
          isPointInPolygon(pt, p.polygon),
      )
      .sort(
        (a, b) =>
          polygonAreaPercent(a.polygon ?? []) - polygonAreaPercent(b.polygon ?? []),
      );
  };

  const triggerPinInTerritoryPrompt = (
    entryId: string,
    pt: MapPoint,
    mapPins: StoryMapPin[],
    opts?: { previousTarget?: { entryId: string; name: string } | null; trigger: 'atlasContainment' | 'atlasPinMove' },
  ) => {
    if (!organicActions) return;
    const dismissKey = opts?.trigger === 'atlasPinMove' ? 'atlas_pin_move' : 'atlas_containment';
    if (!isOrganicTriggerEnabled(story, opts?.trigger ?? 'atlasContainment', dismissKey)) return;
    const srcEntry = entriesById.get(entryId);
    if (!srcEntry) return;
    const srcKind = kindsById.get(srcEntry.kindId) ?? null;

    const enclosing = findEnclosingTerritories(mapPins, pt, entryId);
    if (enclosing.length === 0) return;

    // Filter to unlinked enclosing territories
    const unlinkedEnclosing = enclosing.filter((terr) => {
      const tgtEntry = entriesById.get(terr.entryId);
      if (!tgtEntry) return false;
      const res = resolveOrganicRelation({
        story,
        kinds,
        relationTypes,
        entries,
        index,
        intent: 'location_containment',
        sourceKindId: srcEntry.kindId,
        targetKindId: tgtEntry.kindId,
        userRelationPresets: organicActions.userRelationPresets,
        chapter: defaultOrganicChapter,
        pairCheck: { sourceId: srcEntry.id, targetId: tgtEntry.id },
      });
      return !res.alreadyLinked;
    });
    if (unlinkedEnclosing.length === 0) return;

    const innermost = unlinkedEnclosing[0];
    const tgtEntry = entriesById.get(innermost.entryId);
    if (!tgtEntry) return;
    const tgtKind = kindsById.get(tgtEntry.kindId) ?? null;

    setOrganicPrompt({
      intent: 'location_containment',
      headline: opts?.previousTarget
        ? `Moved "${srcEntry.name}" into "${tgtEntry.name}"`
        : `"${srcEntry.name}" sits inside "${tgtEntry.name}"`,
      subtitle:
        unlinkedEnclosing.length > 1
          ? `Detected ${unlinkedEnclosing.length} nested territories — innermost selected automatically.`
          : 'Create a spatial link right now so sheets, Library, and Mindmap stay in sync.',
      items: [
        {
          id: `${srcEntry.id}__${tgtEntry.id}`,
          sourceId: srcEntry.id,
          sourceName: srcEntry.name,
          sourceKind: srcKind,
          targetId: tgtEntry.id,
          targetName: tgtEntry.name,
          targetKind: tgtKind,
        },
      ],
      nestedTargetIds: unlinkedEnclosing.map((t) => t.entryId),
      activeNestedTargetId: tgtEntry.id,
      previousTarget: opts?.previousTarget ?? null,
      dismissKey,
      sourceKindId: srcEntry.kindId,
      targetKindId: tgtEntry.kindId,
    });
  };

  const triggerTerritoryCreatedPrompts = (
    entryId: string,
    polygon: MapPoint[],
    mapPins: StoryMapPin[],
  ) => {
    if (!organicActions) return;
    const terrEntry = entriesById.get(entryId);
    if (!terrEntry) return;
    const terrKind = kindsById.get(terrEntry.kindId) ?? null;

    // 1) Check pins & smaller sub-territories enclosed inside this new territory
    if (isOrganicTriggerEnabled(story, 'atlasTerritoryBatch', 'atlas_territory_batch')) {
      const enclosedItems: OrganicPairItem[] = [];
      for (const pin of mapPins) {
        if (pin.entryId === entryId) continue;
        const pinEntry = entriesById.get(pin.entryId);
        if (!pinEntry) continue;
        const inside =
          pin.kind === 'territory' && pin.polygon && pin.polygon.length >= 3
            ? isPolygonInsidePolygon(pin.polygon, polygon)
            : isPointInPolygon({ x: pin.x, y: pin.y }, polygon);
        if (!inside) continue;

        const res = resolveOrganicRelation({
          story,
          kinds,
          relationTypes,
          entries,
          index,
          intent: 'location_containment',
          sourceKindId: pinEntry.kindId,
          targetKindId: terrEntry.kindId,
          userRelationPresets: organicActions.userRelationPresets,
          chapter: defaultOrganicChapter,
          pairCheck: { sourceId: pinEntry.id, targetId: terrEntry.id },
        });
        if (res.alreadyLinked) continue;

        enclosedItems.push({
          id: `${pinEntry.id}__${terrEntry.id}`,
          sourceId: pinEntry.id,
          sourceName: pinEntry.name,
          sourceKind: kindsById.get(pinEntry.kindId) ?? null,
          targetId: terrEntry.id,
          targetName: terrEntry.name,
          targetKind: terrKind,
        });
      }

      if (enclosedItems.length > 0) {
        const firstSrcKindId = entriesById.get(enclosedItems[0].sourceId)?.kindId ?? null;
        setOrganicPrompt({
          intent: 'location_containment',
          headline:
            enclosedItems.length === 1
              ? `"${enclosedItems[0].sourceName}" sits inside "${terrEntry.name}"`
              : `${enclosedItems.length} locations sit inside "${terrEntry.name}"`,
          subtitle: 'Link enclosed places to this territory automatically (uncheck any exceptions).',
          items: enclosedItems,
          dismissKey: 'atlas_territory_batch',
          sourceKindId: firstSrcKindId,
          targetKindId: terrEntry.kindId,
        });
        return;
      }
    }

    // 2) Check snapped/shared-border adjacent territories
    if (isOrganicTriggerEnabled(story, 'atlasBorderAdjacent', 'atlas_border_adjacent')) {
      const borderingItems: OrganicPairItem[] = [];
      for (const other of mapPins) {
        if (other.entryId === entryId || other.kind !== 'territory' || !other.polygon) continue;
        const otherEntry = entriesById.get(other.entryId);
        if (!otherEntry) continue;
        if (!polygonsShareBorder(polygon, other.polygon)) continue;

        const res = resolveOrganicRelation({
          story,
          kinds,
          relationTypes,
          entries,
          index,
          intent: 'adjacency',
          sourceKindId: terrEntry.kindId,
          targetKindId: otherEntry.kindId,
          userRelationPresets: organicActions.userRelationPresets,
          chapter: defaultOrganicChapter,
          pairCheck: { sourceId: terrEntry.id, targetId: otherEntry.id },
        });
        if (res.alreadyLinked) continue;

        borderingItems.push({
          id: `${terrEntry.id}__${otherEntry.id}`,
          sourceId: terrEntry.id,
          sourceName: terrEntry.name,
          sourceKind: terrKind,
          targetId: otherEntry.id,
          targetName: otherEntry.name,
          targetKind: kindsById.get(otherEntry.kindId) ?? null,
        });
      }

      if (borderingItems.length > 0) {
        const firstTgtKindId = entriesById.get(borderingItems[0].targetId)?.kindId ?? null;
        setOrganicPrompt({
          intent: 'adjacency',
          headline:
            borderingItems.length === 1
              ? `"${terrEntry.name}" shares a border with "${borderingItems[0].targetName}"`
              : `"${terrEntry.name}" borders ${borderingItems.length} territories`,
          subtitle: 'Optionally connect neighboring regions along their shared frontier.',
          items: borderingItems,
          dismissKey: 'atlas_border_adjacent',
          sourceKindId: terrEntry.kindId,
          targetKindId: firstTgtKindId,
        });
      }
    }
  };

  const placePinAt = (entryId: string, x: number, y: number) => {
    if (!activeMap) return;
    const existing = activeMap.pins.find((p) => p.entryId === entryId);
    const prevPins = activeMap.pins;
    if (existing) {
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: prev.pins.map((p) =>
          p.id === existing.id ? { ...p, kind: 'point', polygon: undefined, x, y } : p,
        ),
        updatedAt: Date.now(),
      }));
      setSelectedPinId(existing.id);
    } else {
      const pinId = createId('pin');
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: [
          ...prev.pins,
          {
            id: pinId,
            entryId,
            kind: 'point',
            x,
            y,
            size: defaultPinSize,
          },
        ],
        updatedAt: Date.now(),
      }));
      setSelectedPinId(pinId);
    }
    setPendingClickCoords(null);
    setPinPickerSearch('');
    setPendingEntryToPlaceId('');
    setMode('explore');
    triggerPinInTerritoryPrompt(entryId, { x, y }, prevPins, { trigger: 'atlasContainment' });
  };

  const saveTerritoryForEntry = (entryId: string, polygon: MapPoint[], replacePinId?: string | null) => {
    if (!activeMap || polygon.length < 3) return;
    const centroid = computePolygonCentroid(polygon);
    const prevPins = activeMap.pins;
    const existing =
      (replacePinId ? activeMap.pins.find((p) => p.id === replacePinId) : null) ??
      activeMap.pins.find((p) => p.entryId === entryId);

    if (existing) {
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: prev.pins.map((p) =>
          p.id === existing.id
            ? {
                ...p,
                kind: 'territory',
                polygon,
                x: centroid.x,
                y: centroid.y,
              }
            : p,
        ),
        updatedAt: Date.now(),
      }));
      setSelectedPinId(existing.id);
    } else {
      const pinId = createId('terr');
      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: [
          ...prev.pins,
          {
            id: pinId,
            entryId,
            kind: 'territory',
            polygon,
            x: centroid.x,
            y: centroid.y,
            size: defaultPinSize,
            borderStyle: 'solid',
          },
        ],
        updatedAt: Date.now(),
      }));
      setSelectedPinId(pinId);
    }
    resetDraftPolygon();
    setPendingTerritoryPolygon(null);
    setPendingEntryToPlaceId('');
    setRedrawingPinId(null);
    setHoverSnap(null);
    setMode('explore');
    triggerTerritoryCreatedPrompts(entryId, polygon, prevPins);
  };

  const finishDraftTerritory = (pts: MapPoint[]) => {
    if (pts.length < 3 || !activeMap) return;
    if (redrawingPinId) {
      const existing = activeMap.pins.find((p) => p.id === redrawingPinId);
      if (existing) {
        saveTerritoryForEntry(existing.entryId, pts, existing.id);
        return;
      }
    }
    if (pendingEntryToPlaceId) {
      saveTerritoryForEntry(pendingEntryToPlaceId, pts);
    } else {
      setPendingTerritoryPolygon(pts);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (gestureMovedRef.current) return;
    if (!activeMap) return;

    if (mode === 'place') {
      const coords = clientToPercent(e.clientX, e.clientY);
      if (!coords) return;
      if (pendingEntryToPlaceId) {
        placePinAt(pendingEntryToPlaceId, coords.x, coords.y);
      } else {
        setPinPickerSearch('');
        setPendingClickCoords(coords);
      }
      return;
    }

    if (mode === 'draw' && drawTool === 'polygon') {
      if (pendingTerritoryPolygon) return;
      const raw = clientToPercent(e.clientX, e.clientY);
      if (!raw) return;
      // Close polygon if clicking near the first vertex
      if (draftPoints.length >= 3) {
        const closeThresh = 2.0 / Math.sqrt(Math.max(0.7, zoom));
        if (pointDistance(raw, draftPoints[0]) <= closeThresh) {
          finishDraftTerritory(draftPoints);
          return;
        }
      }
      const snapped = applySnapIfEnabled(raw);
      commitDraftPolygon((prev) => [...prev, { x: snapped.x, y: snapped.y }]);
    }
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (mode === 'draw' && drawTool === 'polygon' && draftPoints.length >= 3) {
      e.preventDefault();
      e.stopPropagation();
      finishDraftTerritory(draftPoints);
    }
  };

  const beginAtlasPinch = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const rect = vp.getBoundingClientRect();
    const p1 = clientToViewportCenter(pts[0].x, pts[0].y, rect);
    const p2 = clientToViewportCenter(pts[1].x, pts[1].y, rect);
    pinchStateRef.current = {
      startCam: { ...cameraRef.current },
      startMid: getMidpoint(p1, p2),
      startDist: getDistance(p1, p2),
    };
    panAnchorRef.current = null;
    if (freehandActiveRef.current) {
      freehandActiveRef.current = false;
      freehandRawRef.current = [];
      if (freehandBaseHistoryRef.current) {
        setDraftHistory(freehandBaseHistoryRef.current);
        freehandBaseHistoryRef.current = null;
      }
    }
    draggingPinIdRef.current = null;
    draggingVertexRef.current = null;
    gestureMovedRef.current = true;
    setIsGesturing(true);
  };

  const handlePointerDownViewport = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (draggingPinIdRef.current || draggingVertexRef.current) return;
    if ((e.target as HTMLElement).closest('button, input, select')) return;

    cancelAtlasCameraMotion();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Second finger down -> capture pointers and switch cleanly into two-finger pinch+pan mode
    if (activePointersRef.current.size >= 2) {
      for (const pid of activePointersRef.current.keys()) {
        try {
          if (!e.currentTarget.hasPointerCapture(pid)) {
            e.currentTarget.setPointerCapture(pid);
          }
        } catch {
          // Ignore synthetic pointer events
        }
      }
      beginAtlasPinch();
      return;
    }

    // Freehand Territory Trace (single pointer only) -> capture immediately so fast strokes never drop
    if (mode === 'draw' && drawTool === 'freehand' && !pendingTerritoryPolygon) {
      const raw = clientToPercent(e.clientX, e.clientY);
      if (!raw) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }
      const snapped = applySnapIfEnabled(raw);
      freehandActiveRef.current = true;
      freehandBaseHistoryRef.current = draftHistory;
      freehandRawRef.current = [{ x: snapped.x, y: snapped.y }];
      setDraftHistory((prev) => ({ ...prev, present: [{ x: snapped.x, y: snapped.y }] }));
      return;
    }

    // Single-pointer tap/pan: do NOT call setPointerCapture yet so normal clicks still hit stageRef & territories
    gestureMovedRef.current = false;
    const anchor = createPanAnchor({ x: e.clientX, y: e.clientY }, cameraRef.current);
    panAnchorRef.current = { ...anchor, moved: false };
    panVelocityRef.current = { vx: 0, vy: 0, lastX: e.clientX, lastY: e.clientY, lastTs: performance.now() };
    setIsGesturing(true);
  };

  const handlePointerMoveViewport = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 0. Two-finger pinch zoom + simultaneous pan anchored directly to midpoint
    if (activePointersRef.current.size >= 2) {
      const vp = viewportRef.current;
      if (!vp) return;
      if (!pinchStateRef.current) {
        beginAtlasPinch();
        return;
      }
      const pts = Array.from(activePointersRef.current.values());
      const rect = vp.getBoundingClientRect();
      const p1 = clientToViewportCenter(pts[0].x, pts[0].y, rect);
      const p2 = clientToViewportCenter(pts[1].x, pts[1].y, rect);
      const next = computePinchCamera(
        pinchStateRef.current.startCam,
        pinchStateRef.current.startMid,
        pinchStateRef.current.startDist,
        getMidpoint(p1, p2),
        getDistance(p1, p2),
        ATLAS_MIN_ZOOM,
        ATLAS_MAX_ZOOM,
      );
      applyCamera(next);
      return;
    }

    // 1. Dragging a Territory vertex in Edit Border mode
    const activeVertex = draggingVertexRef.current;
    if (activeVertex && activeMap) {
      const raw = clientToPercent(e.clientX, e.clientY);
      if (raw) {
        const snapped = applySnapIfEnabled(raw);
        setHoverSnap(snapped);
        const nextPreview = {
          pinId: activeVertex.pinId,
          index: activeVertex.index,
          x: snapped.x,
          y: snapped.y,
        };
        vertexPreviewRef.current = nextPreview;
        setVertexPreview(nextPreview);
      }
      return;
    }

    // 2. Dragging a pin (or territory label anchor) in Move mode
    const activeDragPin = draggingPinIdRef.current;
    if (activeDragPin && activeMap) {
      const coords = clientToPercent(e.clientX, e.clientY);
      if (coords) {
        const nextPos = { pinId: activeDragPin, x: coords.x, y: coords.y };
        dragPreviewPosRef.current = nextPos;
        setDragPreviewPos(nextPos);
      }
      return;
    }

    // 3. Freehand territory tracing
    if (freehandActiveRef.current && mode === 'draw' && drawTool === 'freehand') {
      const raw = clientToPercent(e.clientX, e.clientY);
      if (raw) {
        const snapped = applySnapIfEnabled(raw);
        setHoverSnap(snapped);
        const last = freehandRawRef.current[freehandRawRef.current.length - 1];
        if (!last || pointDistance(last, snapped) >= 0.55) {
          freehandRawRef.current.push({ x: snapped.x, y: snapped.y });
          const liveStroke = [...freehandRawRef.current];
          setDraftHistory((prev) => ({ ...prev, present: liveStroke }));
        }
      }
      return;
    }

    // 4. Live hover reticle during click-points territory draw
    if (mode === 'draw' && !pendingTerritoryPolygon) {
      const raw = clientToPercent(e.clientX, e.clientY);
      if (raw) {
        setHoverSnap(applySnapIfEnabled(raw));
      }
    }

    // 5. Single-pointer Viewport pan
    const anchor = panAnchorRef.current;
    if (!anchor) return;
    const dx = e.clientX - anchor.startX;
    const dy = e.clientY - anchor.startY;
    const moved = anchor.moved || Math.hypot(dx, dy) > 4;
    if (moved) {
      if (!anchor.moved) {
        try {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        } catch {
          // Ignore synthetic pointer events
        }
      }
      anchor.moved = true;
      gestureMovedRef.current = true;
      const now = performance.now();
      const vel = panVelocityRef.current;
      const dt = Math.max(4, now - vel.lastTs);
      const instVx = ((e.clientX - vel.lastX) / dt) * 16.67;
      const instVy = ((e.clientY - vel.lastY) / dt) * 16.67;
      vel.vx = vel.vx * 0.45 + instVx * 0.55;
      vel.vy = vel.vy * 0.45 + instVy * 0.55;
      vel.lastX = e.clientX;
      vel.lastY = e.clientY;
      vel.lastTs = now;
      applyCamera({
        ...cameraRef.current,
        x: anchor.origX + dx,
        y: anchor.origY + dy,
      });
    }
  };

  const handlePointerUpViewport = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if not captured
    }

    // Smooth 2->1 finger handoff: re-anchor remaining finger cleanly with ZERO jump
    if (pinchStateRef.current) {
      if (activePointersRef.current.size >= 2) {
        beginAtlasPinch();
        return;
      }
      pinchStateRef.current = null;
      if (activePointersRef.current.size === 1) {
        const remaining = Array.from(activePointersRef.current.values())[0];
        const anchor = createPanAnchor(remaining, cameraRef.current);
        panAnchorRef.current = { ...anchor, moved: true };
        gestureMovedRef.current = true;
        return;
      }
      panAnchorRef.current = null;
      setIsGesturing(false);
      window.setTimeout(() => {
        gestureMovedRef.current = false;
      }, 60);
      return;
    }

    // Commit vertex edit
    const activeVertex = draggingVertexRef.current;
    const committedVertex = vertexPreviewRef.current;
    if (activeVertex && committedVertex && activeMap) {
      applyEditVertexPolygon(committedVertex.pinId, (poly) =>
        poly.map((pt, idx) =>
          idx === committedVertex.index ? { x: committedVertex.x, y: committedVertex.y } : pt,
        ),
      );
    }
    draggingVertexRef.current = null;
    vertexPreviewRef.current = null;
    setVertexPreview(null);

    // Commit freehand trace -> auto-simplify into clean editable polygon as a single undoable step!
    if (freehandActiveRef.current) {
      freehandActiveRef.current = false;
      const raw = freehandRawRef.current;
      const baseHist = freehandBaseHistoryRef.current;
      freehandRawRef.current = [];
      freehandBaseHistoryRef.current = null;
      if (raw.length >= 3) {
        const simplified = simplifyPolygon(raw, 0.75);
        setDraftHistory((prev) => commitPolygonChange(baseHist ?? prev, simplified));
      } else if (baseHist) {
        setDraftHistory(baseHist);
      }
    }

    // Commit pin drag
    const activeDragPin = draggingPinIdRef.current;
    const committed = dragPreviewPosRef.current;
    if (activeDragPin && committed && activeMap) {
      const movedPin = activeMap.pins.find((p) => p.id === committed.pinId);
      const prevEnclosing = movedPin
        ? findEnclosingTerritories(activeMap.pins, { x: movedPin.x, y: movedPin.y }, movedPin.entryId)[0]
        : null;
      const nextEnclosing = movedPin
        ? findEnclosingTerritories(activeMap.pins, { x: committed.x, y: committed.y }, movedPin.entryId)[0]
        : null;

      onUpdateMap(activeMap.id, (prev) => ({
        ...prev,
        pins: prev.pins.map((p) =>
          p.id === committed.pinId ? { ...p, x: committed.x, y: committed.y } : p,
        ),
        updatedAt: Date.now(),
      }));

      if (
        movedPin &&
        movedPin.kind !== 'territory' &&
        nextEnclosing &&
        nextEnclosing.entryId !== prevEnclosing?.entryId
      ) {
        const prevEntry = prevEnclosing ? entriesById.get(prevEnclosing.entryId) : null;
        triggerPinInTerritoryPrompt(
          movedPin.entryId,
          { x: committed.x, y: committed.y },
          activeMap.pins,
          {
            previousTarget: prevEntry ? { entryId: prevEntry.id, name: prevEntry.name } : null,
            trigger: 'atlasPinMove',
          },
        );
      }
    }
    draggingPinIdRef.current = null;
    dragPreviewPosRef.current = null;
    setDragPreviewPos(null);

    if (activePointersRef.current.size === 0) {
      const wasPanning = Boolean(panAnchorRef.current?.moved);
      panAnchorRef.current = null;
      setIsGesturing(false);
      if (wasPanning) {
        const vel = panVelocityRef.current;
        if (performance.now() - vel.lastTs < 95) {
          startAtlasPanInertia(vel.vx, vel.vy);
        }
      }
      window.setTimeout(() => {
        gestureMovedRef.current = false;
      }, 0);
    }
  };

  const editingPin = activeMap?.pins.find((p) => p.id === editingPinId) ?? null;

  const pushEditingPinSnapshot = () => {
    if (!editingPin) return;
    setPinCustomizeUndo((prev) => pushCustomizeUndo(prev, editingPin));
  };

  const patchEditingPinWithUndo = (patch: Partial<StoryMapPin>) => {
    if (!editingPin || !activeMap) return;
    pushEditingPinSnapshot();
    onUpdateMap(activeMap.id, (prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === editingPin.id ? { ...p, ...patch } : p)),
      updatedAt: Date.now(),
    }));
  };

  const handleRandomizeEditingPin = () => {
    if (!editingPin || !activeMap) return;
    const patch = randomizePinAppearance(editingPin, isTerritoryPin(editingPin), storyColors);
    patchEditingPinWithUndo(patch);
  };

  const handleReturnEditingPin = () => {
    if (!editingPin || !activeMap) return;
    const popped = popCustomizeUndo(pinCustomizeUndo);
    if (!popped) return;
    setPinCustomizeUndo(popped.stack);
    onUpdateMap(activeMap.id, (prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === editingPin.id ? popped.value : p)),
      updatedAt: Date.now(),
    }));
  };

  // Helper to compute active tracked entries currently at a pin/territory
  const getTrackedHere = (pinId: string) =>
    journeys.filter((j) => j.currentStop?.pin?.id === pinId);

  const getStopChaptersForPin = (pinId: string) =>
    journeys.flatMap((j) =>
      j.onMapStops
        .filter((s) => s.pin?.id === pinId)
        .map((s) => formatUnitLabel(story.vocabulary.unitShort, s.chapter)),
    );

  // Reusable Inspector + Journey + Places Directory content (used both in normal side panel AND Fullscreen drawer)
  const renderSidebarContent = () => {
    if (!activeMap) return null;
    return (
      <div className="space-y-3">
        {/* Selected Pin / Territory Inspector */}
        {selectedPin && selectedPinEntry && selectedPinKind && (
          <div className="surface-card rounded-xl p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <EntryAvatar
                  name={selectedPinEntry.name}
                  kind={selectedPinKind}
                  mediaItem={getEntryMedia(selectedPinEntry.id)}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h2 className="font-display text-base font-semibold text-[var(--ink)] truncate">
                      {selectedPin.labelOverride || selectedPinEntry.name}
                    </h2>
                  </div>
                  <div className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5 flex-wrap">
                    <span style={{ color: selectedPinKind.color }}>{selectedPinKind.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isTerritoryPin(selectedPin) ? 'Territory' : 'Location Pin'}</span>
                    {selectedPinSnap?.status && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedPinSnap.status}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPinId(null)}
                aria-label="Close pin inspector"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedPinSnap?.summary && (
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                {selectedPinSnap.summary}
              </p>
            )}

            {selectedPin.note && (
              <p className="text-xs italic text-[var(--ink-muted)] border-l-2 border-[var(--border-strong)] pl-2.5">
                {selectedPin.note}
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onPeekEntry(selectedPinEntry.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Peek
              </button>
              <button
                type="button"
                onClick={() => {
                  exitFullscreen();
                  onOpenEntry(selectedPinEntry.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Open Sheet
              </button>
              {(() => {
                const linkedMap = selectedPin.linkedMapId
                  ? activeMaps.find((m) => m.id === selectedPin.linkedMapId)
                  : null;
                if (!linkedMap) return null;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeMap) {
                        setMapReturnStack((prev) => [
                          ...prev.filter((item) => item.mapId !== activeMap.id),
                          { mapId: activeMap.id, mapName: activeMap.name },
                        ]);
                      }
                      setActiveMapId(linkedMap.id);
                      setSelectedPinId(null);
                      resetViewport();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Open {linkedMap.name}
                  </button>
                );
              })()}
              {isTerritoryPin(selectedPin) && (
                <button
                  type="button"
                  onClick={() => enterEditVertices(selectedPin.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Pentagon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Edit Border
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingPinId(selectedPin.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Customize
              </button>
            </div>

            {/* Live Occupants at Viewed Chapter */}
            <div className="pt-2.5 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--ink)]">
                  Here at {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                </span>
                <span className="font-mono-code tabular-nums text-[var(--ink-muted)]">
                  {occupantsByLocationId.get(selectedPinEntry.id)?.length ?? 0}
                </span>
              </div>
              {(occupantsByLocationId.get(selectedPinEntry.id) ?? []).length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  No entries recorded here at this {story.vocabulary.unitSingular.toLowerCase()}.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {(occupantsByLocationId.get(selectedPinEntry.id) ?? []).map((occ) => {
                    const occKind = kindsById.get(occ.kindId);
                    const isTracked = trackedEntryIds.includes(occ.entryId);
                    return (
                      <div
                        key={occ.entryId}
                        className="flex items-center justify-between gap-2 text-xs rounded-lg bg-[var(--canvas)] px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => onPeekEntry(occ.entryId)}
                          className="flex items-center gap-2 min-w-0 text-left hover:text-[var(--accent)] cursor-pointer"
                        >
                          {occKind && (
                            <EntryAvatar
                              name={occ.name}
                              kind={occKind}
                              mediaItem={getEntryMedia(occ.entryId)}
                              size="xs"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--ink)] truncate">{occ.name}</div>
                            <div className="text-[10.5px] text-[var(--ink-muted)] font-mono-code tabular-nums">
                              since {formatUnitLabel(story.vocabulary.unitShort, occ.sinceChapter)}
                              {occ.role ? ` · ${occ.role}` : ''}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isTracked) {
                              setTrackedEntryIds((prev) => prev.filter((id) => id !== occ.entryId));
                            } else {
                              setTrackedEntryIds((prev) => [...prev, occ.entryId]);
                            }
                          }}
                          title={isTracked ? 'Stop tracking journey' : `Trace ${occ.name}'s journey`}
                          className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium shrink-0 cursor-pointer ${
                            isTracked
                              ? 'bg-[var(--accent)] text-white'
                              : 'border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--accent)]'
                          }`}
                        >
                          {isTracked ? 'Tracking' : 'Journey'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Journey Timeline Panel */}
        {journeys.length > 0 && (
          <div className="surface-card rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-[var(--accent)]" />
                Journey up to {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
              </h2>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Scrub the chapter slider to watch movement &amp; portraits update step-by-step.
            </p>

            {journeys.map((j) => {
              const entry = entriesById.get(j.entryId);
              if (!entry) return null;
              const ek = kindsById.get(entry.kindId);
              return (
                <div
                  key={j.entryId}
                  className="space-y-1.5 pt-2 border-t border-[var(--border)] first:border-t-0 first:pt-0"
                >
                  <div className="flex items-center gap-2">
                    {ek && (
                      <EntryAvatar
                        name={entry.name}
                        kind={ek}
                        mediaItem={getEntryMedia(entry.id)}
                        size="xs"
                      />
                    )}
                    <span className="text-xs font-semibold text-[var(--ink)] truncate">
                      {entry.name}
                    </span>
                  </div>
                  {j.stops.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      No location history recorded up to{' '}
                      {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                      {locationRelIds.length === 0
                        ? ' (configure location relations in Studio → Maps & Journey).'
                        : '.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]/60 max-h-56 overflow-y-auto">
                      {j.stops.map((stop, idx) => {
                        const isLatest = j.currentStop?.id === stop.id;
                        return (
                          <div key={stop.id} className="py-1.5 flex items-baseline gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onChangeViewChapter(stop.chapter, false)}
                              className="font-mono-code tabular-nums whitespace-nowrap shrink-0 text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {formatUnitLabel(story.vocabulary.unitShort, stop.chapter)}
                            </button>
                            <div className="flex-1 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (stop.pin) {
                                    focusAndFlyToPin(stop.pin);
                                  } else {
                                    onPeekEntry(stop.locationEntryId);
                                  }
                                }}
                                className={`text-left hover:text-[var(--accent)] truncate block w-full cursor-pointer ${
                                  isLatest ? 'text-[var(--ink)] font-semibold' : 'text-[var(--ink)] font-medium'
                                }`}
                              >
                                {idx + 1}. {stop.locationName}
                              </button>
                              <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                                {stop.detail}
                                {!stop.onCurrentMap && ' · not pinned on this map'}
                              </div>
                            </div>
                            {!stop.onCurrentMap &&
                              (() => {
                                const otherMap = activeMaps.find(
                                  (m) =>
                                    m.id !== activeMap.id &&
                                    m.pins.some((p) => p.entryId === stop.locationEntryId),
                                );
                                if (otherMap) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveMapId(otherMap.id);
                                        const targetPin = otherMap.pins.find(
                                          (p) => p.entryId === stop.locationEntryId,
                                        );
                                        setSelectedPinId(targetPin?.id ?? null);
                                        resetViewport();
                                      }}
                                      className="text-[10.5px] font-medium text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                                    >
                                      → {otherMap.name}
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMode('place');
                                      setPendingEntryToPlaceId(stop.locationEntryId);
                                    }}
                                    className="text-[10.5px] font-medium text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                                  >
                                    Pin
                                  </button>
                                );
                              })()}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pinned Places & Territories Directory */}
        <div className="surface-card rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-display text-sm font-semibold text-[var(--ink)]">
              On This Map ({visiblePins.length})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exitSpecialModes();
                  setMode('place');
                }}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Pin
              </button>
              <button
                type="button"
                onClick={() => {
                  exitSpecialModes();
                  setMode('draw');
                }}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Pentagon className="w-3 h-3" />
                Territory
              </button>
            </div>
          </div>

          {visiblePins.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              {activeMap.pins.length === 0
                ? 'Tap "Pin" for landmarks or "Territory" to draw country & region borders.'
                : 'No locations match your current filter.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]/60 max-h-60 overflow-y-auto">
              {visiblePins.map((pin) => {
                const entry = entriesById.get(pin.entryId);
                if (!entry) return null;
                const k = kindsById.get(entry.kindId);
                const occCount = occupantsByLocationId.get(pin.entryId)?.length ?? 0;
                const isTerr = isTerritoryPin(pin);
                return (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => focusAndFlyToPin(pin)}
                    className={`w-full py-1.5 flex items-center justify-between gap-2 text-left text-xs hover:text-[var(--accent)] transition-colors cursor-pointer ${
                      selectedPinId === pin.id ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {isTerr ? (
                        <Pentagon
                          className="w-3 h-3 shrink-0"
                          style={{ color: pin.colorOverride || k?.color || '#4F46E5' }}
                        />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pin.colorOverride || k?.color || '#4F46E5' }}
                        />
                      )}
                      <span className="truncate">{pin.labelOverride || entry.name}</span>
                    </span>
                    {occCount > 0 && (
                      <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                        {occCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Interactive Map Canvas + Overlays (reused identically in Normal & Fullscreen!)
  const renderMapStageCard = () => {
    if (!activeMap) return null;
    const isDrawing = mode === 'draw';
    const isEditingVerts = mode === 'edit_vertices' && editingVertexPin && isTerritoryPin(editingVertexPin);

    return (
      <div
        className={
          isFullscreen
            ? 'relative flex-1 h-full w-full min-h-0 flex flex-col overflow-hidden bg-[var(--canvas)]'
            : 'surface-card rounded-xl overflow-hidden relative'
        }
      >
        {/* Fullscreen return breadcrumb when drilled into a detail map */}
        {isFullscreen && mapReturnStack.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const prev = mapReturnStack[mapReturnStack.length - 1];
              setMapReturnStack((stack) => stack.slice(0, -1));
              setActiveMapId(prev.mapId);
              setSelectedPinId(null);
              setEditingPinId(null);
              exitSpecialModes();
              resetViewport();
            }}
            aria-label={`Back to ${mapReturnStack[mapReturnStack.length - 1].mapName}`}
            className="absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/50 bg-[var(--surface)]/92 backdrop-blur-sm px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] shadow-md hover:bg-[var(--accent)] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[160px] truncate">
              Back to {mapReturnStack[mapReturnStack.length - 1].mapName}
            </span>
          </button>
        )}

        {/* Top Floating Glass Overlay inside Canvas (hidden in Fullscreen so map is 100% unobstructed) */}
        {!isFullscreen && (
          <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-end sm:justify-between gap-2 pointer-events-none">
            <div className="hidden sm:block pointer-events-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-md px-2.5 py-1 text-xs shadow-sm max-w-[52%] truncate">
              <span className="font-semibold text-[var(--ink)]">{activeMap.name}</span>
              <span className="text-[var(--ink-muted)] font-mono-code tabular-nums ml-1.5">
                {visiblePointPins.length}p · {visibleTerritories.length}t ·{' '}
                {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
              </span>
            </div>

            <div className="pointer-events-auto inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md overflow-hidden shadow-sm max-w-full">
              <button
                type="button"
                onClick={cyclePinTypeFilter}
                data-testid="atlas-layer-cycle-btn"
                data-layer-mode={pinTypeFilter}
                aria-label={`Map view: ${layerMeta.label}. Tap to show ${layerMeta.nextLabel}.`}
                title={`Showing: ${layerMeta.label} — tap to switch to ${layerMeta.nextLabel}`}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium border-r border-[var(--border)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pinTypeFilter !== 'all'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                {pinTypeFilter === 'all' && <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'territory' && <Pentagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'point' && <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'none' && <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{layerMeta.shortLabel}</span>
              </button>
              {onUpdateWorkspaceSettings && (
                <button
                  type="button"
                  onClick={cycleFogMode}
                  aria-label={`Chapter Fog of War: ${fogMode}`}
                  title={`Chapter Fog of War (${fogMode}) — click to cycle Off / Dim / Hide`}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium border-r border-[var(--border)] transition-colors cursor-pointer whitespace-nowrap ${
                    fogMode !== 'off'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <CloudFog className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline capitalize">{fogMode === 'off' ? 'Fog' : fogMode}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => zoomAtlasByFactor(1 / 1.25)}
                aria-label="Zoom out"
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetViewport}
                title="Reset zoom to 100%"
                className="px-1.5 py-1 text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)] hover:text-[var(--ink)] border-x border-[var(--border)] cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomAtlasByFactor(1.25)}
                aria-label="Zoom in"
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetViewport}
                aria-label="Reset map view"
                title="Reset pan and zoom"
                className="p-1.5 border-l border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={enterFullscreen}
                aria-label="Open fullscreen map"
                title="Fullscreen map"
                className="p-1.5 border-l border-[var(--border)] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Viewport */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDownViewport}
          onPointerMove={handlePointerMoveViewport}
          onPointerUp={handlePointerUpViewport}
          onPointerCancel={handlePointerUpViewport}
          className={`relative w-full overflow-hidden bg-[var(--canvas)] touch-none flex items-center justify-center ${
            isFullscreen
              ? 'flex-1 h-full min-h-0'
              : 'h-[48vh] min-h-[280px] sm:h-[62vh] sm:min-h-[480px] max-h-[76vh]'
          } ${
            mode === 'place' || mode === 'draw'
              ? 'cursor-crosshair'
              : isGesturing
                ? 'cursor-grabbing'
                : 'cursor-grab'
          }`}
        >
          <div
            ref={stageRef}
            onClick={handleStageClick}
            onDoubleClick={handleStageDoubleClick}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className={`relative w-full select-none will-change-transform ${
              isGesturing || isCameraAnimating ? '' : 'transition-transform duration-150 ease-out'
            }`}
          >
            <MapImageLayer
              map={activeMap}
              backdropFilter={backdropFilter}
              imageOpacity={mapImageOpacity}
            />

            {/* SVG LAYER 1: Drawn Territories + Draft Border + Snap Reticle + Vertex Edit Handles */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full z-10 overflow-visible"
            >
              {/* SVG Fill Pattern Definitions for Hatched & Stippled Territories */}
              <defs>
                {visibleTerritories.map((terr) => {
                  if (!terr.fillPattern || terr.fillPattern === 'solid') return null;
                  const entry = entriesById.get(terr.entryId);
                  const kind = entry ? kindsById.get(entry.kindId) : null;
                  const patColor = resolvePinDisplayColor(terr, kind?.color);
                  if (terr.fillPattern === 'hatch') {
                    return (
                      <pattern
                        key={`pat_${terr.id}`}
                        id={`terr_pat_${terr.id}`}
                        width="2.4"
                        height="2.4"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                      >
                        <rect width="2.4" height="2.4" fill={patColor} fillOpacity="0.32" />
                        <line
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="2.4"
                          stroke={patColor}
                          strokeWidth="0.7"
                          strokeOpacity="0.95"
                        />
                      </pattern>
                    );
                  }
                  return (
                    <pattern
                      key={`pat_${terr.id}`}
                      id={`terr_pat_${terr.id}`}
                      width="2.6"
                      height="2.6"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect width="2.6" height="2.6" fill={patColor} fillOpacity="0.28" />
                      <circle cx="1.3" cy="1.3" r="0.52" fill={patColor} fillOpacity="0.95" />
                    </pattern>
                  );
                })}
              </defs>

              {/* Saved Territories (largest first so nested smaller territories sit on top & click cleanly!) */}
              {visibleTerritories.map((terr) => {
                const entry = entriesById.get(terr.entryId);
                if (!entry || !terr.polygon) return null;
                const kind = kindsById.get(entry.kindId);
                const color = resolvePinDisplayColor(terr, kind?.color);
                const isSelected = selectedPinId === terr.id;
                const isHovered = hoveredTerritoryId === terr.id;
                const activeHere = getTrackedHere(terr.id);
                const baseOpacity = terr.fillOpacity ?? territoryFillOpacity;
                const carto = getCartographicTerritoryMetrics(
                  territoryStyle,
                  baseOpacity,
                  territoryBorderWidth,
                );
                const fillAlpha =
                  carto.fillOpacity <= 0
                    ? 0
                    : isSelected
                      ? Math.min(1, carto.fillOpacity + 0.12)
                      : isHovered
                        ? Math.min(1, carto.fillOpacity + 0.06)
                        : carto.fillOpacity;
                const usePattern = terr.fillPattern && terr.fillPattern !== 'solid';

                // Apply live vertex drag preview if editing this territory
                const pts =
                  vertexPreview && vertexPreview.pinId === terr.id
                    ? terr.polygon.map((pt, i) =>
                        i === vertexPreview.index
                          ? { x: vertexPreview.x, y: vertexPreview.y }
                          : pt,
                      )
                    : terr.polygon;

                const d = territoryToSvgPath(pts, true);
                const strokeW =
                  isSelected || activeHere.length > 0
                    ? carto.borderWidth + 1.2
                    : carto.borderWidth;
                const effectiveDash =
                  terr.borderStyle && terr.borderStyle !== 'solid'
                    ? borderDashForStyle(terr.borderStyle)
                    : carto.forceDash;

                const fogDimmed =
                  fogMode === 'dim' && !isEntryDiscoveredAt(index, terr.entryId, story.viewChapter);

                return (
                  <g key={`terr_${terr.id}`} opacity={fogDimmed ? 0.28 : 1}>
                    {/* Subtle outer contrast halo for parchment / contrast / outline presets */}
                    {carto.haloOpacity > 0.25 && (
                      <path
                        d={d}
                        fill="none"
                        stroke={settings.theme === 'dark' || settings.theme === 'amoled' ? '#000000' : '#FFFFFF'}
                        strokeWidth={strokeW + 2.2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                        opacity={carto.haloOpacity}
                      />
                    )}
                    <path
                      d={d}
                      fill={usePattern ? `url(#terr_pat_${terr.id})` : color}
                      fillOpacity={fillAlpha}
                      stroke={color}
                      strokeWidth={strokeW}
                      strokeDasharray={effectiveDash}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      className={
                        mode === 'explore' || mode === 'edit_vertices'
                          ? 'pointer-events-auto cursor-pointer transition-opacity'
                          : 'pointer-events-none'
                      }
                      onMouseEnter={() => setHoveredTerritoryId(terr.id)}
                      onMouseLeave={() =>
                        setHoveredTerritoryId((prev) => (prev === terr.id ? null : prev))
                      }
                      onClick={(e) => {
                        if (mode !== 'explore') return;
                        e.stopPropagation();
                        setSelectedPinId(terr.id);
                        if (isFullscreen) setFsDrawerOpen(true);
                      }}
                    />
                    {/* Animated highlight border if a tracked character is currently inside this territory */}
                    {activeHere.length > 0 && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={1.6}
                        strokeDasharray="4 4"
                        vectorEffect="non-scaling-stroke"
                        opacity={0.9}
                      />
                    )}
                  </g>
                );
              })}

              {/* Live Draft Territory Outline while drawing */}
              {isDrawing && draftPoints.length > 0 && (
                <g>
                  <path
                    d={territoryToSvgPath(
                      draftPoints,
                      draftPoints.length >= 3 && Boolean(pendingTerritoryPolygon),
                    )}
                    fill="var(--accent)"
                    fillOpacity={draftPoints.length >= 3 ? 0.2 : 0}
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    strokeDasharray={pendingTerritoryPolygon ? undefined : '5 3'}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Live segment from last clicked point to cursor */}
                  {drawTool === 'polygon' && !pendingTerritoryPolygon && hoverSnap && (
                    <line
                      x1={draftPoints[draftPoints.length - 1].x}
                      y1={draftPoints[draftPoints.length - 1].y}
                      x2={hoverSnap.x}
                      y2={hoverSnap.y}
                      stroke="var(--accent)"
                      strokeWidth={1.8}
                      strokeDasharray="3 3"
                      vectorEffect="non-scaling-stroke"
                      opacity={0.8}
                    />
                  )}
                  {/* Closing guide line to first vertex */}
                  {drawTool === 'polygon' && !pendingTerritoryPolygon && draftPoints.length >= 2 && hoverSnap && (
                    <line
                      x1={hoverSnap.x}
                      y1={hoverSnap.y}
                      x2={draftPoints[0].x}
                      y2={draftPoints[0].y}
                      stroke="var(--accent)"
                      strokeWidth={1.2}
                      strokeDasharray="2 4"
                      vectorEffect="non-scaling-stroke"
                      opacity={0.45}
                    />
                  )}
                </g>
              )}

              {/* SVG Journey Paths Layer */}
              {layerMeta.showJourneys && journeys.length > 0 && (
                <>
                  <defs>
                    {journeys.map((j) => {
                      const tracked = entriesById.get(j.entryId);
                      const k = tracked ? kindsById.get(tracked.kindId) : null;
                      const color = effectiveAtlasSettings.journeyLineColor || k?.color || '#4F46E5';
                      return (
                        <marker
                          key={`arrow_${j.entryId}`}
                          id={`arrow_${j.entryId}`}
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="4.5"
                          markerHeight="4.5"
                          orient="auto-start-reverse"
                        >
                          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={color} />
                        </marker>
                      );
                    })}
                  </defs>

                  {journeys.map((j, jIdx) => {
                    if (j.onMapStops.length < 2) return null;
                    const tracked = entriesById.get(j.entryId);
                    const k = tracked ? kindsById.get(tracked.kindId) : null;
                    const color = effectiveAtlasSettings.journeyLineColor || k?.color || '#4F46E5';
                    const offset = (jIdx - (journeys.length - 1) / 2) * 0.6;

                    return (
                      <g key={`path_${j.entryId}`}>
                        {j.onMapStops.slice(0, -1).map((stop, sIdx) => {
                          const next = j.onMapStops[sIdx + 1];
                          if (!stop.pin || !next.pin) return null;
                          const x1 = stop.pin.x + offset;
                          const y1 = stop.pin.y + offset;
                          const x2 = next.pin.x + offset;
                          const y2 = next.pin.y + offset;
                          const mx = (x1 + x2) / 2;
                          const my = (y1 + y2) / 2;
                          const dx = x2 - x1;
                          const dy = y2 - y1;
                          const bend = sIdx % 2 === 0 ? 0.14 : -0.14;
                          const cx = mx - dy * bend;
                          const cy = my + dx * bend;

                          return (
                            <path
                              key={`${stop.id}_${next.id}`}
                              d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                              fill="none"
                              stroke={color}
                              strokeWidth={3}
                              vectorEffect="non-scaling-stroke"
                              strokeDasharray="6 4"
                              strokeLinecap="round"
                              opacity={0.92}
                              markerEnd={`url(#arrow_${j.entryId})`}
                              className={motionProfile.allowAmbient ? 'chronicle-flow-line' : undefined}
                            />
                          );
                        })}
                      </g>
                    );
                  })}
                </>
              )}

              {/* Target Radar Ripple when flying to a pin */}
              {ripplePin && motionProfile.allowAmbient && (
                <circle
                  key={`ripple_${ripplePin.key}`}
                  cx={ripplePin.x}
                  cy={ripplePin.y}
                  r={3.2}
                  fill="none"
                  stroke={ripplePin.color}
                  strokeWidth={2.2}
                  vectorEffect="non-scaling-stroke"
                  className="chronicle-target-ripple"
                  style={{ transformOrigin: `${ripplePin.x}px ${ripplePin.y}px` }}
                />
              )}
            </svg>

            {/* Draft Vertices + Magnetic Snap Reticle (HTML positioned for crisp constant-size dots across zoom!) */}
            {isDrawing &&
              draftPoints.map((pt, idx) => (
                <div
                  key={`draft_v_${idx}`}
                  style={{
                    left: `${pt.x}%`,
                    top: `${pt.y}%`,
                    transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                  }}
                  onClick={(e) => {
                    if (idx === 0 && draftPoints.length >= 3 && !pendingTerritoryPolygon) {
                      e.stopPropagation();
                      finishDraftTerritory(draftPoints);
                    }
                  }}
                  title={idx === 0 && draftPoints.length >= 3 ? 'Click to close territory' : undefined}
                  className={`absolute z-30 rounded-full border-2 border-white shadow-sm ${
                    idx === 0 && draftPoints.length >= 3
                      ? 'h-4 w-4 bg-emerald-500 cursor-pointer ring-2 ring-emerald-400/60 animate-pulse'
                      : 'h-2.5 w-2.5 bg-[var(--accent)] pointer-events-none'
                  }`}
                />
              ))}

            {/* Magnetic Border/Vertex Snap Visual Reticle */}
            {(isDrawing || isEditingVerts) && hoverSnap && hoverSnap.snapped && (
              <div
                style={{
                  left: `${hoverSnap.x}%`,
                  top: `${hoverSnap.y}%`,
                  transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                }}
                className="pointer-events-none absolute z-30 flex items-center justify-center"
              >
                <span
                  className={`block h-5 w-5 border-2 shadow-sm ${
                    hoverSnap.snapped === 'vertex'
                      ? 'rotate-45 border-emerald-500 bg-emerald-400/30'
                      : 'rounded-full border-sky-500 bg-sky-400/25'
                  }`}
                />
              </div>
            )}

            {/* Edit Territory Vertices & Midpoint Insert Handles */}
            {isEditingVerts && editingVertexPin?.polygon && (
              <>
                {editingVertexPin.polygon.map((pt, idx) => {
                  const pts = editingVertexPin.polygon!;
                  const nextPt = pts[(idx + 1) % pts.length];
                  const curX =
                    vertexPreview && vertexPreview.pinId === editingVertexPin.id && vertexPreview.index === idx
                      ? vertexPreview.x
                      : pt.x;
                  const curY =
                    vertexPreview && vertexPreview.pinId === editingVertexPin.id && vertexPreview.index === idx
                      ? vertexPreview.y
                      : pt.y;
                  const midX = Number(((pt.x + nextPt.x) / 2).toFixed(2));
                  const midY = Number(((pt.y + nextPt.y) / 2).toFixed(2));

                  return (
                    <React.Fragment key={`edit_v_${idx}`}>
                      {/* Midpoint `+` handle to insert a vertex */}
                      {!removeVertexMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            applyEditVertexPolygon(editingVertexPin.id, (poly) => {
                              const nextPoly = poly.slice();
                              nextPoly.splice(idx + 1, 0, { x: midX, y: midY });
                              return nextPoly;
                            });
                          }}
                          style={{
                            left: `${midX}%`,
                            top: `${midY}%`,
                            transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                          }}
                          title="Insert border point here"
                          className="absolute z-30 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-[var(--surface)] text-[9px] font-bold text-[var(--accent)] shadow hover:scale-125 cursor-pointer opacity-80 hover:opacity-100"
                        >
                          +
                        </button>
                      )}

                      {/* Draggable Vertex Handle */}
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (removeVertexMode || e.altKey) return;
                          draggingVertexRef.current = { pinId: editingVertexPin.id, index: idx };
                          const start = { pinId: editingVertexPin.id, index: idx, x: pt.x, y: pt.y };
                          vertexPreviewRef.current = start;
                          setVertexPreview(start);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if ((removeVertexMode || e.altKey) && pts.length > 3) {
                            applyEditVertexPolygon(editingVertexPin.id, (poly) =>
                              poly.length > 3 ? poly.filter((_, i) => i !== idx) : poly,
                            );
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (pts.length > 3) {
                            applyEditVertexPolygon(editingVertexPin.id, (poly) =>
                              poly.length > 3 ? poly.filter((_, i) => i !== idx) : poly,
                            );
                          }
                        }}
                        style={{
                          left: `${curX}%`,
                          top: `${curY}%`,
                          transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                        }}
                        title={
                          removeVertexMode
                            ? 'Click to remove vertex'
                            : 'Drag to reshape border (right-click to remove)'
                        }
                        className={`absolute z-30 h-3.5 w-3.5 rounded-full border-2 border-white shadow-md transition-transform hover:scale-125 ${
                          removeVertexMode
                            ? 'bg-red-500 cursor-pointer'
                            : 'bg-[var(--accent)] cursor-grab active:cursor-grabbing'
                        }`}
                      />
                    </React.Fragment>
                  );
                })}
              </>
            )}

            {/* Pending Pin Coordinate Dropper */}
            {pendingClickCoords && (
              <div
                style={{ left: `${pendingClickCoords.x}%`, top: `${pendingClickCoords.y}%` }}
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
              >
                <div className="h-5 w-5 rounded-full border-2 border-white bg-[var(--accent)] shadow-md animate-pulse" />
              </div>
            )}

            {/* Territory Centroid Labels, Live Tracked Character Portraits, and Occupant Mini-Avatars */}
            {visibleTerritories.map((terr) => {
              const entry = entriesById.get(terr.entryId);
              if (!entry) return null;
              const kind = kindsById.get(entry.kindId);
              const terrColor = resolvePinDisplayColor(terr, kind?.color);
              const terrFaction = territoryFactionMap.get(terr.id);
              const terrLabel = terr.labelOverride || entry.name;
              const isSelected = selectedPinId === terr.id;
              const occupants = occupantsByLocationId.get(terr.entryId) ?? [];
              const activeHere = getTrackedHere(terr.id);
              const stopChapters = getStopChaptersForPin(terr.id);
              const terrMedia = showPortraitsOnPins ? getEntryMedia(terr.entryId) : null;
              const cartoLabel = getCartographicTerritoryMetrics(
                territoryStyle,
                territoryFillOpacity,
                territoryBorderWidth,
              ).labelVariant;

              const renderX =
                dragPreviewPos && dragPreviewPos.pinId === terr.id ? dragPreviewPos.x : terr.x;
              const renderY =
                dragPreviewPos && dragPreviewPos.pinId === terr.id ? dragPreviewPos.y : terr.y;

              const computedFontPx = Math.max(
                7,
                Math.min(58, Number((12.5 * labelSizeScale * (terr.labelScale ?? 1)).toFixed(1))),
              );

              return (
                <div
                  key={`terr_lbl_${terr.id}`}
                  style={{
                    left: `${renderX}%`,
                    top: `${renderY}%`,
                    opacity: pinOpacity,
                    transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                  }}
                  onPointerDown={(e) => {
                    if (mode === 'move') {
                      e.stopPropagation();
                      draggingPinIdRef.current = terr.id;
                      const startPos = { pinId: terr.id, x: terr.x, y: terr.y };
                      dragPreviewPosRef.current = startPos;
                      setDragPreviewPos(startPos);
                    }
                  }}
                  className={`absolute z-20 flex flex-col items-center ${
                    mode === 'move'
                      ? 'cursor-move'
                      : mode === 'explore'
                        ? 'cursor-pointer'
                        : 'pointer-events-none'
                  }`}
                >
                  {/* Live Tracked Character Portraits floating inside this territory! */}
                  {activeHere.length > 0 && (
                    <div className="mb-1 flex items-center -space-x-1.5">
                      {activeHere.map((j) => {
                        const chEntry = entriesById.get(j.entryId);
                        const chKind = chEntry ? kindsById.get(chEntry.kindId) : null;
                        if (!chEntry || !chKind) return null;
                        return (
                          <button
                            key={`live_char_${j.entryId}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPeekEntry(chEntry.id);
                            }}
                            title={`${chEntry.name} is here at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`}
                            className="relative rounded-full ring-2 ring-white shadow-md hover:scale-110 transition-transform cursor-pointer"
                          >
                            <EntryAvatar
                              name={chEntry.name}
                              kind={chKind}
                              mediaItem={getEntryMedia(chEntry.id)}
                              size="sm"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {showLabels && (
                    <button
                      type="button"
                      aria-label={`Territory: ${terrLabel}${occupants.length ? ` (${occupants.length} present)` : ''}`}
                      onClick={(e) => {
                        if (mode !== 'explore') return;
                        e.stopPropagation();
                        setSelectedPinId(terr.id);
                        if (isFullscreen) setFsDrawerOpen(true);
                      }}
                      style={{
                        fontSize: `${computedFontPx}px`,
                        borderColor: isSelected ? terrColor : undefined,
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-display font-semibold tracking-wide backdrop-blur-xs shadow-sm transition-transform hover:scale-105 ${
                        cartoLabel === 'contrast'
                          ? 'bg-slate-900/92 text-white border-white/25'
                          : cartoLabel === 'parchment'
                            ? 'bg-[#FBF5E6]/92 text-[#2C2419] border-[#B69F74]/80'
                            : 'text-[var(--ink)] bg-[var(--surface)]/86 border-[var(--border)]/80'
                      } ${isSelected ? 'ring-2 ring-[var(--accent)]' : ''}`}
                    >
                      {terrMedia && kind && kind.allowPortrait !== false && (
                        <span className="h-4 w-4 rounded-full overflow-hidden shrink-0 block border border-white">
                          <MediaImage
                            blobKey={terrMedia.blobKey}
                            dataUrl={terrMedia.dataUrl}
                            focalX={terrMedia.focalX}
                            focalY={terrMedia.focalY}
                            alt={terrLabel}
                          />
                        </span>
                      )}
                      <span className="whitespace-nowrap">{terrLabel}</span>
                      {terrFaction && territoryColorMode === 'faction' && (
                        <span className="text-[0.72em] font-sans font-medium opacity-75 whitespace-nowrap">
                          · {terrFaction.factionName}
                        </span>
                      )}
                      {terr.linkedMapId && (
                        <Layers className="w-3 h-3 text-[var(--accent)] shrink-0" />
                      )}
                      {showOccupantsOnPins && occupants.length > 0 && !journeyOnlyMode && (
                        <span
                          className="rounded-full px-1.5 py-0 text-[9.5px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: terrColor }}
                        >
                          {occupants.length}
                        </span>
                      )}
                    </button>
                  )}

                  {/* Mini Occupant Portrait Strip */}
                  {showOccupantPortraitsOnMap &&
                    occupants.length > 0 &&
                    activeHere.length === 0 &&
                    !journeyOnlyMode && (
                      <div className="mt-1 flex items-center -space-x-1">
                        {occupants.slice(0, 3).map((occ) => {
                          const occKind = kindsById.get(occ.kindId);
                          if (!occKind) return null;
                          return (
                            <span
                              key={occ.entryId}
                              title={occ.name}
                              className="rounded-full ring-1 ring-white shadow-xs"
                            >
                              <EntryAvatar
                                name={occ.name}
                                kind={occKind}
                                mediaItem={getEntryMedia(occ.entryId)}
                                size="xs"
                              />
                            </span>
                          );
                        })}
                        {occupants.length > 3 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--ink)] px-1 text-[9px] font-mono-code font-bold text-[var(--canvas)] ring-1 ring-white">
                            +{occupants.length - 3}
                          </span>
                        )}
                      </div>
                    )}

                  {showJourneyChapterLabels && stopChapters.length > 0 && (
                    <span className="mt-0.5 rounded bg-[var(--ink)]/90 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-[var(--canvas)] shadow-xs whitespace-nowrap pointer-events-none">
                      {stopChapters.slice(0, 3).join(', ')}
                      {stopChapters.length > 3 ? ` +${stopChapters.length - 3}` : ''}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Interactive Point Location Pins */}
            {visiblePointPins.map((pin) => {
              const entry = entriesById.get(pin.entryId);
              if (!entry) return null;
              const kind = kindsById.get(entry.kindId);
              const pinColor = resolvePinDisplayColor(pin, kind?.color);
              const pinLabel = pin.labelOverride || entry.name;
              const pinSize = pin.size ?? defaultPinSize;
              const isSelected = selectedPinId === pin.id;
              const occupants = occupantsByLocationId.get(pin.entryId) ?? [];
              const pinMedia = showPortraitsOnPins ? getEntryMedia(pin.entryId) : null;
              const activeHere = getTrackedHere(pin.id);
              const stopChapters = getStopChaptersForPin(pin.id);

              const baseDotPx = pinSize === 'sm' ? 24 : pinSize === 'lg' ? 42 : 32;
              const dotPx = Math.max(
                8,
                Math.min(140, Math.round(baseDotPx * pinSizeScale * (pin.dotScale ?? 1))),
              );
              const isCleanDot = pinStyle === 'dot' || dotPx < 16;
              const iconPx = Math.max(10, Math.round(dotPx * 0.45));
              const labelFontPx = Math.max(
                6.5,
                Math.min(52, Number((10.5 * labelSizeScale * (pin.labelScale ?? 1)).toFixed(1))),
              );
              const labelMaxW = Math.max(80, Math.round(140 * labelSizeScale * (pin.labelScale ?? 1)));

              const renderX =
                dragPreviewPos && dragPreviewPos.pinId === pin.id ? dragPreviewPos.x : pin.x;
              const renderY =
                dragPreviewPos && dragPreviewPos.pinId === pin.id ? dragPreviewPos.y : pin.y;

              const compactPinFactor =
                typeof window !== 'undefined' && window.innerWidth < 640 && !isFullscreen
                  ? 0.72
                  : 1;

              const fogDimmedPin =
                fogMode === 'dim' && !isEntryDiscoveredAt(index, pin.entryId, story.viewChapter);

              return (
                <div
                  key={pin.id}
                  style={{
                    left: `${renderX}%`,
                    top: `${renderY}%`,
                    opacity: fogDimmedPin ? Math.min(0.3, pinOpacity) : pinOpacity,
                    transform: `translate(-50%, -50%) scale(${(1 / Math.sqrt(zoom)) * compactPinFactor})`,
                  }}
                  onPointerDown={(e) => {
                    if (mode === 'move') {
                      e.stopPropagation();
                      draggingPinIdRef.current = pin.id;
                      const startPos = { pinId: pin.id, x: pin.x, y: pin.y };
                      dragPreviewPosRef.current = startPos;
                      setDragPreviewPos(startPos);
                    }
                  }}
                  className={`absolute z-20 flex flex-col items-center transition-opacity ${
                    mode === 'move' ? 'cursor-move' : 'cursor-pointer'
                  }`}
                >
                  {/* Live Tracked Character Portraits right above their current stop! */}
                  {activeHere.length > 0 && (
                    <div className="mb-1 flex items-center -space-x-1.5">
                      {activeHere.map((j) => {
                        const chEntry = entriesById.get(j.entryId);
                        const chKind = chEntry ? kindsById.get(chEntry.kindId) : null;
                        if (!chEntry || !chKind) return null;
                        return (
                          <button
                            key={`live_pin_char_${j.entryId}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPeekEntry(chEntry.id);
                            }}
                            title={`${chEntry.name} is here at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`}
                            className="relative rounded-full ring-2 ring-white shadow-md hover:scale-110 transition-transform cursor-pointer"
                          >
                            <EntryAvatar
                              name={chEntry.name}
                              kind={chKind}
                              mediaItem={getEntryMedia(chEntry.id)}
                              size="sm"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="relative flex items-center justify-center">
                    {/* Pulsing ring if a tracked character is currently here */}
                    {activeHere.length > 0 && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-1.5 rounded-full animate-ping opacity-35"
                        style={{ backgroundColor: pinColor }}
                      />
                    )}

                    <button
                      type="button"
                      aria-label={`Pin: ${pinLabel}${occupants.length ? ` (${occupants.length} present)` : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (mode !== 'explore') return;
                        setSelectedPinId(pin.id);
                        if (isFullscreen) setFsDrawerOpen(true);
                      }}
                      title={pinLabel}
                      className={`relative flex items-center justify-center rounded-full ${
                        dotPx < 16 ? 'border' : 'border-2'
                      } border-white shadow-md transition-transform hover:scale-110 ${
                        isSelected ? 'ring-2 ring-[var(--accent)] scale-110' : ''
                      }`}
                      style={{
                        backgroundColor: pinColor,
                        width: `${dotPx}px`,
                        height: `${dotPx}px`,
                      }}
                    >
                      {!isCleanDot &&
                        (pinMedia && kind && kind.allowPortrait !== false ? (
                          <span className="h-full w-full rounded-full overflow-hidden block">
                            <MediaImage
                              blobKey={pinMedia.blobKey}
                              dataUrl={pinMedia.dataUrl}
                              focalX={pinMedia.focalX}
                              focalY={pinMedia.focalY}
                              alt={pinLabel}
                            />
                          </span>
                        ) : (
                          <span className="text-white flex items-center justify-center">
                            {kind ? (
                              <KindIcon
                                name={kind.icon}
                                className="shrink-0"
                                style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
                              />
                            ) : (
                              <MapPin style={{ width: `${iconPx}px`, height: `${iconPx}px` }} />
                            )}
                          </span>
                        ))}

                      {showOccupantsOnPins && occupants.length > 0 && !journeyOnlyMode && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--ink)] px-1 text-[9px] font-mono-code font-bold text-[var(--canvas)] shadow-xs">
                          {occupants.length}
                        </span>
                      )}

                      {pin.linkedMapId && (
                        <span
                          title="Linked to sub-map"
                          className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-xs"
                        >
                          <Layers className="w-2 h-2" />
                        </span>
                      )}
                    </button>

                    {/* Mini Occupant Portraits beside the pin */}
                    {showOccupantPortraitsOnMap &&
                      occupants.length > 0 &&
                      activeHere.length === 0 &&
                      !journeyOnlyMode && (
                        <div className="ml-1 flex items-center -space-x-1.5 pointer-events-none">
                          {occupants.slice(0, 3).map((occ) => {
                            const occKind = kindsById.get(occ.kindId);
                            if (!occKind) return null;
                            return (
                              <span
                                key={occ.entryId}
                                className="rounded-full ring-1 ring-white shadow-xs"
                              >
                                <EntryAvatar
                                  name={occ.name}
                                  kind={occKind}
                                  mediaItem={getEntryMedia(occ.entryId)}
                                  size="xs"
                                />
                              </span>
                            );
                          })}
                          {occupants.length > 3 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--ink)] px-1 text-[9px] font-mono-code font-bold text-[var(--canvas)] ring-1 ring-white">
                              +{occupants.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                  </div>

                  {/* Pin Label */}
                  {showLabels && (
                    <span
                      style={{
                        fontSize: `${labelFontPx}px`,
                        maxWidth: `${labelMaxW}px`,
                      }}
                      className="mt-1 truncate rounded-md border border-[var(--border)] bg-[var(--surface)]/92 px-1.5 py-0.5 font-semibold text-[var(--ink)] shadow-xs backdrop-blur-xs pointer-events-none"
                    >
                      {pinLabel}
                    </span>
                  )}

                  {showJourneyChapterLabels && stopChapters.length > 0 && (
                    <span className="mt-0.5 rounded bg-[var(--ink)]/90 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-[var(--canvas)] shadow-xs whitespace-nowrap pointer-events-none">
                      {stopChapters.slice(0, 3).join(', ')}
                      {stopChapters.length > 3 ? ` +${stopChapters.length - 3}` : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Floating Mode Helper Bar inside Canvas (Draw Territory / Edit Border / Place / Move) */}
        {mode === 'draw' && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-30 surface-card rounded-xl p-2.5 shadow-lg space-y-2 border-[var(--accent)]/60">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-[var(--accent)] inline-flex items-center gap-1">
                  <Pentagon className="w-3.5 h-3.5" />
                  {redrawingPinId ? 'Redraw Border' : 'Draw Territory'}
                </span>

                {/* Click Points vs Freehand Trace */}
                <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDrawTool('polygon')}
                    className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                      drawTool === 'polygon'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Click Points
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawTool('freehand')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                      drawTool === 'freehand'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <PenTool className="w-3 h-3" />
                    Freehand
                  </button>
                </div>

                {/* Magnetic Border Snap Toggle */}
                <button
                  type="button"
                  onClick={() => setSnapToBorders((v) => !v)}
                  title="Snap border points magnetically to existing territory borders & corners (never blocks nested regions!)"
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    snapToBorders
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  <Magnet className="w-3 h-3" />
                  Snap {snapToBorders ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canUndoDraft && (
                  <button
                    type="button"
                    onClick={handleUndoDraft}
                    title="Undo last change (Ctrl+Z)"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    Undo
                  </button>
                )}
                {draftPoints.length >= 3 && (
                  <>
                    <button
                      type="button"
                      onClick={() => commitDraftPolygon((prev) => smoothPolygon(prev, 1))}
                      title="Smooth sharp corners into natural coastlines"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-[var(--accent)]" />
                      Smooth
                    </button>
                    <button
                      type="button"
                      onClick={() => commitDraftPolygon((prev) => simplifyPolygon(prev, 1.1))}
                      title="Simplify extra points"
                      className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Simplify
                    </button>
                    <button
                      type="button"
                      onClick={() => finishDraftTerritory(draftPoints)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Finish ({draftPoints.length} pts)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={exitSpecialModes}
                  className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>

            {!pendingTerritoryPolygon ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                {!redrawingPinId && (
                  <SearchableOptionSelect
                    value={pendingEntryToPlaceId}
                    onChange={setPendingEntryToPlaceId}
                    options={allPinnableOptions}
                    placeholder="Pick territory place (or draw first)…"
                    searchPlaceholder="Search places / countries…"
                    ariaLabel="Pick place for territory"
                    className="w-52"
                  />
                )}
                <span>
                  {drawTool === 'polygon'
                    ? 'Click corners around the border. Click the pulsing green start dot or press Finish to close.'
                    : 'Press and drag along the border — it auto-cleans into editable corners on release.'}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
                <span className="text-xs font-semibold text-[var(--ink)]">
                  Assign this territory border to:
                </span>
                <SearchableOptionSelect
                  value=""
                  onChange={(eid) => {
                    if (eid && pendingTerritoryPolygon) {
                      saveTerritoryForEntry(eid, pendingTerritoryPolygon);
                    }
                  }}
                  options={allPinnableOptions}
                  placeholder="Choose country / region…"
                  searchPlaceholder="Search places / regions…"
                  ariaLabel="Assign drawn territory to a location"
                  className="flex-1 min-w-[200px]"
                />
              </div>
            )}
          </div>
        )}

        {/* Edit Territory Border Bar */}
        {isEditingVerts && editingVertexPin && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-30 surface-card rounded-xl p-2.5 shadow-lg flex flex-wrap items-center justify-between gap-2 text-xs border-[var(--accent)]/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--accent)]">
                Editing Border · {editingVertexPin.labelOverride || entriesById.get(editingVertexPin.entryId)?.name}
                {editingVertexPin.polygon ? ` (${editingVertexPin.polygon.length} pts)` : ''}
              </span>
              <button
                type="button"
                onClick={() => setSnapToBorders((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  snapToBorders
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                }`}
              >
                <Magnet className="w-3 h-3" />
                Snap {snapToBorders ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => setRemoveVertexMode((v) => !v)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  removeVertexMode
                    ? 'border-red-500 bg-red-500 text-white'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {removeVertexMode ? 'Tap vertex to delete' : 'Remove Point'}
              </button>
              <button
                type="button"
                onClick={handleUndoVertexEdit}
                disabled={editVertexPast.length === 0}
                title="Undo last border edit (Ctrl+Z)"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() =>
                  applyEditVertexPolygon(editingVertexPin.id, (poly) => smoothPolygon(poly, 1))
                }
                title="Smooth sharp corners into natural coastlines"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-[var(--accent)]" />
                Smooth
              </button>
              <button
                type="button"
                onClick={() =>
                  applyEditVertexPolygon(editingVertexPin.id, (poly) => simplifyPolygon(poly, 1.0))
                }
                title="Simplify extra points"
                className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                Simplify
              </button>
            </div>
            <button
              type="button"
              onClick={exitSpecialModes}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Done
            </button>
          </div>
        )}

        {/* Political Faction Legend (shown when coloring territories by Faction) */}
        {mode === 'explore' &&
          territoryColorMode === 'faction' &&
          factionLegendItems.length > 0 && (
            <div className="pointer-events-auto absolute bottom-3 left-3 z-20 max-w-[230px] rounded-xl border border-[var(--border)] bg-[var(--surface)]/92 px-3 py-2 shadow-md backdrop-blur-md">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <span>Factions · Ch {story.viewChapter}</span>
                <button
                  type="button"
                  onClick={() => onUpdateAtlasSettings?.({ territoryColorMode: 'custom' })}
                  className="text-[10px] font-medium normal-case tracking-normal text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Custom
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {factionLegendItems.map((item) => (
                  <div
                    key={item.factionId}
                    className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink)]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium">{item.factionName}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--ink-muted)]">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
      </div>
    );
  };

  // Search + Journey + Filters Strip (rendered inline on desktop, collapsible on mobile & fullscreen)
  const renderSearchJourneyPanel = () => {
    if (!activeMap) return null;
    return (
      <div className="space-y-2 pt-2 border-t border-[var(--border)]/70">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={pinSearch}
            onChange={setPinSearch}
            placeholder="Search pins & territories…"
            ariaLabel="Search map pins and territories"
            size="sm"
            surface="canvas"
            className="flex-1 min-w-[150px]"
            count={
              pinSearch.trim()
                ? { shown: visiblePins.length, total: activeMap.pins.length }
                : undefined
            }
          />

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] whitespace-nowrap">
              <Footprints className="w-3.5 h-3.5 text-[var(--accent)]" />
              Journey:
            </span>
            <SearchableOptionSelect
              value=""
              onChange={(eid) => {
                if (!eid) return;
                setTrackedEntryIds((prev) => (prev.includes(eid) ? prev : [...prev, eid]));
              }}
              options={trackableEntryOptions.filter((o) => !trackedEntryIds.includes(o.value))}
              placeholder="Track character…"
              searchPlaceholder="Search entries to trace…"
              ariaLabel="Track entry journey on map"
              className="w-40 sm:w-48"
            />

            {trackedEntryIds.length > 0 && (
              <button
                type="button"
                onClick={() => setJourneyOnlyMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  journeyOnlyMode
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
                }`}
              >
                <RouteIcon className="w-3.5 h-3.5" />
                {journeyOnlyMode ? 'Journey only' : 'Focus'}
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls */}
        {(filtersOpen || mobileToolsOpen) && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1.5 border-t border-[var(--border)]/50 text-xs">
            {/* Location Pin vs Territory filter */}
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
              {(
                [
                  ['all', 'All'],
                  ['territory', 'Territories'],
                  ['point', 'Locations'],
                  ['none', 'None'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPinTypeFilter(val)}
                  className={`rounded-md px-2 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                    pinTypeFilter === val
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {pinnableKinds.length > 1 && (
              <select
                value={kindFilterId}
                onChange={(e) => setKindFilterId(e.target.value)}
                aria-label="Filter by place kind"
                className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)]"
              >
                <option value="">All place kinds</option>
                {pinnableKinds.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.plural}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex items-center gap-1.5 text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={occupiedOnly}
                onChange={(e) => setOccupiedOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Occupied at {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
            </label>

            {story.features.theories && (
              <label className="inline-flex items-center gap-1.5 text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideTheories}
                  onChange={(e) => setHideTheories(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Hide theories
              </label>
            )}
          </div>
        )}
      </div>
    );
  };

  // Active Tracked Character Chips (with Universal Portraits!)
  const renderTrackedChips = () => {
    if (!activeMap || trackedEntryIds.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {trackedEntryIds.map((eid) => {
          const entry = entriesById.get(eid);
          if (!entry) return null;
          const k = kindsById.get(entry.kindId);
          const journey = journeys.find((j) => j.entryId === eid);
          return (
            <span
              key={eid}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs"
            >
              {k && (
                <EntryAvatar
                  name={entry.name}
                  kind={k}
                  mediaItem={getEntryMedia(eid)}
                  size="xs"
                />
              )}
              <button
                type="button"
                onClick={() => onPeekEntry(eid)}
                className="font-semibold text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
              >
                {entry.name}
              </button>
              <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)]">
                {journey?.onMapStops.length ?? 0} stops
                {journey?.currentStop ? ` · ${journey.currentStop.locationName}` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = trackedEntryIds.filter((id) => id !== eid);
                  setTrackedEntryIds(next);
                  if (next.length === 0) setJourneyOnlyMode(false);
                }}
                aria-label={`Stop tracking ${entry.name}`}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setTrackedEntryIds([]);
            setJourneyOnlyMode(false);
          }}
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] px-1.5 cursor-pointer"
        >
          Clear
        </button>
      </div>
    );
  };

  // Mode Banners for Place & Move
  const renderPlaceOrMoveBanner = () => {
    if (!activeMap) return null;
    if (mode === 'place') {
      return (
        <div className="rounded-lg border border-[var(--accent)]/50 bg-[var(--accent-soft)]/65 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span className="font-semibold text-[var(--accent)] shrink-0">Place Pin:</span>
            <SearchableOptionSelect
              value={pendingEntryToPlaceId}
              onChange={setPendingEntryToPlaceId}
              options={allPinnableOptions}
              placeholder={
                allPinnableOptions.length > 0
                  ? 'Pick location first, or just tap map…'
                  : 'No places yet (enable any Kind in Display)'
              }
              searchPlaceholder="Search locations…"
              ariaLabel="Select location to pin"
              className="w-full sm:w-56"
            />
            <span className="text-[var(--ink-muted)] hidden md:inline">
              {pendingEntryToPlaceId
                ? 'Tap anywhere on the map to drop this pin.'
                : 'Tap anywhere on the map to choose a location there.'}
            </span>
          </div>
          <button
            type="button"
            onClick={exitSpecialModes}
            className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>
      );
    }
    if (mode === 'move') {
      return (
        <div className="rounded-lg border border-[var(--accent)]/50 bg-[var(--accent-soft)]/65 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink)]">
            <strong className="text-[var(--accent)]">Move Mode:</strong> Drag any pin or territory
            name label to reposition it.
          </span>
          <button
            type="button"
            onClick={exitSpecialModes}
            className="font-semibold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      );
    }
    return null;
  };

  const activeFilterCount =
    (kindFilterId ? 1 : 0) +
    (pinTypeFilter !== 'all' ? 1 : 0) +
    (occupiedOnly ? 1 : 0) +
    (hideTheories ? 1 : 0) +
    (pinSearch.trim() ? 1 : 0) +
    trackedEntryIds.length;

  const mapRootContent = (
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-[60] h-[100dvh] w-[100vw] bg-[var(--canvas)] overflow-hidden'
            : 'max-w-6xl mx-auto px-2.5 sm:px-5 py-3 sm:py-4 space-y-3'
        }
      >
        {/* TOP HEADER / TOOLBAR (Normal Mode Only; Fullscreen uses collapsible edge arrows below) */}
        {!isFullscreen && (
          /* NORMAL MODE TOOLBAR (Sleek & Mobile-First!) */
          <div className="surface-card rounded-xl p-2.5 sm:p-3 space-y-2">
            {/* Row 1: Map Switcher + Quick Actions */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                <span className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <MapIcon className="w-4 h-4" />
                </span>
                {mapReturnStack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = mapReturnStack[mapReturnStack.length - 1];
                      setMapReturnStack((stack) => stack.slice(0, -1));
                      setActiveMapId(prev.mapId);
                      setSelectedPinId(null);
                      setEditingPinId(null);
                      exitSpecialModes();
                      resetViewport();
                    }}
                    aria-label={`Back to ${mapReturnStack[mapReturnStack.length - 1].mapName}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-2 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    title={`Back to ${mapReturnStack[mapReturnStack.length - 1].mapName}`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[140px] sm:max-w-[190px] truncate">
                      Back to {mapReturnStack[mapReturnStack.length - 1].mapName}
                    </span>
                  </button>
                )}

                {activeMaps.length > 0 ? (
                  <SearchableOptionSelect
                    value={activeMap?.id ?? ''}
                    onChange={(val) => {
                      setActiveMapId(val);
                      setMapReturnStack([]);
                      setSelectedPinId(null);
                      setEditingPinId(null);
                      exitSpecialModes();
                      resetViewport();
                    }}
                    options={activeMaps.map((m) => ({
                      value: m.id,
                      label: m.name,
                      sublabel: `${m.pins.length} ${m.pins.length === 1 ? 'location' : 'locations'}`,
                    }))}
                    placeholder="Select map…"
                    searchPlaceholder="Search maps…"
                    ariaLabel="Select story map"
                    className="flex-1 min-w-0 sm:flex-none sm:w-52"
                  />
                ) : (
                  <h1 className="font-display text-base font-semibold text-[var(--ink)] truncate">
                    Story Maps
                  </h1>
                )}

                <button
                  type="button"
                  onClick={openCreateMapModal}
                  aria-label="Add new story map"
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Map</span>
                </button>

                {activeMap && (
                  <button
                    type="button"
                    onClick={openEditMapModal}
                    title="Rename, replace image, or delete this map"
                    aria-label="Edit map"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Edit</span>
                  </button>
                )}
              </div>

              {/* Right Utilities: Display Popover + Fullscreen + Studio */}
              <div className="flex items-center gap-1.5 shrink-0">
                {activeMap && (
                  <>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setDisplayPopoverOpen((v) => !v)}
                        title="Change dot size, location name size & territory look for all pins"
                        aria-label="Map display settings"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          displayPopoverOpen || pinSizeScale !== 1 || labelSizeScale !== 1
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Display</span>
                      </button>
                      <AtlasDisplayPopover
                        open={displayPopoverOpen}
                        onClose={() => setDisplayPopoverOpen(false)}
                        atlasSettings={effectiveAtlasSettings}
                        onUpdateAtlasSettings={updateAtlasSettings}
                        territoryCount={visibleTerritories.length}
                        onAutoColorTerritories={handleAutoColorTerritories}
                        onOpenStudioSettings={onOpenAtlasSettings}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={enterFullscreen}
                      title="Open map in fullscreen"
                      aria-label="Open fullscreen map"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Fullscreen</span>
                    </button>
                  </>
                )}

                {onOpenAtlasSettings && (
                  <button
                    type="button"
                    onClick={onOpenAtlasSettings}
                    title="Customize map relations & compression in Studio"
                    aria-label="Map settings in Studio"
                    className="hidden sm:inline-flex p-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Compact Horizontal Action Strip (Thumb-Friendly on Mobile, Crisp on Desktop) */}
            {activeMap && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'place') exitSpecialModes();
                    else {
                      exitSpecialModes();
                      setMode('place');
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'place'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {mode === 'place' ? 'Placing Pin…' : 'Place Pin'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'draw') exitSpecialModes();
                    else {
                      exitSpecialModes();
                      setMode('draw');
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'draw'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Pentagon className="w-3.5 h-3.5" />
                  {mode === 'draw' ? 'Drawing Border…' : 'Draw Territory'}
                </button>

                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'move' ? 'explore' : 'move'))}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'move'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  {mode === 'move' ? 'Done Moving' : 'Move'}
                </button>

                {/* Mobile toggle for Search + Journey + Filters */}
                <button
                  type="button"
                  onClick={() => setMobileToolsOpen((v) => !v)}
                  className={`lg:hidden inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mobileToolsOpen || activeFilterCount > 0
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  Journey &amp; Filter
                  {activeFilterCount > 0 && (
                    <span className="font-mono-code text-[10px] font-bold">
                      ({activeFilterCount})
                    </span>
                  )}
                </button>

                {/* Desktop Filters toggle */}
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className={`hidden lg:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filtersOpen || kindFilterId || occupiedOnly || hideTheories || pinTypeFilter !== 'all'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  Filters
                </button>
              </div>
            )}

            {/* Desktop inline Search + Journey; Mobile collapsible Search + Journey + Filters */}
            {activeMap && (
              <>
                <div className="hidden lg:block">{renderSearchJourneyPanel()}</div>
                {mobileToolsOpen && <div className="lg:hidden">{renderSearchJourneyPanel()}</div>}
              </>
            )}

            {renderTrackedChips()}
            {renderPlaceOrMoveBanner()}
          </div>
        )}

        {/* MAIN BODY: Empty State OR Interactive Canvas + Inspector */}
        {!activeMap ? (
          <div className="surface-card rounded-xl p-8 sm:p-12 text-center space-y-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Compass className="w-6 h-6" />
            </span>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                Upload your first Story Map
              </h2>
              <p className="text-sm text-[var(--ink-muted)]">
                Add as many named maps as you like (world maps, cities, regions, buildings), place{' '}
                <strong>Location Pins</strong> or draw <strong>Territory Borders</strong> with
                magnetic snapping, and scrub the chapter slider to follow character journeys.
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                Maps are auto-compressed to lightweight WebP and stored separately from your story text.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateMapModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              Upload Map Image
            </button>
          </div>
        ) : isFullscreen ? (
          /* TRUE EDGE-TO-EDGE FULLSCREEN: 100% map canvas by default, tiny edge arrows toggle controls on demand */
          <div className="relative h-full w-full overflow-hidden">
            {renderMapStageCard()}

            {/* Tiny Corner Exit + Quick Layer Cycle Buttons (always unobtrusively reachable) */}
            <div className="absolute top-2 left-2 z-40 inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={exitFullscreen}
                aria-label="Exit fullscreen map"
                title="Exit fullscreen (Esc)"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)]/80 bg-[var(--surface)]/75 text-[var(--ink)] backdrop-blur-sm shadow-sm hover:bg-[var(--surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={cyclePinTypeFilter}
                data-testid="atlas-layer-cycle-btn-fs"
                data-layer-mode={pinTypeFilter}
                aria-label={`Map view: ${layerMeta.label}. Tap to show ${layerMeta.nextLabel}.`}
                title={`Showing: ${layerMeta.label} — tap to switch to ${layerMeta.nextLabel}`}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium backdrop-blur-sm shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pinTypeFilter !== 'all'
                    ? 'border-[var(--accent)]/60 bg-[var(--surface)]/90 text-[var(--accent)]'
                    : 'border-[var(--border)]/80 bg-[var(--surface)]/75 text-[var(--ink)] hover:bg-[var(--surface)] hover:border-[var(--accent)]'
                }`}
              >
                {pinTypeFilter === 'all' && <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'territory' && <Pentagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'point' && <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {pinTypeFilter === 'none' && <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{layerMeta.shortLabel}</span>
              </button>
            </div>

            {/* TOP-CENTER EDGE ARROW + Collapsible Floating Controls Bar */}
            {fsTopBarOpen ? (
              <div className="absolute top-0 left-0 right-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-2.5 py-2 space-y-2 shadow-lg">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={exitFullscreen}
                      aria-label="Exit fullscreen map"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Exit</span>
                    </button>

                    {activeMaps.length > 0 && (
                      <SearchableOptionSelect
                        value={activeMap?.id ?? ''}
                        onChange={(val) => {
                          setActiveMapId(val);
                          setSelectedPinId(null);
                          exitSpecialModes();
                          resetViewport();
                        }}
                        options={activeMaps.map((m) => ({
                          value: m.id,
                          label: m.name,
                          sublabel: `${m.pins.length} items`,
                        }))}
                        placeholder="Select map…"
                        searchPlaceholder="Search maps…"
                        ariaLabel="Select story map"
                        className="w-32 sm:w-48 min-w-0"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'place') exitSpecialModes();
                        else {
                          exitSpecialModes();
                          setMode('place');
                        }
                      }}
                      title="Place location pin"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer shrink-0 ${
                        mode === 'place'
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Pin</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'draw') exitSpecialModes();
                        else {
                          exitSpecialModes();
                          setMode('draw');
                        }
                      }}
                      title="Draw territory border"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer shrink-0 ${
                        mode === 'draw'
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]'
                      }`}
                    >
                      <Pentagon className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Territory</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode((m) => (m === 'move' ? 'explore' : 'move'))}
                      title="Move pins and territory labels"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer shrink-0 ${
                        mode === 'move'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                      }`}
                    >
                      <Move className="w-3.5 h-3.5" />
                    </button>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setDisplayPopoverOpen((v) => !v)}
                        title="Map display sizes & overlays"
                        aria-label="Map display settings"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                          displayPopoverOpen
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Display</span>
                      </button>
                      <AtlasDisplayPopover
                        open={displayPopoverOpen}
                        onClose={() => setDisplayPopoverOpen(false)}
                        atlasSettings={effectiveAtlasSettings}
                        onUpdateAtlasSettings={updateAtlasSettings}
                        territoryCount={visibleTerritories.length}
                        onAutoColorTerritories={handleAutoColorTerritories}
                        onOpenStudioSettings={
                          onOpenAtlasSettings
                            ? () => {
                                exitFullscreen();
                                onOpenAtlasSettings();
                              }
                            : undefined
                        }
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setMobileToolsOpen((v) => !v)}
                      title="Search, Journey & Filters"
                      aria-label="Toggle search and journey controls"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer shrink-0 ${
                        mobileToolsOpen || activeFilterCount > 0
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                      }`}
                    >
                      <Search className="w-3.5 h-3.5" />
                      {activeFilterCount > 0 && (
                        <span className="font-mono-code text-[10px] font-bold">
                          {activeFilterCount}
                        </span>
                      )}
                    </button>

                    {/* Compact Zoom inside Top Drawer */}
                    <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] overflow-hidden shrink-0">
                      <button
                        type="button"
                        onClick={() => zoomAtlasByFactor(1 / 1.25)}
                        aria-label="Zoom out"
                        className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 text-[11px] font-mono-code tabular-nums text-[var(--ink-muted)] border-x border-[var(--border)]">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => zoomAtlasByFactor(1.25)}
                        aria-label="Zoom in"
                        className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={resetViewport}
                        aria-label="Reset map view"
                        className="p-1.5 border-l border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFsDrawerOpen((v) => !v)}
                      title={fsDrawerOpen ? 'Hide map inspector panel' : 'Show map inspector panel'}
                      aria-label="Toggle inspector drawer"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer shrink-0 ${
                        fsDrawerOpen
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]'
                      }`}
                    >
                      {fsDrawerOpen ? (
                        <PanelRightClose className="w-3.5 h-3.5" />
                      ) : (
                        <PanelRightOpen className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {mobileToolsOpen && renderSearchJourneyPanel()}
                {renderTrackedChips()}
                {renderPlaceOrMoveBanner()}

                {/* Collapse top bar arrow */}
                <div className="flex justify-center -mb-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setFsTopBarOpen(false)}
                    aria-label="Hide map controls"
                    title="Hide controls"
                    className="inline-flex items-center justify-center rounded-t-md px-4 py-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setFsTopBarOpen(true)}
                  aria-label="Show map controls"
                  title="Show map controls"
                  className="absolute top-0 left-1/2 -translate-x-1/2 z-40 flex h-6 w-12 items-center justify-center rounded-b-lg border border-t-0 border-[var(--border)]/80 bg-[var(--surface)]/75 text-[var(--ink-muted)] backdrop-blur-sm shadow-sm hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {/* Keep Place / Move helper visible if user collapsed the top bar mid-action */}
                {(mode === 'place' || mode === 'move') && (
                  <div className="absolute top-9 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(560px,calc(100vw-2rem))] z-30">
                    {renderPlaceOrMoveBanner()}
                  </div>
                )}
              </>
            )}

            {/* RIGHT-CENTER EDGE ARROW + Collapsible Floating Inspector Drawer */}
            {fsDrawerOpen ? (
              <aside className="absolute right-2 sm:right-2.5 top-12 sm:top-14 bottom-12 sm:bottom-10 z-40 w-[min(320px,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface)]/96 backdrop-blur-md p-2.5 shadow-2xl">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border)]">
                  <span className="text-xs font-semibold text-[var(--ink)]">Map Inspector</span>
                  <button
                    type="button"
                    onClick={() => setFsDrawerOpen(false)}
                    aria-label="Hide map inspector"
                    className="inline-flex items-center gap-0.5 rounded-md p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                {renderSidebarContent()}
              </aside>
            ) : (
              <button
                type="button"
                onClick={() => setFsDrawerOpen(true)}
                aria-label="Show map inspector"
                title="Show map inspector"
                className="absolute right-0 top-1/2 -translate-y-1/2 z-40 flex h-12 w-6 items-center justify-center rounded-l-lg border border-r-0 border-[var(--border)]/80 bg-[var(--surface)]/75 text-[var(--ink-muted)] backdrop-blur-sm shadow-sm hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}

            {/* BOTTOM-CENTER EDGE ARROW + Collapsible Chapter Slider Overlay */}
            {fsSliderOpen ? (
              <div className="absolute bottom-0 left-0 right-0 z-40">
                <div className="flex justify-center -mb-px pointer-events-none">
                  <button
                    type="button"
                    onClick={() => setFsSliderOpen(false)}
                    aria-label="Hide chapter timeline"
                    title="Hide timeline"
                    className="pointer-events-auto flex h-6 w-12 items-center justify-center rounded-t-lg border border-b-0 border-[var(--border)] bg-[var(--surface)]/95 text-[var(--ink-muted)] hover:text-[var(--ink)] shadow-sm cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ChapterSliderBar
                  story={story}
                  index={index}
                  onChangeViewChapter={onChangeViewChapter}
                  onOpenChapterPage={(ch) => {
                    exitFullscreen();
                    onOpenChapterPage?.(ch);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setFsSliderOpen(true)}
                aria-label="Show chapter timeline"
                title={`Show ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)} timeline`}
                className="absolute bottom-0 left-1/2 -translate-x-1/2 z-40 flex h-6 w-12 items-center justify-center rounded-t-lg border border-b-0 border-[var(--border)]/80 bg-[var(--surface)]/75 text-[var(--ink-muted)] backdrop-blur-sm shadow-sm hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          /* NORMAL MODE GRID */
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-3.5 items-start">
            {renderMapStageCard()}
            <aside>{renderSidebarContent()}</aside>
          </div>
        )}
      </div>
  );

  return (
    <>
      {isFullscreen && typeof document !== 'undefined'
        ? createPortal(mapRootContent, document.body)
        : mapRootContent}

      {/* Single Clean Place Pin Picker Modal (opens when tapping map in Place Pin mode) */}
      <ModalSheet
        open={Boolean(pendingClickCoords && activeMap)}
        onClose={() => {
          setPendingClickCoords(null);
          setPinPickerSearch('');
        }}
        title="Choose Location to Pin"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--ink-muted)]">
              Tap any place to pin it where you tapped.
            </span>
            <button
              type="button"
              onClick={() => {
                setPendingClickCoords(null);
                setPinPickerSearch('');
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        }
      >
        <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-5 space-y-3 overflow-hidden">
          <SearchInput
            value={pinPickerSearch}
            onChange={setPinPickerSearch}
            placeholder="Search places to pin…"
            ariaLabel="Search locations to pin on map"
            size="sm"
            surface="canvas"
            autoFocus
            count={
              pinPickerSearch.trim()
                ? { shown: filteredPinPickerEntries.length, total: pinnableEntries.length }
                : undefined
            }
          />
          {filteredPinPickerEntries.length === 0 ? (
            <div className="py-6 text-center space-y-2 text-xs text-[var(--ink-muted)]">
              <p>
                {pinnableEntries.length === 0
                  ? 'No Place / Setting entries yet. Add one in Capture or allow pinning any Kind in Studio → Maps & Journey.'
                  : 'No matching places found.'}
              </p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border)]/60 rounded-xl border border-[var(--border)] bg-[var(--canvas)]">
              {filteredPinPickerEntries.map((entry) => {
                const k = kindsById.get(entry.kindId);
                const alreadyOnMap = pinnedEntryIdSet.has(entry.id);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      if (pendingClickCoords) {
                        placePinAt(entry.id, pendingClickCoords.x, pendingClickCoords.y);
                      }
                    }}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {k && (
                        <EntryAvatar
                          name={entry.name}
                          kind={k}
                          mediaItem={getEntryMedia(entry.id)}
                          size="xs"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-[var(--ink)] truncate">
                          {entry.name}
                        </span>
                        {k && (
                          <span className="block text-[11px] text-[var(--ink-muted)] truncate">
                            {k.name}
                          </span>
                        )}
                      </span>
                    </span>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        alreadyOnMap ? 'text-[var(--ink-muted)]' : 'text-[var(--accent)]'
                      }`}
                    >
                      {alreadyOnMap ? 'Move here' : 'Pin here'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </ModalSheet>

      {/* Create / Edit Map Modal */}
      <ModalSheet
        open={mapModalMode !== 'closed'}
        onClose={() => setMapModalMode('closed')}
        title={mapModalMode === 'create' ? 'Add Story Map' : `Edit “${activeMap?.name ?? 'Map'}”`}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-between gap-2">
            {mapModalMode === 'edit' && activeMap ? (
              <button
                type="button"
                onClick={() => {
                  onDeleteMap(activeMap.id);
                  setMapModalMode('closed');
                  setSelectedPinId(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Map
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMapModalMode('closed')}
                className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mapCompressing}
                onClick={() => void handleSaveMapModal()}
                className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                {mapModalMode === 'create' ? 'Create Map' : 'Save Changes'}
              </button>
            </div>
          </div>
        }
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <input
            ref={mapFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleMapImageFile(f);
              e.target.value = '';
            }}
          />

          <label className="block space-y-1 text-xs font-medium text-[var(--ink)]">
            <span>Map Name</span>
            <input
              type="text"
              value={mapNameDraft}
              onChange={(e) => setMapNameDraft(e.target.value)}
              placeholder="e.g. Northern Continent, Backlund City, Manor Floorplan…"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-[var(--ink)]">
            <span>Description (optional)</span>
            <input
              type="text"
              value={mapDescDraft}
              onChange={(e) => setMapDescDraft(e.target.value)}
              placeholder="Short note about this region or scale…"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void handleMapImageFile(f);
            }}
            className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--canvas)] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-semibold text-[var(--ink)]">
                  {mapCompressing
                    ? 'Compressing map image…'
                    : mapModalMode === 'edit'
                      ? 'Replace map image (optional)'
                      : 'Upload map image'}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Auto-compressed to {settings.mediaMaxMapPx ?? 2200}px WebP (adjustable in Studio)
                </div>
              </div>
              <button
                type="button"
                disabled={mapCompressing}
                onClick={() => mapFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose File
              </button>
            </div>

            {mapCompressed && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono-code tabular-nums text-emerald-700 dark:text-emerald-300">
                  <span>
                    {formatBytes(mapCompressed.originalBytes)} → {formatBytes(mapCompressed.byteSize)}
                  </span>
                  <span>
                    {mapCompressed.width}×{mapCompressed.height}
                  </span>
                </div>
                <img
                  src={mapCompressed.objectUrl}
                  alt="Map preview"
                  className="max-h-44 sm:max-h-48 w-full rounded-lg border border-[var(--border)] object-contain bg-black/5"
                />
              </div>
            )}
          </div>

          {mapModalError && (
            <div className="rounded-lg border border-red-400/60 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {mapModalError}
            </div>
          )}
        </div>
      </ModalSheet>

      {/* Customize Pin / Territory Modal */}
      {editingPin && activeMap && (
        <ModalSheet
          open={Boolean(editingPin)}
          onClose={() => setEditingPinId(null)}
          title={`Customize ${isTerritoryPin(editingPin) ? 'Territory' : 'Pin'} · ${entriesById.get(editingPin.entryId)?.name ?? 'Location'}`}
          maxWidthClass="max-w-md"
          headerExtra={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReturnEditingPin}
                disabled={!canPopCustomizeUndo(pinCustomizeUndo)}
                title="Return to previous customize change"
                aria-label="Return previous pin customization"
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRandomizeEditingPin}
                title={
                  isTerritoryPin(editingPin)
                    ? 'Randomize territory color, border & fill'
                    : 'Randomize pin color & size'
                }
                aria-label="Randomize pin customization"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                <span className="hidden sm:inline">Randomize</span>
              </button>
            </div>
          }
          footer={
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateMap(activeMap.id, (prev) => ({
                    ...prev,
                    pins: prev.pins.filter((p) => p.id !== editingPin.id),
                    updatedAt: Date.now(),
                  }));
                  setEditingPinId(null);
                  setSelectedPinId(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove from Map
              </button>
              <button
                type="button"
                onClick={() => setEditingPinId(null)}
                className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Done
              </button>
            </div>
          }
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5">
            <label className="block space-y-1 text-xs font-medium text-[var(--ink)]">
              <span>Custom Label (leave blank for entry name)</span>
              <input
                type="text"
                value={editingPin.labelOverride ?? ''}
                onFocus={pushEditingPinSnapshot}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateMap(activeMap.id, (prev) => ({
                    ...prev,
                    pins: prev.pins.map((p) =>
                      p.id === editingPin.id ? { ...p, labelOverride: val || undefined } : p,
                    ),
                    updatedAt: Date.now(),
                  }));
                }}
                placeholder={entriesById.get(editingPin.entryId)?.name ?? ''}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </label>

            {/* Individual Label Size Scale (Wide 40%–300%) */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                <span>Name Size (Individual)</span>
                <span className="font-mono-code tabular-nums text-[11px] text-[var(--accent)]">
                  {Math.round((editingPin.labelScale ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={3.0}
                step={0.05}
                value={editingPin.labelScale ?? 1}
                onPointerDown={pushEditingPinSnapshot}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateMap(activeMap.id, (prev) => ({
                    ...prev,
                    pins: prev.pins.map((p) =>
                      p.id === editingPin.id
                        ? { ...p, labelScale: val === 1 ? undefined : val }
                        : p,
                    ),
                    updatedAt: Date.now(),
                  }));
                }}
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
            </label>

            {/* Point Pin Size OR Territory Border/Fill Style */}
            {!isTerritoryPin(editingPin) ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--ink)]">Dot Size Preset</div>
                  <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => patchEditingPinWithUndo({ size: sz })}
                        className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                          (editingPin.size ?? defaultPinSize) === sz
                            ? 'bg-[var(--accent)] text-white'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {sz === 'sm' ? 'Small' : sz === 'lg' ? 'Large' : 'Medium'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fine-grained Individual Dot Size Scale (35%–300%) */}
                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                    <span>Dot Scale (Fine-Tune)</span>
                    <span className="font-mono-code tabular-nums text-[11px] text-[var(--accent)]">
                      {Math.round((editingPin.dotScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={3.0}
                    step={0.05}
                    value={editingPin.dotScale ?? 1}
                    onPointerDown={pushEditingPinSnapshot}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateMap(activeMap.id, (prev) => ({
                        ...prev,
                        pins: prev.pins.map((p) =>
                          p.id === editingPin.id
                            ? { ...p, dotScale: val === 1 ? undefined : val }
                            : p,
                        ),
                        updatedAt: Date.now(),
                      }));
                    }}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-[var(--ink)]">Border Style</div>
                    <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                      {(['solid', 'dashed', 'dotted'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => patchEditingPinWithUndo({ borderStyle: st })}
                          className={`rounded-md px-2.5 py-1 font-medium capitalize cursor-pointer ${
                            (editingPin.borderStyle ?? 'solid') === st
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-medium text-[var(--ink)]">Fill Texture</div>
                    <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                      {(
                        [
                          ['solid', 'Solid'],
                          ['hatch', 'Hatched'],
                          ['dots', 'Dotted'],
                        ] as const
                      ).map(([pat, lbl]) => (
                        <button
                          key={pat}
                          type="button"
                          onClick={() => patchEditingPinWithUndo({ fillPattern: pat })}
                          className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                            (editingPin.fillPattern ?? 'solid') === pat
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                    <span>Territory Fill Opacity</span>
                    <div className="flex items-center gap-2">
                      {editingPin.fillOpacity !== undefined && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            patchEditingPinWithUndo({ fillOpacity: undefined });
                          }}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Use global
                        </button>
                      )}
                      <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)]">
                        {Math.round((editingPin.fillOpacity ?? territoryFillOpacity) * 100)}%
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={editingPin.fillOpacity ?? territoryFillOpacity}
                    onPointerDown={pushEditingPinSnapshot}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateMap(activeMap.id, (prev) => ({
                        ...prev,
                        pins: prev.pins.map((p) =>
                          p.id === editingPin.id ? { ...p, fillOpacity: val } : p,
                        ),
                        updatedAt: Date.now(),
                      }));
                    }}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* Unified Smart Color Picker + Lock & Copy Style */}
            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink)]">Color</span>
                {isTerritoryPin(editingPin) && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingPin.colorLocked)}
                      onChange={(e) =>
                        patchEditingPinWithUndo({ colorLocked: e.target.checked })
                      }
                      className="accent-[var(--accent)]"
                    />
                    Lock from Auto-Color
                  </label>
                )}
              </div>
              <SmartColorPicker
                value={editingPin.colorOverride ?? ''}
                storyColors={storyColors}
                allowClear
                clearLabel="Use Kind color"
                compact
                onChange={(hex) =>
                  patchEditingPinWithUndo({
                    colorOverride: hex || undefined,
                    colorLocked: hex ? true : undefined,
                  })
                }
                onClear={() =>
                  patchEditingPinWithUndo({
                    colorOverride: undefined,
                    colorLocked: undefined,
                  })
                }
              />

              {/* Quick Copy Style to matching pins/territories on this map */}
              {activeMap.pins.filter((p) => isTerritoryPin(p) === isTerritoryPin(editingPin)).length > 1 && (
                <div className="pt-2 border-t border-[var(--border)]/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Reuse this look on this map
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const targetIsTerr = isTerritoryPin(editingPin);
                      onUpdateMap(activeMap.id, (prev) => ({
                        ...prev,
                        pins: prev.pins.map((p) => {
                          if (isTerritoryPin(p) !== targetIsTerr || p.id === editingPin.id) return p;
                          return targetIsTerr
                            ? {
                                ...p,
                                borderStyle: editingPin.borderStyle,
                                fillPattern: editingPin.fillPattern,
                                fillOpacity: editingPin.fillOpacity,
                                labelScale: editingPin.labelScale,
                              }
                            : {
                                ...p,
                                size: editingPin.size,
                                dotScale: editingPin.dotScale,
                                labelScale: editingPin.labelScale,
                                colorOverride: editingPin.colorOverride,
                              };
                        }),
                        updatedAt: Date.now(),
                      }));
                    }}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                  >
                    {isTerritoryPin(editingPin)
                      ? 'Copy border & fill to all territories'
                      : 'Copy style to all pins'}
                  </button>
                </div>
              )}
            </div>

            {/* Convert between Point Pin & Territory */}
            <div className="flex flex-wrap gap-2 pt-1">
              {isTerritoryPin(editingPin) ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPinId(null);
                      enterEditVertices(editingPin.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Pentagon className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Edit Vertices
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pid = editingPin.id;
                      setEditingPinId(null);
                      exitSpecialModes();
                      setRedrawingPinId(pid);
                      setMode('draw');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Redraw Border
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateMap(activeMap.id, (prev) => ({
                        ...prev,
                        pins: prev.pins.map((p) =>
                          p.id === editingPin.id ? { ...p, kind: 'point', polygon: undefined } : p,
                        ),
                        updatedAt: Date.now(),
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Convert to Dot Pin
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const pid = editingPin.id;
                    setEditingPinId(null);
                    exitSpecialModes();
                    setRedrawingPinId(pid);
                    setMode('draw');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/60 bg-[var(--accent-soft)]/50 px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <Pentagon className="w-3.5 h-3.5" />
                  Convert to Territory (Draw Border)
                </button>
              )}
            </div>

            {activeMaps.length > 1 && (
              <label className="block space-y-1 text-xs font-medium text-[var(--ink)]">
                <span>Link to Sub-Map (optional drill-down)</span>
                <select
                  value={editingPin.linkedMapId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    onUpdateMap(activeMap.id, (prev) => ({
                      ...prev,
                      pins: prev.pins.map((p) =>
                        p.id === editingPin.id ? { ...p, linkedMapId: val } : p,
                      ),
                      updatedAt: Date.now(),
                    }));
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="">None</option>
                  {activeMaps
                    .filter((m) => m.id !== activeMap.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
            )}

            <label className="block space-y-1 text-xs font-medium text-[var(--ink)]">
              <span>Note (optional)</span>
              <input
                type="text"
                value={editingPin.note ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateMap(activeMap.id, (prev) => ({
                    ...prev,
                    pins: prev.pins.map((p) =>
                      p.id === editingPin.id ? { ...p, note: val || undefined } : p,
                    ),
                    updatedAt: Date.now(),
                  }));
                }}
                placeholder="Landmark note, kingdom border hint…"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>
        </ModalSheet>
      )}

      {/* Organic Detail-Map Link Suggestion (when new map matches an existing pin name) */}
      {detailMapPrompt && (
        <div
          role="dialog"
          aria-label="Link detail map suggestion"
          className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[72] rounded-2xl border border-[var(--accent)]/50 bg-[var(--surface)]/98 p-3.5 shadow-xl backdrop-blur-md space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <Layers className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Link &ldquo;{detailMapPrompt.newMapName}&rdquo; to pin &ldquo;{detailMapPrompt.pinLabel}&rdquo;?
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  Tapping {detailMapPrompt.pinLabel} on {detailMapPrompt.parentMapName} will show an{' '}
                  <strong>Open {detailMapPrompt.newMapName}</strong> button on its card.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDetailMapPrompt(null)}
              aria-label="Dismiss detail map link"
              className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onUpdateMap(detailMapPrompt.parentMapId, (prev) => ({
                  ...prev,
                  pins: prev.pins.map((p) =>
                    p.id === detailMapPrompt.pinId
                      ? { ...p, linkedMapId: detailMapPrompt.newMapId }
                      : p,
                  ),
                  updatedAt: Date.now(),
                }));
                setDetailMapPrompt(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Link to Pin
            </button>
            <button
              type="button"
              onClick={() => setDetailMapPrompt(null)}
              className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {/* Floating Organic Spatial Relation Suggestion Card */}
      {organicPrompt && organicActions && (() => {
        const resolution = resolveOrganicRelation({
          story,
          kinds,
          relationTypes,
          entries,
          index,
          intent: organicPrompt.intent,
          sourceKindId: organicPrompt.sourceKindId,
          targetKindId: organicPrompt.targetKindId,
          userRelationPresets: organicActions.userRelationPresets,
          chapter: defaultOrganicChapter,
        });
        const nestedOptions =
          organicPrompt.nestedTargetIds && organicPrompt.nestedTargetIds.length > 1
            ? organicPrompt.nestedTargetIds
                .map((id) => {
                  const ent = entriesById.get(id);
                  if (!ent) return null;
                  return {
                    entry: ent,
                    kind: kindsById.get(ent.kindId) ?? null,
                    active: id === organicPrompt.activeNestedTargetId,
                  };
                })
                .filter((x): x is { entry: Entry; kind: Kind | null; active: boolean } => Boolean(x))
            : undefined;

        return (
          <div className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-5 z-40 flex justify-end pointer-events-none">
            <OrganicSuggestionCard
              className="pointer-events-auto"
              story={story}
              relationTypes={relationTypes}
              resolution={resolution}
              headline={organicPrompt.headline}
              subtitle={organicPrompt.subtitle}
              items={organicPrompt.items}
              nestedTargetOptions={nestedOptions}
              onSelectNestedTarget={(targetEntryId) => {
                const newTarget = entriesById.get(targetEntryId);
                if (!newTarget || organicPrompt.items.length === 0) return;
                const first = organicPrompt.items[0];
                setOrganicPrompt({
                  ...organicPrompt,
                  activeNestedTargetId: targetEntryId,
                  targetKindId: newTarget.kindId,
                  headline: organicPrompt.previousTarget
                    ? `Moved "${first.sourceName}" into "${newTarget.name}"`
                    : `"${first.sourceName}" sits inside "${newTarget.name}"`,
                  items: [
                    {
                      ...first,
                      id: `${first.sourceId}__${newTarget.id}`,
                      targetId: newTarget.id,
                      targetName: newTarget.name,
                      targetKind: kindsById.get(newTarget.kindId) ?? null,
                    },
                  ],
                });
              }}
              previousTarget={organicPrompt.previousTarget}
              defaultChapter={defaultOrganicChapter}
              dismissKey={organicPrompt.dismissKey}
              onConfirmExisting={({
                relation,
                expandKinds,
                selectedItems,
                chapter,
                rememberPreference,
                unlinkPreviousTargetId,
              }) => {
                const nextRel = expandKinds
                  ? expandRelationAllowedKinds(
                      relation,
                      organicPrompt.sourceKindId,
                      organicPrompt.targetKindId,
                    )
                  : relation;
                organicActions.saveRelationAndMaybeLink({
                  relation: nextRel,
                  isNew: false,
                  rememberIntent: rememberPreference ? organicPrompt.intent : null,
                  linksToCreate: selectedItems.map((it) => ({
                    sourceId: it.sourceId,
                    targetId: it.targetId,
                    chapter,
                  })),
                  linksToEnd:
                    unlinkPreviousTargetId && selectedItems[0]
                      ? [{ sourceId: selectedItems[0].sourceId, targetId: unlinkPreviousTargetId, chapter }]
                      : [],
                });
                setOrganicPrompt(null);
              }}
              onConfirmCreatePreset={({
                preset,
                selectedItems,
                chapter,
                rememberPreference,
                unlinkPreviousTargetId,
              }) => {
                const built = buildRelationFromPreset(preset, story.id, relationTypes, {
                  sourceKindId: organicPrompt.sourceKindId,
                  targetKindId: organicPrompt.targetKindId,
                  scopeToKinds: true,
                });
                organicActions.saveRelationAndMaybeLink({
                  relation: built,
                  isNew: true,
                  bindRole: preset.roleHint ?? null,
                  addToAtlasLocations: Boolean(preset.atlasLocationHint),
                  rememberIntent: rememberPreference ? organicPrompt.intent : null,
                  linksToCreate: selectedItems.map((it) => ({
                    sourceId: it.sourceId,
                    targetId: it.targetId,
                    chapter,
                  })),
                  linksToEnd:
                    unlinkPreviousTargetId && selectedItems[0]
                      ? [{ sourceId: selectedItems[0].sourceId, targetId: unlinkPreviousTargetId, chapter }]
                      : [],
                });
                setOrganicPrompt(null);
              }}
              onOpenMiniStudio={({
                mode: m,
                relation,
                preset,
                selectedItems,
                chapter,
                rememberPreference,
                unlinkPreviousTargetId,
              }) => {
                const initialRel =
                  m === 'expand' && relation
                    ? expandRelationAllowedKinds(
                        relation,
                        organicPrompt.sourceKindId,
                        organicPrompt.targetKindId,
                      )
                    : null;
                setMiniRelModal({
                  open: true,
                  mode: m,
                  relation: initialRel,
                  preset: m === 'preset' ? preset ?? resolution.recommendedPreset : null,
                  intent: organicPrompt.intent,
                  sourceKindId: organicPrompt.sourceKindId,
                  targetKindId: organicPrompt.targetKindId,
                  selectedItems,
                  chapter,
                  rememberPreference,
                  unlinkPreviousTargetId,
                });
                setOrganicPrompt(null);
              }}
              onDismiss={() => setOrganicPrompt(null)}
              onSilenceKey={(key) => {
                organicActions.dismissSuggestionKey(key);
                setOrganicPrompt(null);
              }}
            />
          </div>
        );
      })()}

      {/* Mini-Studio Relation Editor Modal for Atlas */}
      {miniRelModal && organicActions && (
        <MiniRelationEditorModal
          open={miniRelModal.open}
          onClose={() => setMiniRelModal(null)}
          story={story}
          kinds={kinds}
          existingRelations={relationTypes}
          userRelationPresets={organicActions.userRelationPresets}
          initialRelation={miniRelModal.relation}
          initialPreset={miniRelModal.preset}
          contextSourceKindId={miniRelModal.sourceKindId}
          contextTargetKindId={miniRelModal.targetKindId}
          contextIntent={miniRelModal.intent}
          submitLabel={
            miniRelModal.selectedItems.length > 1
              ? `Save & Link (${miniRelModal.selectedItems.length})`
              : 'Save & Link'
          }
          onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
            organicActions.saveRelationAndMaybeLink({
              relation: rel,
              isNew: opts.isNew,
              bindRole: opts.bindRole,
              addToAtlasLocations: opts.addToAtlasLocations,
              saveAsPreset: opts.saveAsPreset,
              presetIntent: opts.presetIntent ?? miniRelModal.intent,
              rememberIntent: miniRelModal.rememberPreference ? miniRelModal.intent : null,
              linksToCreate: miniRelModal.selectedItems.map((it) => ({
                sourceId: it.sourceId,
                targetId: it.targetId,
                chapter: miniRelModal.chapter,
              })),
              linksToEnd:
                miniRelModal.unlinkPreviousTargetId && miniRelModal.selectedItems[0]
                  ? [
                      {
                        sourceId: miniRelModal.selectedItems[0].sourceId,
                        targetId: miniRelModal.unlinkPreviousTargetId,
                        chapter: miniRelModal.chapter,
                      },
                    ]
                  : [],
            });
            setMiniRelModal(null);
          }}
        />
      )}
    </>
  );
}
