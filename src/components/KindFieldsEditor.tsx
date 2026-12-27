import React from 'react';
import type { EntrySnapshot, Kind, KindField } from '../types/chronicle';
import { formatReference } from '../engine/normalize';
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
}: KindFieldsEditorProps) {
  const activeFields = kind.fields.filter((f) => !f.archived);

  if (activeFields.length === 0) {
    return (
      <p className="text-xs text-[var(--ink-muted)]">
        No custom fields configured for {kind.name}. You can add fields in Studio → Kinds.
      </p>
    );
  }

  const renderFieldInput = (field: KindField) => {
    const val = values[field.id] ?? '';

    if (field.type === 'choice' && field.choices.length > 0) {
      if (field.choices.length <= 7) {
        return (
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
          </div>
        );
      }

      const choiceOptions: SearchableSelectOption[] = field.choices.map((c) => ({
        value: c.value,
        label: c.label ? `${c.value} (${c.label})` : c.value,
        keywords: c.label ? [c.value, c.label] : [c.value],
      }));

      return (
        <SearchableOptionSelect
          options={choiceOptions}
          value={val}
          onChange={(nextVal) => onChangeValue(field.id, nextVal)}
          placeholder={`— Select ${field.label.toLowerCase()} —`}
          searchPlaceholder={`Search ${field.label.toLowerCase()}...`}
          ariaLabel={field.label}
        />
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

  return (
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
  );
}
