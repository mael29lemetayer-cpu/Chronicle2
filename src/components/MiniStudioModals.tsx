import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  GitMerge,
  Link2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Kind,
  KindField,
  KindPreset,
  LineStyle,
  OrganicIntent,
  RelationCardinality,
  RelationPreset,
  RelationType,
  RoleName,
  Story,
} from '../types/chronicle';
import {
  KIND_PRESETS,
  RELATION_PRESETS,
  SUGGESTED_SIGILS,
  defaultSheetLayout,
  validateSigil,
} from '../templates/builtinTemplates';
import { createId, normalizePhrase } from '../engine/normalize';
import { buildRelationFromPreset, type OrganicActions } from '../utils/organicResolver';
import {
  buildKindFromMiniStudio,
  convertKindFieldType,
  createKindFieldFromQuickInput,
  getFieldQuickKind,
  moveActiveFieldOrder,
  parseFieldChoicesText,
  partitionKindFields,
  type QuickFieldKind,
} from '../utils/schemaFieldHelpers';
import { AVAILABLE_KIND_ICONS, KindIcon } from './KindIcon';
import { ModalSheet } from './UiPrimitives';

const PALETTE = [
  '#059669',
  '#0D9488',
  '#4F46E5',
  '#2563EB',
  '#0284C7',
  '#7C3AED',
  '#D97706',
  '#EA580C',
  '#E11D48',
  '#DC2626',
  '#16A34A',
  '#64748B',
];

export interface MiniRelationSaveOptions {
  isNew: boolean;
  bindRole?: RoleName | null;
  addToAtlasLocations?: boolean;
  saveAsPreset?: boolean;
  presetIntent?: OrganicIntent;
}

interface MiniRelationEditorModalProps {
  open: boolean;
  onClose: () => void;
  story: Story;
  kinds: Kind[];
  existingRelations: RelationType[];
  userRelationPresets?: RelationPreset[];
  /** Existing relation to edit/expand, OR null when creating new */
  initialRelation?: RelationType | null;
  /** Optional preset to seed a new relation from */
  initialPreset?: RelationPreset | null;
  /** Optional custom name seed (e.g. from unrecognized verb in Console/Capture) */
  initialName?: string;
  /** Optional source/target kind IDs being linked right now */
  contextSourceKindId?: string | null;
  contextTargetKindId?: string | null;
  contextIntent?: OrganicIntent;
  title?: string;
  submitLabel?: string;
  organicActions?: OrganicActions;
  onAfterDelete?: (relId: string) => void;
  onAfterMerge?: (sourceRelId: string, targetRelId: string) => void;
  onSave: (rel: RelationType, opts: MiniRelationSaveOptions) => void;
}

function makeBlankRelationDraft(
  storyId: string,
  existingRelations: RelationType[],
  name = '',
  sourceKindId?: string | null,
  targetKindId?: string | null,
): RelationType {
  const cleanName = name.trim();
  const baseCode =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'custom_relation';
  const existingCodes = new Set(existingRelations.map((r) => r.code));
  let code = baseCode;
  let n = 2;
  while (existingCodes.has(code)) {
    code = `${baseCode}_${n++}`;
  }
  return {
    id: createId('rel'),
    storyId,
    code,
    name: cleanName,
    reverseName: cleanName,
    directed: true,
    color: '#059669',
    lineStyle: 'solid',
    allowedSourceKindIds: sourceKindId ? [sourceKindId] : [],
    allowedTargetKindIds: targetKindId ? [targetKindId] : [],
    phrases: cleanName ? [cleanName] : [],
    cardinality: 'many',
    exclusiveSet: null,
    hierarchy: false,
    identity: false,
    sheetSection: true,
    sheetHeading: cleanName ? cleanName.charAt(0).toUpperCase() + cleanName.slice(1) : 'Connections',
    sheetReverseHeading: cleanName ? `Incoming: ${cleanName}` : 'Connections',
    showOnMap: true,
    showOnCapture: true,
    groupInLibrary: false,
    captureLabel: cleanName ? `${cleanName}...` : 'Link...',
    roleLabel: 'Role',
    rolePresets: [],
    aiHint: '',
    archived: false,
  };
}

