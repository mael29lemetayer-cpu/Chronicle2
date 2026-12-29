import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { EntrySnapshot, Kind, KindField } from '../types/chronicle';
import { formatReference } from '../engine/normalize';
import type { QuickFieldKind } from '../utils/schemaFieldHelpers';
import {
  DuplicateNameHint,
  SearchableOptionSelect,
  type SearchableSelectOption,
} from './SearchablePickers';

export interface BatchEntryOption {
  tempId: string;
  kindId: string;
  name: string;
}

interface KindFieldsEditorProps {
  kind: Kind;
  values: Record<string, string>;
  /** Optional current snapshot values for existing entries (displayed as read-only context hints) */
  currentValues?: Record<string, string>;
  entryRefs?: Record<string, string>;
  kindsById: Map<string, Kind>;
  visibleSnapshots: EntrySnapshot[];
  batchOptions?: BatchEntryOption[];
  excludeEntryId?: string;
  compact?: boolean;
  onChangeValue: (fieldId: string, value: string) => void;
  onChangeEntryRef?: (fieldId: string, refToken: string, displayName: string) => void;
  onAddFieldOption?: (
    fieldId: string,
    option: {
      value: string;
      position?: 'start' | 'end' | { afterValue: string };
    },
  ) => { added: boolean; normalizedValue: string };
  onAddField?: (input: {
    label: string;
    quickKind: QuickFieldKind;
    choicesText?: string;
    direction?: 'lowest_first' | 'highest_first';
    entryKindId?: string | null;
  }) => void;
}

