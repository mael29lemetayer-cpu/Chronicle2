import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Story, StoryTemplate } from '../types/chronicle';
import { BUILTIN_TEMPLATES } from '../templates/builtinTemplates';
import { formatUnitLabel } from '../engine/normalize';
import {
  createCustomBlankStoryPreset,
  orderTemplatesBlankFirst,
} from '../utils/storyPresets';
import { getRemainingBinDays } from '../utils/storySyncEngine';
import { ModalSheet, SearchInput, UnderlineTabs } from './UiPrimitives';
import { SearchableOptionSelect } from './SearchablePickers';

interface StorySwitcherModalProps {
  stories: Story[];
  activeStoryId: string;
  userTemplates: StoryTemplate[];
  initialView?: 'list' | 'bin';
  binRetentionDays?: number;
  duplicateCount?: number;
  onSelectStory: (storyId: string) => void;
  onCreateFromTemplate: (
    template: StoryTemplate,
    opts: { name: string; emoji: string; color: string; totalChapters: number | null },
  ) => void;
  onSaveStoryAsPreset?: (
    sourceStoryId: string,
    name: string,
    description: string,
  ) => StoryTemplate | null;
  onCreateCustomPreset?: (preset: StoryTemplate) => void;
  onUpdateUserPreset?: (
    presetId: string,
    patch: { name: string; description: string },
  ) => void;
  onDeleteUserPreset?: (presetId: string) => void;
  onDuplicateStory: (
    sourceStoryId: string,
    mode: 'structure' | 'everything',
    newName: string,
  ) => void;
  onToggleArchiveStory: (storyId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onRestoreStory?: (storyId: string) => void;
  onPurgeStory?: (storyId: string) => void;
  onPurgeAllDeletedStories?: () => void;
  onDeduplicateStories?: () => void;
  onExportStoryJson: (storyId: string) => void;
  onClose: () => void;
}

const STORY_COLORS = ['#4F46E5', '#0D9488', '#D97706', '#E11D48', '#7C3AED', '#2563EB', '#059669'];
const STORY_EMOJIS = ['📖', '⚔️', '🕯️', '🗺️', '🔮', '📜', '🧭', '🏛️'];

export function StorySwitcherModal({
  stories,
  activeStoryId,
  userTemplates,
  initialView = 'list',
  binRetentionDays = 30,
  duplicateCount = 0,
  onSelectStory,
  onCreateFromTemplate,
  onSaveStoryAsPreset,
  onCreateCustomPreset,
  onUpdateUserPreset,
  onDeleteUserPreset,
  onDuplicateStory,
  onToggleArchiveStory,
  onDeleteStory,
  onRestoreStory,
  onPurgeStory,
  onPurgeAllDeletedStories,
  onDeduplicateStories,
  onExportStoryJson,
  onClose,
}: StorySwitcherModalProps) {
  const [view, setView] = useState<'list' | 'new' | 'presets' | 'copy' | 'bin'>(initialView);
  const [storySearch, setStorySearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null);
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);

  // Blank-first template ordering: Blank -> User Presets -> Built-in starters (collapsed)
  const ordered = useMemo(
    () => orderTemplatesBlankFirst(BUILTIN_TEMPLATES, userTemplates),
    [userTemplates],
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    ordered.blankTemplate?.id ?? ordered.allOrdered[0]?.id ?? '',
  );
  const [showBuiltinStarters, setShowBuiltinStarters] = useState(false);

  // New story state
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('📖');
  const [newColor, setNewColor] = useState('#4F46E5');
  const [newTotal, setNewTotal] = useState('');
  const [newPresetSearch, setNewPresetSearch] = useState('');

