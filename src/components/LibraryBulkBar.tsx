import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  EyeOff,
  Link2,
  Minus,
  Pin,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type {
  EntrySnapshot,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatReference, quoteString } from '../engine/normalize';
import { RELATION_PRESETS } from '../templates/builtinTemplates';
import {
  buildRelationFromPreset,
  isOrganicTriggerEnabled,
  type OrganicActions,
} from '../utils/organicResolver';
import { MiniRelationEditorModal, type MiniRelationSaveOptions } from './MiniStudioModals';
import {
  SearchableOptionSelect,
  type SearchableSelectOption,
} from './SearchablePickers';

interface LibraryBulkBarProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  allSnapshots: EntrySnapshot[];
  selectedIds: string[];
  totalVisibleCount: number;
  allVisibleSelected: boolean;
  onToggleSelectAllVisible: () => void;
  onClearSelection: () => void;
  onExitSelectMode: () => void;
  onSendToBatch?: (entryIds: string[]) => void;
  onRunBulkFormulas?: (script: string, chapter: UnitNumber) => void;
  onBulkTogglePin?: (entryIds: string[]) => void;
  onBulkToggleMinor?: (entryIds: string[]) => void;
  onBulkDelete?: (entryIds: string[]) => void;
  organicActions?: OrganicActions;
}