export function MiniRelationEditorModal({
  open,
  onClose,
  story,
  kinds,
  existingRelations,
  userRelationPresets = [],
  initialRelation = null,
  initialPreset = null,
  initialName = '',
  contextSourceKindId = null,
  contextTargetKindId = null,
  contextIntent = 'general',
  title,
  submitLabel,
  organicActions,
  onAfterDelete,
  onAfterMerge,
  onSave,
}: MiniRelationEditorModalProps) {
  const isNew = !initialRelation;
  const allPresets = useMemo(
    () => [...userRelationPresets, ...RELATION_PRESETS],
    [userRelationPresets],
  );

  const [draft, setDraft] = useState<RelationType>(() => {
    if (initialRelation) {
      return {
        ...initialRelation,
        phrases: [...initialRelation.phrases],
        allowedSourceKindIds: [...initialRelation.allowedSourceKindIds],
        allowedTargetKindIds: [...initialRelation.allowedTargetKindIds],
        rolePresets: [...(initialRelation.rolePresets ?? [])],
      };
    }
    if (initialPreset) {
      return buildRelationFromPreset(initialPreset, story.id, existingRelations, {
        sourceKindId: contextSourceKindId,
        targetKindId: contextTargetKindId,
        scopeToKinds: true,
      });
    }
    return makeBlankRelationDraft(
      story.id,
      existingRelations,
      initialName,
      contextSourceKindId,
      contextTargetKindId,
    );
  });

  const [phrasesText, setPhrasesText] = useState(() => draft.phrases.join(', '));
  const [bindRole, setBindRole] = useState<RoleName | ''>(() => {
    if (initialRelation) {
      const entries = Object.entries(story.roleMap) as Array<[RoleName, string | null]>;
      const found = entries.find(([, id]) => id === initialRelation.id);
      return found ? found[0] : '';
    }
    return initialPreset?.roleHint ?? '';
  });
  const [addToAtlasLocations, setAddToAtlasLocations] = useState<boolean>(() => {
    if (initialRelation) {
      return (story.atlasSettings?.locationRelationIds ?? []).includes(initialRelation.id);
    }
    return Boolean(
      initialPreset?.atlasLocationHint ||
        contextIntent === 'location_containment' ||
        contextIntent === 'location_presence',
    );
  });
  const [saveAsPreset, setSaveAsPreset] = useState(false);
  const [showPresetDrawer, setShowPresetDrawer] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showManageRel, setShowManageRel] = useState(false);
  const [mergeTargetRelId, setMergeTargetRelId] = useState('');
  const [deleteRelConfirm, setDeleteRelConfirm] = useState(false);
  const [deleteReassignRelId, setDeleteReassignRelId] = useState('');

  const otherActiveRelations = useMemo(
    () =>
      existingRelations.filter(
        (r) => !r.archived && r.id !== initialRelation?.id,
      ),
    [existingRelations, initialRelation?.id],
  );

  const relUsageCount = useMemo(
    () =>
      initialRelation && organicActions
        ? organicActions.getRelationUsageCount(initialRelation.id)
        : 0,
    [initialRelation, organicActions],
  );

  const applyPresetToDraft = (preset: RelationPreset) => {
    const built = buildRelationFromPreset(preset, story.id, existingRelations, {
      sourceKindId: contextSourceKindId,
      targetKindId: contextTargetKindId,
      scopeToKinds: true,
    });
    setDraft(built);
    setPhrasesText(built.phrases.join(', '));
    setBindRole(preset.roleHint ?? '');
    setAddToAtlasLocations(Boolean(preset.atlasLocationHint));
    setShowPresetDrawer(false);
  };

  const resetToBlank = () => {
    const blank = makeBlankRelationDraft(
      story.id,
      existingRelations,
      '',
      contextSourceKindId,
      contextTargetKindId,
    );
    setDraft(blank);
    setPhrasesText('');
    setBindRole('');
    setAddToAtlasLocations(false);
  };

  const toggleKindIn = (field: 'allowedSourceKindIds' | 'allowedTargetKindIds', kindId: string) => {
    setDraft((prev) => {
      const list = prev[field];
      const next = list.includes(kindId)
        ? list.filter((id) => id !== kindId)
        : [...list, kindId];
      return { ...prev, [field]: next };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draft.name.trim();
    if (!cleanName) return;
    const parsedPhrases = phrasesText
      .split(',')
      .map((s) => normalizePhrase(s))
      .filter(Boolean);
    const finalPhrases = parsedPhrases.length > 0 ? parsedPhrases : [cleanName];
    const cleanCode =
      draft.code.trim() ||
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') ||
      `rel_${Date.now()}`;

    const finalRel: RelationType = {
      ...draft,
      name: cleanName,
      reverseName: draft.directed ? draft.reverseName.trim() || cleanName : cleanName,
      code: cleanCode,
      phrases: Array.from(new Set(finalPhrases)),
      sheetHeading:
        draft.sheetHeading.trim() || cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
      sheetReverseHeading: draft.directed
        ? draft.sheetReverseHeading.trim() ||
          (draft.reverseName.trim()
            ? draft.reverseName.trim().charAt(0).toUpperCase() + draft.reverseName.trim().slice(1)
            : `Incoming: ${cleanName}`)
        : draft.sheetHeading.trim() || cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
      captureLabel: draft.captureLabel.trim() || `${cleanName}...`,
    };

    onSave(finalRel, {
      isNew,
      bindRole: bindRole || null,
      addToAtlasLocations,
      saveAsPreset,
      presetIntent: contextIntent,
    });
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={title ?? (isNew ? 'Design Relation (Mini-Studio)' : `Edit "${initialRelation?.name}"`)}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
        <p className="text-xs text-[var(--muted)] -mt-1">
          Same customization as Studio — scoped cleanly without leaving your flow.
        </p>
        {/* Optional preset switcher when creating new */}
        {isNew && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Start from Blank or load a Relation Preset</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={resetToBlank}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Reset Blank
                </button>
                <button
                  type="button"
                  onClick={() => setShowPresetDrawer((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                >
                  Presets ({allPresets.length})
                  {showPresetDrawer ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>
            {showPresetDrawer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 max-h-44 overflow-y-auto">
                {allPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPresetToDraft(p)}
                    className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-left hover:border-[var(--accent)] cursor-pointer"
                  >
                    <span
                      className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.relation.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)] truncate">
                        {p.label}
                        {!p.builtIn && (
                          <span className="ml-1 text-[10px] font-normal text-[var(--accent)]">
                            (Yours)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] line-clamp-1">
                        {p.description}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Core Name & Reverse Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--ink)]">Relation Name *</span>
            <input
              type="text"
              required
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. located in, situated in, member of"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--ink)]">
              Reverse Label {draft.directed ? '' : '(same — mutual)'}
            </span>
            <input
              type="text"
              disabled={!draft.directed}
              value={draft.directed ? draft.reverseName : draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, reverseName: e.target.value }))}
              placeholder="e.g. contains, members, hosts"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        {/* Phrases */}
        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--ink)]">
            Console &amp; Formula Phrases (comma-separated)
          </span>
          <input
            type="text"
            value={phrasesText}
            onChange={(e) => setPhrasesText(e.target.value)}
            placeholder="e.g. located in, in, inside, situated in"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
          />
        </label>

        {/* Allowed Kinds (Organic Scope) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink)]">Source Kinds</span>
              <span className="text-[10px] text-[var(--ink-muted)]">
                {draft.allowedSourceKindIds.length === 0 ? 'Any kind' : `${draft.allowedSourceKindIds.length} selected`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {kinds.map((k) => {
                const active = draft.allowedSourceKindIds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => toggleKindIn('allowedSourceKindIds', k.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="font-mono-code font-bold" style={{ color: k.color }}>
                      {k.sigil}
                    </span>
                    {k.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink)]">Target Kinds</span>
              <span className="text-[10px] text-[var(--ink-muted)]">
                {draft.allowedTargetKindIds.length === 0 ? 'Any kind' : `${draft.allowedTargetKindIds.length} selected`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {kinds.map((k) => {
                const active = draft.allowedTargetKindIds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => toggleKindIn('allowedTargetKindIds', k.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="font-mono-code font-bold" style={{ color: k.color }}>
                      {k.sigil}
                    </span>
                    {k.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Color & Style + Direction/Behavior */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, color: hex }))}
                aria-label={`Color ${hex}`}
                className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                  draft.color === hex
                    ? 'border-[var(--ink)] scale-110'
                    : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
            {(['solid', 'dashed', 'dotted'] as LineStyle[]).map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, lineStyle: style }))}
                className={`rounded-md px-2 py-1 capitalize cursor-pointer ${
                  draft.lineStyle === style
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-2xs'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {style}
              </button>
            ))}
          </div>
        </div>

        {/* Behavior Switches */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.directed}
              onChange={(e) => setDraft((p) => ({ ...p, directed: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            <span>One-way (A → B)</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.hierarchy}
              onChange={(e) => setDraft((p) => ({ ...p, hierarchy: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            <span>Hierarchy / Nesting</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.groupInLibrary)}
              onChange={(e) => setDraft((p) => ({ ...p, groupInLibrary: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            <span>Group in Library</span>
          </label>
        </div>

        {/* Advanced Options (Cardinality, Role Map, Atlas, Save as Preset) */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Role Map, Cardinality &amp; Atlas bindings
          </button>

          {showAdvanced && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--ink)]">Cardinality</span>
                  <select
                    value={draft.cardinality}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        cardinality: e.target.value as RelationCardinality,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="many">Many-to-many (no auto-replace)</option>
                    <option value="one_per_source">One active target per source (e.g. location)</option>
                    <option value="one_per_target">One active source per target (e.g. item owner)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--ink)]">Bind to Story Role</span>
                  <select
                    value={bindRole}
                    onChange={(e) => setBindRole(e.target.value as RoleName | '')}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                  >
                    <option value="">None (regular relation)</option>
                    <option value="location">Location role</option>
                    <option value="membership">Membership / Group role</option>
                    <option value="ownership">Ownership role</option>
                    <option value="participation">Event participation role</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={addToAtlasLocations}
                  onChange={(e) => setAddToAtlasLocations(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Track in Atlas Map (occupants &amp; chapter journeys)</span>
              </label>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={saveAsPreset}
              onChange={(e) => setSaveAsPreset(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Also save as my reusable Relation Preset (available in all stories)</span>
          </label>
        </div>

        {/* Manage existing relation (Merge / Archive / Delete) */}
        {!isNew && initialRelation && organicActions && (
          <div className="pt-2 border-t border-[var(--border)]/70 space-y-2">
            <button
              type="button"
              onClick={() => setShowManageRel((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              {showManageRel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>
                Manage relation (Merge, Archive, Delete) ·{' '}
                <span className="font-mono text-[11px]">
                  {relUsageCount} {relUsageCount === 1 ? 'link' : 'links'}
                </span>
              </span>
            </button>

            {showManageRel && (
              <div
                ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-3 text-xs"
              >
                {/* Merge into another relation */}
                {otherActiveRelations.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-medium text-[var(--ink)]">
                      Merge into another relation
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      Moves all {relUsageCount} logged links and keeps &ldquo;{initialRelation.name}&rdquo; as a recognized phrase on the target relation.
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label="Merge target relation"
                        value={mergeTargetRelId}
                        onChange={(e) => setMergeTargetRelId(e.target.value)}
                        className="flex-1 min-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                      >
                        <option value="">Select target relation…</option>
                        {otherActiveRelations.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!mergeTargetRelId}
                        onClick={() => {
                          if (!mergeTargetRelId) return;
                          organicActions.mergeRelationInline(initialRelation.id, mergeTargetRelId);
                          onAfterMerge?.(initialRelation.id, mergeTargetRelId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        Merge
                      </button>
                    </div>
                  </div>
                )}

                {/* Archive or Permanently Delete */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]/70">
                  <button
                    type="button"
                    onClick={() => {
                      organicActions.archiveRelationInline(initialRelation.id, null);
                      onAfterDelete?.(initialRelation.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5 text-[var(--muted)]" />
                    Archive relation
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteRelConfirm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete permanently…
                  </button>
                </div>

                {deleteRelConfirm && (
                  <div className="rounded-lg border border-[var(--danger)]/35 bg-[var(--surface)] p-2.5 space-y-2">
                    <p className="text-[11px] text-[var(--ink)]">
                      {relUsageCount > 0
                        ? `This relation is used in ${relUsageCount} log statements. Optionally reassign them before deleting:`
                        : `Permanently delete “${initialRelation.name}”? (You can still Undo immediately.)`}
                    </p>
                    {relUsageCount > 0 && otherActiveRelations.length > 0 && (
                      <select
                        aria-label="Reassign links before deleting relation"
                        value={deleteReassignRelId}
                        onChange={(e) => setDeleteReassignRelId(e.target.value)}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)]"
                      >
                        <option value="">Delete without reassigning links</option>
                        {otherActiveRelations.map((r) => (
                          <option key={r.id} value={r.id}>
                            Reassign links to “{r.name}”
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDeleteRelConfirm(false)}
                        className="rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          organicActions.deleteRelationInline(
                            initialRelation.id,
                            deleteReassignRelId || null,
                          );
                          onAfterDelete?.(initialRelation.id);
                          onClose();
                        }}
                        className="rounded-md bg-[var(--danger)] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!draft.name.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {submitLabel ?? (isNew ? 'Create & Apply' : 'Save Relation')}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}

interface MiniKindEditorModalProps {
  open: boolean;
  onClose: () => void;
  storyId: string;
  existingKinds: Kind[];
  userKindPresets?: KindPreset[];
  /** Existing kind to update, OR null/undefined when creating a new kind */
  initialKind?: Kind | null;
  initialSigil?: string;
  initialName?: string;
  organicActions?: OrganicActions;
  onAfterDuplicate?: (duplicated: Kind) => void;
  onAfterDelete?: (kindId: string) => void;
  onSave: (kind: Kind) => void;
}

function formatLadderChoices(field: KindField): string {
  return field.choices
    .map((c) => (c.label && c.label !== c.value ? `${c.value}:${c.label}` : c.value))
    .join(', ');
}

export function MiniKindEditorModal({
  open,
  onClose,
  storyId,
  existingKinds,
  userKindPresets = [],
  initialKind = null,
  initialSigil = '',
  initialName = '',
  organicActions,
  onAfterDuplicate,
  onAfterDelete,
  onSave,
}: MiniKindEditorModalProps) {
  const isEditing = Boolean(initialKind);
  const usedSigils = useMemo(
    () => existingKinds.filter((k) => k.id !== initialKind?.id).map((k) => k.sigil),
    [existingKinds, initialKind?.id],
  );
  const firstFreeSigil = useMemo(
    () =>
      initialKind?.sigil ??
      (initialSigil && !validateSigil(initialSigil, usedSigils) ? initialSigil : null) ??
      SUGGESTED_SIGILS.find((s) => !usedSigils.includes(s)) ??
      '&',
    [initialKind?.sigil, initialSigil, usedSigils],
  );

  // Blank Kind first when creating; pre-populated when editing an existing Kind
  const [name, setName] = useState(initialKind?.name ?? initialName);
  const [plural, setPlural] = useState(
    initialKind?.plural ?? (initialName ? `${initialName}s` : ''),
  );
  const [sigil, setSigil] = useState(firstFreeSigil);
  const [color, setColor] = useState(initialKind?.color ?? '#4F46E5');
  const [icon, setIcon] = useState(initialKind?.icon ?? 'Sparkles');
  const [isLocation, setIsLocation] = useState(Boolean(initialKind?.isLocation));
  const [isGroup, setIsGroup] = useState(Boolean(initialKind?.isGroup));
  const [isTimeline, setIsTimeline] = useState(Boolean(initialKind?.isTimeline));
  const [fields, setFields] = useState<KindField[]>(() =>
    (initialKind?.fields ?? []).map((f) => ({
      ...f,
      choices: f.choices.map((c) => ({ ...c })),
    })),
  );
  const [statusFieldId, setStatusFieldId] = useState<string | null>(
    initialKind?.statusFieldId ?? null,
  );
  const [summaryFieldId, setSummaryFieldId] = useState<string | null>(
    initialKind?.summaryFieldId ?? null,
  );
  const [librarySubtitleFieldId, setLibrarySubtitleFieldId] = useState<string | null>(
    initialKind?.librarySubtitleFieldId ?? null,
  );
  const [inactiveValues, setInactiveValues] = useState<string[]>(
    () => [...(initialKind?.inactiveValues ?? [])],
  );
  const [roleOptions, setRoleOptions] = useState<string[]>(
    () => [...(initialKind?.roleOptions ?? [])],
  );
  const [showPresets, setShowPresets] = useState(false);
  const [showFieldsBuilder, setShowFieldsBuilder] = useState(
    () => isEditing || (initialKind?.fields?.length ?? 0) > 0,
  );
  const [showArchivedFields, setShowArchivedFields] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editingChoicesText, setEditingChoicesText] = useState('');
  const [convertedFieldHint, setConvertedFieldHint] = useState<string | null>(null);
  const [showManageKind, setShowManageKind] = useState(false);
  const [deleteKindConfirm, setDeleteKindConfirm] = useState(false);
  const [deleteReassignKindId, setDeleteReassignKindId] = useState('');
  const [draftFieldLabel, setDraftFieldLabel] = useState('');
  const [draftFieldKind, setDraftFieldKind] = useState<QuickFieldKind>('text');
  const [draftFieldChoices, setDraftFieldChoices] = useState('');
  const [draftFieldDirection, setDraftFieldDirection] = useState<'lowest_first' | 'highest_first'>(
    'lowest_first',
  );
  const [draftFieldTargetKindId, setDraftFieldTargetKindId] = useState<string>(
    () =>
      existingKinds.find((k) => k.id !== initialKind?.id)?.id ?? existingKinds[0]?.id ?? '',
  );

  const otherKinds = useMemo(
    () => existingKinds.filter((k) => k.id !== initialKind?.id),
    [existingKinds, initialKind?.id],
  );
  const kindUsageCount = useMemo(
    () =>
      initialKind && organicActions
        ? organicActions.getKindUsageCount(initialKind.id)
        : 0,
    [initialKind, organicActions],
  );

  const { activeFields, archivedFields } = useMemo(
    () => partitionKindFields(fields),
    [fields],
  );

  const sigilError = validateSigil(sigil, usedSigils);

  const applyKindPreset = (preset: KindPreset) => {
    setName(preset.kind.name);
    setPlural(preset.kind.plural);
    if (!initialSigil && !validateSigil(preset.kind.sigil, usedSigils)) {
      setSigil(preset.kind.sigil);
    }
    setColor(preset.kind.color);
    setIcon(preset.kind.icon);
    setIsLocation(Boolean(preset.kind.isLocation));
    setIsGroup(preset.kind.isGroup);
    setIsTimeline(preset.kind.isTimeline);
    const clonedFields = (preset.kind.fields ?? [])
      .filter((f) => !f.archived)
      .map((f) => ({
        ...f,
        choices: f.choices.map((c) => ({ ...c })),
      }));
    setFields(clonedFields);
    setStatusFieldId(preset.kind.statusFieldId ?? null);
    setSummaryFieldId(preset.kind.summaryFieldId ?? null);
    setLibrarySubtitleFieldId(preset.kind.librarySubtitleFieldId ?? null);
    setInactiveValues([...(preset.kind.inactiveValues ?? [])]);
    setRoleOptions([...(preset.kind.roleOptions ?? [])]);
    if (clonedFields.length > 0) {
      setShowFieldsBuilder(true);
    }
    setShowPresets(false);
  };

  const handleAddDraftField = () => {
    if (!draftFieldLabel.trim()) return;
    const nextField = createKindFieldFromQuickInput(
      {
        label: draftFieldLabel,
        quickKind: draftFieldKind,
        choicesText: draftFieldChoices,
        direction: draftFieldDirection,
        entryKindId: draftFieldKind === 'entry' ? draftFieldTargetKindId || null : null,
      },
      fields,
    );
    setFields((prev) => [...prev, nextField]);
    setDraftFieldLabel('');
    setDraftFieldChoices('');
  };

  const handleRemoveDraftField = (fieldId: string) => {
    setFields((prev) => prev.filter((f) => f.id !== fieldId));
    if (editingFieldId === fieldId) setEditingFieldId(null);
    if (statusFieldId === fieldId) setStatusFieldId(null);
    if (summaryFieldId === fieldId) setSummaryFieldId(null);
    if (librarySubtitleFieldId === fieldId) setLibrarySubtitleFieldId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || sigilError) return;
    const savedKind = buildKindFromMiniStudio(initialKind, {
      storyId,
      name: cleanName,
      plural,
      sigil,
      color,
      icon,
      isLocation,
      isGroup,
      isTimeline,
      fields,
      statusFieldId,
      summaryFieldId,
      librarySubtitleFieldId,
      inactiveValues,
      roleOptions,
      sortFallback: existingKinds.length,
      defaultSheetLayout: defaultSheetLayout(isGroup, isTimeline),
    });
    onSave(savedKind);
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit “${initialKind?.name}” (Mini-Studio)` : 'New Kind (Mini-Studio)'}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <p className="text-xs text-[var(--muted)] -mt-1">
            {isEditing
              ? 'Update this kind’s details, fields, ladders, or cross-kind links without leaving your flow.'
              : 'Create a kind right here — optionally add starter fields, ladders, or cross-kind links.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs font-medium text-[var(--ink)]">Kind Name *</span>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!plural || plural === `${name}s`) {
                    setPlural(e.target.value ? `${e.target.value}s` : '');
                  }
                }}
                placeholder="e.g. Location, Pathway, Artifact, Guild"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--ink)]">Sigil *</span>
              <input
                type="text"
                maxLength={1}
                value={sigil}
                onChange={(e) => setSigil(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-center font-mono-code text-base font-bold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
              {sigilError && <p className="text-[11px] text-[var(--danger)]">{sigilError}</p>}
            </label>
          </div>

          {/* Behavior toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={isLocation}
                onChange={(e) => setIsLocation(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>Place / Map</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={isGroup}
                onChange={(e) => setIsGroup(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Group / Faction</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={isTimeline}
                onChange={(e) => setIsTimeline(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <Link2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Timeline Event</span>
            </label>
          </div>

          {/* Color & Icon */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                    color === hex ? 'border-[var(--ink)] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {AVAILABLE_KIND_ICONS.slice(0, 12).map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  aria-label={`Select icon ${ic}`}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    icon === ic
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                  }`}
                >
                  <KindIcon name={ic} className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          {/* Fields, Ladders & Cross-Kind Links (Full Add, Inline Edit, Archive, Delete) */}
          <div className="pt-2 border-t border-[var(--border)]/70 space-y-2">
            <button
              type="button"
              onClick={() => setShowFieldsBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
            >
              {showFieldsBuilder ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--muted)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" />
              )}
              <span>
                Fields, Ladders &amp; Cross-Kind Links
                {activeFields.length > 0
                  ? ` (${activeFields.length}${archivedFields.length > 0 ? ` · ${archivedFields.length} archived` : ''})`
                  : isEditing
                    ? ' (0 active)'
                    : ' (optional)'}
              </span>
            </button>

            {showFieldsBuilder && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-2.5 text-xs">
                {activeFields.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {activeFields.map((f, idx) => {
                      const isEditingField = editingFieldId === f.id;
                      const targetKind = f.entryKindId
                        ? existingKinds.find((k) => k.id === f.entryKindId)
                        : null;
                      return (
                        <div
                          key={f.id}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-semibold text-[var(--ink)]">{f.label}</span>
                              <span className="ml-1.5 font-mono text-[10px] text-[var(--muted)]">
                                {f.ordered
                                  ? `ladder (${f.choices.length} steps)`
                                  : f.type === 'entry'
                                    ? `link → ${targetKind ? `${targetKind.sigil} ${targetKind.name}` : 'any kind'}`
                                    : f.type}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  setFields((prev) => moveActiveFieldOrder(prev, f.id, -1))
                                }
                                aria-label={`Move ${f.label} up`}
                                className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === activeFields.length - 1}
                                onClick={() =>
                                  setFields((prev) => moveActiveFieldOrder(prev, f.id, 1))
                                }
                                aria-label={`Move ${f.label} down`}
                                className="rounded p-1 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditingField) {
                                    setEditingFieldId(null);
                                    setConvertedFieldHint(null);
                                  } else {
                                    setEditingFieldId(f.id);
                                    setEditingChoicesText(formatLadderChoices(f));
                                    setConvertedFieldHint(null);
                                  }
                                }}
                                aria-label={`Edit field ${f.label}`}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--canvas)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                {isEditingField ? 'Done' : 'Edit'}
                              </button>
                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingField) setEditingFieldId(null);
                                    setFields((prev) =>
                                      prev.map((item) =>
                                        item.id === f.id ? { ...item, archived: true } : item,
                                      ),
                                    );
                                  }}
                                  title="Hide field from forms (reversible)"
                                  className="rounded px-1.5 py-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                                >
                                  Archive
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftField(f.id)}
                                title="Delete field permanently"
                                aria-label={`Remove field ${f.label}`}
                                className="rounded p-1 text-[var(--muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditingField && (
                            <div className="border-t border-[var(--border)] pt-2 space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={f.label}
                                  onChange={(e) =>
                                    setFields((prev) =>
                                      prev.map((item) =>
                                        item.id === f.id
                                          ? { ...item, label: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                  placeholder="Field label"
                                  className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                                />
                                <select
                                  aria-label={`Field type for ${f.label}`}
                                  value={getFieldQuickKind(f)}
                                  onChange={(e) => {
                                    const nextKind = e.target.value as QuickFieldKind;
                                    const loggedValues =
                                      (nextKind === 'choice' || nextKind === 'ladder') &&
                                      initialKind &&
                                      organicActions
                                        ? organicActions.getLoggedFieldValues(initialKind.id, f.id)
                                        : [];
                                    const converted = convertKindFieldType(f, nextKind, {
                                      existingLoggedValues: loggedValues,
                                      entryKindId:
                                        nextKind === 'entry'
                                          ? f.entryKindId ??
                                            existingKinds.find((k) => k.id !== initialKind?.id)
                                              ?.id ??
                                            null
                                          : null,
                                    });
                                    setFields((prev) =>
                                      prev.map((item) => (item.id === f.id ? converted : item)),
                                    );
                                    if (nextKind === 'choice' || nextKind === 'ladder') {
                                      setEditingChoicesText(formatLadderChoices(converted));
                                      setConvertedFieldHint(
                                        loggedValues.length > 0
                                          ? `Auto-collected ${loggedValues.length} previously logged ${loggedValues.length === 1 ? 'value' : 'values'}`
                                          : null,
                                      );
                                    } else {
                                      setConvertedFieldHint(null);
                                    }
                                  }}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)]"
                                >
                                  <option value="text">Type: Text</option>
                                  <option value="number">Type: Number</option>
                                  <option value="choice">Type: Choices</option>
                                  <option value="ladder">Type: Ordered Ladder</option>
                                  <option value="entry">Type: Cross-Kind Link</option>
                                  <option value="list">Type: List</option>
                                  <option value="date">Type: Date</option>
                                </select>
                              </div>
                              {convertedFieldHint && (
                                <p className="text-[11px] font-medium text-[var(--accent)]">
                                  {convertedFieldHint}
                                </p>
                              )}
                              {f.type === 'entry' && (
                                <select
                                  aria-label={`Target kind for ${f.label}`}
                                  value={f.entryKindId ?? ''}
                                  onChange={(e) =>
                                    setFields((prev) =>
                                      prev.map((item) =>
                                        item.id === f.id
                                          ? { ...item, entryKindId: e.target.value || null }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)]"
                                >
                                  <option value="">Any kind</option>
                                  {existingKinds.map((k) => (
                                    <option key={k.id} value={k.id}>
                                      {k.sigil} {k.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {f.type === 'choice' && (
                                <div className="space-y-1.5">
                                  <input
                                    type="text"
                                    value={editingChoicesText}
                                    onChange={(e) => {
                                      setEditingChoicesText(e.target.value);
                                      setFields((prev) =>
                                        prev.map((item) =>
                                          item.id === f.id
                                            ? {
                                                ...item,
                                                choices: parseFieldChoicesText(e.target.value),
                                              }
                                            : item,
                                        ),
                                      );
                                    }}
                                    placeholder="Choices comma-separated (optional value:Label)"
                                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink)] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={f.ordered}
                                        onChange={(e) =>
                                          setFields((prev) =>
                                            prev.map((item) =>
                                              item.id === f.id
                                                ? { ...item, ordered: e.target.checked }
                                                : item,
                                            ),
                                          )
                                        }
                                        className="accent-[var(--accent)]"
                                      />
                                      Ordered ladder
                                    </label>
                                    {f.ordered && (
                                      <select
                                        value={f.direction ?? 'lowest_first'}
                                        onChange={(e) =>
                                          setFields((prev) =>
                                            prev.map((item) =>
                                              item.id === f.id
                                                ? {
                                                    ...item,
                                                    direction: e.target.value as
                                                      | 'lowest_first'
                                                      | 'highest_first',
                                                  }
                                                : item,
                                            ),
                                          )
                                        }
                                        className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[11px] text-[var(--ink)]"
                                      >
                                        <option value="lowest_first">Low → High</option>
                                        <option value="highest_first">High → Low</option>
                                      </select>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['text', 'Text'],
                      ['number', 'Number'],
                      ['choice', 'Choices'],
                      ['ladder', 'Ordered Ladder'],
                      ['entry', 'Cross-Kind Link'],
                      ['list', 'List'],
                    ] as Array<[QuickFieldKind, string]>
                  ).map(([qk, label]) => (
                    <button
                      key={qk}
                      type="button"
                      onClick={() => {
                        setDraftFieldKind(qk);
                        if (qk === 'entry' && !draftFieldTargetKindId && existingKinds.length > 0) {
                          setDraftFieldTargetKindId(
                            existingKinds.find((k) => k.id !== initialKind?.id)?.id ??
                              existingKinds[0].id,
                          );
                        }
                      }}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        draftFieldKind === qk
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <input
                    type="text"
                    value={draftFieldLabel}
                    onChange={(e) => setDraftFieldLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDraftField();
                      }
                    }}
                    placeholder={
                      draftFieldKind === 'ladder'
                        ? 'Ladder name (e.g. Sequence, Realm)...'
                        : draftFieldKind === 'entry'
                          ? 'Link label (e.g. Pathway, Home Base)...'
                          : 'Field name (e.g. Status, Bounty)...'
                    }
                    className="flex-1 min-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    disabled={!draftFieldLabel.trim()}
                    onClick={handleAddDraftField}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                </div>

                {(draftFieldKind === 'choice' || draftFieldKind === 'ladder') && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={draftFieldChoices}
                      onChange={(e) => setDraftFieldChoices(e.target.value)}
                      placeholder={
                        draftFieldKind === 'ladder'
                          ? 'Steps comma-separated (e.g. Seq 9, Seq 8, Seq 7)'
                          : 'Choices comma-separated (e.g. Alive, Missing, Dead)'
                      }
                      className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    {draftFieldKind === 'ladder' && (
                      <select
                        value={draftFieldDirection}
                        onChange={(e) =>
                          setDraftFieldDirection(
                            e.target.value as 'lowest_first' | 'highest_first',
                          )
                        }
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] text-[var(--ink)]"
                      >
                        <option value="lowest_first">Low → High</option>
                        <option value="highest_first">High → Low</option>
                      </select>
                    )}
                  </div>
                )}

                {draftFieldKind === 'entry' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[var(--muted)]">Points to kind:</span>
                    <select
                      value={draftFieldTargetKindId}
                      onChange={(e) => setDraftFieldTargetKindId(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)]"
                    >
                      <option value="">Any kind</option>
                      {existingKinds.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.sigil} {k.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {archivedFields.length > 0 && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowArchivedFields((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1">
                        {showArchivedFields ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                        Archived fields ({archivedFields.length})
                      </span>
                    </button>
                    {showArchivedFields && (
                      <div className="border-t border-[var(--border)] p-2 flex flex-col gap-1">
                        {archivedFields.map((f) => (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-2 rounded border border-dashed border-[var(--border)] px-2 py-1"
                          >
                            <span className="text-[11px] text-[var(--muted)] line-through truncate">
                              {f.label}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setFields((prev) =>
                                    prev.map((item) =>
                                      item.id === f.id ? { ...item, archived: false } : item,
                                    ),
                                  )
                                }
                                className="rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                Restore
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftField(f.id)}
                                aria-label={`Delete archived field ${f.label}`}
                                className="rounded border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--danger)] cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Manage existing Kind (Duplicate / Delete) */}
          {isEditing && initialKind && organicActions && (
            <div className="pt-2 border-t border-[var(--border)]/70 space-y-2">
              <button
                type="button"
                onClick={() => setShowManageKind((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showManageKind ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>
                  Manage kind (Duplicate, Delete) ·{' '}
                  <span className="font-mono text-[11px]">
                    {kindUsageCount} {kindUsageCount === 1 ? 'entry' : 'entries'}
                  </span>
                </span>
              </button>

              {showManageKind && (
                <div
                  ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                  className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const copy = organicActions.duplicateKindInline(initialKind.id);
                        if (copy) {
                          onAfterDuplicate?.(copy);
                          onClose();
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplicate Kind
                    </button>
                    {otherKinds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDeleteKindConfirm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Kind…
                      </button>
                    )}
                  </div>

                  {deleteKindConfirm && (
                    <div className="rounded-lg border border-[var(--danger)]/35 bg-[var(--surface)] p-2.5 space-y-2">
                      <p className="text-[11px] text-[var(--ink)]">
                        {kindUsageCount > 0
                          ? `${kindUsageCount} ${kindUsageCount === 1 ? 'entry uses' : 'entries use'} “${initialKind.name}”. Reassign them to another kind or move them to the 30-day Bin:`
                          : `Delete “${initialKind.name}”? (Moved safely to the 30-day Bin with instant Undo.)`}
                      </p>
                      {kindUsageCount > 0 && otherKinds.length > 0 && (
                        <select
                          aria-label="Reassign entries before deleting kind"
                          value={deleteReassignKindId}
                          onChange={(e) => setDeleteReassignKindId(e.target.value)}
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)]"
                        >
                          <option value="">Move kind &amp; {kindUsageCount} entries to 30-day Bin</option>
                          {otherKinds.map((k) => (
                            <option key={k.id} value={k.id}>
                              Reassign {kindUsageCount} entries to {k.sigil} {k.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDeleteKindConfirm(false)}
                          className="rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            organicActions.deleteKindInline(
                              initialKind.id,
                              deleteReassignKindId || null,
                            );
                            onAfterDelete?.(initialKind.id);
                            onClose();
                          }}
                          className="rounded-md bg-[var(--danger)] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Collapsible Optional Presets (creation only) */}
          {!isEditing && (
            <div className="pt-2 border-t border-[var(--border)]/70">
              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPresets ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Or load from a Kind Preset ({userKindPresets.length + KIND_PRESETS.length})
              </button>
              {showPresets && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {[...userKindPresets, ...KIND_PRESETS].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyKindPreset(p)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <span className="font-mono-code font-bold" style={{ color: p.kind.color }}>
                        {p.kind.sigil}
                      </span>
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || Boolean(sigilError)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {isEditing ? 'Save Kind' : 'Create Kind'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
