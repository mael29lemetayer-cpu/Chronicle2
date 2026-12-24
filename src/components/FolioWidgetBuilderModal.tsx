/**
 * Visual No-Code Widget & Multi-Connection Query Builder for Chronicle Folio.
 * 100% Schema-Agnostic: dynamically builds all pickers from the active story's live Kinds,
 * typed Fields, Relations, Roles, Entries, and Arcs using Chronicle's searchable comboboxes.
 */
import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  FileText,
  Grid3x3,
  Hash,
  LineChart,
  PieChart,
  Plus,
  Table2,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  FolioDimensionKind,
  FolioDimensionSpec,
  FolioLedgerColumn,
  FolioMetricKind,
  FolioMetricSpec,
  FolioWidget,
  FolioWidgetType,
  SchemaConnectionRule,
  SchemaFieldOperator,
  SchemaFieldRule,
  SchemaQuerySpec,
} from '../types/chronicle';
import { createId, formatUnitLabel } from '../engine/normalize';
import {
  buildDefaultLedgerColumns,
  DEFAULT_SCHEMA_QUERY,
  evaluateSchemaQuery,
  getStoryAllActiveFields,
  type FolioEngineContext,
} from '../utils/folioEngine';
import { EntryCombobox, type ComboItem } from './EntryCombobox';
import { SearchableOptionSelect } from './SearchablePickers';

interface FolioWidgetBuilderModalProps {
  open: boolean;
  ctx: FolioEngineContext;
  initialWidget?: FolioWidget | null;
  onSave: (widget: FolioWidget) => void;
  onClose: () => void;
}

const WIDGET_TYPE_OPTIONS: Array<{
  type: FolioWidgetType;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { type: 'donut', label: 'Donut Chart', desc: 'Proportional breakdown', icon: <PieChart className="w-4 h-4" /> },
  { type: 'pie', label: 'Pie Chart', desc: 'Classic filled slices', icon: <PieChart className="w-4 h-4" /> },
  { type: 'hbar', label: 'Horizontal Bars', desc: 'Ranked category bars', icon: <BarChart3 className="w-4 h-4" /> },
  { type: 'bar', label: 'Vertical Bars', desc: 'Column / stacked bars', icon: <BarChart3 className="w-4 h-4" /> },
  { type: 'ledger', label: 'Custom Ledger', desc: 'Dynamic fields & links table', icon: <Table2 className="w-4 h-4" /> },
  { type: 'evolution', label: 'Chapter Graph', desc: 'Growth & metrics over time', icon: <LineChart className="w-4 h-4" /> },
  { type: 'matrix', label: 'Cross-Tab Matrix', desc: '2D intersection heatmap', icon: <Grid3x3 className="w-4 h-4" /> },
  { type: 'leaderboard', label: 'Leaderboard', desc: 'Top ranked entries', icon: <Trophy className="w-4 h-4" /> },
  { type: 'kpi', label: 'KPI Strip', desc: 'Headline counters', icon: <Hash className="w-4 h-4" /> },
  { type: 'note', label: 'Dossier Note', desc: 'Section notes & theories', icon: <FileText className="w-4 h-4" /> },
];

