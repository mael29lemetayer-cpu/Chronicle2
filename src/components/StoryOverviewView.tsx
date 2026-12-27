import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarRange,
  ChevronRight,
  Cloud,
  Compass,
  Download,
  Eye,
  EyeOff,
  GitBranch,
  History,
  ImagePlus,
  Lock,
  Map as MapIcon,
  Pin,
  Plus,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  TrendingUp,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  RelationType,
  Story,
  StoryMap,
  StoryWorkspaceSettings,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import { getVisibleEntrySnapshots } from '../engine/storyIndex';
import {
  buildPreviouslyOnRecap,
  getChapterCast,
  getEffectiveWorkspaceSettings,
} from '../utils/temporalAnalytics';
import { computeDiscoverySpotlights } from '../utils/entrySheetFilters';
import type { FolioEngineContext } from '../utils/folioEngine';
import { FolioWidgetBody } from './FolioCharts';
import { EntryAvatar, KindIcon } from './KindIcon';
import { useHoverPreview } from './HoverPreviewProvider';
import { loadMediaBlob } from '../data/mediaStore';
import type { BackupNudgeEvaluation } from '../utils/backupNudge';

interface StoryOverviewViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  storyMaps: StoryMap[];
  index: CompiledStoryIndex;
  pendingInboxCount: number;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  onNavigate: (route: string) => void;
  onOpenChapterPage: (chapter: UnitNumber) => void;
  onAdvanceReadingBookmark: (delta: number) => void;
  onToggleSpoilerLock: () => void;
  onUpdateWorkspaceSettings: (patch: Partial<StoryWorkspaceSettings>) => void;
  onUploadStoryCover: (file: File) => void;
  onRemoveStoryCover: () => void;
  onOpenCompareDiff: () => void;
  backupNudge?: BackupNudgeEvaluation | null;
  onDownloadFullZipBackup?: () => void;
  onOpenCloudSync?: () => void;
  onDismissBackupNudge?: () => void;
}

