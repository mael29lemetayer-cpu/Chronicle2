import React, { useMemo, useState } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FastForward,
  Lock,
  Minus,
  Plus,
  Radio,
  Rewind,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import type { CompiledStoryIndex, Story, UnitNumber } from '../types/chronicle';
import { formatUnitLabel } from '../engine/normalize';
import {
  clampChapterForSpoilerLock,
  getEffectiveMaxChapter,
  getEffectiveWorkspaceSettings,
} from '../utils/temporalAnalytics';

interface ChapterSliderBarProps {
  story: Story;
  index: CompiledStoryIndex;
  onChangeViewChapter: (chapter: UnitNumber, liveFollow: boolean) => void;
  onOpenChapterPage: (chapter: UnitNumber) => void;
  onToggleSpoilerLock?: (locked: boolean, capChapter?: UnitNumber) => void;
  onStepSpoilerLock?: (delta: number) => void;
}

export const ChapterSliderBar = React.memo(function ChapterSliderBar({
  story,
  index,
  onChangeViewChapter,
  onOpenChapterPage,
  onToggleSpoilerLock,
  onStepSpoilerLock,
}: ChapterSliderBarProps) {
  const [collapsed, setCollapsed] = usePersistentState('chronicle.ui.chapterBarCollapsed', false);
  const [showAllWindow, setShowAllWindow] = useState(true);
  const [editingNumber, setEditingNumber] = useState(false);
  const [draftNum, setDraftNum] = useState('');

  const ws = getEffectiveWorkspaceSettings(story);
  const spoilerLocked = ws.spoilerLocked;
  const latestChapter = getEffectiveMaxChapter(story, index);
  const maxChapter = Math.max(latestChapter, story.viewChapter);

  const { windowMin, windowMax, activeArc } = useMemo(() => {
    const currentArc = story.features.arcs
      ? index.arcs.find((a) => story.viewChapter >= a.from && story.viewChapter <= a.to) ?? null
      : null;

    if (showAllWindow || maxChapter <= 250) {
      return { windowMin: 0, windowMax: maxChapter, activeArc: currentArc };
    }
    if (currentArc) {
      return { windowMin: currentArc.from, windowMax: Math.min(maxChapter, currentArc.to), activeArc: currentArc };
    }
    const minVal = Math.max(0, Math.floor(story.viewChapter / 150) * 150);
    return { windowMin: minVal, windowMax: Math.min(maxChapter, minVal + 150), activeArc: null };
  }, [story.features.arcs, story.viewChapter, index.arcs, showAllWindow, maxChapter]);

  const isAtLatest = story.liveFollow || story.viewChapter >= latestChapter;
  const chapterJournal = index.chapters.get(story.viewChapter);

  const applyChapter = (raw: number) => {
    const clamped = clampChapterForSpoilerLock(story, raw);
    const bounded = Math.max(0, Math.min(maxChapter, clamped));
    onChangeViewChapter(bounded, !spoilerLocked && bounded >= latestChapter);
  };

  const stepBy = (delta: number) => {
    applyChapter(Number((story.viewChapter + delta).toFixed(2)));
  };

  const commitTypedChapter = () => {
    setEditingNumber(false);
    const parsed = Number(draftNum);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const clamped = clampChapterForSpoilerLock(story, parsed);
      onChangeViewChapter(clamped, !spoilerLocked && clamped >= latestChapter);
    }
  };

  if (collapsed) {
    return (
      <div className="border-t border-[var(--border)] bg-[var(--surface)]/95 px-4 py-1.5 flex items-center justify-between text-xs shadow-[0_-2px_10px_rgba(0,0,0,0.03)]">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex items-center gap-2 text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer min-w-0"
          aria-label="Expand time-travel slider"
        >
          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono-code tabular-nums font-semibold text-[var(--ink)]">
            {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
          </span>
          {spoilerLocked && (
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold shrink-0">
              <Lock className="w-3 h-3" />
              Spoiler Lock
            </span>
          )}
          {chapterJournal && <span className="truncate max-w-[240px]">· {chapterJournal.title}</span>}
          {!isAtLatest && !spoilerLocked && (
            <span className="text-amber-700 dark:text-amber-400 font-semibold shrink-0">
              · Past snapshot
            </span>
          )}
        </button>
        <div className="flex items-center gap-2.5 shrink-0">
          {onToggleSpoilerLock && (
            <div className="inline-flex items-center gap-0.5">
              {spoilerLocked && onStepSpoilerLock && (
                <button
                  type="button"
                  onClick={() => onStepSpoilerLock(-1)}
                  disabled={latestChapter <= 0}
                  aria-label={`Decrease Spoiler Lock by 1 ${story.vocabulary.unitSingular}`}
                  title={`Lower Spoiler Lock cap (${formatUnitLabel(story.vocabulary.unitShort, Math.max(0, latestChapter - 1))})`}
                  className="inline-flex items-center justify-center rounded border border-amber-500/40 bg-amber-500/10 p-0.5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleSpoilerLock(!spoilerLocked, story.viewChapter)}
                title={spoilerLocked ? 'Unlock Spoiler Lock' : `Lock spoilers at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`}
                className={`inline-flex items-center gap-1 text-xs font-medium px-1 cursor-pointer ${
                  spoilerLocked
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {spoilerLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span className="hidden sm:inline">{spoilerLocked ? `Lock ${latestChapter}` : 'Lock'}</span>
              </button>
              {spoilerLocked && onStepSpoilerLock && (
                <button
                  type="button"
                  onClick={() => onStepSpoilerLock(1)}
                  aria-label={`Increase Spoiler Lock by 1 ${story.vocabulary.unitSingular}`}
                  title={`Raise Spoiler Lock cap (${formatUnitLabel(story.vocabulary.unitShort, latestChapter + 1)})`}
                  className="inline-flex items-center justify-center rounded border border-amber-500/40 bg-amber-500/10 p-0.5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          {!isAtLatest && (
            <button
              type="button"
              onClick={() => onChangeViewChapter(latestChapter, !spoilerLocked)}
              className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Jump to {spoilerLocked ? 'Cap' : 'Latest'} ({formatUnitLabel(story.vocabulary.unitShort, latestChapter)})
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Time-travel slider"
      className="border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm px-4 py-2.5 shadow-[0_-4px_18px_rgba(0,0,0,0.04)] transition-colors"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-2">
        {/* Top row: viewed chapter, spoiler lock, journal title, arc jumps, latest status */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 max-w-[65%] md:max-w-[42%] overflow-hidden">
            {editingNumber ? (
              <input
                type="number"
                step="0.5"
                min="0"
                max={spoilerLocked ? latestChapter : undefined}
                autoFocus
                value={draftNum}
                onChange={(e) => setDraftNum(e.target.value)}
                onBlur={commitTypedChapter}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTypedChapter();
                  if (e.key === 'Escape') setEditingNumber(false);
                }}
                aria-label={`Jump to ${story.vocabulary.unitSingular}`}
                className="w-20 px-2 py-0.5 text-sm font-mono-code tabular-nums rounded-lg border border-[var(--accent)] bg-[var(--canvas)] text-[var(--ink)] shrink-0"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftNum(String(story.viewChapter));
                  setEditingNumber(true);
                }}
                title="Click to jump to any chapter"
                className="chronicle-tactile inline-flex items-baseline gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 font-mono-code tabular-nums text-[12.5px] sm:text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span key={story.viewChapter} className="chronicle-chapter-pop inline-block">
                  {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
                </span>
                <span className="text-[var(--ink-muted)] font-normal text-[11px]">/ {latestChapter}</span>
              </button>
            )}

            {onToggleSpoilerLock && (
              <div className="inline-flex items-center shrink-0">
                {spoilerLocked && onStepSpoilerLock && (
                  <button
                    type="button"
                    onClick={() => onStepSpoilerLock(-1)}
                    disabled={latestChapter <= 0}
                    aria-label={`Decrease Spoiler Lock by 1 ${story.vocabulary.unitSingular}`}
                    title={`Lower Spoiler Lock cap to ${formatUnitLabel(story.vocabulary.unitShort, Math.max(0, latestChapter - 1))}`}
                    className="chronicle-tactile inline-flex items-center justify-center rounded-l-md border border-r-0 border-amber-500/50 bg-amber-500/12 px-1.5 py-1 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleSpoilerLock(!spoilerLocked, story.viewChapter)}
                  title={
                    spoilerLocked
                      ? `Spoiler Lock active at ${formatUnitLabel(story.vocabulary.unitShort, latestChapter)} — click to unlock`
                      : `Lock spoilers at ${formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}`
                  }
                  aria-pressed={spoilerLocked}
                  className={`inline-flex items-center gap-1 border px-1.5 sm:px-2 py-0.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    spoilerLocked
                      ? onStepSpoilerLock
                        ? 'rounded-none border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                        : 'rounded-md border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      : 'rounded-md border-[var(--border)] bg-[var(--canvas)]/60 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  {spoilerLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span className="hidden sm:inline">
                    {spoilerLocked ? `Lock ${latestChapter}` : 'Lock'}
                  </span>
                </button>
                {spoilerLocked && onStepSpoilerLock && (
                  <button
                    type="button"
                    onClick={() => onStepSpoilerLock(1)}
                    aria-label={`Increase Spoiler Lock by 1 ${story.vocabulary.unitSingular}`}
                    title={`Raise Spoiler Lock cap to ${formatUnitLabel(story.vocabulary.unitShort, latestChapter + 1)}`}
                    className="chronicle-tactile inline-flex items-center justify-center rounded-r-md border border-l-0 border-amber-500/50 bg-amber-500/12 px-1.5 py-1 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {!isAtLatest && (
              <span className="hidden sm:inline text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                Past snapshot
              </span>
            )}

            {story.features.journal && (
              <button
                type="button"
                onClick={() => onOpenChapterPage(story.viewChapter)}
                aria-label={
                  chapterJournal
                    ? `${chapterJournal.title} (${story.vocabulary.unitSingular} ${story.viewChapter} page)`
                    : `Open ${story.vocabulary.unitSingular} ${story.viewChapter} page`
                }
                className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] min-w-0 max-w-[140px] sm:max-w-[240px] transition-colors cursor-pointer"
                title={`Open ${story.vocabulary.unitSingular} ${story.viewChapter} page`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]" />
                <span className={`truncate ${spoilerLocked || !isAtLatest ? 'hidden sm:inline' : ''}`}>
                  {chapterJournal
                    ? chapterJournal.title
                    : `Open ${story.vocabulary.unitSingular.toLowerCase()} page`}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 justify-end">
            {/* Arc jump buttons */}
            {story.features.arcs && index.arcs.length > 0 && (
              <div className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 max-w-full">
                {index.arcs
                  .filter((arc) => !spoilerLocked || arc.from <= latestChapter)
                  .slice(0, 6)
                  .map((arc) => {
                    const isActive = activeArc?.id === arc.id;
                    const jumpTarget = Math.min(latestChapter, arc.to);
                    return (
                      <button
                        key={arc.id}
                        type="button"
                        onClick={() => applyChapter(jumpTarget)}
                        title={`${arc.name} (${formatUnitLabel(story.vocabulary.unitShort, arc.from)}–${arc.to})`}
                        className={`px-2 py-0.5 text-[11.5px] rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'border-[var(--border)] bg-[var(--canvas)]/60 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {arc.name}
                      </button>
                    );
                  })}
              </div>
            )}

            {maxChapter > 250 && (
              <button
                type="button"
                onClick={() => setShowAllWindow((v) => !v)}
                className="px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-[11.5px] rounded-md border border-[var(--border)] bg-[var(--canvas)]/60 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
                title={showAllWindow ? 'Switch to current arc window' : 'Show all chapters'}
              >
                <span className="sm:hidden">{showAllWindow ? 'Arc' : 'All'}</span>
                <span className="hidden sm:inline">{showAllWindow ? 'Arc Window' : 'All'}</span>
              </button>
            )}

            {isAtLatest ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                <Radio className="w-3 h-3" />
                {spoilerLocked ? 'At Lock' : 'Latest'}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onChangeViewChapter(latestChapter, !spoilerLocked)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {spoilerLocked ? 'Cap' : 'Latest'} ({formatUnitLabel(story.vocabulary.unitShort, latestChapter)})
              </button>
            )}

            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse slider"
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-md transition-colors cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Slider row with -10 / -1 / track / +1 / +10 */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => stepBy(-10)}
            aria-label={`Back 10 ${story.vocabulary.unitPlural}`}
            className="chronicle-tactile hidden sm:inline-flex items-center px-2 py-1 text-[11.5px] font-mono-code tabular-nums rounded-md border border-[var(--border)] bg-[var(--canvas)]/70 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
          >
            <Rewind className="w-3 h-3 mr-0.5" />
            10
          </button>
          <button
            type="button"
            onClick={() => stepBy(-1)}
            aria-label={`Previous ${story.vocabulary.unitSingular}`}
            className="chronicle-tactile px-2 py-1 text-[11.5px] font-mono-code tabular-nums rounded-md border border-[var(--border)] bg-[var(--canvas)]/70 text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
          >
            −1
          </button>

          <div className="relative flex-1 flex items-center h-6">
            {/* Arc bands backdrop */}
            <div className="absolute inset-x-0 h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden pointer-events-none">
              {story.features.arcs &&
                index.arcs.map((arc) => {
                  const span = Math.max(1, windowMax - windowMin);
                  const leftPct = Math.max(0, Math.min(100, ((arc.from - windowMin) / span) * 100));
                  const rightPct = Math.max(0, Math.min(100, ((arc.to - windowMin) / span) * 100));
                  if (rightPct <= leftPct) return null;
                  return (
                    <div
                      key={arc.id}
                      className="absolute top-0 bottom-0 opacity-35"
                      style={{
                        left: `${leftPct}%`,
                        width: `${rightPct - leftPct}%`,
                        backgroundColor: arc.color,
                      }}
                    />
                  );
                })}
            </div>

            <input
              type="range"
              aria-label={`View ${story.vocabulary.unitSingular}`}
              min={windowMin}
              max={Math.max(windowMin + 1, windowMax)}
              step={1}
              value={Math.min(windowMax, Math.max(windowMin, Math.round(story.viewChapter)))}
              onChange={(e) => {
                applyChapter(Number(e.target.value));
              }}
              className="chronicle-slider relative z-10 w-full"
            />
          </div>

          <button
            type="button"
            onClick={() => stepBy(1)}
            disabled={spoilerLocked && story.viewChapter >= latestChapter}
            aria-label={`Next ${story.vocabulary.unitSingular}`}
            className="chronicle-tactile px-2 py-1 text-[11.5px] font-mono-code tabular-nums rounded-md border border-[var(--border)] bg-[var(--canvas)]/70 text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            +1
          </button>
          <button
            type="button"
            onClick={() => stepBy(10)}
            disabled={spoilerLocked && story.viewChapter >= latestChapter}
            aria-label={`Forward 10 ${story.vocabulary.unitPlural}`}
            className="chronicle-tactile hidden sm:inline-flex items-center px-2 py-1 text-[11.5px] font-mono-code tabular-nums rounded-md border border-[var(--border)] bg-[var(--canvas)]/70 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            10
            <FastForward className="w-3 h-3 ml-0.5" />
          </button>
        </div>
      </div>
    </section>
  );
});

