import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Crop,
  Download,
  ExternalLink,
  Grid2x2,
  Grid3x3,
  Images,
  Map as MapIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppSettings,
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  Story,
  StoryMap,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import { formatBytes, type CompressedImageResult } from '../data/mediaStore';
import { useMediaUrl } from '../hooks/useMediaUrl';
import {
  buildStoryGallery,
  filterAndSortGalleryItems,
  type GalleryCategory,
  type GalleryImageItem,
  type GallerySortKey,
} from '../utils/galleryEngine';
import { getEntryNameAt } from '../engine/storyIndex';
import { ImageCropEditor } from './ImageCropEditor';
import { ImageCropModal } from './ImageCropModal';
import { SearchableOptionSelect } from './SearchablePickers';
import { ModalSheet } from './UiPrimitives';

interface GalleryViewProps {
  story: Story;
  index: CompiledStoryIndex;
  entries: Entry[];
  kinds: Kind[];
  media: MediaItem[];
  maps: StoryMap[];
  settings: AppSettings;
  scopedEntryId: string | null;
  onClearScopedEntry: () => void;
  onOpenEntry: (entryId: string) => void;
  onOpenChapter: (chapter: UnitNumber) => void;
  onOpenAtlasMap: (mapId: string) => void;
  onUploadPortrait: (params: {
    entryId: string;
    compressed: CompressedImageResult;
    chapter: UnitNumber;
    caption: string;
  }) => Promise<void>;
  onUploadStoryCover: (compressed: CompressedImageResult) => Promise<void>;
  onReplaceMediaImage: (mediaId: string, compressed: CompressedImageResult) => Promise<void>;
  onReplaceMapImage: (mapId: string, compressed: CompressedImageResult) => Promise<void>;
  onDeleteMedia: (mediaId: string) => void;
  onDeleteStoryCover: () => void;
}

const CATEGORY_LABELS: Record<GalleryCategory, string> = {
  all: 'All',
  portrait: 'Portraits',
  cover: 'Covers',
  map: 'Maps',
};

function GalleryCard({
  item,
  story,
  compact,
  onInspect,
  onOpenEntry,
  onOpenChapter,
  onOpenAtlasMap,
  onRecrop,
}: {
  item: GalleryImageItem;
  story: Story;
  compact: boolean;
  onInspect: () => void;
  onOpenEntry: (entryId: string) => void;
  onOpenChapter: (chapter: UnitNumber) => void;
  onOpenAtlasMap: (mapId: string) => void;
  onRecrop: (src: string) => void;
}) {
  const src = useMediaUrl(item.blobKey, item.dataUrl);
  const aspectClass =
    item.category === 'cover' || item.category === 'map'
      ? 'aspect-[16/10]'
      : compact
        ? 'aspect-square'
        : 'aspect-[4/5]';

  return (
    <article
      data-testid="gallery-card"
      className="group flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden transition-colors hover:border-[var(--border-strong)]"
    >
      <div className={`relative ${aspectClass} w-full bg-[var(--surface-subtle)] overflow-hidden`}>
        <button
          type="button"
          onClick={onInspect}
          aria-label={`Inspect ${item.title}`}
          className="block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          {src ? (
            <img
              src={src}
              alt={item.caption || item.title}
              referrerPolicy="no-referrer"
              style={{ objectPosition: `${item.focalX ?? 50}% ${item.focalY ?? 50}%` }}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-xs text-[var(--ink-muted)] p-3 text-center">
              <Images className="w-5 h-5 opacity-50" />
              <span className="truncate max-w-full">{item.title}</span>
            </div>
          )}
        </button>

        {/* Subtle hover/focus quick Crop action */}
        {src && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRecrop(src);
            }}
            aria-label={`Crop ${item.title}`}
            className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[11px] font-medium text-white hover:bg-black/85 backdrop-blur-xs cursor-pointer"
          >
            <Crop className="w-3 h-3" />
            Crop
          </button>
        )}
      </div>

      {/* Zero-pill editorial metadata */}
      <div className={compact ? 'p-2.5 space-y-1' : 'p-3.5 space-y-1.5'}>
        <div className="flex items-start justify-between gap-2">
          {item.entryId ? (
            <button
              type="button"
              onClick={() => onOpenEntry(item.entryId!)}
              className="text-left text-sm font-semibold text-[var(--ink)] hover:text-[var(--accent)] transition-colors truncate cursor-pointer"
            >
              {item.title}
            </button>
          ) : item.mapId ? (
            <button
              type="button"
              onClick={() => onOpenAtlasMap(item.mapId!)}
              className="text-left text-sm font-semibold text-[var(--ink)] hover:text-[var(--accent)] transition-colors truncate cursor-pointer"
            >
              {item.title}
            </button>
          ) : (
            <button
              type="button"
              onClick={onInspect}
              className="text-left text-sm font-semibold text-[var(--ink)] hover:text-[var(--accent)] transition-colors truncate cursor-pointer"
            >
              {item.title}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[var(--ink-muted)]">
          <span
            className="font-medium"
            style={item.kindColor ? { color: item.kindColor } : undefined}
          >
            {item.subtitle}
          </span>
          {item.chapter > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenChapter(item.chapter)}
                className="font-mono-code tabular-nums hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                {formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
              </button>
            </>
          )}
          {item.isActivePortrait && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--accent)] font-medium">Current portrait</span>
            </>
          )}
          {item.mapId && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenAtlasMap(item.mapId!)}
                className="inline-flex items-center gap-0.5 hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                Open Map
              </button>
            </>
          )}
        </div>

        {!compact && item.caption && item.caption !== item.title && (
          <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
            {item.caption}
          </p>
        )}
      </div>
    </article>
  );
}

