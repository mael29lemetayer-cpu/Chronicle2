import React, { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type {
  Entry,
  Kind,
  KindField,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatReference, quoteString } from '../engine/normalize';
import {
  SearchableOptionSelect,
  type SearchableSelectOption as SelectOption,
} from './SearchablePickers';

function formatValueToken(raw: string): string {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9._-]+$/.test(trimmed)) return trimmed;
  return quoteString(trimmed);
}

interface InlineFieldEditorProps {
  story: Story;
  entry: Entry;
  kind: Kind;
  field: KindField;
  currentValue: string;
  entries: Entry[];
  kindsById: Map<string, Kind>;
  defaultChapter: UnitNumber;
  onRunQuickFormula: (script: string, chapter: UnitNumber) => void;
  onClose: () => void;
}

export function InlineFieldEditor({
  story,
  entry,
  kind,
  field,
  currentValue,
  entries,
  kindsById,
  defaultChapter,
  onRunQuickFormula,
  onClose,
}: InlineFieldEditorProps) {
  const [value, setValue] = useState<string>(field.type === 'list' ? '' : currentValue);
  const [entryTargetId, setEntryTargetId] = useState<string>(() => {
    if (field.type !== 'entry') return '';
    const match = entries.find(
      (e) =>
        e.storyId === story.id &&
        e.deletedAt === null &&
        (!field.entryKindId || e.kindId === field.entryKindId) &&
        e.name.toLowerCase() === currentValue.toLowerCase(),
    );
    return match?.id ?? '';
  });
  const [chapter, setChapter] = useState<string>(String(defaultChapter));

  const choiceOptions = useMemo<SelectOption[]>(
    () =>
      field.choices.map((c) => ({
        value: c.value,
        label: c.label || c.value,
        sublabel: c.label && c.label !== c.value ? c.value : undefined,
      })),
    [field.choices],
  );

  const entryOptions = useMemo<SelectOption[]>(() => {
    if (field.type !== 'entry') return [];
    return entries
      .filter(
        (e) =>
          e.storyId === story.id &&
          e.deletedAt === null &&
          e.id !== entry.id &&
          (!field.entryKindId || e.kindId === field.entryKindId),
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
  }, [entries, entry.id, field.entryKindId, field.type, kindsById, story.id]);

  const handleSave = () => {
    const srcRef = formatReference(kind.sigil, entry.name);
    const parsedCh = Number(chapter);
    const ch = Number.isFinite(parsedCh) && parsedCh >= 0 ? parsedCh : defaultChapter;

    if (field.type === 'entry') {
      const target = entries.find((e) => e.id === entryTargetId);
      if (!target) return;
      const targetKind = kindsById.get(target.kindId);
      const tgtRef = formatReference(targetKind?.sigil ?? '', target.name);
      onRunQuickFormula(`${srcRef}.${field.id} = ${tgtRef}`, ch);
      onClose();
      return;
    }

    const trimmed = value.trim();
    if (!trimmed) return;
    if (field.type === 'list') {
      onRunQuickFormula(`${srcRef}.${field.id} += ${formatValueToken(trimmed)}`, ch);
    } else {
      onRunQuickFormula(`${srcRef}.${field.id} = ${formatValueToken(trimmed)}`, ch);
    }
    onClose();
  };

  return (
    <div
      className="mt-2 pt-2 border-t border-[var(--border)] space-y-2"
      data-testid={`inline-field-editor-${field.id}`}
    >
      {field.type === 'choice' && choiceOptions.length > 0 ? (
        <SearchableOptionSelect
          value={value}
          onChange={setValue}
          options={choiceOptions}
          placeholder={`Pick ${field.label}…`}
          searchPlaceholder={`Search ${field.label}…`}
          ariaLabel={`Edit ${field.label}`}
        />
      ) : field.type === 'entry' ? (
        <SearchableOptionSelect
          value={entryTargetId}
          onChange={setEntryTargetId}
          options={entryOptions}
          placeholder={`Pick ${field.label}…`}
          searchPlaceholder={`Search ${field.label}…`}
          ariaLabel={`Edit ${field.label}`}
        />
      ) : (
        <input
          type={field.type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            } else if (e.key === 'Escape') {
              onClose();
            }
          }}
          placeholder={
            field.type === 'list' ? `Add item to ${field.label}…` : `Set ${field.label}…`
          }
          aria-label={`Edit ${field.label}`}
          autoFocus
          className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <label className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
            <span>{story.vocabulary.unitShort}</span>
            <input
              type="number"
              step="any"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              aria-label="Chapter number"
              className="w-16 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono-code text-[var(--ink)]"
            />
          </label>
          <button
            type="button"
            onClick={() => setChapter(chapter === '0' ? String(defaultChapter) : '0')}
            title="Toggle between prologue/baseline (Ch 0) and current chapter"
            className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px] font-mono-code text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            {chapter === '0' ? `${story.vocabulary.unitShort} ${defaultChapter}` : `${story.vocabulary.unitShort} 0`}
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer inline-flex items-center gap-1"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={field.type === 'entry' ? !entryTargetId : !value.trim()}
            className="px-2.5 py-1 rounded text-xs font-medium bg-[var(--accent)] text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
          >
            <Check className="w-3 h-3" />
            {field.type === 'list' ? 'Add' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface InlineRelationAdderProps {
  story: Story;
  entry: Entry;
  kind: Kind;
  rel: RelationType;
  direction: 'out' | 'in';
  entries: Entry[];
  kindsById: Map<string, Kind>;
  defaultChapter: UnitNumber;
  onRunQuickFormula: (script: string, chapter: UnitNumber) => void;
  onClose: () => void;
}

export function InlineRelationAdder({
  story,
  entry,
  kind,
  rel,
  direction,
  entries,
  kindsById,
  defaultChapter,
  onRunQuickFormula,
  onClose,
}: InlineRelationAdderProps) {
  const [targetId, setTargetId] = useState('');
  const [role, setRole] = useState('');
  const [suspected, setSuspected] = useState(false);
  const [chapter, setChapter] = useState(String(defaultChapter));

  const targetOptions = useMemo<SelectOption[]>(() => {
    const allowedKinds =
      direction === 'out'
        ? rel.allowedTargetKindIds
        : rel.directed
          ? rel.allowedSourceKindIds
          : rel.allowedTargetKindIds;
    return entries
      .filter(
        (e) =>
          e.storyId === story.id &&
          e.deletedAt === null &&
          e.id !== entry.id &&
          (allowedKinds.length === 0 || allowedKinds.includes(e.kindId)),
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
  }, [direction, entries, entry.id, kindsById, rel, story.id]);

  const handleSave = () => {
    const target = entries.find((e) => e.id === targetId);
    if (!target) return;
    const targetKind = kindsById.get(target.kindId);
    const srcRef = formatReference(kind.sigil, entry.name);
    const tgtRef = formatReference(targetKind?.sigil ?? '', target.name);
    const phrase = rel.phrases[0] || rel.name;
    const parsedCh = Number(chapter);
    const ch = Number.isFinite(parsedCh) && parsedCh >= 0 ? parsedCh : defaultChapter;
    const base =
      direction === 'out' || !rel.directed
        ? `${srcRef} ${phrase} ${tgtRef}`
        : `${tgtRef} ${phrase} ${srcRef}`;
    const withRole = role.trim() ? `${base} as ${quoteString(role.trim())}` : base;
    const formula = suspected ? `maybe ${withRole}` : withRole;
    onRunQuickFormula(formula, ch);
    onClose();
  };

  return (
    <div
      className="p-2.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--canvas)] space-y-2"
      data-testid={`inline-relation-adder-${rel.id}-${direction}`}
    >
      <SearchableOptionSelect
        value={targetId}
        onChange={setTargetId}
        options={targetOptions}
        placeholder="Pick entry to link…"
        searchPlaceholder="Search entries…"
        ariaLabel={`Pick entry for ${rel.name}`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && targetId) {
              e.preventDefault();
              handleSave();
            } else if (e.key === 'Escape') {
              onClose();
            }
          }}
          placeholder={rel.roleLabel ? `${rel.roleLabel} (optional)` : 'Role / note (optional)'}
          aria-label="Link role"
          className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
        />
        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
          <span>{story.vocabulary.unitShort}</span>
          <input
            type="number"
            step="any"
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && targetId) {
                e.preventDefault();
                handleSave();
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            aria-label="Chapter number"
            className="w-16 px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono-code text-[var(--ink)]"
          />
        </label>
      </div>
      {rel.rolePresets && rel.rolePresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {rel.rolePresets.slice(0, 6).map((preset) => {
            const active = role.trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setRole(active ? '' : preset)}
                className={`px-2 py-0.5 rounded-md border text-[10.5px] transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        {story.features.theories ? (
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={suspected}
              onChange={(e) => setSuspected(e.target.checked)}
              className="rounded border-[var(--border)] accent-[var(--accent)]"
            />
            <span>Theory (maybe)</span>
          </label>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!targetId}
            className="px-2.5 py-1 rounded text-xs font-medium bg-[var(--accent)] text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            Link
          </button>
        </div>
      </div>
    </div>
  );
}

interface QuickAnyRelationAdderProps {
  story: Story;
  entry: Entry;
  kind: Kind;
  relationTypes: RelationType[];
  entries: Entry[];
  kindsById: Map<string, Kind>;
  defaultChapter: UnitNumber;
  onRunQuickFormula: (script: string, chapter: UnitNumber) => void;
  onClose: () => void;
}

export function QuickAnyRelationAdder({
  story,
  entry,
  kind,
  relationTypes,
  entries,
  kindsById,
  defaultChapter,
  onRunQuickFormula,
  onClose,
}: QuickAnyRelationAdderProps) {
  const usableRels = useMemo(
    () =>
      relationTypes.filter(
        (r) =>
          !r.archived &&
          !r.identity &&
          (r.allowedSourceKindIds.length === 0 ||
            r.allowedSourceKindIds.includes(kind.id) ||
            !r.directed ||
            r.allowedTargetKindIds.length === 0 ||
            r.allowedTargetKindIds.includes(kind.id)),
      ),
    [kind.id, relationTypes],
  );

  const [relId, setRelId] = useState<string>(usableRels[0]?.id ?? '');
  const selectedRel = usableRels.find((r) => r.id === relId) ?? usableRels[0];
  const direction: 'out' | 'in' = useMemo(() => {
    if (!selectedRel) return 'out';
    if (
      selectedRel.allowedSourceKindIds.length === 0 ||
      selectedRel.allowedSourceKindIds.includes(kind.id)
    ) {
      return 'out';
    }
    return 'in';
  }, [kind.id, selectedRel]);

  const relOptions = useMemo<SelectOption[]>(
    () =>
      usableRels.map((r) => ({
        value: r.id,
        label: r.name,
        sublabel: r.directed ? `→ ${r.reverseName}` : '↔ mutual',
        color: r.color,
      })),
    [usableRels],
  );

  if (!selectedRel) {
    return (
      <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-xs text-[var(--ink-muted)]">
        No relations available for {kind.name}.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface)] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--ink)]">Add link for {entry.name}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close add link form"
          className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <SearchableOptionSelect
        value={selectedRel.id}
        onChange={setRelId}
        options={relOptions}
        placeholder="Choose relation…"
        searchPlaceholder="Search relations…"
        ariaLabel="Choose relation"
      />
      <InlineRelationAdder
        story={story}
        entry={entry}
        kind={kind}
        rel={selectedRel}
        direction={direction}
        entries={entries}
        kindsById={kindsById}
        defaultChapter={defaultChapter}
        onRunQuickFormula={onRunQuickFormula}
        onClose={onClose}
      />
    </div>
  );
}