export function LibraryBulkBar({
  story,
  kinds,
  relationTypes,
  allSnapshots,
  selectedIds,
  totalVisibleCount,
  allVisibleSelected,
  onToggleSelectAllVisible,
  onClearSelection,
  onExitSelectMode,
  onSendToBatch,
  onRunBulkFormulas,
  onBulkTogglePin,
  onBulkToggleMinor,
  onBulkDelete,
  organicActions,
}: LibraryBulkBarProps) {
  const [panel, setPanel] = useState<'none' | 'link' | 'field'>('none');
  const [relId, setRelId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [roleText, setRoleText] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [fieldVal, setFieldVal] = useState('');
  const [miniRelOpen, setMiniRelOpen] = useState(false);

  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const selectedSnapshots = useMemo(() => {
    const idSet = new Set(selectedIds);
    return allSnapshots.filter((s) => idSet.has(s.entry.id));
  }, [allSnapshots, selectedIds]);

  const activeRelations = useMemo(
    () => relationTypes.filter((r) => !r.archived),
    [relationTypes],
  );

  // Smart default relation for "Group / Link" (prefers story membership/hierarchy relation, fully customizable)
  const defaultGroupRelationId = useMemo(() => {
    const byRole = story.roleMap.membership
      ? activeRelations.find((r) => r.id === story.roleMap.membership)
      : undefined;
    if (byRole) return byRole.id;
    const byHierarchy = activeRelations.find((r) => r.hierarchy);
    if (byHierarchy) return byHierarchy.id;
    return activeRelations[0]?.id ?? '';
  }, [story.roleMap.membership, activeRelations]);

  const selectedRel = useMemo(
    () => activeRelations.find((r) => r.id === relId) ?? null,
    [activeRelations, relId],
  );

  const relOptions = useMemo<SearchableSelectOption[]>(
    () =>
      activeRelations.map((r) => ({
        value: r.id,
        label: r.name,
        color: r.color,
        sublabel: r.hierarchy ? 'group / hierarchy' : r.directed ? 'one-way' : 'mutual',
        keywords: r.phrases,
      })),
    [activeRelations],
  );

  const targetOptions = useMemo<SearchableSelectOption[]>(() => {
    const allowedTargets = selectedRel?.allowedTargetKindIds ?? [];
    return allSnapshots
      .filter(
        (s) =>
          allowedTargets.length === 0 || allowedTargets.includes(s.entry.kindId),
      )
      .slice()
      .sort((a, b) => a.entry.name.localeCompare(b.entry.name))
      .map((s) => ({
        value: s.entry.id,
        label: s.entry.name,
        sigil: s.kind.sigil,
        color: s.kind.color,
        sublabel: s.kind.name,
        keywords: s.aliases.map((a) => a.name),
      }));
  }, [allSnapshots, selectedRel]);

  // Fields shared across selected kinds (or all fields of the single selected kind)
  const availableFields = useMemo(() => {
    const kindIds = Array.from(new Set(selectedSnapshots.map((s) => s.kind.id)));
    if (kindIds.length === 0) return [];
    const firstKind = kindsById.get(kindIds[0]);
    if (!firstKind) return [];
    return firstKind.fields.filter((f) => {
      if (f.archived) return false;
      if (kindIds.length === 1) return true;
      return kindIds.every((kid) => {
        const k = kindsById.get(kid);
        return k?.fields.some((kf) => !kf.archived && kf.id === f.id);
      });
    });
  }, [selectedSnapshots, kindsById]);

  const chosenField = useMemo(
    () => availableFields.find((f) => f.id === fieldId) ?? null,
    [availableFields, fieldId],
  );

  const fieldEntryTargetOptions = useMemo<SearchableSelectOption[]>(() => {
    if (!chosenField || chosenField.type !== 'entry') return [];
    return allSnapshots
      .filter(
        (s) => !chosenField.entryKindId || s.entry.kindId === chosenField.entryKindId,
      )
      .slice()
      .sort((a, b) => a.entry.name.localeCompare(b.entry.name))
      .map((s) => ({
        value: s.entry.id,
        label: s.entry.name,
        sigil: s.kind.sigil,
        color: s.kind.color,
        sublabel: s.kind.name,
      }));
  }, [allSnapshots, chosenField]);

  const chapter = story.liveFollow
    ? Math.max(story.readingChapter, story.viewChapter)
    : story.viewChapter;

  const hasSelection = selectedIds.length > 0;
  const someSelected = hasSelection && !allVisibleSelected;

  const applyBulkLink = () => {
    if (!onRunBulkFormulas || !selectedRel || !targetId) return;
    const targetSnap = allSnapshots.find((s) => s.entry.id === targetId);
    if (!targetSnap) return;
    const phrase = selectedRel.phrases[0] || selectedRel.name;
    const targetRef = formatReference(targetSnap.kind.sigil, targetSnap.entry.name);
    const lines: string[] = [];
    for (const s of selectedSnapshots) {
      if (s.entry.id === targetSnap.entry.id) continue;
      const srcRef = formatReference(s.kind.sigil, s.entry.name);
      const rolePart = roleText.trim() ? ` (${roleText.trim()})` : '';
      lines.push(`${srcRef} ${phrase} ${targetRef}${rolePart}`);
    }
    if (lines.length > 0) {
      onRunBulkFormulas(lines.join('\n'), chapter);
      setPanel('none');
      setRoleText('');
      onExitSelectMode();
    }
  };

  const applyBulkField = () => {
    if (!onRunBulkFormulas || !chosenField || !fieldVal.trim()) return;
    const lines: string[] = [];
    let renderedVal = quoteString(fieldVal.trim());
    if (chosenField.type === 'entry') {
      const targetSnap = allSnapshots.find((s) => s.entry.id === fieldVal);
      if (!targetSnap) return;
      renderedVal = formatReference(targetSnap.kind.sigil, targetSnap.entry.name);
    } else if (chosenField.type === 'number' && !Number.isNaN(Number(fieldVal.trim()))) {
      renderedVal = fieldVal.trim();
    }
    for (const s of selectedSnapshots) {
      const srcRef = formatReference(s.kind.sigil, s.entry.name);
      lines.push(`${srcRef}.${chosenField.id} = ${renderedVal}`);
    }
    if (lines.length > 0) {
      onRunBulkFormulas(lines.join('\n'), chapter);
      setPanel('none');
      setFieldVal('');
      onExitSelectMode();
    }
  };

  return (
    <div
      role="region"
      aria-label="Selection actions"
      className="sticky top-1.5 z-30 rounded-xl border border-[var(--accent)]/50 bg-[var(--surface)]/96 p-2.5 sm:p-3 shadow-lg backdrop-blur-md space-y-2.5"
    >
      {/* Gmail-Style Top Selection Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExitSelectMode}
            aria-label="Exit selection mode"
            title="Exit selection (Esc)"
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {/* Master Tri-State Select All Toggle (Gmail style) */}
          <button
            type="button"
            onClick={onToggleSelectAllVisible}
            aria-label={allVisibleSelected ? 'Deselect all entries' : 'Select all entries'}
            aria-pressed={allVisibleSelected}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                allVisibleSelected || someSelected
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--surface)]'
              }`}
            >
              {allVisibleSelected ? (
                <Check className="h-3 w-3 stroke-[3]" />
              ) : someSelected ? (
                <Minus className="h-3 w-3 stroke-[3]" />
              ) : null}
            </span>
            <span>{allVisibleSelected ? 'Deselect all' : 'Select all'}</span>
            <span className="font-mono-code tabular-nums text-[11px] text-[var(--ink-muted)]">
              ({totalVisibleCount})
            </span>
          </button>

          <span className="text-xs font-semibold text-[var(--accent)] font-mono-code tabular-nums whitespace-nowrap">
            {selectedIds.length} selected
          </span>

          {hasSelection && !allVisibleSelected && (
            <button
              type="button"
              onClick={onClearSelection}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline whitespace-nowrap cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Bulk Grouping & Action Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
          {onRunBulkFormulas && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => {
                if (!relId && defaultGroupRelationId) {
                  setRelId(defaultGroupRelationId);
                }
                setPanel((p) => (p === 'link' ? 'none' : 'link'));
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                panel === 'link'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
              }`}
              title="Group or link selected entries to a faction, group, place, or any relation"
            >
              <Users className="h-3.5 w-3.5" />
              Group / Link
            </button>
          )}

          {onSendToBatch && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => onSendToBatch(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Batch
            </button>
          )}

          {onRunBulkFormulas && availableFields.length > 0 && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => {
                if (!fieldId && availableFields[0]) setFieldId(availableFields[0].id);
                setPanel((p) => (p === 'field' ? 'none' : 'field'));
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                panel === 'field'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Set Field
            </button>
          )}

          {onBulkTogglePin && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => onBulkTogglePin(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Toggle pin on selected"
            >
              <Pin className="h-3.5 w-3.5" />
              Pin
            </button>
          )}

          {onBulkToggleMinor && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => onBulkToggleMinor(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Toggle minor flag on selected"
            >
              <EyeOff className="h-3.5 w-3.5" />
              Minor
            </button>
          )}

          {onBulkDelete && (
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => {
                onBulkDelete(selectedIds);
                onExitSelectMode();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bin
            </button>
          )}
        </div>
      </div>

      {/* Inline Bulk Group / Link Panel */}
      {panel === 'link' && hasSelection && (
        <div className="border-t border-[var(--border)] pt-2.5 space-y-2">
          {activeRelations.length === 0 &&
            organicActions &&
            isOrganicTriggerEnabled(story, 'libraryBulkGroup', 'library_bulk_group') && (() => {
              const memberPreset =
                organicActions.userRelationPresets.find((p) => p.intent === 'membership') ??
                RELATION_PRESETS.find((p) => p.intent === 'membership') ??
                RELATION_PRESETS[0];
              const srcKindId = selectedSnapshots[0]?.kind.id ?? null;
              const groupKind = kinds.find((k) => k.isGroup) ?? null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[var(--ink)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      No grouping relation yet — start with{' '}
                      <strong>{memberPreset.relation.name}</strong> (enables Library grouping)?
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const built = buildRelationFromPreset(
                          memberPreset,
                          story.id,
                          relationTypes,
                          {
                            sourceKindId: srcKindId,
                            targetKindId: groupKind?.id ?? null,
                            scopeToKinds: Boolean(groupKind),
                          },
                        );
                        built.groupInLibrary = true;
                        const created = organicActions.saveRelationAndMaybeLink({
                          relation: built,
                          isNew: true,
                          bindRole: 'membership',
                        });
                        setRelId(created.id);
                      }}
                      className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      Create &ldquo;{memberPreset.relation.name}&rdquo;
                    </button>
                    <button
                      type="button"
                      onClick={() => setMiniRelOpen(true)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Customize…
                    </button>
                  </div>
                </div>
              );
            })()}

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
              <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              Relation:
            </span>
            <SearchableOptionSelect
              options={relOptions}
              value={relId}
              onChange={(val) => {
                setRelId(val);
                setTargetId('');
              }}
              placeholder="Relation..."
              searchPlaceholder="Search relations..."
              ariaLabel="Bulk relation"
              className="w-40 sm:w-44"
            />
            {organicActions && (
              <button
                type="button"
                onClick={() => setMiniRelOpen(true)}
                title="Design a new relation in Mini-Studio"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            )}
            <SearchableOptionSelect
              options={targetOptions}
              value={targetId}
              onChange={setTargetId}
              placeholder="Group / target entry..."
              searchPlaceholder="Search target..."
              ariaLabel="Bulk relation target"
              className="flex-1 min-w-[160px]"
            />
            <input
              type="text"
              value={roleText}
              onChange={(e) => setRoleText(e.target.value)}
              placeholder={`${selectedRel?.roleLabel || 'Role'} (optional)`}
              className="w-32 sm:w-36 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              disabled={!selectedRel || !targetId}
              onClick={applyBulkLink}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              Apply to {selectedIds.length}
            </button>
            <button
              type="button"
              onClick={() => setPanel('none')}
              aria-label="Close bulk group panel"
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Inline Bulk Set Field Panel */}
      {panel === 'field' && hasSelection && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5">
          <SearchableOptionSelect
            options={availableFields.map((f) => ({
              value: f.id,
              label: f.label,
              sublabel: f.type,
            }))}
            value={fieldId}
            onChange={(v) => {
              setFieldId(v);
              setFieldVal('');
            }}
            placeholder="Choose field..."
            searchPlaceholder="Search fields..."
            ariaLabel="Bulk field"
            className="w-40 sm:w-44"
            allowClear={false}
          />
          {chosenField?.type === 'choice' && chosenField.choices.length > 0 ? (
            <SearchableOptionSelect
              options={chosenField.choices.map((c) => ({
                value: c.value,
                label: c.label ?? c.value,
              }))}
              value={fieldVal}
              onChange={setFieldVal}
              placeholder="Choose value..."
              searchPlaceholder="Search choices..."
              ariaLabel="Bulk field value"
              className="flex-1 min-w-[150px]"
            />
          ) : chosenField?.type === 'entry' ? (
            <SearchableOptionSelect
              options={fieldEntryTargetOptions}
              value={fieldVal}
              onChange={setFieldVal}
              placeholder="Choose entry..."
              searchPlaceholder="Search entries..."
              ariaLabel="Bulk field target entry"
              className="flex-1 min-w-[150px]"
            />
          ) : (
            <input
              type={chosenField?.type === 'number' ? 'number' : 'text'}
              value={fieldVal}
              onChange={(e) => setFieldVal(e.target.value)}
              placeholder={`New ${chosenField?.label ?? 'value'}...`}
              className="flex-1 min-w-[150px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          )}
          <button
            type="button"
            disabled={!chosenField || !fieldVal.trim()}
            onClick={applyBulkField}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Set on {selectedIds.length}
          </button>
          <button
            type="button"
            onClick={() => setPanel('none')}
            aria-label="Close bulk field"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {miniRelOpen && organicActions && (
        <MiniRelationEditorModal
          open={miniRelOpen}
          onClose={() => setMiniRelOpen(false)}
          story={story}
          kinds={kinds}
          existingRelations={relationTypes}
          userRelationPresets={organicActions.userRelationPresets}
          contextSourceKindId={selectedSnapshots[0]?.kind.id ?? null}
          contextTargetKindId={kinds.find((k) => k.isGroup)?.id ?? null}
          contextIntent="membership"
          submitLabel="Create Relation"
          onSave={(rel: RelationType, opts: MiniRelationSaveOptions) => {
            const created = organicActions.saveRelationAndMaybeLink({
              relation: rel,
              isNew: opts.isNew,
              bindRole: opts.bindRole,
              addToAtlasLocations: opts.addToAtlasLocations,
              saveAsPreset: opts.saveAsPreset,
              presetIntent: opts.presetIntent ?? 'membership',
            });
            setRelId(created.id);
            setMiniRelOpen(false);
          }}
        />
      )}
    </div>
  );
}