function LightboxModal({
  items,
  activeIndex,
  story,
  onClose,
  onChangeIndex,
  onOpenEntry,
  onOpenChapter,
  onOpenAtlasMap,
  onRecrop,
  onDelete,
}: {
  items: GalleryImageItem[];
  activeIndex: number;
  story: Story;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onOpenEntry: (entryId: string) => void;
  onOpenChapter: (chapter: UnitNumber) => void;
  onOpenAtlasMap: (mapId: string) => void;
  onRecrop: (item: GalleryImageItem, src: string) => void;
  onDelete: (item: GalleryImageItem) => void;
}) {
  const item = items[activeIndex];
  const src = useMediaUrl(item?.blobKey, item?.dataUrl);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [activeIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length, onChangeIndex, onClose]);

  if (!item) return null;

  const handleDownload = () => {
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    const slug = `${item.title}_${item.chapter || 'cover'}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    a.download = `${slug}.jpg`;
    a.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.title} image viewer`}
      className="fixed inset-0 z-50 flex flex-col bg-black/92 text-white backdrop-blur-sm"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{item.title}</div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/65">
            <span>{item.subtitle}</span>
            {item.chapter > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-code tabular-nums">
                  {formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
                </span>
              </>
            )}
            {item.width && item.height && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-code tabular-nums">
                  {item.width}×{item.height}
                </span>
              </>
            )}
            {item.byteSize ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-code tabular-nums">{formatBytes(item.byteSize)}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span className="font-mono-code tabular-nums">
              {activeIndex + 1} / {items.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </button>
          {src && (
            <button
              type="button"
              onClick={() => onRecrop(item, src)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <Crop className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit / Crop</span>
            </button>
          )}
          {src && (
            <button
              type="button"
              onClick={handleDownload}
              aria-label="Download image"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 overflow-auto">
        {items.length > 1 && (
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {src ? (
          <img
            src={src}
            alt={item.caption || item.title}
            onClick={() => setZoomed((z) => !z)}
            className={`rounded-lg shadow-2xl transition-transform duration-200 ${
              zoomed
                ? 'max-w-none max-h-none cursor-zoom-out scale-125'
                : 'max-w-full max-h-full object-contain cursor-zoom-in'
            }`}
          />
        ) : (
          <div className="text-sm text-white/60">Image preview unavailable</div>
        )}

        {items.length > 1 && (
          <button
            type="button"
            aria-label="Next image"
            onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-white cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Footer Actions & Clickable Jump Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-white/10 bg-black/50">
        <p className="text-xs text-white/80 max-w-xl truncate">
          {item.caption || 'No caption added.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {item.entryId && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEntry(item.entryId!);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open {item.entryName || 'Entry'}
            </button>
          )}
          {item.chapter > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenChapter(item.chapter);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              View {formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
            </button>
          )}
          {item.mapId && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAtlasMap(item.mapId!);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5" />
              Open in Maps
            </button>
          )}
          {(item.mediaId || item.isStoryCover) && (
            <button
              type="button"
              onClick={() => onDelete(item)}
              className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 px-2.5 py-1.5 text-xs font-medium text-red-200 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function GalleryView({
  story,
  index,
  entries,
  kinds,
  media,
  maps,
  settings,
  scopedEntryId,
  onClearScopedEntry,
  onOpenEntry,
  onOpenChapter,
  onOpenAtlasMap,
  onUploadPortrait,
  onUploadStoryCover,
  onReplaceMediaImage,
  onReplaceMapImage,
  onDeleteMedia,
  onDeleteStoryCover,
}: GalleryViewProps) {
  const [category, setCategory] = useState<GalleryCategory>('all');
  const [kindId, setKindId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<GallerySortKey>('newest');
  const [compact, setCompact] = useState(false);

  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [recropTarget, setRecropTarget] = useState<{
    item: GalleryImageItem;
    src: string;
  } | null>(null);

  // Direct "+ Upload Image" modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<string>('__story_cover__');
  const [uploadChapter, setUploadChapter] = useState<string>(
    String(story.viewChapter || story.readingChapter || 1),
  );
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadRawUrl, setUploadRawUrl] = useState<string | null>(null);
  const [uploadRawBytes, setUploadRawBytes] = useState<number | undefined>(undefined);
  const [uploadCropped, setUploadCropped] = useState<CompressedImageResult | null>(null);
  const [uploadSaving, setUploadSaving] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const entriesById = useMemo(
    () => new Map(entries.filter((e) => e.deletedAt === null).map((e) => [e.id, e])),
    [entries],
  );

  const gallery = useMemo(
    () =>
      buildStoryGallery({
        story,
        index,
        entries,
        kinds,
        media,
        maps,
        viewChapter: story.viewChapter,
        hideTheories: false,
      }),
    [story, index, entries, kinds, media, maps],
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortGalleryItems(gallery.visible, {
        category,
        kindId,
        entryId: scopedEntryId,
        search,
        sort,
      }),
    [gallery.visible, category, kindId, scopedEntryId, search, sort],
  );

  const scopedEntryName = scopedEntryId
    ? getEntryNameAt(index, entriesById, scopedEntryId, story.viewChapter, {
        hideTheories: false,
      }) || entriesById.get(scopedEntryId)?.name
    : null;

  const lightboxIndex = useMemo(
    () => (lightboxId ? filteredItems.findIndex((i) => i.id === lightboxId) : -1),
    [filteredItems, lightboxId],
  );

  // Visible entries selectable as upload target (chapter-aware names)
  const uploadTargetOptions = useMemo(() => {
    const kindsById = new Map(kinds.map((k) => [k.id, k]));
    const opts: Array<{ value: string; label: string; group?: string }> = [
      { value: '__story_cover__', label: `${story.name} — Story Cover Banner`, group: 'Story' },
    ];
    const activeEntries = entries
      .filter((e) => e.storyId === story.id && e.deletedAt === null)
      .map((e) => ({
        id: e.id,
        name:
          getEntryNameAt(index, entriesById, e.id, story.viewChapter, {
            hideTheories: false,
          }) || e.name,
        kindName: kindsById.get(e.kindId)?.name ?? 'Entry',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of activeEntries) {
      opts.push({ value: e.id, label: e.name, group: e.kindName });
    }
    return opts;
  }, [entries, entriesById, index, kinds, story.id, story.name, story.viewChapter]);

  // Cleanup upload preview ObjectURL
  useEffect(() => {
    return () => {
      if (uploadRawUrl) {
        try {
          URL.revokeObjectURL(uploadRawUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [uploadRawUrl]);

  useEffect(() => {
    return () => {
      if (uploadCropped?.objectUrl) {
        try {
          URL.revokeObjectURL(uploadCropped.objectUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [uploadCropped]);

  const openUploadModal = () => {
    setUploadTarget(scopedEntryId ?? (uploadTargetOptions[1]?.value || '__story_cover__'));
    setUploadChapter(String(story.viewChapter || story.readingChapter || 1));
    setUploadCaption('');
    setUploadRawUrl(null);
    setUploadRawBytes(undefined);
    setUploadCropped(null);
    setUploadOpen(true);
  };

  const handleSaveUpload = async () => {
    if (!uploadCropped) return;
    setUploadSaving(true);
    try {
      if (uploadTarget === '__story_cover__') {
        await onUploadStoryCover(uploadCropped);
      } else {
        const ch = Number(uploadChapter);
        await onUploadPortrait({
          entryId: uploadTarget,
          compressed: uploadCropped,
          chapter: Number.isFinite(ch) && ch >= 0 ? ch : story.viewChapter || 1,
          caption: uploadCaption.trim(),
        });
      }
      setUploadOpen(false);
    } finally {
      setUploadSaving(false);
    }
  };

  const handleDeleteItem = (item: GalleryImageItem) => {
    if (item.isStoryCover) {
      onDeleteStoryCover();
      setLightboxId(null);
    } else if (item.mediaId) {
      onDeleteMedia(item.mediaId);
      setLightboxId(null);
    }
  };

  const kindOptions = useMemo(
    () => [
      { value: 'all', label: 'All Kinds' },
      ...kinds
        .filter((k) => k.storyId === story.id)
        .sort((a, b) => a.sort - b.sort)
        .map((k) => ({ value: k.id, label: k.plural || k.name })),
    ],
    [kinds, story.id],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12" data-testid="gallery-view">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Gallery
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] font-mono-code tabular-nums">
            {gallery.visible.length} {gallery.visible.length === 1 ? 'image' : 'images'} up to{' '}
            {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
            {gallery.hiddenFutureCount > 0
              ? ` · ${gallery.hiddenFutureCount} hidden ahead to prevent spoilers`
              : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={openUploadModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Upload Image
        </button>
      </div>

      {/* Entry Scope Banner (when opened from a specific entry's Portrait Modal) */}
      {scopedEntryId && scopedEntryName && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--ink)]">
            <span>
              Showing images for <strong>{scopedEntryName}</strong>
            </span>
            <button
              type="button"
              onClick={() => onOpenEntry(scopedEntryId)}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open sheet
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <button
            type="button"
            onClick={onClearScopedEntry}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="w-3 h-3" />
            Show All Story Images
          </button>
        </div>
      )}

      {/* Filter & Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        {/* Category Segmented Filter */}
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--canvas)] p-1 border border-[var(--border)]"
          role="group"
          aria-label="Filter by image category"
        >
          {(['all', 'portrait', 'cover', 'map'] as GalleryCategory[]).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs border border-[var(--border)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{CATEGORY_LABELS[cat]}</span>
                <span className="font-mono-code tabular-nums text-[10.5px] opacity-70">
                  {gallery.countsByCategory[cat]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Kind + Sort + Density */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
          <div className="relative col-span-2 sm:w-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search gallery…"
              aria-label="Search gallery images"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] pl-8 pr-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="w-full sm:w-36">
            <SearchableOptionSelect
              value={kindId}
              options={kindOptions}
              onChange={(next) => setKindId(next || 'all')}
              allowClear={kindId !== 'all'}
              placeholder="All Kinds"
              ariaLabel="Filter gallery by kind"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <select
              aria-label="Sort gallery"
              value={sort}
              onChange={(e) => setSort(e.target.value as GallerySortKey)}
              className="flex-1 sm:flex-initial min-w-0 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)] cursor-pointer"
            >
              <option value="newest">Newest added</option>
              <option value="chapter_desc">{story.vocabulary.unitSingular} (latest)</option>
              <option value="chapter_asc">{story.vocabulary.unitSingular} (earliest)</option>
              <option value="name_asc">Name (A–Z)</option>
            </select>

            <button
              type="button"
              onClick={() => setCompact((v) => !v)}
              aria-label={compact ? 'Switch to comfortable grid' : 'Switch to compact grid'}
              title={compact ? 'Comfortable grid' : 'Compact grid'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              {compact ? <Grid2x2 className="w-4 h-4" /> : <Grid3x3 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Gallery Grid or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center space-y-3">
          <Images className="w-9 h-9 mx-auto text-[var(--ink-muted)] opacity-50" />
          <div className="text-base font-semibold text-[var(--ink)]">
            {gallery.visible.length === 0
              ? 'Your story gallery is empty'
              : 'No images match your current filters'}
          </div>
          <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
            {gallery.visible.length === 0
              ? 'Every portrait, story cover banner, and Atlas map you upload automatically gathers here, strictly filtered to your current chapter.'
              : 'Try clearing your search or switching back to All categories.'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {gallery.visible.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setKindId('all');
                  setSearch('');
                  onClearScopedEntry();
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Image
            </button>
          </div>
        </div>
      ) : (
        <div
          className={
            compact
              ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 items-start'
              : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 items-start'
          }
        >
          {filteredItems.map((item) => (
            <GalleryCard
              key={item.id}
              item={item}
              story={story}
              compact={compact}
              onInspect={() => setLightboxId(item.id)}
              onOpenEntry={onOpenEntry}
              onOpenChapter={onOpenChapter}
              onOpenAtlasMap={onOpenAtlasMap}
              onRecrop={(src) => setRecropTarget({ item, src })}
            />
          ))}
        </div>
      )}

      {/* Full-screen Lightbox */}
      {lightboxIndex >= 0 && (
        <LightboxModal
          items={filteredItems}
          activeIndex={lightboxIndex}
          story={story}
          onClose={() => setLightboxId(null)}
          onChangeIndex={(nextIdx) => setLightboxId(filteredItems[nextIdx]?.id ?? null)}
          onOpenEntry={onOpenEntry}
          onOpenChapter={onOpenChapter}
          onOpenAtlasMap={onOpenAtlasMap}
          onRecrop={(item, src) => {
            setLightboxId(null);
            setRecropTarget({ item, src });
          }}
          onDelete={handleDeleteItem}
        />
      )}

      {/* Re-Crop Modal for any Gallery item */}
      <ImageCropModal
        open={Boolean(recropTarget)}
        title={recropTarget ? `Edit & Crop · ${recropTarget.item.title}` : 'Edit & Crop'}
        sourceUrl={recropTarget?.src ?? null}
        originalBytes={recropTarget?.item.byteSize}
        initialAspect={recropTarget?.item.category === 'cover' ? '16:9' : 'free'}
        maxPx={
          recropTarget?.item.category === 'map'
            ? settings.mediaMaxMapPx ?? 2048
            : recropTarget?.item.category === 'cover'
              ? 1600
              : settings.mediaMaxPortraitPx ?? 640
        }
        quality={settings.mediaQuality ?? 0.86}
        confirmLabel="Save Cropped Image"
        onConfirm={async (result) => {
          if (!recropTarget) return;
          if (recropTarget.item.mediaId) {
            await onReplaceMediaImage(recropTarget.item.mediaId, result);
          } else if (recropTarget.item.mapId) {
            await onReplaceMapImage(recropTarget.item.mapId, result);
          }
        }}
        onClose={() => setRecropTarget(null)}
      />

      {/* Direct "+ Upload Image" Modal with Built-in Crop Studio */}
      <ModalSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload to Gallery"
        maxWidthClass="max-w-2xl"
        footer={
          uploadRawUrl ? undefined : (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!uploadCropped || uploadSaving}
                onClick={() => void handleSaveUpload()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploadSaving ? 'Saving…' : 'Save to Gallery'}
              </button>
            </div>
          )
        }
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            data-testid="gallery-upload-input"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const url = URL.createObjectURL(f);
              setUploadRawUrl(url);
              setUploadRawBytes(f.size);
              setUploadCropped(null);
              if (!uploadCaption) setUploadCaption(f.name.replace(/\.[^.]+$/, ''));
              e.target.value = '';
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-muted)]">Attach to</label>
              <SearchableOptionSelect
                value={uploadTarget}
                options={uploadTargetOptions}
                onChange={setUploadTarget}
                placeholder="Choose entry or story cover…"
                ariaLabel="Choose gallery upload destination"
              />
            </div>

            {uploadTarget !== '__story_cover__' && (
              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--ink-muted)]">
                  {story.vocabulary.unitSingular} (spoiler gate)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={uploadChapter}
                  onChange={(e) => setUploadChapter(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-mono-code tabular-nums text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
              </label>
            )}
          </div>

          {uploadTarget !== '__story_cover__' && (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--ink-muted)]">Caption (optional)</span>
              <input
                type="text"
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                placeholder="e.g. Battle portrait, Vol. 3 cover art…"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          )}

          {uploadRawUrl ? (
            <ImageCropEditor
              sourceUrl={uploadRawUrl}
              originalBytes={uploadRawBytes}
              initialAspect={uploadTarget === '__story_cover__' ? '16:9' : 'free'}
              maxPx={uploadTarget === '__story_cover__' ? 1600 : settings.mediaMaxPortraitPx ?? 640}
              quality={settings.mediaQuality ?? 0.86}
              confirmLabel="Use Cropped Image"
              cancelLabel="Pick Another"
              stageMaxHeight={290}
              onConfirm={(result) => {
                setUploadCropped(result);
                setUploadRawUrl(null);
              }}
              onCancel={() => setUploadRawUrl(null)}
            />
          ) : uploadCropped ? (
            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="font-mono-code tabular-nums">
                  {uploadCropped.width}×{uploadCropped.height} · {formatBytes(uploadCropped.byteSize)}
                </span>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                >
                  Choose another image
                </button>
              </div>
              <img
                src={uploadCropped.objectUrl}
                alt="Cropped preview"
                className="max-h-56 mx-auto rounded-lg object-contain border border-[var(--border)]"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--canvas)] p-6 text-center space-y-2.5">
              <Upload className="w-7 h-7 mx-auto text-[var(--accent)]" />
              <div className="text-xs font-semibold text-[var(--ink)]">
                Pick an image to crop, filter & add to your Gallery
              </div>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose Image
              </button>
            </div>
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