  // Preset builder state
  const [presetMode, setPresetMode] = useState<'from_story' | 'blank'>('from_story');
  const [presetSourceStoryId, setPresetSourceStoryId] = useState(activeStoryId);
  const [presetName, setPresetName] = useState('');
  const [presetNameCustom, setPresetNameCustom] = useState(false);
  const [presetDesc, setPresetDesc] = useState('');
  const [presetListSearch, setPresetListSearch] = useState('');
  const [presetUnitSingular, setPresetUnitSingular] = useState('Chapter');
  const [presetUnitPlural, setPresetUnitPlural] = useState('Chapters');
  const [presetUnitShort, setPresetUnitShort] = useState('Ch');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editPresetName, setEditPresetName] = useState('');
  const [editPresetDesc, setEditPresetDesc] = useState('');

  // Duplicate story state
  const [copySourceId, setCopySourceId] = useState(activeStoryId);
  const [copyMode, setCopyMode] = useState<'structure' | 'everything'>('structure');
  const [copyName, setCopyName] = useState('');
  const [copyNameCustom, setCopyNameCustom] = useState(false);

  const liveStories = useMemo(
    () => stories.filter((s) => s.deletedAt === null),
    [stories],
  );
  const deletedStories = useMemo(
    () =>
      stories
        .filter((s) => s.deletedAt !== null)
        .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
    [stories],
  );
  const visibleStories = useMemo(() => {
    const q = storySearch.trim().toLowerCase();
    return liveStories.filter((s) => {
      if (!showArchived && s.archived) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q);
    });
  }, [liveStories, showArchived, storySearch]);

  const storySelectOptions = useMemo(
    () =>
      liveStories.map((s) => ({
        value: s.id,
        label: `${s.emoji} ${s.name}`,
        sublabel: `${formatUnitLabel(s.vocabulary.unitShort, s.readingChapter)} · ${s.vocabulary.unitPlural}`,
        color: s.color,
      })),
    [liveStories],
  );

  const filteredNewUserTemplates = useMemo(() => {
    const q = newPresetSearch.trim().toLowerCase();
    if (!q) return ordered.userTemplates;
    return ordered.userTemplates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.vocabulary.unitPlural.toLowerCase().includes(q),
    );
  }, [ordered.userTemplates, newPresetSearch]);

  const filteredNewBuiltinTemplates = useMemo(() => {
    const q = newPresetSearch.trim().toLowerCase();
    if (!q) return ordered.builtinStarterTemplates;
    return ordered.builtinStarterTemplates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.vocabulary.unitPlural.toLowerCase().includes(q),
    );
  }, [ordered.builtinStarterTemplates, newPresetSearch]);

  const filteredSavedUserTemplates = useMemo(() => {
    const q = presetListSearch.trim().toLowerCase();
    if (!q) return ordered.userTemplates;
    return ordered.userTemplates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.vocabulary.unitPlural.toLowerCase().includes(q),
    );
  }, [ordered.userTemplates, presetListSearch]);

  const handleCreate = () => {
    const tpl =
      ordered.allOrdered.find((t) => t.id === selectedTemplateId) ??
      ordered.blankTemplate ??
      ordered.allOrdered[0];
    if (!tpl || !newName.trim()) return;
    onCreateFromTemplate(tpl, {
      name: newName.trim(),
      emoji: newEmoji,
      color: newColor,
      totalChapters: newTotal.trim() ? Number(newTotal) : null,
    });
    onClose();
  };

  const handleCreatePreset = () => {
    const cleanName = presetName.trim();
    if (!cleanName) return;
    if (presetMode === 'from_story' && onSaveStoryAsPreset) {
      const created = onSaveStoryAsPreset(presetSourceStoryId, cleanName, presetDesc.trim());
      if (created) {
        setSelectedTemplateId(created.id);
      }
    } else if (onCreateCustomPreset) {
      const created = createCustomBlankStoryPreset({
        name: cleanName,
        description: presetDesc.trim() || 'Custom blank story preset.',
        vocabulary: {
          unitSingular: presetUnitSingular.trim() || 'Chapter',
          unitPlural: presetUnitPlural.trim() || 'Chapters',
          unitShort: presetUnitShort.trim() || 'Ch',
        },
      });
      onCreateCustomPreset(created);
      setSelectedTemplateId(created.id);
    }
    setPresetName('');
    setPresetNameCustom(false);
    setPresetDesc('');
  };

  const handleCopy = () => {
    if (!copySourceId || !copyName.trim()) return;
    onDuplicateStory(copySourceId, copyMode, copyName.trim());
    onClose();
  };

  const modalTitle =
    view === 'list'
      ? 'Stories'
      : view === 'new'
        ? 'New Story'
        : view === 'presets'
          ? 'Story Presets'
          : view === 'bin'
            ? 'Story Bin'
            : 'Copy Existing Story';

  return (
    <ModalSheet
      onClose={onClose}
      title={modalTitle}
      icon={<BookOpen className="h-4 w-4 text-[var(--accent)] shrink-0" />}
    >
      {/* Uniform Underline Navigation Tabs */}
      <div className="px-5 pt-2.5 bg-[var(--surface-2)]">
        <UnderlineTabs
          ariaLabel="Story dialog sections"
          activeId={view}
          onChange={(next) => {
            if (next === 'copy') {
              const src = liveStories.find((s) => s.id === activeStoryId) ?? liveStories[0];
              setCopySourceId(src?.id ?? activeStoryId);
              setCopyName(src ? `${src.name} (Copy)` : 'Story Copy');
              setCopyNameCustom(false);
            }
            if (next === 'presets' && presetMode === 'from_story' && !presetName.trim()) {
              const src = liveStories.find((s) => s.id === presetSourceStoryId) ?? liveStories[0];
              if (src) {
                setPresetName(`${src.name} Preset`);
                setPresetNameCustom(false);
              }
            }
            if (next === 'new' && !selectedTemplateId && ordered.blankTemplate) {
              setSelectedTemplateId(ordered.blankTemplate.id);
            }
            setView(next);
          }}
          items={[
            { id: 'list', label: 'Your Stories', shortLabel: 'Stories', count: liveStories.length },
            { id: 'new', label: 'New Story', shortLabel: 'New' },
            {
              id: 'presets',
              label: 'My Presets',
              shortLabel: 'Presets',
              count: ordered.userTemplates.length,
            },
            { id: 'copy', label: 'Copy Story', shortLabel: 'Copy' },
            {
              id: 'bin',
              label: 'Story Bin',
              shortLabel: 'Bin',
              count: deletedStories.length,
            },
          ]}
        />
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {view === 'list' && (
          <div className="flex flex-col gap-3">
            {duplicateCount > 0 && onDeduplicateStories && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="text-[var(--text)]">
                    Found <strong>{duplicateCount}</strong> duplicate{' '}
                    {duplicateCount === 1 ? 'story' : 'stories'} from earlier syncs.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDeduplicateStories}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Clean Up Duplicates
                </button>
              </div>
            )}

            {liveStories.length > 1 && (
              <SearchInput
                value={storySearch}
                onChange={setStorySearch}
                placeholder="Search stories…"
                ariaLabel="Search stories"
                count={{ shown: visibleStories.length, total: liveStories.length }}
              />
            )}

            <div className="flex flex-col gap-2.5">
              {visibleStories.map((st) => {
                const isActive = st.id === activeStoryId;
                return (
                  <div
                    key={st.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/40'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStory(st.id);
                          onClose();
                        }}
                        className="flex flex-1 items-center gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{ backgroundColor: `${st.color}20` }}
                        >
                          {st.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[var(--text)]">
                              {st.name}
                            </span>
                            {isActive && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                            )}
                            {st.archived && (
                              <span className="text-[11px] text-[var(--muted)]">(Archived)</span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--muted)] tabular-nums">
                            Reading {formatUnitLabel(st.vocabulary.unitShort, st.readingChapter)}
                            {st.totalChapters ? ` of ${st.totalChapters}` : ''} ·{' '}
                            {st.vocabulary.unitPlural}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {onSaveStoryAsPreset && (
                          <button
                            type="button"
                            onClick={() => {
                              setPresetMode('from_story');
                              setPresetSourceStoryId(st.id);
                              setPresetName(`${st.name} Preset`);
                              setPresetNameCustom(false);
                              setView('presets');
                            }}
                            className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--accent)] cursor-pointer"
                            title="Save structure as preset"
                          >
                            <Layers className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleArchiveStory(st.id)}
                          className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                          title={st.archived ? 'Unarchive' : 'Archive'}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                        {liveStories.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(confirmDeleteId === st.id ? null : st.id)
                            }
                            className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                            title="Delete story"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {confirmDeleteId === st.id && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs">
                        <span className="text-[var(--text)]">
                          Move “{st.name}” to the {binRetentionDays}-day Story Bin? Syncs to GitHub
                          &amp; Cloud, then deletes permanently after {binRetentionDays} days.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onExportStoryJson(st.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            Export JSON
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteStory(st.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-[var(--danger)] px-2.5 py-1 font-semibold text-white cursor-pointer"
                          >
                            Move to Bin
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {liveStories.some((s) => s.archived) && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="self-start text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                {showArchived ? 'Hide archived stories' : 'Show archived stories'}
              </button>
            )}
          </div>
        )}

        {view === 'new' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-[var(--text)]">Story Title</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. The Shadowed Crown, Campaign II…"
                autoFocus
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text)]">Icon & Color</label>
                <div className="flex flex-wrap gap-1.5">
                  {STORY_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setNewEmoji(em)}
                      className={`h-8 w-8 rounded-lg border text-base cursor-pointer ${
                        newEmoji === em
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5 pt-1">
                  {STORY_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setNewColor(col)}
                      style={{ backgroundColor: col }}
                      className={`h-5 w-5 rounded-full cursor-pointer ${
                        newColor === col ? 'ring-2 ring-offset-2 ring-[var(--text)]' : ''
                      }`}
                      aria-label={`Color ${col}`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--text)]">
                  Total Units (optional)
                </label>
                <input
                  type="number"
                  value={newTotal}
                  onChange={(e) => setNewTotal(e.target.value)}
                  placeholder="Leave blank if ongoing"
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Blank-first Starting Setup */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text)]">
                  Starting Setup
                </label>
                {(onSaveStoryAsPreset || onCreateCustomPreset) && (
                  <button
                    type="button"
                    onClick={() => setView('presets')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Create My Own Preset
                  </button>
                )}
              </div>

              {(ordered.userTemplates.length > 0 || ordered.builtinStarterTemplates.length > 0) && (
                <SearchInput
                  value={newPresetSearch}
                  onChange={setNewPresetSearch}
                  placeholder="Search your presets or built-in templates…"
                  ariaLabel="Search story starting setups"
                  size="sm"
                  surface="surface-2"
                />
              )}

              {/* 1. BLANK STORY FIRST (Selected by default) */}
              {ordered.blankTemplate &&
                (!newPresetSearch.trim() ||
                  'blank story empty canvas'.includes(newPresetSearch.trim().toLowerCase())) && (
                <button
                  type="button"
                  onClick={() => setSelectedTemplateId(ordered.blankTemplate!.id)}
                  className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    selectedTemplateId === ordered.blankTemplate.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                      : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text)]">
                      Blank Story
                    </span>
                    <span className="text-[11px] text-[var(--muted)] tabular-nums">
                      0 kinds · 0 relations · Empty canvas
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {ordered.blankTemplate.description}
                  </p>
                </button>
              )}

              {/* 2. USER'S OWN STORY PRESETS */}
              {filteredNewUserTemplates.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-[var(--muted)]">
                    Your Story Presets ({filteredNewUserTemplates.length})
                  </div>
                  {filteredNewUserTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selectedTemplateId === tpl.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text)]">{tpl.name}</span>
                        <span className="text-[11px] text-[var(--muted)] tabular-nums">
                          {tpl.kinds.length} kinds · {tpl.relationTypes.length} relations ·{' '}
                          {tpl.vocabulary.unitPlural}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--muted)]">{tpl.description}</p>
                    </button>
                  ))}
                </div>
              )}

              {/* 3. BUILT-IN STARTER TEMPLATES (Collapsed by default so Blank comes first) */}
              {filteredNewBuiltinTemplates.length > 0 && (
                <div className="pt-1 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setShowBuiltinStarters((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer py-1"
                  >
                    {showBuiltinStarters || Boolean(newPresetSearch.trim()) ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    Built-in starter templates ({filteredNewBuiltinTemplates.length})
                  </button>
                  {(showBuiltinStarters || Boolean(newPresetSearch.trim())) && (
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      {filteredNewBuiltinTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setSelectedTemplateId(tpl.id)}
                          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                            selectedTemplateId === tpl.id
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[var(--text)]">
                              {tpl.name}
                            </span>
                            <span className="text-[11px] text-[var(--muted)] tabular-nums">
                              {tpl.kinds.length} kinds · {tpl.relationTypes.length} relations ·{' '}
                              {tpl.vocabulary.unitPlural}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--muted)]">{tpl.description}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {newPresetSearch.trim() &&
                filteredNewUserTemplates.length === 0 &&
                filteredNewBuiltinTemplates.length === 0 &&
                !'blank story empty canvas'.includes(newPresetSearch.trim().toLowerCase()) && (
                  <p className="text-xs text-[var(--muted)] text-center py-3">
                    No presets match “{newPresetSearch}”.
                  </p>
                )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!newName.trim()}
                onClick={handleCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                Create Story
              </button>
            </div>
          </div>
        )}

        {view === 'presets' && (
          <div className="flex flex-col gap-4">
            {/* Create a new Story Preset */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text)]">
                  Create a Story Preset
                </div>
                <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPresetMode('from_story')}
                    className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                      presetMode === 'from_story'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    From Existing Story
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetMode('blank')}
                    className={`rounded-md px-2 py-1 font-medium cursor-pointer ${
                      presetMode === 'blank'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    Blank Custom
                  </button>
                </div>
              </div>

              {presetMode === 'from_story' && (
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[var(--muted)]">
                    Copy Kinds, Relations & Vocabulary from
                  </label>
                  <SearchableOptionSelect
                    value={presetSourceStoryId}
                    onChange={(nextId) => {
                      if (!nextId) return;
                      setPresetSourceStoryId(nextId);
                      const nextSrc = liveStories.find((s) => s.id === nextId);
                      if (nextSrc && !presetNameCustom) {
                        setPresetName(`${nextSrc.name} Preset`);
                      }
                    }}
                    options={storySelectOptions}
                    allowClear={false}
                    placeholder="Choose story…"
                    searchPlaceholder="Search stories…"
                    ariaLabel="Source story for preset"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[var(--muted)]">Preset Name</label>
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPresetName(val);
                      setPresetNameCustom(val.trim().length > 0);
                    }}
                    placeholder="e.g. Xianxia Saga, Mystery Series…"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[var(--muted)]">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={presetDesc}
                    onChange={(e) => setPresetDesc(e.target.value)}
                    placeholder="Optional notes on what this preset includes"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {presetMode === 'blank' && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[var(--muted)]">Unit</label>
                    <input
                      type="text"
                      value={presetUnitSingular}
                      onChange={(e) => setPresetUnitSingular(e.target.value)}
                      placeholder="Chapter"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[var(--muted)]">Plural</label>
                    <input
                      type="text"
                      value={presetUnitPlural}
                      onChange={(e) => setPresetUnitPlural(e.target.value)}
                      placeholder="Chapters"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[var(--muted)]">Short</label>
                    <input
                      type="text"
                      value={presetUnitShort}
                      onChange={(e) => setPresetUnitShort(e.target.value)}
                      placeholder="Ch"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!presetName.trim()}
                  onClick={handleCreatePreset}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Story Preset
                </button>
              </div>
            </div>

            {/* Existing User Story Presets */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text)]">
                  Your Saved Story Presets ({ordered.userTemplates.length})
                </div>
                {ordered.userTemplates.length > 0 && (
                  <SearchInput
                    value={presetListSearch}
                    onChange={setPresetListSearch}
                    placeholder="Search saved presets…"
                    ariaLabel="Search saved story presets"
                    size="sm"
                    surface="surface-2"
                    className="w-48"
                    count={{ shown: filteredSavedUserTemplates.length, total: ordered.userTemplates.length }}
                  />
                )}
              </div>
              {ordered.userTemplates.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
                  No custom story presets yet. Save any existing story above or create a blank one to reuse your Kinds and Relations across novels.
                </p>
              ) : filteredSavedUserTemplates.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
                  No presets match “{presetListSearch}”.
                </p>
              ) : (
                filteredSavedUserTemplates.map((tpl) => {
                  const isEditing = editingPresetId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col gap-2"
                    >
                      {isEditing ? (
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            value={editPresetName}
                            onChange={(e) => setEditPresetName(e.target.value)}
                            className="rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] outline-none"
                          />
                          <input
                            type="text"
                            value={editPresetDesc}
                            onChange={(e) => setEditPresetDesc(e.target.value)}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPresetId(null)}
                              className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editPresetName.trim()}
                              onClick={() => {
                                onUpdateUserPreset?.(tpl.id, {
                                  name: editPresetName.trim(),
                                  description: editPresetDesc.trim(),
                                });
                                setEditingPresetId(null);
                              }}
                              className="rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--text)]">
                              {tpl.name}
                            </div>
                            <div className="text-[11px] text-[var(--muted)] tabular-nums">
                              {tpl.kinds.length} kinds · {tpl.relationTypes.length} relations ·{' '}
                              {tpl.vocabulary.unitPlural}
                            </div>
                            {tpl.description && (
                              <p className="mt-1 text-xs text-[var(--muted)]">{tpl.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTemplateId(tpl.id);
                                setView('new');
                              }}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              Use
                            </button>
                            {onUpdateUserPreset && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPresetId(tpl.id);
                                  setEditPresetName(tpl.name);
                                  setEditPresetDesc(tpl.description);
                                }}
                                title="Edit preset"
                                className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onDeleteUserPreset && (
                              <button
                                type="button"
                                onClick={() => onDeleteUserPreset(tpl.id)}
                                title="Delete preset"
                                className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {view === 'copy' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text)]">Source Story</label>
              <SearchableOptionSelect
                value={copySourceId}
                onChange={(nextId) => {
                  if (!nextId) return;
                  setCopySourceId(nextId);
                  const nextSrc = liveStories.find((s) => s.id === nextId);
                  if (nextSrc && !copyNameCustom) {
                    setCopyName(`${nextSrc.name} (Copy)`);
                  }
                }}
                options={storySelectOptions}
                allowClear={false}
                placeholder="Choose source story…"
                searchPlaceholder="Search stories…"
                ariaLabel="Source story to copy"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text)]">New Story Name</label>
              <input
                type="text"
                value={copyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCopyName(val);
                  const src = liveStories.find((s) => s.id === copySourceId);
                  const autoName = src ? `${src.name} (Copy)` : '';
                  setCopyNameCustom(val.trim().length > 0 && val.trim() !== autoName);
                }}
                placeholder="Enter name for copied story…"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCopyMode('structure')}
                className={`rounded-xl border p-3 text-left cursor-pointer ${
                  copyMode === 'structure'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--surface-2)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text)]">Structure only</div>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Copy kinds, fields, ladders, relations, vocabulary, and prompt. Start at 1 with
                  zero entries.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCopyMode('everything')}
                className={`rounded-xl border p-3 text-left cursor-pointer ${
                  copyMode === 'everything'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--surface-2)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text)]">Everything</div>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Full independent clone including entries, full event log, notes, and layout.
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!copyName.trim()}
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Copy className="h-4 w-4" />
                Duplicate Story
              </button>
            </div>
          </div>
        )}

        {view === 'bin' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5">
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Deleted stories stay here across devices for{' '}
                <strong className="text-[var(--text)]">{binRetentionDays} days</strong> before
                being permanently removed from this device, GitHub Vault, and Cloud Sync.
              </p>
              {deletedStories.length > 0 && onPurgeAllDeletedStories && !confirmEmptyBin && (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyBin(true)}
                  className="shrink-0 rounded-lg border border-[var(--danger)]/40 px-2.5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                >
                  Empty Story Bin
                </button>
              )}
            </div>

            {confirmEmptyBin && deletedStories.length > 0 && onPurgeAllDeletedStories && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/45 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text)]">
                  Permanently delete all {deletedStories.length}{' '}
                  {deletedStories.length === 1 ? 'story' : 'stories'} from this device, GitHub
                  Vault, and Cloud Sync?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyBin(false)}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmEmptyBin(false);
                      onPurgeAllDeletedStories();
                    }}
                    className="rounded-md bg-[var(--danger)] px-2.5 py-1 font-semibold text-white cursor-pointer"
                  >
                    Delete All Forever
                  </button>
                </div>
              </div>
            )}

            {deletedStories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] py-10 px-4 text-center text-xs text-[var(--muted)]">
                Story Bin is empty. Deleted stories will appear here for {binRetentionDays} days so
                you can restore them or permanently erase them from GitHub &amp; Cloud.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {deletedStories.map((st) => {
                  const daysLeft = getRemainingBinDays(
                    st.deletedAt ?? Date.now(),
                    binRetentionDays,
                  );
                  return (
                    <div
                      key={st.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg opacity-80"
                            style={{ backgroundColor: `${st.color}20` }}
                          >
                            {st.emoji}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[var(--text)]">
                              {st.name}
                            </div>
                            <div className="text-xs text-[var(--muted)] tabular-nums">
                              {daysLeft === 0
                                ? 'Expires today'
                                : `${daysLeft}d left`}{' '}
                              · Reading {formatUnitLabel(st.vocabulary.unitShort, st.readingChapter)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onRestoreStory && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmPurgeId(null);
                                onRestoreStory(st.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Restore
                            </button>
                          )}
                          {onPurgeStory && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmPurgeId(confirmPurgeId === st.id ? null : st.id)
                              }
                              className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                              title="Delete forever from local, GitHub & Cloud"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {confirmPurgeId === st.id && onPurgeStory && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs">
                          <span className="text-[var(--text)]">
                            Permanently erase “{st.name}” from this device, GitHub Vault, and Cloud
                            Sync? Cannot be undone.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmPurgeId(null)}
                              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmPurgeId(null);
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
        )}
      </div>
    </ModalSheet>
  );
}
