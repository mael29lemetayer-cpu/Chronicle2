import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellOff,
  Check,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Entry,
  Kind,
  OrganicIntent,
  RelationPreset,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import type { OrganicRelationResolution } from '../utils/organicResolver';
import { formatUnitLabel } from '../engine/normalize';
import { SearchableOptionSelect, type SearchableSelectOption } from './SearchablePickers';

export interface OrganicPairItem {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceKind: Kind | null;
  targetId: string;
  targetName: string;
  targetKind: Kind | null;
  subtitle?: string;
}

export interface OrganicSuggestionCardProps {
  story: Story;
  relationTypes: RelationType[];
  resolution: OrganicRelationResolution;
  headline: string;
  subtitle?: string;
  /** One or multiple source -> target pairs to link */
  items: OrganicPairItem[];
  /** Optional alternate target choices (e.g. outer territories when a pin sits inside nested regions) */
  nestedTargetOptions?: Array<{ entry: Entry; kind: Kind | null; active: boolean }>;
  onSelectNestedTarget?: (targetEntryId: string) => void;
  /** Optional previous parent entry when moving a pin from Territory A -> Territory B */
  previousTarget?: { entryId: string; name: string } | null;
  defaultChapter: UnitNumber;
  dismissKey?: string;
  /** Primary action: link selected items using an existing relation (optionally expanding kinds first) */
  onConfirmExisting: (params: {
    relation: RelationType;
    expandKinds: boolean;
    selectedItems: OrganicPairItem[];
    chapter: UnitNumber;
    rememberPreference: boolean;
    unlinkPreviousTargetId?: string | null;
  }) => void;
  /** Primary action: create relation directly from the recommended preset and link */
  onConfirmCreatePreset: (params: {
    preset: RelationPreset;
    selectedItems: OrganicPairItem[];
    chapter: UnitNumber;
    rememberPreference: boolean;
    unlinkPreviousTargetId?: string | null;
  }) => void;
  /** Open Mini-Studio modal pre-filled (either editing/expanding existing or customizing preset/blank) */
  onOpenMiniStudio: (params: {
    mode: 'preset' | 'expand' | 'blank';
    relation?: RelationType | null;
    preset?: RelationPreset | null;
    selectedItems: OrganicPairItem[];
    chapter: UnitNumber;
    rememberPreference: boolean;
    unlinkPreviousTargetId?: string | null;
  }) => void;
  onDismiss: () => void;
  onSilenceKey?: (key: string) => void;
  className?: string;
}

