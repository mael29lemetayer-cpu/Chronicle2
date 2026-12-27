import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  Clock,
  Crop,
  Crosshair,
  Download,
  ExternalLink,
  Images,
  LayoutGrid,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  Entry,
  Kind,
  MediaItem,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import { formatBytes, type CompressedImageResult } from '../data/mediaStore';
import { useMediaUrl } from '../hooks/useMediaUrl';
import { ImageCropEditor } from './ImageCropEditor';
import { ModalSheet } from './UiPrimitives';
import { isLikelyImageFile } from '../utils/imageEditorMath';

export interface SavePortraitPayload {
  /** Present when uploading or re-cropping an image (creates a new portrait record or replaces existing) */
  compressed?: CompressedImageResult;
  /** Present when updating an existing portrait's metadata or replacing its image via re-crop */
  existingMediaId?: string;
  caption: string;
  chapter: UnitNumber;
  focalX: number;
  focalY: number;
}

interface PortraitModalProps {
  open: boolean;
  onClose: () => void;
  story: Story;
  entry: Entry;
  kind: Kind;
  /** Already filtered strictly to <= story.viewChapter */
  entryMedia: MediaItem[];
  activeMediaId: string | null;
  initialSelectedMediaId?: string | null;
  initialTab?: 'upload' | 'gallery';
  initialChapter?: UnitNumber;
  hiddenFutureCount?: number;
  settings: AppSettings;
  onSavePortrait: (payload: SavePortraitPayload) => Promise<void>;
  onDeletePortrait: (mediaId: string) => void;
  onJumpToChapter?: (chapter: UnitNumber) => void;
  onOpenFullGallery?: (entryId: string) => void;
}

function PortraitGalleryThumb({
  item,
  story,
  selected,
  isActiveNow,
  onSelect,
}: {
  item: MediaItem;
  story: Story;
  selected: boolean;
  isActiveNow: boolean;
  onSelect: () => void;
}) {
  const src = useMediaUrl(item.blobKey, item.dataUrl);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative rounded-xl border overflow-hidden text-left transition-all cursor-pointer ${
        selected
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
          : 'border-[var(--border)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="aspect-[3/4] bg-[var(--surface-subtle)] overflow-hidden relative">
        {src ? (
          <img
            src={src}
            alt={item.caption || 'Portrait'}
            style={{ objectPosition: `${item.focalX ?? 50}% ${item.focalY ?? 50}%` }}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--ink-muted)]">
            Missing
          </div>
        )}
        {isActiveNow && (
          <span className="absolute top-1.5 left-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9.5px] font-semibold text-white shadow-xs">
            Active
          </span>
        )}
      </div>
      <div className="px-2 py-1.5 bg-[var(--surface)] space-y-0.5">
        <div className="text-[11px] font-medium text-[var(--ink)] truncate">
          {item.caption || 'Portrait'}
        </div>
        <div className="text-[10px] font-mono-code tabular-nums text-[var(--ink-muted)] truncate">
          {item.chapter === 0
            ? 'All (Ch 0)'
            : formatUnitLabel(story.vocabulary.unitShort, item.chapter)}
        </div>
      </div>
    </button>
  );
}

