import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Link2, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  CapturePreset,
  EntrySnapshot,
  Kind,
  RelationPreset,
  RelationType,
  Story,
} from '../types/chronicle';
import { RELATION_PRESETS } from '../templates/builtinTemplates';
import { extractRelationPreset, type OrganicActions } from '../utils/organicResolver';
import { MiniRelationEditorModal, type MiniRelationSaveOptions } from './MiniStudioModals';
import { CapturePresetEditor } from './CapturePresetPanel';
import { SearchInput } from './UiPrimitives';

interface StudioPresetsTabProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  visibleSnapshots: EntrySnapshot[];
  presets: CapturePreset[];
  onSavePresets: (presets: CapturePreset[]) => void;
  onRunPresetInCapture?: (presetId: string) => void;
  organicActions?: OrganicActions;
}

export function StudioPresetsTab({
  story,
  kinds,
  relationTypes,
  visibleSnapshots,
  presets,
  onSavePresets,
  onRunPresetInCapture,
  organicActions,
}: StudioPresetsTabProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'new_entry' | 'multi_pick' | 'formula'>(
    'all',
  );
  const [editing, setEditing] = useState<CapturePreset | null>(null);
  const [creating, setCreating] = useState(false);
  const [showBuiltinRelPresets, setShowBuiltinRelPresets] = useState(false);
  const [relPresetModal, setRelPresetModal] = useState<{
    mode: 'new_preset' | 'add_to_story';
    preset?: RelationPreset;
  } | null>(null);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presets.filter((p) => {
      if (modeFilter !== 'all' && p.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [modeFilter, presets, query]);

  const handleSave = (preset: CapturePreset) => {
    const idx = presets.findIndex((p) => p.id === preset.id);
    if (idx >= 0) {
      const next = [...presets];
      next[idx] = preset;
      onSavePresets(next);
    } else {
      onSavePresets([...presets, preset]);
    }
    setCreating(false);
    setEditing(null);
  };

  const handleDelete = (presetId: string) => {
    onSavePresets(presets.filter((p) => p.id !== presetId));
    if (editing?.id === presetId) setEditing(null);
  };

  const modeLabel = (mode: CapturePreset['mode']) => {
    if (mode === 'new_entry') return 'New Entry Template';
    if (mode === 'multi_pick') return 'Multi-Pick Action';
    return 'Formula Template';
  };

  return (
    <>
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text)]">
            Capture Presets ({presets.length})
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Saved inside “{story.name}” so presets travel with backups, templates, and Undo/Redo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setCreating(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New Preset
        </button>
      </div>

      {/* Search & Mode Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search presets…"
          ariaLabel="Search capture presets"
          size="sm"
          surface="surface-2"
          className="flex-1 min-w-[200px]"
          count={{ shown: filtered.length, total: presets.length }}
        />
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
          {(
            [
              ['all', 'All'],
              ['new_entry', 'New Entry'],
              ['multi_pick', 'Multi-Pick'],
              ['formula', 'Formula'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setModeFilter(val)}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                modeFilter === val
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {(creating || editing) && (
        <CapturePresetEditor
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          visibleSnapshots={visibleSnapshots}
          kindsById={kindsById}
          relsById={relsById}
          initialPreset={editing}
          onSave={handleSave}
          onDelete={editing ? handleDelete : undefined}
          onCancel={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] py-10 text-center space-y-2">
          <Sparkles className="h-5 w-5 mx-auto text-[var(--muted)]" />
          <p className="text-xs text-[var(--muted)]">
            {presets.length === 0
              ? 'No custom capture presets yet. Create one for recurring scenes, factions, or entry templates.'
              : 'No presets match your search.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((preset) => {
            const targetKind = preset.kindId ? kindsById.get(preset.kindId) : null;
            return (
              <div
                key={preset.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: preset.color }}
                      />
                      <span className="text-sm font-semibold text-[var(--text)] truncate">
                        {preset.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--muted)] shrink-0">
                      {modeLabel(preset.mode)}
                    </span>
                  </div>
                  {preset.description && (
                    <p className="text-xs text-[var(--muted)]">{preset.description}</p>
                  )}
                  {targetKind && (
                    <div className="text-[11px] text-[var(--muted)]">
                      Kind:{' '}
                      <span style={{ color: targetKind.color }} className="font-mono font-bold">
                        {targetKind.sigil}
                      </span>{' '}
                      {targetKind.name}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  {onRunPresetInCapture ? (
                    <button
                      type="button"
                      onClick={() => onRunPresetInCapture(preset.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                      Run in Capture
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCreating(false);
                        setEditing(preset);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>

    {organicActions && (
      <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[var(--accent)]" />
              Relation Presets ({organicActions.userRelationPresets.length} custom)
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Reusable relation blueprints shared across all stories. Your custom presets always take
              priority over built-in suggestions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRelPresetModal({ mode: 'new_preset' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Blank Relation Preset
          </button>
        </div>

        {/* User Custom Relation Presets */}
        {organicActions.userRelationPresets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] py-6 px-4 text-center text-xs text-[var(--muted)]">
            No custom relation presets saved yet. Create one above or click “Save as Preset” on any
            relation in Studio → Relations.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {organicActions.userRelationPresets.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.relation.color }}
                    />
                    <span className="text-sm font-semibold text-[var(--text)] truncate">
                      {p.label || p.relation.name}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide text-[var(--muted)]">
                      {p.relation.directed ? 'directed' : 'mutual'}
                    </span>
                  </div>
                  {p.relation.phrases.length > 0 && (
                    <div className="text-[11px] text-[var(--muted)] truncate">
                      Phrases: {p.relation.phrases.join(', ')}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRelPresetModal({ mode: 'add_to_story', preset: p })}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    + Add to Story
                  </button>
                  <button
                    type="button"
                    onClick={() => organicActions.deleteUserRelationPreset(p.id)}
                    aria-label={`Delete relation preset ${p.label || p.relation.name}`}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Collapsible Built-in Relation Presets */}
        <div className="border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={() => setShowBuiltinRelPresets((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {showBuiltinRelPresets ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            Optional Built-in Relation Presets ({RELATION_PRESETS.length})
          </button>

          {showBuiltinRelPresets && (
            <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2">
              {RELATION_PRESETS.map((p) => {
                const alreadyInStory = relationTypes.some(
                  (r) => !r.archived && r.name.toLowerCase() === p.relation.name.toLowerCase(),
                );
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.relation.color }}
                        />
                        <span className="truncate">{p.label || p.relation.name}</span>
                        {alreadyInStory && (
                          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            in story
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] truncate">
                        {p.description}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRelPresetModal({ mode: 'add_to_story', preset: p })}
                      className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Customize &amp; Add
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    )}

    {relPresetModal && organicActions && (
      <MiniRelationEditorModal
        open={true}
        onClose={() => setRelPresetModal(null)}
        story={story}
        kinds={kinds}
        existingRelations={relationTypes}
        userRelationPresets={organicActions.userRelationPresets}
        initialPreset={relPresetModal.preset}
        submitLabel={
          relPresetModal.mode === 'new_preset' ? 'Save Relation Preset' : 'Add Relation to Story'
        }
        onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
          if (relPresetModal.mode === 'new_preset') {
            organicActions.saveUserRelationPreset(
              extractRelationPreset(rel, { intent: opts.presetIntent }),
            );
          } else {
            organicActions.saveRelationAndMaybeLink({
              relation: rel,
              isNew: true,
              bindRole: opts.bindRole,
              addToAtlasLocations: opts.addToAtlasLocations,
              saveAsPreset: opts.saveAsPreset,
              presetIntent: opts.presetIntent,
            });
          }
          setRelPresetModal(null);
        }}
      />
    )}
    </>
  );
}