export function OrganicSuggestionCard({
  story,
  relationTypes,
  resolution,
  headline,
  subtitle,
  items,
  nestedTargetOptions,
  onSelectNestedTarget,
  previousTarget,
  defaultChapter,
  dismissKey,
  onConfirmExisting,
  onConfirmCreatePreset,
  onOpenMiniStudio,
  onDismiss,
  onSilenceKey,
  className = '',
}: OrganicSuggestionCardProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>(() => items.map((i) => i.id));
  const [chapterInput, setChapterInput] = useState<string>(String(defaultChapter));
  const [rememberPref, setRememberPref] = useState<boolean>(false);
  const [unlinkPrev, setUnlinkPrev] = useState<boolean>(Boolean(previousTarget));
  const [overrideRelId, setOverrideRelId] = useState<string>('');
  const [showRelPicker, setShowRelPicker] = useState<boolean>(false);

  // Sync checked items when items prop changes (e.g. user clicked a nested territory chip)
  useEffect(() => {
    setCheckedIds(items.map((i) => i.id));
  }, [items]);

  const activeRelations = useMemo(
    () => relationTypes.filter((r) => !r.archived),
    [relationTypes],
  );

  const selectedItems = useMemo(
    () => items.filter((i) => checkedIds.includes(i.id)),
    [items, checkedIds],
  );

  const parsedChapter: UnitNumber = useMemo(() => {
    const n = Number(chapterInput);
    return Number.isFinite(n) && n >= 0 ? n : defaultChapter;
  }, [chapterInput, defaultChapter]);

  const chosenExistingRel = useMemo(() => {
    if (overrideRelId) {
      return activeRelations.find((r) => r.id === overrideRelId) ?? null;
    }
    return resolution.recommendedRelation;
  }, [overrideRelId, activeRelations, resolution.recommendedRelation]);

  const effectiveMode: 'use_existing' | 'expand_existing' | 'create_preset' = useMemo(() => {
    if (overrideRelId && chosenExistingRel) {
      const cand = resolution.candidates.find((c) => c.rel.id === chosenExistingRel.id);
      return cand && !cand.compatible ? 'expand_existing' : 'use_existing';
    }
    return resolution.mode;
  }, [overrideRelId, chosenExistingRel, resolution.candidates, resolution.mode]);

  const relOptions = useMemo<SearchableSelectOption[]>(
    () =>
      activeRelations.map((r) => {
        const cand = resolution.candidates.find((c) => c.rel.id === r.id);
        return {
          value: r.id,
          label: r.name,
          color: r.color,
          sublabel: cand && !cand.compatible ? 'needs kind expansion' : r.directed ? 'A → B' : 'mutual',
          keywords: r.phrases,
        };
      }),
    [activeRelations, resolution.candidates],
  );

  const intentLabel: Record<OrganicIntent, string> = {
    location_containment: 'map containment',
    location_presence: 'location tracking',
    membership: 'group membership',
    ownership: 'ownership',
    adjacency: 'shared borders',
    participation: 'event participation',
    social: 'social links',
    general: 'links',
  };

  const handlePrimaryClick = () => {
    if (selectedItems.length === 0) return;
    const unlinkId = unlinkPrev && previousTarget ? previousTarget.entryId : null;
    if (effectiveMode === 'create_preset' || !chosenExistingRel) {
      onConfirmCreatePreset({
        preset: resolution.recommendedPreset,
        selectedItems,
        chapter: parsedChapter,
        rememberPreference: rememberPref,
        unlinkPreviousTargetId: unlinkId,
      });
    } else {
      onConfirmExisting({
        relation: chosenExistingRel,
        expandKinds: effectiveMode === 'expand_existing',
        selectedItems,
        chapter: parsedChapter,
        rememberPreference: rememberPref,
        unlinkPreviousTargetId: unlinkId,
      });
    }
  };

  const countLabel = selectedItems.length > 1 ? ` (${selectedItems.length})` : '';

  return (
    <div
      role="dialog"
      aria-label="Organic relation suggestion"
      data-organic-suggestion-card="true"
      className={`rounded-2xl border border-[var(--accent)]/45 bg-[var(--surface)]/98 shadow-xl backdrop-blur-md p-3.5 space-y-2.5 max-w-md w-full ${className}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--ink)] leading-snug">{headline}</div>
            {subtitle && (
              <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {dismissKey && onSilenceKey && (
            <button
              type="button"
              onClick={() => onSilenceKey(dismissKey)}
              title="Don't ask again for this action"
              aria-label="Don't ask again"
              className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--canvas)] cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss suggestion"
            className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--canvas)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Nested Parent Territories Selector (when pin sits inside nested territories) */}
      {nestedTargetOptions && nestedTargetOptions.length > 1 && onSelectNestedTarget && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Region:
          </span>
          {nestedTargetOptions.map((opt) => (
            <button
              key={opt.entry.id}
              type="button"
              onClick={() => onSelectNestedTarget(opt.entry.id)}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                opt.active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.entry.name}
            </button>
          ))}
        </div>
      )}

      {/* Multi-item Checklist (when drawing a territory around multiple pins/sub-territories) */}
      {items.length > 1 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--ink-muted)]">
              {selectedItems.length} of {items.length} selected
            </span>
            <button
              type="button"
              onClick={() =>
                setCheckedIds(
                  selectedItems.length === items.length ? [] : items.map((i) => i.id),
                )
              }
              className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
            >
              {selectedItems.length === items.length ? 'Deselect all' : 'Select all'}
            </button>
          </div>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {items.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setCheckedIds((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((x) => x !== item.id)
                          : [...prev, item.id],
                      )
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span className="truncate font-medium">
                    {item.sourceKind && (
                      <span
                        className="font-mono-code font-bold mr-1"
                        style={{ color: item.sourceKind.color }}
                      >
                        {item.sourceKind.sigil}
                      </span>
                    )}
                    {item.sourceName}
                  </span>
                  <ArrowRight className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                  <span className="truncate text-[var(--ink-muted)]">{item.targetName}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Move transition option */}
      {previousTarget && (
        <label className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/8 px-2.5 py-1.5 text-[11px] text-[var(--ink)] cursor-pointer">
          <input
            type="checkbox"
            checked={unlinkPrev}
            onChange={(e) => setUnlinkPrev(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>
            Also end previous link to <strong>{previousTarget.name}</strong> at{' '}
            {formatUnitLabel(story.vocabulary.unitShort, parsedChapter)}
          </span>
        </label>
      )}

      {/* Resolver Match Info + Chapter + Relation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{
              backgroundColor:
                effectiveMode === 'create_preset'
                  ? resolution.recommendedPreset.relation.color
                  : chosenExistingRel?.color ?? '#059669',
            }}
          />
          <span className="text-[var(--ink-muted)] truncate">
            {effectiveMode === 'use_existing' && chosenExistingRel ? (
              <>
                Using <strong className="text-[var(--ink)]">{chosenExistingRel.name}</strong>
                {!overrideRelId && resolution.recommendedReason ? ` · ${resolution.recommendedReason}` : ''}
              </>
            ) : effectiveMode === 'expand_existing' && chosenExistingRel ? (
              <>
                Expand <strong className="text-[var(--ink)]">{chosenExistingRel.name}</strong> to allow these kinds
              </>
            ) : (
              <>
                Preset:{' '}
                <strong className="text-[var(--ink)]">
                  {resolution.recommendedPreset.relation.name}
                </strong>
              </>
            )}
          </span>
        </div>

        {/* Inline chapter input */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[var(--ink-muted)]">{story.vocabulary.unitShort}</span>
          <input
            type="number"
            min={0}
            step="any"
            value={chapterInput}
            onChange={(e) => setChapterInput(e.target.value)}
            aria-label="Link chapter"
            className="w-14 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-center font-mono-code text-[11px] text-[var(--ink)]"
          />
          {parsedChapter !== 0 && (
            <button
              type="button"
              onClick={() => setChapterInput('0')}
              title="Set to Chapter 0 (from the beginning)"
              className="rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Ch 0
            </button>
          )}
        </div>
      </div>

      {/* Expandable Relation Switcher */}
      {showRelPicker && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-2 space-y-1.5">
          <SearchableOptionSelect
            value={overrideRelId || (chosenExistingRel?.id ?? '')}
            onChange={(val) => {
              setOverrideRelId(val);
              setShowRelPicker(false);
            }}
            ariaLabel="Pick existing relation"
            options={relOptions}
            placeholder="Pick any existing relation..."
            searchPlaceholder="Search relations..."
            allowClear={false}
          />
          <button
            type="button"
            onClick={() => {
              setShowRelPicker(false);
              onOpenMiniStudio({
                mode: 'blank',
                relation: null,
                preset: null,
                selectedItems,
                chapter: parsedChapter,
                rememberPreference: rememberPref,
                unlinkPreviousTargetId: unlinkPrev && previousTarget ? previousTarget.entryId : null,
              });
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Create brand-new custom relation…
          </button>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          disabled={selectedItems.length === 0}
          onClick={handlePrimaryClick}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          {effectiveMode === 'create_preset' || !chosenExistingRel
            ? `Create "${resolution.recommendedPreset.relation.name}" & Link${countLabel}`
            : effectiveMode === 'expand_existing'
              ? `Expand "${chosenExistingRel.name}" & Link${countLabel}`
              : `Link with "${chosenExistingRel.name}"${countLabel}`}
        </button>

        <button
          type="button"
          disabled={selectedItems.length === 0}
          onClick={() =>
            onOpenMiniStudio({
              mode:
                effectiveMode === 'create_preset'
                  ? 'preset'
                  : effectiveMode === 'expand_existing'
                    ? 'expand'
                    : 'preset',
              relation: effectiveMode === 'expand_existing' ? chosenExistingRel : null,
              preset: resolution.recommendedPreset,
              selectedItems,
              chapter: parsedChapter,
              rememberPreference: rememberPref,
              unlinkPreviousTargetId: unlinkPrev && previousTarget ? previousTarget.entryId : null,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-45 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          Customize…
        </button>

        {activeRelations.length > 0 && (
          <button
            type="button"
            onClick={() => setShowRelPicker((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Switch
          </button>
        )}
      </div>

      {/* Remember Preference */}
      <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] cursor-pointer pt-0.5">
        <input
          type="checkbox"
          checked={rememberPref}
          onChange={(e) => setRememberPref(e.target.checked)}
          className="accent-[var(--accent)]"
        />
        <span>Remember this relation for {intentLabel[resolution.intent]}</span>
      </label>
    </div>
  );
}
