import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  Kind,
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
import { buildRelationFromPreset } from '../utils/organicResolver';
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
      <form onSubmit={handleSubmit} className="space-y-4">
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

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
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
  initialSigil?: string;
  initialName?: string;
  onSave: (kind: Kind) => void;
}

export function MiniKindEditorModal({
  open,
  onClose,
  storyId,
  existingKinds,
  userKindPresets = [],
  initialSigil = '',
  initialName = '',
  onSave,
}: MiniKindEditorModalProps) {
  const usedSigils = useMemo(() => existingKinds.map((k) => k.sigil), [existingKinds]);
  const firstFreeSigil = useMemo(
    () =>
      (initialSigil && !validateSigil(initialSigil, usedSigils) ? initialSigil : null) ??
      SUGGESTED_SIGILS.find((s) => !usedSigils.includes(s)) ??
      '&',
    [initialSigil, usedSigils],
  );

  // Blank Kind first (respects user preference to always start with Blank)
  const [name, setName] = useState(initialName);
  const [plural, setPlural] = useState(initialName ? `${initialName}s` : '');
  const [sigil, setSigil] = useState(firstFreeSigil);
  const [color, setColor] = useState('#4F46E5');
  const [icon, setIcon] = useState('Sparkles');
  const [isLocation, setIsLocation] = useState(false);
  const [isGroup, setIsGroup] = useState(false);
  const [isTimeline, setIsTimeline] = useState(false);
  const [showPresets, setShowPresets] = useState(false);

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
    setShowPresets(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || sigilError) return;
    const newKind: Kind = {
      id: createId('kind'),
      storyId,
      name: cleanName,
      plural: plural.trim() || `${cleanName}s`,
      icon,
      color,
      shape: isGroup ? 'hexagon' : isLocation ? 'square' : isTimeline ? 'diamond' : 'circle',
      sigil,
      nature: isGroup || isTimeline ? 'abstract' : 'physical',
      isGroup,
      linkable: true,
      isTimeline,
      isLocation,
      allowPortrait: true,
      showPortraitInLibrary: true,
      showPortraitOnMindmap: true,
      fields: [],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: null,
      inactiveValues: [],
      roleOptions: isGroup ? ['Leader', 'Member'] : [],
      captureLayout: ['note', 'describe'],
      sheetLayout: defaultSheetLayout(isGroup, isTimeline),
      peekLayout: [{ type: 'last_seen' }, { type: 'summary' }],
      aiHint: '',
      sort: existingKinds.length,
    };
    onSave(newKind);
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="New Kind (Mini-Studio)"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-[var(--muted)] -mt-1">
          Create a blank kind right here without losing what you typed.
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
              placeholder="e.g. Location, Race, Office, Book"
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

        {/* Collapsible Optional Presets */}
        <div className="pt-1 border-t border-[var(--border)]/70">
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

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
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
            Create Kind
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