export function KindFieldsEditor({
  kind,
  values,
  currentValues,
  entryRefs = {},
  kindsById,
  visibleSnapshots,
  batchOptions = [],
  excludeEntryId,
  compact = false,
  onChangeValue,
  onChangeEntryRef,
  onAddFieldOption,
  onAddField,
}: KindFieldsEditorProps) {
  const activeFields = kind.fields.filter((f) => !f.archived);

  // Inline "+ Add option / rung" state scoped to one choice/ladder field at a time
  const [addingOptionFieldId, setAddingOptionFieldId] = useState<string | null>(null);
  const [newOptionValue, setNewOptionValue] = useState('');
  const [newOptionPlacement, setNewOptionPlacement] = useState<string>('end');

  // Inline "+ Add field" quick-creator state
  const [showAddField, setShowAddField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldKind, setNewFieldKind] = useState<QuickFieldKind>('text');
  const [newFieldChoices, setNewFieldChoices] = useState('');
  const [newFieldDirection, setNewFieldDirection] = useState<'lowest_first' | 'highest_first'>(
    'lowest_first',
  );
  const [newFieldTargetKindId, setNewFieldTargetKindId] = useState<string>('');

  const allKinds = Array.from(kindsById.values());

  const handleCommitNewOption = (field: KindField) => {
    if (!onAddFieldOption || !newOptionValue.trim()) return;
    const position: 'start' | 'end' | { afterValue: string } =
      newOptionPlacement === 'start'
        ? 'start'
        : newOptionPlacement === 'end'
          ? 'end'
          : { afterValue: newOptionPlacement };
    const result = onAddFieldOption(field.id, {
      value: newOptionValue,
      position,
    });
    if (result.normalizedValue) {
      onChangeValue(field.id, result.normalizedValue);
    }
    setNewOptionValue('');
    setNewOptionPlacement('end');
    setAddingOptionFieldId(null);
  };

  const handleCommitNewField = () => {
    if (!onAddField || !newFieldLabel.trim()) return;
    onAddField({
      label: newFieldLabel,
      quickKind: newFieldKind,
      choicesText: newFieldChoices,
      direction: newFieldDirection,
      entryKindId: newFieldKind === 'entry' ? newFieldTargetKindId || null : null,
    });
    setNewFieldLabel('');
    setNewFieldChoices('');
    setShowAddField(false);
  };

  const renderInlineOptionAdder = (field: KindField) => {
    if (!onAddFieldOption) return null;
    if (addingOptionFieldId !== field.id) return null;
    return (
      <div className="mt-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--canvas)] p-2 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={newOptionValue}
            onChange={(e) => setNewOptionValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCommitNewOption(field);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setAddingOptionFieldId(null);
              }
            }}
            placeholder={
              field.ordered
                ? 'New ladder rung (e.g. Seq 0 or Seq 0:Fool)...'
                : `New ${field.label.toLowerCase()} option...`
            }
            aria-label={`New option for ${field.label}`}
            className="flex-1 min-w-[140px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          />
          {field.ordered && field.choices.length > 0 && (
            <select
              aria-label={`Placement for new ${field.label} rung`}
              value={newOptionPlacement}
              onChange={(e) => setNewOptionPlacement(e.target.value)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--ink)]"
            >
              <option value="end">At end</option>
              <option value="start">At start</option>
              {field.choices.map((c) => (
                <option key={c.value} value={c.value}>
                  After {c.value}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={!newOptionValue.trim()}
            onClick={() => handleCommitNewOption(field)}
            className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingOptionFieldId(null);
              setNewOptionValue('');
            }}
            aria-label="Cancel adding option"
            className="rounded-md p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const renderFieldInput = (field: KindField) => {
    const val = values[field.id] ?? '';

    if (field.type === 'choice' && field.choices.length > 0) {
      if (field.choices.length <= 7) {
        return (
          <div>
            <div className="flex flex-wrap gap-1">
              {field.choices.map((c) => {
                const selected = val === c.value;
                const isCurrent = !val && currentValues?.[field.id] === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => onChangeValue(field.id, selected ? '' : c.value)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : isCurrent
                          ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/50 text-[var(--ink)] hover:border-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {c.label ? `${c.value} (${c.label})` : c.value}
                  </button>
                );
              })}
              {onAddFieldOption && addingOptionFieldId !== field.id && (
                <button
                  type="button"
                  onClick={() => {
                    setAddingOptionFieldId(field.id);
                    setNewOptionValue('');
                    setNewOptionPlacement('end');
                  }}
                  aria-label={`Add ${field.ordered ? 'rung' : 'option'} to ${field.label}`}
                  className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {field.ordered ? 'Rung' : 'Option'}
                </button>
              )}
            </div>
            {renderInlineOptionAdder(field)}
          </div>
        );
      }

      const choiceOptions: SearchableSelectOption[] = field.choices.map((c) => ({
        value: c.value,
        label: c.label ? `${c.value} (${c.label})` : c.value,
        keywords: c.label ? [c.value, c.label] : [c.value],
      }));

      return (
        <div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <SearchableOptionSelect
                options={choiceOptions}
                value={val}
                onChange={(nextVal) => onChangeValue(field.id, nextVal)}
                placeholder={`— Select ${field.label.toLowerCase()} —`}
                searchPlaceholder={`Search ${field.label.toLowerCase()}...`}
                ariaLabel={field.label}
              />
            </div>
            {onAddFieldOption && addingOptionFieldId !== field.id && (
              <button
                type="button"
                onClick={() => {
                  setAddingOptionFieldId(field.id);
                  setNewOptionValue('');
                  setNewOptionPlacement('end');
                }}
                title={`Add new ${field.ordered ? 'ladder rung' : 'option'} to ${field.label}`}
                aria-label={`Add ${field.ordered ? 'rung' : 'option'} to ${field.label}`}
                className="inline-flex items-center gap-0.5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer shrink-0"
              >
                <Plus className="h-3 w-3" />
                {field.ordered ? 'Rung' : 'Add'}
              </button>
            )}
          </div>
          {renderInlineOptionAdder(field)}
        </div>
      );
    }

    if (field.type === 'choice' && field.choices.length === 0) {
      return (
        <div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={val}
              onChange={(e) => onChangeValue(field.id, e.target.value)}
              placeholder={`Enter ${field.label.toLowerCase()}...`}
              aria-label={field.label}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
            />
            {onAddFieldOption && addingOptionFieldId !== field.id && (
              <button
                type="button"
                onClick={() => {
                  setAddingOptionFieldId(field.id);
                  setNewOptionValue(val);
                  setNewOptionPlacement('end');
                }}
                aria-label={`Add ${field.ordered ? 'rung' : 'option'} to ${field.label}`}
                className="inline-flex items-center gap-0.5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer shrink-0"
              >
                <Plus className="h-3 w-3" />
                {field.ordered ? 'Rung' : 'Option'}
              </button>
            )}
          </div>
          {renderInlineOptionAdder(field)}
        </div>
      );
    }

    if (field.type === 'entry') {
      const targetKind = field.entryKindId ? kindsById.get(field.entryKindId) : undefined;
      const matchingExisting = visibleSnapshots.filter((s) => {
        if (excludeEntryId && s.entry.id === excludeEntryId) return false;
        if (field.entryKindId && s.entry.kindId !== field.entryKindId) return false;
        return true;
      });
      const matchingBatch = batchOptions.filter((b) => {
        if (!b.name.trim()) return false;
        if (field.entryKindId && b.kindId !== field.entryKindId) return false;
        return true;
      });

      const currentRef = entryRefs[field.id] ?? '';
      const entryOptions: SearchableSelectOption[] = [];
      const tokenToName = new Map<string, string>();

      for (const b of matchingBatch) {
        const bk = kindsById.get(b.kindId);
        if (!bk) continue;
        const trimmed = b.name.trim();
        const tok = formatReference(bk.sigil, trimmed);
        tokenToName.set(tok, trimmed);
        entryOptions.push({
          value: tok,
          label: trimmed,
          sublabel: `New · ${bk.name}`,
          group: 'In this batch',
          color: bk.color,
          sigil: bk.sigil,
        });
      }

      for (const s of matchingExisting) {
        const tok = formatReference(s.kind.sigil, s.entry.name);
        tokenToName.set(tok, s.entry.name);
        entryOptions.push({
          value: tok,
          label: s.entry.name,
          sublabel: s.kind.name,
          group: targetKind ? targetKind.plural : 'Existing entries',
          color: s.kind.color,
          sigil: s.kind.sigil,
          keywords: s.aliases.map((a) => a.name),
        });
      }

      return (
        <div className="flex flex-col gap-1">
          <SearchableOptionSelect
            options={entryOptions}
            value={currentRef}
            onChange={(token) => {
              if (!token) {
                onChangeEntryRef?.(field.id, '', '');
                onChangeValue(field.id, '');
                return;
              }
              const displayName = tokenToName.get(token) ?? token;
              onChangeEntryRef?.(field.id, token, displayName);
              onChangeValue(field.id, displayName);
            }}
            placeholder={`— Pick ${targetKind ? targetKind.name.toLowerCase() : 'entry'} —`}
            searchPlaceholder={`Search ${targetKind ? targetKind.plural.toLowerCase() : 'entries'}...`}
            ariaLabel={field.label}
          />
          {!currentRef && (
            <>
              <input
                type="text"
                value={val}
                onChange={(e) => {
                  onChangeValue(field.id, e.target.value);
                  onChangeEntryRef?.(field.id, '', e.target.value);
                }}
                placeholder={`Or type new ${targetKind ? targetKind.name.toLowerCase() : 'entry'} name...`}
                className="w-full rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
              />
              <DuplicateNameHint
                query={val}
                visibleSnapshots={matchingExisting}
                preferredKindId={field.entryKindId ?? undefined}
                excludeEntryId={excludeEntryId}
                limit={4}
                onSelectExisting={(snap) => {
                  const tok = formatReference(snap.kind.sigil, snap.entry.name);
                  onChangeEntryRef?.(field.id, tok, snap.entry.name);
                  onChangeValue(field.id, snap.entry.name);
                }}
              />
            </>
          )}
        </div>
      );
    }

    if (field.type === 'list') {
      return (
        <input
          type="text"
          value={val}
          onChange={(e) => onChangeValue(field.id, e.target.value)}
          placeholder="Comma-separated items..."
          aria-label={field.label}
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
        />
      );
    }

    return (
      <input
        type={field.type === 'number' ? 'number' : 'text'}
        value={val}
        onChange={(e) => onChangeValue(field.id, e.target.value)}
        placeholder={`Enter ${field.label.toLowerCase()}...`}
        aria-label={field.label}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
      />
    );
  };

  const renderAddFieldFooter = () => {
    if (!onAddField) return null;
    if (!showAddField) {
      return (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              setShowAddField(true);
              if (!newFieldTargetKindId && allKinds.length > 0) {
                setNewFieldTargetKindId(
                  allKinds.find((k) => k.id !== kind.id)?.id ?? allKinds[0].id,
                );
              }
            }}
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Add field to {kind.name}
          </button>
        </div>
      );
    }

    return (
      <div className="mt-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--canvas)] p-2.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--ink)]">
            New field on {kind.name}
          </span>
          <button
            type="button"
            onClick={() => setShowAddField(false)}
            aria-label="Close add field"
            className="rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['text', 'Text'],
              ['number', 'Number'],
              ['choice', 'Choices'],
              ['ladder', 'Ladder'],
              ['entry', 'Cross-Kind'],
              ['list', 'List'],
            ] as Array<[QuickFieldKind, string]>
          ).map(([qk, label]) => (
            <button
              key={qk}
              type="button"
              onClick={() => setNewFieldKind(qk)}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                newFieldKind === qk
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={newFieldLabel}
            onChange={(e) => setNewFieldLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCommitNewField();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setShowAddField(false);
              }
            }}
            placeholder={
              newFieldKind === 'ladder'
                ? 'Ladder name (e.g. Sequence, Realm)...'
                : newFieldKind === 'entry'
                  ? 'Link field (e.g. Pathway, Home)...'
                  : 'Field name (e.g. Bounty, Title)...'
            }
            aria-label={`New field name for ${kind.name}`}
            className="flex-1 min-w-[140px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            disabled={!newFieldLabel.trim()}
            onClick={handleCommitNewField}
            className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            Add
          </button>
        </div>
        {(newFieldKind === 'choice' || newFieldKind === 'ladder') && (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newFieldChoices}
              onChange={(e) => setNewFieldChoices(e.target.value)}
              placeholder={
                newFieldKind === 'ladder'
                  ? 'Steps comma-separated (e.g. Seq 9, Seq 8, Seq 7)'
                  : 'Choices comma-separated (e.g. Active, Retired)'
              }
              className="flex-1 min-w-[150px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            {newFieldKind === 'ladder' && (
              <select
                value={newFieldDirection}
                onChange={(e) =>
                  setNewFieldDirection(e.target.value as 'lowest_first' | 'highest_first')
                }
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--ink)]"
              >
                <option value="lowest_first">Low → High</option>
                <option value="highest_first">High → Low</option>
              </select>
            )}
          </div>
        )}
        {newFieldKind === 'entry' && (
          <select
            value={newFieldTargetKindId}
            onChange={(e) => setNewFieldTargetKindId(e.target.value)}
            aria-label="Target kind for new link field"
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)]"
          >
            <option value="">Any kind</option>
            {allKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.sigil} {k.name}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  if (activeFields.length === 0) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs text-[var(--ink-muted)]">
          No custom fields configured for {kind.name} yet.
        </p>
        {renderAddFieldFooter()}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div
        className={`grid gap-2.5 ${
          compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {activeFields.map((field) => {
          const spanFull = field.type === 'choice' && field.choices.length <= 7;
          const currentHint = currentValues?.[field.id];
          return (
            <div
              key={field.id}
              className={`flex flex-col gap-1 ${spanFull && !compact ? 'sm:col-span-2' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ink-muted)] truncate">
                  {field.label}
                  {field.type === 'choice' && field.ordered ? ' · Ladder' : ''}
                  {field.type === 'list' ? ' · List' : ''}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {currentHint && (
                    <span
                      className="text-[10px] text-[var(--ink-muted)] truncate max-w-[140px]"
                      title={`Current value: ${currentHint}`}
                    >
                      Now: <strong className="font-medium text-[var(--ink)]">{currentHint}</strong>
                    </span>
                  )}
                  {field.type === 'entry' && field.entryKindId && (
                    <span className="text-[10px] text-[var(--ink-muted)]">
                      {kindsById.get(field.entryKindId)?.name}
                    </span>
                  )}
                </div>
              </div>
              {renderFieldInput(field)}
            </div>
          );
        })}
      </div>
      {renderAddFieldFooter()}
    </div>
  );
}