export function PortraitModal({
  open,
  onClose,
  story,
  entry,
  kind,
  entryMedia,
  activeMediaId,
  initialSelectedMediaId = null,
  initialTab,
  initialChapter,
  hiddenFutureCount = 0,
  settings,
  onSavePortrait,
  onDeletePortrait,
  onJumpToChapter,
  onOpenFullGallery,
}: PortraitModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const prevEntryIdRef = useRef<string | null>(null);

  // Chronological order (Ch 0 -> Ch 1 -> Ch 50 ...)
  const sortedMedia = useMemo(
    () =>
      entryMedia
        .slice()
        .sort((a, b) => a.chapter - b.chapter || a.createdAt - b.createdAt),
    [entryMedia],
  );

  const [activeTab, setActiveTab] = useState<'upload' | 'gallery'>('upload');
  const [selectedExistingId, setSelectedExistingId] = useState<string | null>(
    initialSelectedMediaId ?? activeMediaId,
  );
  const [rawCropSource, setRawCropSource] = useState<{
    url: string;
    originalBytes?: number;
    isObjectUrl: boolean;
    targetExistingId: string | null;
  } | null>(null);
  const [compressed, setCompressed] = useState<CompressedImageResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedExisting = sortedMedia.find((m) => m.id === selectedExistingId) ?? null;
  const existingSrc = useMediaUrl(selectedExisting?.blobKey, selectedExisting?.dataUrl);

  const defaultChapter = initialChapter ?? (story.viewChapter || story.readingChapter || 1);
  const [isPermanent, setIsPermanent] = useState(false);
  const [chapterInput, setChapterInput] = useState(String(defaultChapter));
  const [caption, setCaption] = useState('');
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(40);

  // Sync modal state ONLY when transitioning closed -> open or switching entries.
  // Never wipe rawCropSource/compressed when parent re-renders (e.g. Android file picker resume or autosave)!
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current || prevEntryIdRef.current !== entry.id;
    wasOpenRef.current = true;
    prevEntryIdRef.current = entry.id;
    if (!justOpened) return;

    setError(null);
    setRawCropSource(null);
    setCompressed(null);
    const targetId = initialSelectedMediaId ?? activeMediaId;
    const initial =
      sortedMedia.find((m) => m.id === targetId) ??
      sortedMedia[sortedMedia.length - 1] ??
      null;
    setSelectedExistingId(initial?.id ?? null);
    setActiveTab(initialTab ?? 'upload');

    if (initial) {
      setIsPermanent(initial.chapter === 0);
      setChapterInput(String(initial.chapter === 0 ? defaultChapter : initial.chapter));
      setCaption(initial.caption || '');
      setFocalX(initial.focalX ?? 50);
      setFocalY(initial.focalY ?? 50);
    } else {
      setIsPermanent(false);
      setChapterInput(String(defaultChapter));
      setCaption('');
      setFocalX(50);
      setFocalY(40);
    }
  }, [open, entry.id, initialSelectedMediaId, activeMediaId, initialTab, sortedMedia, defaultChapter]);

  // Clean up temporary ObjectURLs
  useEffect(() => {
    return () => {
      if (compressed?.objectUrl) {
        try {
          URL.revokeObjectURL(compressed.objectUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [compressed]);

  useEffect(() => {
    return () => {
      if (rawCropSource?.isObjectUrl && rawCropSource.url) {
        try {
          URL.revokeObjectURL(rawCropSource.url);
        } catch {
          // ignore
        }
      }
    };
  }, [rawCropSource]);

  const handleSelectExisting = (item: MediaItem) => {
    setCompressed(null);
    setRawCropSource(null);
    setSelectedExistingId(item.id);
    setIsPermanent(item.chapter === 0);
    setChapterInput(String(item.chapter === 0 ? defaultChapter : item.chapter));
    setCaption(item.caption || '');
    setFocalX(item.focalX ?? 50);
    setFocalY(item.focalY ?? 50);
    setError(null);
  };

  const handleFile = (file: File) => {
    if (!isLikelyImageFile(file)) {
      setError('Please pick an image file (PNG, JPEG, WebP, GIF, AVIF).');
      return;
    }
    setError(null);
    const url = URL.createObjectURL(file);
    setRawCropSource({
      url,
      originalBytes: file.size,
      isObjectUrl: true,
      targetExistingId: null,
    });
    setCompressed(null);
    setSelectedExistingId(null);
    setIsPermanent(false);
    setChapterInput(String(defaultChapter));
    setCaption('');
    setFocalX(50);
    setFocalY(40);
    setActiveTab('upload');
  };

  // Support Ctrl+V / Cmd+V pasting screenshots directly into Portrait Modal
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            handleFile(f);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
        setError('Press Ctrl+V (or Cmd+V) to paste an image directly from your clipboard.');
        return;
      }
      const clipItems = await navigator.clipboard.read();
      for (const item of clipItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1] || 'png';
          handleFile(new File([blob], `pasted_portrait.${ext}`, { type: imageType }));
          return;
        }
      }
      setError('No image found in your clipboard. Copy a manga panel or screenshot first.');
    } catch {
      setError('Clipboard access was blocked—try pressing Ctrl+V directly inside this window.');
    }
  };

  const handleOpenRecropExisting = () => {
    if (!selectedExisting || !existingSrc) return;
    setError(null);
    setRawCropSource({
      url: existingSrc,
      originalBytes: selectedExisting.byteSize,
      isObjectUrl: false,
      targetExistingId: selectedExisting.id,
    });
    setActiveTab('upload');
  };

  const previewSrc = compressed?.objectUrl ?? existingSrc ?? null;
  const draggingFocalRef = useRef(false);

  const updateFocalFromPointer = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
    const ny = Math.max(0, Math.min(100, Math.round(((clientY - rect.top) / rect.height) * 100)));
    setFocalX(nx);
    setFocalY(ny);
  };

  const parsedChapter = isPermanent
    ? 0
    : chapterInput.trim() === ''
      ? NaN
      : Number(chapterInput);
  const chapterInvalid = !isPermanent && (!Number.isFinite(parsedChapter) || parsedChapter < 0);

  const handleSave = async () => {
    if (!compressed && !selectedExisting) return;
    if (chapterInvalid) {
      setError(
        `Please enter a valid ${story.vocabulary.unitSingular.toLowerCase()} number (0 or higher).`,
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSavePortrait({
        compressed: compressed ?? undefined,
        existingMediaId: selectedExisting?.id,
        caption: caption.trim(),
        chapter: parsedChapter,
        focalX,
        focalY,
      });
      onClose();
    } catch {
      setError('Failed to save portrait.');
    } finally {
      setSaving(false);
    }
  };

  const frameShape = kind.portraitShape ?? 'inherit';
  const previewRadius =
    frameShape === 'circle'
      ? 'rounded-full'
      : frameShape === 'square'
        ? 'rounded-sm'
        : 'rounded-xl';

  const defaultCropAspect =
    frameShape === 'tall' ? '3:4' : frameShape === 'circle' || frameShape === 'square' ? '1:1' : 'free';

  const isCropping = Boolean(rawCropSource);

  const handleDownloadSelected = () => {
    if (!existingSrc || !selectedExisting) return;
    const a = document.createElement('a');
    a.href = existingSrc;
    const slug = `${entry.name}_${selectedExisting.caption || `ch_${selectedExisting.chapter}`}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    a.download = `${slug}.jpg`;
    a.click();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`${entry.name} · Portraits`}
      maxWidthClass={isCropping ? 'max-w-2xl' : 'max-w-xl'}
      footer={
        isCropping ? undefined : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--ink-muted)] truncate">
              {activeTab === 'gallery'
                ? `${sortedMedia.length} ${sortedMedia.length === 1 ? 'image' : 'images'} up to ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}${
                    hiddenFutureCount > 0 ? ` · +${hiddenFutureCount} hidden ahead` : ''
                  }`
                : compressed && !selectedExisting
                  ? `Ready to log at ${isPermanent ? 'Ch 0' : formatUnitLabel(story.vocabulary.unitShort, Number.isFinite(parsedChapter) ? parsedChapter : defaultChapter)}`
                  : selectedExisting
                    ? 'Editing saved portrait'
                    : 'Choose an image to upload & crop'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Close
              </button>
              {activeTab === 'upload' && previewSrc && (
                <button
                  type="button"
                  disabled={saving || chapterInvalid}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {saving ? (
                    <Camera className="w-3.5 h-3.5 animate-pulse" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  {compressed && !selectedExisting
                    ? `Log Portrait at ${isPermanent ? 'Ch 0' : formatUnitLabel(story.vocabulary.unitShort, Number.isFinite(parsedChapter) ? parsedChapter : defaultChapter)}`
                    : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        )
      }
    >
      {/* Top 2-Tab Bar: Upload Portrait | Gallery */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 sm:px-5 pt-2.5 bg-[var(--surface)]">
        <div role="tablist" aria-label="Portrait options" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'upload'}
            onClick={() => setActiveTab('upload')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'upload'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Portrait
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gallery'}
            onClick={() => {
              setRawCropSource(null);
              setActiveTab('gallery');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'gallery'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Images className="w-3.5 h-3.5" />
            Gallery
            <span className="font-mono-code tabular-nums text-[11px] opacity-80">
              ({sortedMedia.length})
            </span>
          </button>
        </div>

        {onOpenFullGallery && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullGallery(entry.id);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap pb-1.5 cursor-pointer"
          >
            <LayoutGrid className="w-3 h-3" />
            Full Gallery
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          data-testid="portrait-file-input"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          data-testid="portrait-camera-input"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />

        {error && (
          <div className="rounded-lg border border-red-400/60 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* TAB 1: UPLOAD & CROP PORTRAIT */}
        {activeTab === 'upload' && (
          <>
            {rawCropSource ? (
              <ImageCropEditor
                sourceUrl={rawCropSource.url}
                originalBytes={rawCropSource.originalBytes}
                initialAspect={defaultCropAspect}
                maxPx={settings.mediaMaxPortraitPx ?? 640}
                quality={settings.mediaQuality ?? 0.85}
                confirmLabel="Use Cropped Image"
                cancelLabel="Cancel"
                stageMaxHeight={290}
                onConfirm={(result) => {
                  setCompressed(result);
                  setSelectedExistingId(rawCropSource.targetExistingId);
                  setRawCropSource(null);
                }}
                onCancel={() => {
                  setRawCropSource(null);
                }}
              />
            ) : (
              <>
                {/* Drop / File Picker / Paste / Camera Zone */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleFile(f);
                  }}
                  className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--canvas)] p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Upload className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)]">
                        {sortedMedia.length > 0
                          ? 'Upload, paste, or capture a portrait update'
                          : 'Upload, paste, or capture a portrait'}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        Crop, rotate, straighten &amp; manga tone tools · paste with Ctrl+V · older portraits stay in Gallery
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePasteFromClipboard()}
                      title="Paste image from clipboard (Ctrl+V)"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      Paste
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      title="Snap photo with device camera"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {sortedMedia.length > 0 ? (
                        <Plus className="w-3.5 h-3.5" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {sortedMedia.length > 0 ? 'New Portrait' : 'Choose Image'}
                    </button>
                  </div>
                </div>

                {compressed && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 font-mono-code tabular-nums">
                    <span>
                      Ready · {formatBytes(compressed.originalBytes)} → {formatBytes(compressed.byteSize)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>
                        {compressed.width}×{compressed.height}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRawCropSource({
                            url: compressed.objectUrl,
                            originalBytes: compressed.byteSize,
                            isObjectUrl: false,
                            targetExistingId: selectedExistingId,
                          })
                        }
                        className="inline-flex items-center gap-1 font-sans font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <Crop className="w-3 h-3" />
                        Re-crop
                      </button>
                    </div>
                  </div>
                )}

                {/* Focal Point Picker + Live Kind Frame */}
                {previewSrc && (
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Crosshair className="w-3 h-3 text-[var(--accent)]" />
                          Tap image to fine-tune focal point
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code tabular-nums">
                            {focalX}%, {focalY}%
                          </span>
                          {selectedExisting && !compressed && existingSrc && (
                            <button
                              type="button"
                              onClick={handleOpenRecropExisting}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              <Crop className="w-3 h-3" />
                              Crop / Filter
                            </button>
                          )}
                        </div>
                      </div>
                      <div
                        onPointerDown={(e) => {
                          draggingFocalRef.current = true;
                          updateFocalFromPointer(e.clientX, e.clientY, e.currentTarget);
                        }}
                        onPointerMove={(e) => {
                          if (draggingFocalRef.current) {
                            updateFocalFromPointer(e.clientX, e.clientY, e.currentTarget);
                          }
                        }}
                        onPointerUp={() => {
                          draggingFocalRef.current = false;
                        }}
                        onPointerLeave={() => {
                          draggingFocalRef.current = false;
                        }}
                        className="relative aspect-[4/3] max-h-48 sm:max-h-56 w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-subtle)] cursor-crosshair select-none touch-none"
                      >
                        <img
                          src={previewSrc}
                          alt="Focal point selector"
                          draggable={false}
                          className="w-full h-full object-contain bg-black/5 dark:bg-black/30 pointer-events-none"
                        />
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full border-2 border-white shadow-md ring-2 ring-[var(--accent)]"
                          style={{ left: `${focalX}%`, top: `${focalY}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center gap-3 justify-center">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">Live frame</div>
                      <div
                        className={`${
                          frameShape === 'tall' ? 'w-20 h-28' : 'w-24 h-24'
                        } ${previewRadius} overflow-hidden border border-[var(--border)] bg-[var(--surface-subtle)] shadow-sm`}
                      >
                        <img
                          src={previewSrc}
                          alt={entry.name}
                          style={{ objectPosition: `${focalX}% ${focalY}%` }}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-[10px] text-[var(--ink-muted)] text-center">
                        {kind.name} frame
                      </span>
                    </div>
                  </div>
                )}

                {/* Chapter Timestamp & Caption */}
                {previewSrc && (
                  <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <label
                          htmlFor="portrait-chapter-input"
                          className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5"
                        >
                          <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
                          Taken at {story.vocabulary.unitSingular}
                        </label>
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          Visible from this {story.vocabulary.unitSingular.toLowerCase()} onward (spoiler-safe before it).
                        </p>
                      </div>
                      <input
                        id="portrait-chapter-input"
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={isPermanent}
                        value={isPermanent ? '0' : chapterInput}
                        onChange={(e) => setChapterInput(e.target.value)}
                        className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono-code tabular-nums text-[var(--ink)] outline-none focus:border-[var(--accent)] disabled:opacity-50"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-muted)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isPermanent}
                        onChange={(e) => setIsPermanent(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>
                        Timeless baseline portrait (Ch 0 · applies to all{' '}
                        {story.vocabulary.unitPlural.toLowerCase()} unless overridden)
                      </span>
                    </label>

                    <label className="block space-y-1 text-xs text-[var(--ink-muted)]">
                      <span>Caption / Note (optional)</span>
                      <input
                        type="text"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder="e.g. Vol. 1 winter coat, After Abashiri arc…"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 2: ENTRY GALLERY (SPOILER-SAFE <= story.viewChapter) */}
        {activeTab === 'gallery' && (
          <div className="space-y-4">
            {sortedMedia.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--canvas)] px-5 py-8 text-center space-y-2">
                <Images className="w-7 h-7 mx-auto text-[var(--ink-muted)] opacity-60" />
                <div className="text-sm font-semibold text-[var(--ink)]">
                  No images for {entry.name} up to{' '}
                  {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  {hiddenFutureCount > 0
                    ? `${hiddenFutureCount} image${hiddenFutureCount === 1 ? '' : 's'} logged in later ${story.vocabulary.unitPlural.toLowerCase()} stay hidden to prevent spoilers.`
                    : 'Upload a portrait on the Upload tab and it will appear here and in the story Gallery.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer mt-1"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Portrait
                </button>
              </div>
            ) : (
              <>
                {/* Selected Portrait Spotlight */}
                {selectedExisting && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] overflow-hidden">
                    <div className="relative bg-neutral-950/90 flex items-center justify-center max-h-64 overflow-hidden">
                      {existingSrc ? (
                        <img
                          src={existingSrc}
                          alt={selectedExisting.caption || entry.name}
                          className="max-h-64 w-auto object-contain"
                        />
                      ) : (
                        <div className="py-12 text-xs text-[var(--ink-muted)]">Image unavailable</div>
                      )}
                    </div>
                    <div className="p-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface)]">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)] truncate">
                          {selectedExisting.caption || `${entry.name} portrait`}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] font-mono-code tabular-nums">
                          {selectedExisting.chapter === 0
                            ? 'All chapters (Ch 0)'
                            : formatUnitLabel(story.vocabulary.unitShort, selectedExisting.chapter)}
                          {selectedExisting.width && selectedExisting.height
                            ? ` · ${selectedExisting.width}×${selectedExisting.height}`
                            : ''}
                          {selectedExisting.id === activeMediaId ? ' · Active portrait' : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedExisting.chapter > 0 && onJumpToChapter && (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToChapter(selectedExisting.chapter);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {formatUnitLabel(story.vocabulary.unitShort, selectedExisting.chapter)}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleOpenRecropExisting}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap cursor-pointer"
                        >
                          <Crop className="w-3 h-3" />
                          Crop
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('upload')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] whitespace-nowrap cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadSelected}
                          aria-label="Download portrait"
                          className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Remove portrait"
                          onClick={() => {
                            const removeId = selectedExisting.id;
                            onDeletePortrait(removeId);
                            const remaining = sortedMedia.filter((m) => m.id !== removeId);
                            setSelectedExistingId(remaining[remaining.length - 1]?.id ?? null);
                          }}
                          className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Thumbnail Grid */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                    <span className="font-medium">
                      Visible up to {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                    </span>
                    {hiddenFutureCount > 0 && (
                      <span className="text-[11px] font-mono-code tabular-nums">
                        +{hiddenFutureCount} hidden in future {story.vocabulary.unitPlural.toLowerCase()}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {sortedMedia.map((item) => (
                      <PortraitGalleryThumb
                        key={item.id}
                        item={item}
                        story={story}
                        selected={selectedExistingId === item.id}
                        isActiveNow={item.id === activeMediaId}
                        onSelect={() => handleSelectExisting(item)}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