export function StoryOverviewView({
  story,
  kinds,
  relationTypes,
  entries,
  media,
  storyMaps,
  index,
  pendingInboxCount,
  onPeekEntry,
  onOpenEntry,
  onNavigate,
  onOpenChapterPage,
  onAdvanceReadingBookmark,
  onToggleSpoilerLock,
  onUpdateWorkspaceSettings,
  onUploadStoryCover,
  onRemoveStoryCover,
  onOpenCompareDiff,
  backupNudge,
  onDownloadFullZipBackup,
  onOpenCloudSync,
  onDismissBackupNudge,
}: StoryOverviewViewProps) {
  const ws = useMemo(() => getEffectiveWorkspaceSettings(story), [story]);
  const [lookback, setLookback] = useState<number>(ws.recapLookbackChapters || 5);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [mapThumbUrl, setMapThumbUrl] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const { showPreview, hidePreview } = useHoverPreview();

  useEffect(() => {
    setLookback(ws.recapLookbackChapters || 5);
  }, [ws.recapLookbackChapters, story.id]);

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  // Load Story Hero Cover image from local media store
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const coverItem = ws.storyCoverMediaId ? mediaById.get(ws.storyCoverMediaId) : null;
    if (!coverItem) {
      setCoverUrl(null);
      return;
    }
    if (coverItem.dataUrl) {
      setCoverUrl(coverItem.dataUrl);
      return;
    }
    if (coverItem.blobKey) {
      loadMediaBlob(coverItem.blobKey).then((stored) => {
        if (!active || !stored) return;
        objectUrl = URL.createObjectURL(stored.blob);
        setCoverUrl(objectUrl);
      });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ws.storyCoverMediaId, mediaById]);

  // Load Primary Atlas Map preview thumbnail
  const primaryMap = useMemo(
    () => storyMaps.filter((m) => m.deletedAt === null).sort((a, b) => a.sort - b.sort)[0] ?? null,
    [storyMaps],
  );

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!primaryMap) {
      setMapThumbUrl(null);
      return;
    }
    if (primaryMap.imageDataUrl) {
      setMapThumbUrl(primaryMap.imageDataUrl);
      return;
    }
    if (primaryMap.imageBlobKey) {
      loadMediaBlob(primaryMap.imageBlobKey).then((stored) => {
        if (!active || !stored) return;
        objectUrl = URL.createObjectURL(stored.blob);
        setMapThumbUrl(objectUrl);
      });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [primaryMap]);

  const visibleSnaps = useMemo(
    () => getVisibleEntrySnapshots(index, entries, kinds, story.viewChapter),
    [index, entries, kinds, story.viewChapter],
  );

  const pinnedSnaps = useMemo(
    () => visibleSnaps.filter((s) => s.entry.pinned).slice(0, 8),
    [visibleSnaps],
  );

  const cast = useMemo(
    () => getChapterCast(index, entries, kinds, story.viewChapter, { limit: 18 }),
    [index, entries, kinds, story.viewChapter],
  );

  const fromCh = Math.max(0, story.viewChapter - lookback);
  const recap = useMemo(
    () =>
      buildPreviouslyOnRecap(
        story,
        index,
        entries,
        kinds,
        relationTypes,
        fromCh,
        story.viewChapter,
      ),
    [story, index, entries, kinds, relationTypes, fromCh, story.viewChapter],
  );

  const currentArc = useMemo(
    () => index.arcs.find((a) => story.viewChapter >= a.from && story.viewChapter <= a.to) ?? null,
    [index.arcs, story.viewChapter],
  );

  const currentChapterNote = index.chapters.get(story.viewChapter);

  const spotlights = useMemo(
    () => computeDiscoverySpotlights(story, kinds, entries, index, Math.max(10, lookback * 2)),
    [story, kinds, entries, index, lookback],
  );

  const folioCtx: FolioEngineContext = useMemo(
    () => ({ story, kinds, relationTypes, entries, index }),
    [story, kinds, relationTypes, entries, index],
  );

  const pinnedFolioWidgets = useMemo(() => {
    const out: Array<{ boardName: string; widget: NonNullable<Story['folioBoards']>[number]['widgets'][number] }> = [];
    for (const board of story.folioBoards ?? []) {
      for (const w of board.widgets) {
        if (w.pinnedToOverview) out.push({ boardName: board.name, widget: w });
      }
    }
    return out.slice(0, 4);
  }, [story.folioBoards]);

  const handleSurpriseMe = () => {
    if (visibleSnaps.length === 0) return;
    const pick = visibleSnaps[Math.floor(Math.random() * visibleSnaps.length)];
    if (pick) onOpenEntry(pick.entry.id);
  };

  const handleLookbackSelect = (n: number) => {
    setLookback(n);
    onUpdateWorkspaceSettings({ recapLookbackChapters: n });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadStoryCover(f);
          e.target.value = '';
        }}
      />

      {/* 1. Editorial Hero Header / Optional Cover Banner */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        {ws.overviewWidgets.heroBanner && ws.enableEditorialBanners && (
          <div
            className="relative h-36 sm:h-48 w-full overflow-hidden group"
            style={{
              background: coverUrl
                ? undefined
                : `linear-gradient(125deg, color-mix(in srgb, ${story.color} 18%, var(--surface-subtle)), color-mix(in srgb, var(--accent) 10%, var(--canvas)))`,
            }}
          >
            {coverUrl && (
              <>
                <img
                  src={coverUrl}
                  alt={`${story.name} cover`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
              </>
            )}

            <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--surface)]/92 text-[var(--ink)] border border-[var(--border)] hover:bg-[var(--surface)] cursor-pointer backdrop-blur-xs"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {coverUrl ? 'Change Banner' : 'Add Banner'}
              </button>
              {coverUrl && (
                <button
                  type="button"
                  onClick={onRemoveStoryCover}
                  aria-label="Remove story banner"
                  className="p-1.5 rounded-lg bg-[var(--surface)]/92 text-[var(--danger)] border border-[var(--border)] hover:bg-[var(--surface)] cursor-pointer backdrop-blur-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {currentArc && (
              <div
                className={`absolute bottom-3 left-5 text-xs font-medium ${
                  coverUrl ? 'text-white/95 drop-shadow-xs' : 'text-[var(--ink)]/85'
                }`}
              >
                {story.vocabulary.arcSingular}: {currentArc.name}
              </div>
            )}
          </div>
        )}

        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl leading-none" aria-hidden="true">
                {story.emoji}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink)] truncate">
                {story.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] font-mono-code tabular-nums">
              <span className="text-[var(--ink)] font-medium">
                {formatUnitLabel(story.vocabulary.unitSingular, story.viewChapter)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{visibleSnaps.length} entries discovered</span>
              <span aria-hidden="true">·</span>
              <span>{index.opsByChapter.length} logged facts</span>
              {pendingInboxCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('logs')}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {pendingInboxCount} pending in Inbox
                  </button>
                </>
              )}
            </div>
            {currentChapterNote && (
              <p className="text-sm text-[var(--ink)]/85 pt-0.5">
                <span className="font-medium">{currentChapterNote.title}</span>
                {currentChapterNote.summary ? ` — ${currentChapterNote.summary}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSpoilerLock}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                ws.spoilerLocked
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--canvas)] text-[var(--ink)] border-[var(--border)] hover:bg-[var(--surface-subtle)]'
              }`}
              title={
                ws.spoilerLocked
                  ? `Spoiler Lock active at ${formatUnitLabel(story.vocabulary.unitShort, ws.spoilerMaxChapter ?? story.readingChapter)}`
                  : 'Lock view to your current reading chapter to hide future spoilers'
              }
            >
              {ws.spoilerLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {ws.spoilerLocked
                ? `Spoiler Lock · ${formatUnitLabel(story.vocabulary.unitShort, ws.spoilerMaxChapter ?? story.readingChapter)}`
                : 'Spoiler Lock'}
            </button>

            <button
              type="button"
              onClick={() => onAdvanceReadingBookmark(1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Next {story.vocabulary.unitSingular}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Log Event
            </button>
          </div>
        </div>
      </section>

      {/* Subtle, dismissible Backup / Sync Nudge (only shown after sustained unsaved edits or stale backup) */}
      {backupNudge?.shouldShow && (
        <aside
          aria-label="Backup reminder"
          data-testid="backup-nudge-banner"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-[var(--ink)]">{backupNudge.headline}</p>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{backupNudge.detail}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:pl-2">
            {onDownloadFullZipBackup && (
              <button
                type="button"
                onClick={onDownloadFullZipBackup}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download .zip
              </button>
            )}
            {onOpenCloudSync && (
              <button
                type="button"
                onClick={onOpenCloudSync}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                Cloud Sync
              </button>
            )}
            {onDismissBackupNudge && (
              <button
                type="button"
                onClick={onDismissBackupNudge}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Snooze this reminder for 7 days"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Remind later
              </button>
            )}
          </div>
        </aside>
      )}

      {/* 2. Chapter Cast Strip ("Who's in this chapter?") */}
      {ws.overviewWidgets.chapterCast && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--ink-muted)]" />
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                Active Cast · {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
              </h2>
              <span className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums">
                {cast.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenChapterPage(story.viewChapter)}
              className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              Full {story.vocabulary.unitSingular} Page
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {cast.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-xs text-[var(--ink-muted)] flex items-center justify-between gap-3">
              <span>
                No entries recorded specifically in {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('capture')}
                className="text-[var(--accent)] font-medium hover:underline cursor-pointer shrink-0"
              >
                Log appearance
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {cast.map((member) => {
                const k = kinds.find((kd) => kd.id === member.kindId);
                if (!k) return null;
                return (
                  <button
                    key={member.entryId}
                    type="button"
                    onClick={() => onPeekEntry(member.entryId)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') {
                        showPreview(member.entryId, e.currentTarget.getBoundingClientRect());
                      }
                    }}
                    onPointerLeave={hidePreview}
                    className="shrink-0 flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] px-3 py-2 text-left transition-colors cursor-pointer max-w-[210px]"
                  >
                    <EntryAvatar
                      name={member.name}
                      kind={k}
                      mediaItem={member.pictureId ? mediaById.get(member.pictureId) : null}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)] truncate">
                        {member.name}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                        {member.isFirstAppearance ? 'First appearance' : member.kindName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. Main 2-Column Editorial Grid: Previously On Recap + Pinned / Quick Atlas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Previously On... Zero-AI Auto-Recap */}
        {ws.overviewWidgets.recap && (
          <section className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[var(--accent)]" />
                  <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                    Previously On…
                  </h2>
                </div>
                <p className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums">
                  {recap.headlineSummary}
                </p>
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)]">
                {[1, 3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleLookbackSelect(n)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-code tabular-nums cursor-pointer transition-colors ${
                      lookback === n
                        ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-2xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Last {n}
                  </button>
                ))}
              </div>
            </div>

            {recap.events.length === 0 &&
            recap.newEntries.length === 0 &&
            recap.movements.length === 0 &&
            recap.fieldChanges.length === 0 &&
            recap.newLinks.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--ink-muted)] space-y-2">
                <p>
                  No events or changes logged between{' '}
                  {formatUnitLabel(story.vocabulary.unitShort, fromCh)} and{' '}
                  {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}.
                </p>
                <button
                  type="button"
                  onClick={() => handleLookbackSelect(Math.max(10, story.viewChapter))}
                  className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                >
                  Expand range from {formatUnitLabel(story.vocabulary.unitShort, 0)}
                </button>
              </div>
            ) : (
              <div className="space-y-4 divide-y divide-[var(--border)]/70">
                {/* Key Events */}
                {recap.events.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--ink-muted)]">
                      Key Events ({recap.events.length})
                    </div>
                    <ul className="space-y-1.5">
                      {recap.events.slice(0, 5).map((ev) => (
                        <li
                          key={ev.opId}
                          className="text-xs flex items-baseline justify-between gap-2"
                        >
                          <span className="text-[var(--ink)]">
                            <button
                              type="button"
                              onClick={() => onPeekEntry(ev.entryId)}
                              onPointerEnter={(e) => {
                                if (e.pointerType === 'mouse') {
                                  showPreview(ev.entryId, e.currentTarget.getBoundingClientRect());
                                }
                              }}
                              onPointerLeave={hidePreview}
                              className="font-semibold text-[var(--accent)] hover:underline cursor-pointer mr-1"
                            >
                              {ev.entryName}
                            </button>
                            {ev.title &&
                            ev.title.trim().toLowerCase() !== ev.entryName.trim().toLowerCase()
                              ? ev.title
                              : null}
                            {ev.atName ? (
                              <span className="text-[var(--ink-muted)]"> · {ev.atName}</span>
                            ) : null}
                          </span>
                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                            {formatUnitLabel(story.vocabulary.unitShort, ev.chapter)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Movements */}
                {recap.movements.length > 0 && (
                  <div className="pt-3 space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--ink-muted)]">
                      Location Movements ({recap.movements.length})
                    </div>
                    <ul className="space-y-1.5">
                      {recap.movements.slice(0, 5).map((mv, idx) => (
                        <li
                          key={`${mv.entryId}_${mv.toPlaceId}_${idx}`}
                          className="text-xs flex items-baseline justify-between gap-2"
                        >
                          <span className="text-[var(--ink)]">
                            <button
                              type="button"
                              onClick={() => onPeekEntry(mv.entryId)}
                              className="font-semibold hover:underline cursor-pointer"
                            >
                              {mv.entryName}
                            </button>{' '}
                            <span className="text-[var(--ink-muted)]">
                              {mv.fromPlaceName ? `${mv.fromPlaceName} → ` : 'arrived at '}
                            </span>
                            <button
                              type="button"
                              onClick={() => onPeekEntry(mv.toPlaceId)}
                              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {mv.toPlaceName}
                            </button>
                          </span>
                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                            {formatUnitLabel(story.vocabulary.unitShort, mv.chapter)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Stat / Field Shifts */}
                {recap.fieldChanges.length > 0 && (
                  <div className="pt-3 space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--ink-muted)]">
                      Attribute & Status Shifts ({recap.fieldChanges.length})
                    </div>
                    <ul className="space-y-1.5">
                      {recap.fieldChanges.slice(0, 6).map((fc, idx) => (
                        <li
                          key={`${fc.entryId}_${fc.fieldLabel}_${idx}`}
                          className="text-xs flex items-baseline justify-between gap-2"
                        >
                          <span className="text-[var(--ink)]">
                            <button
                              type="button"
                              onClick={() => onPeekEntry(fc.entryId)}
                              className="font-semibold hover:underline cursor-pointer"
                            >
                              {fc.entryName}
                            </button>
                            <span className="text-[var(--ink-muted)]"> · {fc.fieldLabel}: </span>
                            <span className="line-through text-[var(--ink-muted)]">
                              {fc.before}
                            </span>
                            <span className="mx-1 text-[var(--ink-muted)]" aria-hidden="true">
                              →
                            </span>
                            <span className="font-medium text-[var(--ink)]">{fc.after}</span>
                          </span>
                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                            {formatUnitLabel(story.vocabulary.unitShort, fc.chapter)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Newly Introduced & New Connections */}
                {(recap.newEntries.length > 0 || recap.newLinks.length > 0) && (
                  <div className="pt-3 space-y-2">
                    {recap.newEntries.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-[var(--ink-muted)]">
                          Newly Introduced ({recap.newEntries.length})
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          {recap.newEntries.slice(0, 8).map((ne) => (
                            <button
                              key={ne.entryId}
                              type="button"
                              onClick={() => onPeekEntry(ne.entryId)}
                              onPointerEnter={(e) => {
                                if (e.pointerType === 'mouse') {
                                  showPreview(ne.entryId, e.currentTarget.getBoundingClientRect());
                                }
                              }}
                              onPointerLeave={hidePreview}
                              className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: ne.color }}
                              />
                              <span className="font-medium text-[var(--ink)]">{ne.name}</span>
                              <span className="text-[var(--ink-muted)]">· {ne.kindName}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {recap.newLinks.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="text-xs font-semibold text-[var(--ink-muted)]">
                          New Connections ({recap.newLinks.length})
                        </div>
                        <ul className="space-y-1">
                          {recap.newLinks.slice(0, 5).map((l, idx) => (
                            <li
                              key={`${l.fromId}_${l.toId}_${idx}`}
                              className="text-xs flex items-baseline justify-between gap-2"
                            >
                              <span>
                                <button
                                  type="button"
                                  onClick={() => onPeekEntry(l.fromId)}
                                  className="font-medium text-[var(--ink)] hover:underline cursor-pointer"
                                >
                                  {l.fromName}
                                </button>{' '}
                                <span style={{ color: l.relationColor }} className="font-medium">
                                  {l.relationName}
                                </span>{' '}
                                <button
                                  type="button"
                                  onClick={() => onPeekEntry(l.toId)}
                                  className="font-medium text-[var(--ink)] hover:underline cursor-pointer"
                                >
                                  {l.toName}
                                </button>
                              </span>
                              <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                                {formatUnitLabel(story.vocabulary.unitShort, l.chapter)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={onOpenCompareDiff}
                className="font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Compare Two {story.vocabulary.unitPlural} Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chart')}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5" />
                Open Timeline & Swimlanes
              </button>
            </div>
          </section>
        )}

        {/* Right 5 cols: Pinned Favorites + Quick Atlas Preview + Fog of War Switch */}
        <div className={`${ws.overviewWidgets.recap ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-5`}>
          {/* Pinned Entries */}
          {ws.overviewWidgets.pinnedFavorites && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-[var(--ink-muted)]" />
                  <h2 className="text-sm font-semibold text-[var(--ink)]">Pinned Favorites</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Browse Library
                </button>
              </div>

              {pinnedSnaps.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Pin key characters, places, or factions from their sheet to keep them one tap away here.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)]/60">
                  {pinnedSnaps.map((snap) => (
                    <div
                      key={snap.entry.id}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onPeekEntry(snap.entry.id)}
                        onPointerEnter={(e) => {
                          if (e.pointerType === 'mouse') {
                            showPreview(snap.entry.id, e.currentTarget.getBoundingClientRect());
                          }
                        }}
                        onPointerLeave={hidePreview}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <EntryAvatar
                          name={snap.entry.name}
                          kind={snap.kind}
                          mediaItem={snap.pictureId ? mediaById.get(snap.pictureId) : null}
                          inactive={snap.statusInactive}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] truncate transition-colors">
                            {snap.entry.name}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] truncate">
                            {snap.kind.name}
                            {snap.status ? ` · ${snap.status}` : ''}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEntry(snap.entry.id)}
                        aria-label={`Open ${snap.entry.name}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Quick Atlas Preview & Spatial Exploration */}
          {ws.overviewWidgets.quickMap && story.features.atlas !== false && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="p-4 flex items-center justify-between gap-2 border-b border-[var(--border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <MapIcon className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  <h2 className="text-sm font-semibold text-[var(--ink)] truncate">
                    {primaryMap ? primaryMap.name : 'Atlas Maps'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('atlas')}
                  className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  Open Maps
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {primaryMap && mapThumbUrl ? (
                <button
                  type="button"
                  onClick={() => onNavigate('atlas')}
                  className="block w-full relative aspect-[16/9] overflow-hidden bg-[var(--surface-subtle)] cursor-pointer group"
                >
                  <img
                    src={mapThumbUrl}
                    alt={primaryMap.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between text-xs text-white font-medium">
                    <span>{primaryMap.pins.length} pinned locations & territories</span>
                    <span className="inline-flex items-center gap-1">
                      Explore <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ) : (
                <div className="p-5 text-xs text-[var(--ink-muted)] flex items-center justify-between gap-3">
                  <span>Upload a world or city map to pin locations and trace character journeys.</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('atlas')}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-[var(--ink)] font-medium hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
                  >
                    Set up Map
                  </button>
                </div>
              )}

              {/* Quick Fog of War + Mindmap strip */}
              <div className="px-4 py-2.5 bg-[var(--canvas)]/60 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateWorkspaceSettings({
                      fogOfWarMode:
                        ws.fogOfWarMode === 'off'
                          ? 'dim'
                          : ws.fogOfWarMode === 'dim'
                            ? 'hide'
                            : 'off',
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {ws.fogOfWarMode === 'off' ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[var(--accent)]" />
                  )}
                  <span>
                    Chapter Fog of War:{' '}
                    <strong className="text-[var(--ink)]">
                      {ws.fogOfWarMode === 'off'
                        ? 'Off'
                        : ws.fogOfWarMode === 'dim'
                          ? 'Dim undiscovered'
                          : 'Hide undiscovered'}
                    </strong>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('map')}
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer font-medium"
                >
                  <GitBranch className="w-3 h-3" />
                  Mindmap
                </button>
              </div>
            </section>
          )}

          {/* Kind Directory Breakdown */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {kinds
                .filter((k) => !k.hiddenInLibrary)
                .slice(0, 6)
                .map((k) => {
                  const count = visibleSnaps.filter((s) => s.kind.id === k.id).length;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => onNavigate('library')}
                      className="rounded-xl border border-[var(--border)]/80 bg-[var(--canvas)]/50 hover:bg-[var(--surface-subtle)] px-3 py-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <KindIcon name={k.icon} className="w-3.5 h-3.5" style={{ color: k.color }} />
                        <span className="font-mono-code tabular-nums text-xs font-semibold text-[var(--ink)]">
                          {count}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] truncate mt-1">
                        {k.plural}
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        </div>
      </div>

      {/* 4. Explore Spotlight: Most Active Recently, Key Cross-Group Bridges & Surprise Me */}
      {ws.overviewWidgets.spotlight !== false &&
        (spotlights.risingEntries.length > 0 || spotlights.bridgeEntries.length > 0) && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                  Explore Spotlight
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSurpriseMe}
                  disabled={visibleSnaps.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Surprise Me
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('folio')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Open Folio
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Most Active Recently */}
              <div className="rounded-xl border border-[var(--border)]/80 bg-[var(--canvas)]/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <TrendingUp className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Most Active Recently
                </div>
                {spotlights.risingEntries.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">No recent activity logged yet.</p>
                ) : (
                  <div className="divide-y divide-[var(--border)]/60">
                    {spotlights.risingEntries.slice(0, 5).map((item) => {
                      const k = kinds.find((kd) => kd.name === item.kindName);
                      return (
                        <button
                          key={item.entryId}
                          type="button"
                          onClick={() => onPeekEntry(item.entryId)}
                          className="w-full py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {k && (
                              <EntryAvatar
                                name={item.name}
                                kind={k}
                                mediaItem={item.pictureId ? mediaById.get(item.pictureId) : null}
                                size="xs"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--ink)] truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                {item.kindName}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                            {item.recentUpdates} updates
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Key Cross-Group Bridges */}
              <div className="rounded-xl border border-[var(--border)]/80 bg-[var(--canvas)]/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Key Cross-Group Bridges
                </div>
                {spotlights.bridgeEntries.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">
                    Add links across entries to reveal structural bridges.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]/60">
                    {spotlights.bridgeEntries.slice(0, 5).map((item) => {
                      const k = kinds.find((kd) => kd.name === item.kindName);
                      return (
                        <button
                          key={item.entryId}
                          type="button"
                          onClick={() => onPeekEntry(item.entryId)}
                          className="w-full py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-left hover:text-[var(--accent)] cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {k && (
                              <EntryAvatar
                                name={item.name}
                                kind={k}
                                mediaItem={item.pictureId ? mediaById.get(item.pictureId) : null}
                                size="xs"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--ink)] truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                {item.kindName} · spans {item.connectedKinds} kinds
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                            {item.degree} links
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

      {/* 5. Pinned Folio Widgets */}
      {ws.overviewWidgets.pinnedFolio !== false && pinnedFolioWidgets.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                Pinned from Folio
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('folio')}
              className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              Manage in Folio
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pinnedFolioWidgets.map(({ boardName, widget }) => (
              <article
                key={widget.id}
                className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3 ${
                  widget.width === 'full' ? 'lg:col-span-2' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)]/70 pb-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
                      {widget.title}
                    </h3>
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">{boardName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('folio')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                  >
                    Open board
                  </button>
                </div>
                <FolioWidgetBody
                  widget={widget}
                  ctx={folioCtx}
                  mediaById={mediaById}
                  crossFilter={null}
                  crossFilterEnabled={false}
                  onSelectBucket={() => {}}
                  onPeekEntry={onPeekEntry}
                  onOpenEntry={onOpenEntry}
                />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