export function FolioWidgetBuilderModal({
  open,
  ctx,
  initialWidget,
  onSave,
  onClose,
}: FolioWidgetBuilderModalProps) {
  const activeRels = useMemo(
    () => ctx.relationTypes.filter((r) => !r.archived),
    [ctx.relationTypes],
  );
  const kindsById = useMemo(() => new Map(ctx.kinds.map((k) => [k.id, k])), [ctx.kinds]);

  const [draft, setDraft] = useState<FolioWidget>(() => {
    if (initialWidget) return structuredClone(initialWidget);
    const primaryKind = ctx.kinds[0];
    return {
      id: createId('fw'),
      type: 'donut',
      title: primaryKind ? `${primaryKind.plural} Breakdown` : 'Custom Chart',
      subtitle: '',
      width: 'half',
      chapterPin: null,
      query: { ...DEFAULT_SCHEMA_QUERY },
      groupBy: { type: 'kind' },
      metric: { type: 'count' },
      limit: 10,
    };
  });

  // Reset when modal opens with a different widget
  React.useEffect(() => {
    if (!open) return;
    if (initialWidget) {
      setDraft(structuredClone(initialWidget));
    } else {
      setDraft({
        id: createId('fw'),
        type: 'donut',
        title: 'Custom Chart',
        subtitle: '',
        width: 'half',
        chapterPin: null,
        query: { ...DEFAULT_SCHEMA_QUERY },
        groupBy: { type: 'kind' },
        metric: { type: 'count' },
        limit: 10,
      });
    }
  }, [open, initialWidget]);

  // Allow closing modal with Escape key
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const comboItems: ComboItem[] = useMemo(() => {
    const visible = evaluateSchemaQuery(DEFAULT_SCHEMA_QUERY, ctx, draft.chapterPin ?? undefined);
    return visible.snapshots.map((s) => ({
      id: s.entry.id,
      name: s.name,
      aliases: s.aliases.map((a) => a.name),
      kindId: s.kind.id,
      kindName: s.kind.name,
      sigil: s.kind.sigil,
      color: s.kind.color,
      degree: (visible.tables.activeByEntry.get(s.entry.id) ?? []).length,
    }));
  }, [ctx, draft.chapterPin]);

  const availableFields = useMemo(
    () => getStoryAllActiveFields(ctx.kinds, draft.query.kindIds),
    [ctx.kinds, draft.query.kindIds],
  );

  const liveMatchCount = useMemo(() => {
    if (!open || draft.type === 'note') return 0;
    return evaluateSchemaQuery(draft.query, ctx, draft.chapterPin ?? undefined).snapshots.length;
  }, [open, draft.type, draft.query, draft.chapterPin, ctx]);

  if (!open) return null;

  const patchQuery = (patch: Partial<SchemaQuerySpec>) =>
    setDraft((prev) => ({ ...prev, query: { ...prev.query, ...patch } }));

  const addFieldRule = () => {
    const first = availableFields[0];
    if (!first) return;
    const rule: SchemaFieldRule = {
      id: createId('fr'),
      fieldId: first.field.id,
      operator: first.field.type === 'number' ? 'gte' : 'contains',
      value: '',
    };
    patchQuery({ fieldRules: [...draft.query.fieldRules, rule] });
  };

  const addConnectionRule = () => {
    const rule: SchemaConnectionRule = {
      id: createId('cr'),
      relationTypeId: activeRels[0]?.id ?? null,
      direction: 'any',
      targetEntryIds: [],
      targetKindIds: [],
      role: '',
      state: 'active',
      certainty: 'any',
      hops: 1,
      negate: false,
    };
    patchQuery({ connectionRules: [...draft.query.connectionRules, rule] });
  };

  const renderDimensionPicker = (
    label: string,
    value: FolioDimensionSpec | undefined,
    onChange: (next: FolioDimensionSpec | undefined) => void,
    allowNone = false,
  ) => {
    const currentType = value?.type ?? (allowNone ? '' : 'kind');
    return (
      <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
        <div className="text-[11px] font-semibold text-[var(--ink)]">{label}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={currentType}
            onChange={(e) => {
              const t = e.target.value as FolioDimensionKind | '';
              if (!t) {
                onChange(undefined);
                return;
              }
              if (t === 'field') {
                onChange({ type: 'field', fieldId: availableFields[0]?.field.id });
              } else if (t === 'relation') {
                onChange({ type: 'relation', relationTypeId: activeRels[0]?.id, direction: 'any' });
              } else {
                onChange({ type: t });
              }
            }}
            aria-label={label}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none"
          >
            {allowNone && <option value="">None</option>}
            <option value="kind">Entry Kind</option>
            <option value="status">Status</option>
            <option value="first_seen_arc">First-Seen {ctx.story.vocabulary.arcSingular}</option>
            {availableFields.length > 0 && <option value="field">Custom Field…</option>}
            {activeRels.length > 0 && <option value="relation">Connected via Relation…</option>}
          </select>

          {value?.type === 'field' && (
            <SearchableOptionSelect
              value={value.fieldId ?? ''}
              onChange={(fid) => onChange({ ...value, fieldId: fid })}
              placeholder="Pick field…"
              searchPlaceholder="Search fields…"
              ariaLabel={`${label} field`}
              options={availableFields.map(({ kind, field }) => ({
                value: field.id,
                label: `${field.label} (${kind.name})`,
                color: kind.color,
              }))}
            />
          )}

          {value?.type === 'relation' && (
            <SearchableOptionSelect
              value={value.relationTypeId ?? ''}
              onChange={(rid) => onChange({ ...value, relationTypeId: rid })}
              placeholder="Any relation"
              searchPlaceholder="Search relations…"
              ariaLabel={`${label} relation`}
              options={activeRels.map((r) => ({
                value: r.id,
                label: r.sheetHeading || r.name,
                color: r.color,
              }))}
            />
          )}
        </div>
      </div>
    );
  };

  const needsGroupBy =
    draft.type === 'pie' ||
    draft.type === 'donut' ||
    draft.type === 'bar' ||
    draft.type === 'hbar' ||
    draft.type === 'matrix';

  const needsMetric =
    draft.type === 'pie' ||
    draft.type === 'donut' ||
    draft.type === 'bar' ||
    draft.type === 'hbar' ||
    draft.type === 'leaderboard' ||
    draft.type === 'kpi';

  const handleSave = () => {
    const finalWidget: FolioWidget = {
      ...draft,
      title: draft.title.trim() || 'Untitled Widget',
      ledgerColumns:
        draft.type === 'ledger' && (!draft.ledgerColumns || draft.ledgerColumns.length === 0)
          ? buildDefaultLedgerColumns(ctx.kinds, ctx.relationTypes, draft.query.kindIds)
          : draft.ledgerColumns,
    };
    onSave(finalWidget);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 backdrop-blur-xs p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={initialWidget ? 'Edit Folio widget' : 'Create Folio widget'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 sm:px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--ink)]">
              {initialWidget ? 'Customize Widget' : 'Create Chart, Graph or Ledger'}
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Build from any Kind, custom Field, or multiple chained Relations in your story.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close widget builder"
            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* 1. Visualization Type */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--ink)]">1. Visualization Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {WIDGET_TYPE_OPTIONS.map((opt) => {
                const active = draft.type === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        type: opt.type,
                        width:
                          opt.type === 'ledger' || opt.type === 'matrix' || opt.type === 'kpi'
                            ? 'full'
                            : prev.width,
                        ledgerColumns:
                          opt.type === 'ledger' && !prev.ledgerColumns
                            ? buildDefaultLedgerColumns(ctx.kinds, ctx.relationTypes, prev.query.kindIds)
                            : prev.ledgerColumns,
                      }))
                    }
                    className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--canvas)]/50 text-[var(--ink)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {opt.icon}
                    <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                    <span className="text-[10px] text-[var(--ink-muted)] leading-tight">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Title, Width & Chapter Snapshot Pin */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1">
              <label htmlFor="folio-widget-title" className="text-xs font-semibold text-[var(--ink)]">
                Title
              </label>
              <input
                id="folio-widget-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Active Members by Faction"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-[var(--ink)]">Width</label>
              <div className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
                {(['half', 'full'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, width: w }))}
                    className={`rounded-md py-1 font-medium capitalize cursor-pointer ${
                      draft.width === w
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor="folio-chapter-pin" className="text-xs font-semibold text-[var(--ink)]">
                Chapter Pin (optional)
              </label>
              <input
                id="folio-chapter-pin"
                type="number"
                min={0}
                value={draft.chapterPin ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    chapterPin: e.target.value === '' ? null : Number(e.target.value),
                  }))
                }
                placeholder={`Live (${formatUnitLabel(ctx.story.vocabulary.unitShort, ctx.story.viewChapter)})`}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] font-mono tabular-nums outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {draft.type === 'note' ? (
            <div className="space-y-1.5">
              <label htmlFor="folio-note-text" className="text-xs font-semibold text-[var(--ink)]">
                Note Content
              </label>
              <textarea
                id="folio-note-text"
                rows={5}
                value={draft.noteText ?? ''}
                onChange={(e) => setDraft((p) => ({ ...p, noteText: e.target.value }))}
                placeholder="Write theories, archive context, or commentary for this board…"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          ) : (
            <>
              {/* 3. Data Source & Filters (100% Schema-Driven) */}
              <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    2. Data Scope & Filters
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[var(--ink-muted)]">Match rules:</span>
                    <select
                      value={draft.query.combinator}
                      onChange={(e) =>
                        patchQuery({ combinator: e.target.value as 'all' | 'any' })
                      }
                      aria-label="Filter rule combinator"
                      className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--ink)]"
                    >
                      <option value="all">ALL rules (AND)</option>
                      <option value="any">ANY rule (OR)</option>
                    </select>
                  </div>
                </div>

                {/* Kinds multi-toggle */}
                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Include Kinds (leave all unselected to include every Kind):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ctx.kinds.map((k) => {
                      const active = draft.query.kindIds.includes(k.id);
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? draft.query.kindIds.filter((id) => id !== k.id)
                              : [...draft.query.kindIds, k.id];
                            patchQuery({ kindIds: next });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <span className="font-mono" style={{ color: k.color }}>
                            {k.sigil}
                          </span>
                          {k.plural}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Status, Certainty, Arc & Search row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={draft.query.statusFilter}
                    onChange={(e) =>
                      patchQuery({
                        statusFilter: e.target.value as 'all' | 'active' | 'inactive',
                      })
                    }
                    aria-label="Status filter"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="all">Status: All</option>
                    <option value="active">Active only</option>
                    <option value="inactive">Inactive only</option>
                  </select>

                  <select
                    value={draft.query.certaintyFilter}
                    onChange={(e) =>
                      patchQuery({
                        certaintyFilter: e.target.value as 'all' | 'confirmed' | 'suspected',
                      })
                    }
                    aria-label="Certainty filter"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="all">Certainty: All</option>
                    <option value="confirmed">Confirmed only</option>
                    <option value="suspected">Theories only</option>
                  </select>

                  <select
                    value={draft.query.arcId ?? ''}
                    onChange={(e) => patchQuery({ arcId: e.target.value || null })}
                    aria-label="Arc filter"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="">All {ctx.story.vocabulary.arcPlural}</option>
                    {ctx.index.arcs.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={draft.query.searchText ?? ''}
                    onChange={(e) => patchQuery({ searchText: e.target.value })}
                    placeholder="Text contains…"
                    aria-label="Query search text"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {/* Custom Field Filter Rules */}
                <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--ink)]">
                      Field Filters ({draft.query.fieldRules.length})
                    </span>
                    {availableFields.length > 0 && (
                      <button
                        type="button"
                        onClick={addFieldRule}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add Field Rule
                      </button>
                    )}
                  </div>
                  {draft.query.fieldRules.map((rule, idx) => {
                    const fMatch = availableFields.find((f) => f.field.id === rule.fieldId);
                    const fieldObj = fMatch?.field;
                    return (
                      <div
                        key={rule.id}
                        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2"
                      >
                        <div className="w-full sm:w-40">
                          <SearchableOptionSelect
                            value={rule.fieldId}
                            onChange={(fid) => {
                              const next = draft.query.fieldRules.slice();
                              next[idx] = { ...rule, fieldId: fid, value: '', targetEntryId: undefined };
                              patchQuery({ fieldRules: next });
                            }}
                            placeholder="Field…"
                            searchPlaceholder="Search fields…"
                            ariaLabel="Field rule field"
                            options={availableFields.map(({ kind, field }) => ({
                              value: field.id,
                              label: `${field.label} (${kind.name})`,
                              color: kind.color,
                            }))}
                          />
                        </div>
                        <select
                          value={rule.operator}
                          onChange={(e) => {
                            const next = draft.query.fieldRules.slice();
                            next[idx] = { ...rule, operator: e.target.value as SchemaFieldOperator };
                            patchQuery({ fieldRules: next });
                          }}
                          className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-xs text-[var(--ink)]"
                        >
                          <option value="contains">contains</option>
                          <option value="equals">equals</option>
                          <option value="not_equals">not equals</option>
                          <option value="gte">≥ (at least)</option>
                          <option value="lte">≤ (at most)</option>
                          <option value="is_set">is set</option>
                          <option value="is_empty">is empty</option>
                        </select>
                        {rule.operator !== 'is_set' && rule.operator !== 'is_empty' && (
                          fieldObj?.type === 'choice' && fieldObj.choices.length > 0 ? (
                            <select
                              value={rule.value ?? ''}
                              onChange={(e) => {
                                const next = draft.query.fieldRules.slice();
                                next[idx] = { ...rule, value: e.target.value };
                                patchQuery({ fieldRules: next });
                              }}
                              className="flex-1 min-w-[120px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-xs text-[var(--ink)]"
                            >
                              <option value="">Pick option…</option>
                              {fieldObj.choices.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label || c.value}
                                </option>
                              ))}
                            </select>
                          ) : fieldObj?.type === 'entry' ? (
                            <div className="flex-1 min-w-[160px]">
                              <EntryCombobox
                                items={
                                  fieldObj.entryKindId
                                    ? comboItems.filter((i) => i.kindId === fieldObj.entryKindId)
                                    : comboItems
                                }
                                value={rule.targetEntryId ?? null}
                                onSelect={(id) => {
                                  const picked = comboItems.find((i) => i.id === id);
                                  const next = draft.query.fieldRules.slice();
                                  next[idx] = {
                                    ...rule,
                                    targetEntryId: id ?? undefined,
                                    value: picked?.name ?? '',
                                  };
                                  patchQuery({ fieldRules: next });
                                }}
                                allLabel="Search entry…"
                                ariaLabel="Field target entry"
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={rule.value ?? ''}
                              onChange={(e) => {
                                const next = draft.query.fieldRules.slice();
                                next[idx] = { ...rule, value: e.target.value };
                                patchQuery({ fieldRules: next });
                              }}
                              placeholder="Value…"
                              className="flex-1 min-w-[110px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none"
                            />
                          )
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            patchQuery({
                              fieldRules: draft.query.fieldRules.filter((r) => r.id !== rule.id),
                            })
                          }
                          aria-label="Remove field rule"
                          className="p-1 text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Multi-Connection Rules (Chainable AND / OR / NOT with Searchable Pickers!) */}
                <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--ink)]">
                      Connection Rules ({draft.query.connectionRules.length}) — Chain multiple links
                    </span>
                    <button
                      type="button"
                      onClick={addConnectionRule}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add Connection Rule
                    </button>
                  </div>

                  {draft.query.connectionRules.map((rule, idx) => (
                    <div
                      key={rule.id}
                      className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = draft.query.connectionRules.slice();
                            next[idx] = { ...rule, negate: !rule.negate };
                            patchQuery({ connectionRules: next });
                          }}
                          className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            rule.negate
                              ? 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]'
                          }`}
                        >
                          {rule.negate ? 'NOT linked' : 'IS linked'}
                        </button>

                        <div className="w-44">
                          <SearchableOptionSelect
                            value={rule.relationTypeId ?? ''}
                            onChange={(rid) => {
                              const next = draft.query.connectionRules.slice();
                              next[idx] = { ...rule, relationTypeId: rid || null };
                              patchQuery({ connectionRules: next });
                            }}
                            placeholder="Any relation"
                            searchPlaceholder="Search relations…"
                            ariaLabel="Connection relation"
                            options={activeRels.map((r) => ({
                              value: r.id,
                              label: r.sheetHeading || r.name,
                              color: r.color,
                            }))}
                          />
                        </div>

                        <div className="flex-1 min-w-[180px]">
                          <EntryCombobox
                            items={comboItems}
                            value={rule.targetEntryIds[0] ?? null}
                            onSelect={(id) => {
                              const next = draft.query.connectionRules.slice();
                              next[idx] = { ...rule, targetEntryIds: id ? [id] : [] };
                              patchQuery({ connectionRules: next });
                            }}
                            allLabel="Any connected entry (or search…)"
                            ariaLabel="Connected target entry"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            patchQuery({
                              connectionRules: draft.query.connectionRules.filter(
                                (r) => r.id !== rule.id,
                              ),
                            })
                          }
                          aria-label="Remove connection rule"
                          className="p-1 text-[var(--ink-muted)] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <select
                          value={rule.targetKindIds[0] ?? ''}
                          onChange={(e) => {
                            const next = draft.query.connectionRules.slice();
                            next[idx] = {
                              ...rule,
                              targetKindIds: e.target.value ? [e.target.value] : [],
                            };
                            patchQuery({ connectionRules: next });
                          }}
                          className="rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)]"
                        >
                          <option value="">Target Kind: Any</option>
                          {ctx.kinds.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rule.state}
                          onChange={(e) => {
                            const next = draft.query.connectionRules.slice();
                            next[idx] = {
                              ...rule,
                              state: e.target.value as 'active' | 'past' | 'any',
                            };
                            patchQuery({ connectionRules: next });
                          }}
                          className="rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)]"
                        >
                          <option value="active">Active now</option>
                          <option value="past">Ended / Past</option>
                          <option value="any">Active or Past</option>
                        </select>
                        <select
                          value={rule.hops}
                          onChange={(e) => {
                            const next = draft.query.connectionRules.slice();
                            next[idx] = { ...rule, hops: Number(e.target.value) as 1 | 2 };
                            patchQuery({ connectionRules: next });
                          }}
                          className="rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)]"
                        >
                          <option value={1}>Direct (1 hop)</option>
                          <option value={2}>Up to 2 hops</option>
                        </select>
                        <input
                          type="text"
                          value={rule.role ?? ''}
                          onChange={(e) => {
                            const next = draft.query.connectionRules.slice();
                            next[idx] = { ...rule, role: e.target.value };
                            patchQuery({ connectionRules: next });
                          }}
                          placeholder="Role contains…"
                          className="w-32 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-[11px] text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Dimensions, Metric & Chart-Specific Settings */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  3. Chart Axes, Columns & Metric
                </div>

                {needsGroupBy &&
                  renderDimensionPicker(
                    draft.type === 'matrix' ? 'Row Dimension' : 'Group / Slice By',
                    draft.groupBy,
                    (next) => setDraft((p) => ({ ...p, groupBy: next })),
                  )}

                {(draft.type === 'bar' || draft.type === 'hbar' || draft.type === 'matrix') &&
                  renderDimensionPicker(
                    draft.type === 'matrix' ? 'Column Dimension' : 'Stack / Split By (optional)',
                    draft.secondaryGroupBy,
                    (next) => setDraft((p) => ({ ...p, secondaryGroupBy: next })),
                    draft.type !== 'matrix',
                  )}

                {draft.type === 'ledger' &&
                  renderDimensionPicker(
                    'Group Ledger Rows By (optional)',
                    draft.ledgerGroupBy ?? undefined,
                    (next) => setDraft((p) => ({ ...p, ledgerGroupBy: next ?? null })),
                    true,
                  )}

                {needsMetric && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--ink)]">
                        Metric to Measure
                      </label>
                      <select
                        value={draft.metric?.type ?? 'count'}
                        onChange={(e) => {
                          const t = e.target.value as FolioMetricKind;
                          setDraft((p) => ({
                            ...p,
                            metric: {
                              type: t,
                              fieldId: t.startsWith('field_')
                                ? p.metric?.fieldId ?? availableFields[0]?.field.id
                                : undefined,
                              relationTypeId:
                                t === 'relation_count'
                                  ? p.metric?.relationTypeId ?? activeRels[0]?.id
                                  : undefined,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                      >
                        <option value="count">Entry Count</option>
                        <option value="degree">Total Active Connections</option>
                        <option value="relation_count">Connections of Specific Relation</option>
                        <option value="appearances">Chapter Appearances</option>
                        {availableFields.length > 0 && (
                          <>
                            <option value="field_sum">Sum of Numeric/Ladder Field</option>
                            <option value="field_avg">Average of Numeric/Ladder Field</option>
                            <option value="field_max">Max of Numeric/Ladder Field</option>
                            <option value="field_min">Min of Numeric/Ladder Field</option>
                          </>
                        )}
                      </select>
                    </div>

                    {draft.metric?.type.startsWith('field_') && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--ink)]">Field</label>
                        <SearchableOptionSelect
                          value={draft.metric.fieldId ?? ''}
                          onChange={(fid) =>
                            setDraft((p) => ({
                              ...p,
                              metric: { ...(p.metric ?? { type: 'field_sum' }), fieldId: fid },
                            }))
                          }
                          placeholder="Pick numeric/ladder field…"
                          searchPlaceholder="Search fields…"
                          ariaLabel="Metric field"
                          options={availableFields.map(({ kind, field }) => ({
                            value: field.id,
                            label: `${field.label} (${kind.name})`,
                            color: kind.color,
                          }))}
                        />
                      </div>
                    )}

                    {draft.metric?.type === 'relation_count' && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--ink)]">Relation</label>
                        <SearchableOptionSelect
                          value={draft.metric.relationTypeId ?? ''}
                          onChange={(rid) =>
                            setDraft((p) => ({
                              ...p,
                              metric: { ...(p.metric ?? { type: 'relation_count' }), relationTypeId: rid },
                            }))
                          }
                          placeholder="Pick relation…"
                          searchPlaceholder="Search relations…"
                          ariaLabel="Metric relation"
                          options={activeRels.map((r) => ({
                            value: r.id,
                            label: r.sheetHeading || r.name,
                            color: r.color,
                          }))}
                        />
                      </div>
                    )}
                  </div>
                )}

                {draft.type === 'evolution' && (
                  <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
                    <label className="text-[11px] font-semibold text-[var(--ink)]">
                      Evolution Metric Over {ctx.story.vocabulary.unitPlural}
                    </label>
                    <select
                      value={draft.evolutionMode ?? 'cumulative_entries'}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          evolutionMode: e.target.value as FolioWidget['evolutionMode'],
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                    >
                      <option value="cumulative_entries">Cumulative Discovered Entries (by Kind)</option>
                      <option value="active_entries">Active (Non-Inactive) Entries Over Time</option>
                      <option value="links_to_targets">Active Connections to Specific Entries</option>
                      <option value="field_trajectory">Numeric / Ladder Field Trajectory</option>
                    </select>

                    {(draft.evolutionMode === 'links_to_targets' ||
                      draft.evolutionMode === 'field_trajectory') && (
                      <div className="space-y-2 pt-1">
                        {draft.evolutionMode === 'field_trajectory' && (
                          <SearchableOptionSelect
                            value={draft.evolutionFieldId ?? ''}
                            onChange={(fid) => setDraft((p) => ({ ...p, evolutionFieldId: fid }))}
                            placeholder="Pick tracked numeric or ladder field…"
                            searchPlaceholder="Search fields…"
                            ariaLabel="Evolution field"
                            options={availableFields.map(({ kind, field }) => ({
                              value: field.id,
                              label: `${field.label} (${kind.name})`,
                              color: kind.color,
                            }))}
                          />
                        )}
                        <EntryCombobox
                          items={comboItems}
                          value={null}
                          onSelect={(id) => {
                            if (!id) return;
                            const curr = draft.evolutionTargetIds ?? [];
                            if (!curr.includes(id)) {
                              setDraft((p) => ({ ...p, evolutionTargetIds: [...curr, id].slice(0, 6) }));
                            }
                          }}
                          allLabel="Add entry to track on graph…"
                          ariaLabel="Add tracked entry"
                        />
                        {(draft.evolutionTargetIds?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {draft.evolutionTargetIds!.map((id) => {
                              const ent = ctx.entries.find((e) => e.id === id);
                              const k = ent ? kindsById.get(ent.kindId) : undefined;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() =>
                                    setDraft((p) => ({
                                      ...p,
                                      evolutionTargetIds: (p.evolutionTargetIds ?? []).filter((x) => x !== id),
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:border-rose-400 cursor-pointer"
                                >
                                  <span style={{ color: k?.color }}>{k?.sigil}</span>
                                  {ent?.name ?? id}
                                  <X className="w-3 h-3 text-[var(--ink-muted)]" />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer with live match count */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-[var(--border)] bg-[var(--surface-2)]/60 px-4 sm:px-5 py-3">
          <div className="text-xs text-[var(--ink-muted)] font-mono tabular-nums truncate">
            {draft.type === 'note'
              ? 'Editorial note block'
              : `${liveMatchCount} matching ${liveMatchCount === 1 ? 'entry' : 'entries'} · ${formatUnitLabel(ctx.story.vocabulary.unitShort, draft.chapterPin ?? ctx.story.viewChapter)}`}
          </div>
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {initialWidget ? 'Save Changes' : 'Add to Board'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
