import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Moon,
  Palette,
  RotateCcw,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  BadgeStyle,
  ColorVibrancy,
  Kind,
  RelationType,
  Story,
  StoryMap,
  ThemeMode,
} from '../types/chronicle';
import {
  adaptColorForTheme,
  collectStoryUsedColors,
  getBadgeSurfaceStyle,
  getStoryPaletteById,
  inferKindSemanticCategory,
  STORY_PALETTES,
  type ApplyPaletteOptions,
} from '../utils/appearancePalettes';
import { SmartColorPicker } from './SmartColorPicker';
import { QuickMotionPresetBar } from './MotionSettingsPanel';
import { DEFAULT_MOTION_SETTINGS } from '../utils/motionEngine';
import {
  canPopCustomizeUndo,
  createCustomizeUndo,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizeStoryAppearanceCombo,
} from '../utils/customizeHelpers';

export interface AppearanceControlsProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  maps?: StoryMap[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateStory: (patch: Partial<Story>) => void;
  onApplyStoryPalette: (
    paletteId: string,
    options: ApplyPaletteOptions & { alsoApplyAccent?: boolean },
  ) => void;
  onAutoStyleRelationsSemantic?: () => void;
}

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  swatchBg: string;
  swatchInk: string;
  icon: React.ReactNode;
}> = [
  {
    mode: 'light',
    label: 'Paper Light',
    swatchBg: '#F6F4EF',
    swatchInk: '#181715',
    icon: <Sun className="h-3.5 w-3.5" />,
  },
  {
    mode: 'sepia',
    label: 'Warm Sepia',
    swatchBg: '#F3EAD6',
    swatchInk: '#2C2419',
    icon: <BookOpen className="h-3.5 w-3.5" />,
  },
  {
    mode: 'dark',
    label: 'Ink Dark',
    swatchBg: '#0B0F15',
    swatchInk: '#ECF1F8',
    icon: <Moon className="h-3.5 w-3.5" />,
  },
  {
    mode: 'amoled',
    label: 'AMOLED',
    swatchBg: '#000000',
    swatchInk: '#F4F5F7',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
];

/**
 * Reusable live-preview Story Palette, Vibrancy, Badge Style & Accent panel
 * used inside both the Quick Appearance Drawer and Studio -> Appearance.
 */
export function StoryAppearancePanel({
  story,
  kinds,
  relationTypes,
  maps = [],
  settings,
  onUpdateSettings,
  onUpdateStory,
  onApplyStoryPalette,
  onAutoStyleRelationsSemantic,
  compact = false,
}: AppearanceControlsProps & { compact?: boolean }) {
  const [selectedPaletteId, setSelectedPaletteId] = useState(
    story.appearance?.paletteId ?? 'archival',
  );
  const [applyKinds, setApplyKinds] = useState(true);
  const [applyRelations, setApplyRelations] = useState(true);
  const [applyLineStyles, setApplyLineStyles] = useState(true);
  const [alsoApplyAccent, setAlsoApplyAccent] = useState(true);
  const [justApplied, setJustApplied] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState(() =>
    createCustomizeUndo<{
      theme: ThemeMode;
      colorVibrancy: ColorVibrancy;
      badgeStyle: BadgeStyle;
      autoDarkContrast: boolean;
      accentColor?: string;
      paletteId?: string;
      storyAppearance?: Story['appearance'];
    }>(25),
  );

  useEffect(() => {
    setSelectedPaletteId(story.appearance?.paletteId ?? 'archival');
  }, [story.id, story.appearance?.paletteId]);

  const theme = settings.theme;
  const vibrancy: ColorVibrancy = settings.colorVibrancy ?? 'balanced';
  const badgeStyle: BadgeStyle = settings.badgeStyle ?? 'tint';
  const autoDarkContrast = settings.autoDarkContrast !== false;

  const activePalette = getStoryPaletteById(selectedPaletteId);
  const storyColors = useMemo(
    () => collectStoryUsedColors(kinds, relationTypes, maps),
    [kinds, relationTypes, maps],
  );

  // Sample entries/relations for the live mini-preview card
  const sampleKindA =
    kinds.find((k) => inferKindSemanticCategory(k) === 'person') ?? kinds[0];
  const sampleKindB =
    kinds.find((k) => inferKindSemanticCategory(k) === 'place') ?? kinds[1] ?? sampleKindA;
  const sampleRel = relationTypes.find((r) => !r.archived) ?? null;

  const previewColorA = adaptColorForTheme(
    sampleKindA?.color || activePalette.preview[0],
    theme,
    vibrancy,
    autoDarkContrast,
  );
  const previewColorB = adaptColorForTheme(
    sampleKindB?.color || activePalette.preview[1],
    theme,
    vibrancy,
    autoDarkContrast,
  );
  const previewRelColor = adaptColorForTheme(
    sampleRel?.color || activePalette.preview[3],
    theme,
    vibrancy,
    autoDarkContrast,
  );

  const badgeStyleA = getBadgeSurfaceStyle(sampleKindA?.color || activePalette.preview[0], {
    theme,
    vibrancy,
    badgeStyle,
    autoDarkContrast,
  });
  const badgeStyleB = getBadgeSurfaceStyle(sampleKindB?.color || activePalette.preview[1], {
    theme,
    vibrancy,
    badgeStyle,
    autoDarkContrast,
  });

  const useStoryAccent = Boolean(story.appearance?.useStoryAccent);
  const activeAccentHex = useStoryAccent
    ? story.appearance?.accentColor || story.color || activePalette.accent
    : settings.accentColor || '#3730A3';

  const captureAppearanceSnapshot = () => ({
    theme,
    colorVibrancy: vibrancy,
    badgeStyle,
    autoDarkContrast,
    accentColor: settings.accentColor,
    paletteId: story.appearance?.paletteId ?? 'archival',
    storyAppearance: story.appearance ? { ...story.appearance } : undefined,
  });

  const pushAppearanceSnapshot = () => {
    setUndoStack((prev) => pushCustomizeUndo(prev, captureAppearanceSnapshot()));
  };

  const updateSettingsWithUndo = (patch: Partial<AppSettings>) => {
    pushAppearanceSnapshot();
    onUpdateSettings(patch);
  };

  const updateStoryWithUndo = (patch: Partial<Story>) => {
    pushAppearanceSnapshot();
    onUpdateStory(patch);
  };

  const handleApplyPalette = (pid: string) => {
    pushAppearanceSnapshot();
    setSelectedPaletteId(pid);
    onApplyStoryPalette(pid, {
      applyKinds,
      applyRelations,
      applyRelationLineStyles: applyLineStyles,
      alsoApplyAccent,
    });
    const pal = getStoryPaletteById(pid);
    setJustApplied(pal.name);
    window.setTimeout(() => setJustApplied((cur) => (cur === pal.name ? null : cur)), 2200);
  };

  const handleRandomizeAppearance = () => {
    pushAppearanceSnapshot();
    const combo = randomizeStoryAppearanceCombo({
      paletteId: selectedPaletteId,
      colorVibrancy: vibrancy,
      badgeStyle,
    });
    setSelectedPaletteId(combo.paletteId);
    onUpdateSettings({
      colorVibrancy: combo.colorVibrancy,
      badgeStyle: combo.badgeStyle,
    });
    onApplyStoryPalette(combo.paletteId, {
      applyKinds,
      applyRelations,
      applyRelationLineStyles: applyLineStyles,
      alsoApplyAccent,
    });
    const pal = getStoryPaletteById(combo.paletteId);
    setJustApplied(pal.name);
    window.setTimeout(() => setJustApplied((cur) => (cur === pal.name ? null : cur)), 2200);
  };

  const handleReturnAppearance = () => {
    const popped = popCustomizeUndo(undoStack);
    if (!popped) return;
    setUndoStack(popped.stack);
    const prev = popped.value;
    onUpdateSettings({
      theme: prev.theme,
      colorVibrancy: prev.colorVibrancy,
      badgeStyle: prev.badgeStyle,
      autoDarkContrast: prev.autoDarkContrast,
      accentColor: prev.accentColor,
    });
    if (prev.paletteId && prev.paletteId !== (story.appearance?.paletteId ?? 'archival')) {
      setSelectedPaletteId(prev.paletteId);
      onApplyStoryPalette(prev.paletteId, {
        applyKinds,
        applyRelations,
        applyRelationLineStyles: applyLineStyles,
        alsoApplyAccent: false,
      });
    }
    onUpdateStory({ appearance: prev.storyAppearance });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Live Mini-Preview Card + Randomize & Return Controls */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-[var(--ink)]">Live Preview</span>
            <span className="tabular-nums truncate">
              {theme} · {vibrancy} · {badgeStyle}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleReturnAppearance}
              disabled={!canPopCustomizeUndo(undoStack)}
              title="Return to previous appearance change"
              aria-label="Return previous appearance"
              className="inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleRandomizeAppearance}
              title="Randomize story palette, vibrancy & badge style"
              aria-label="Randomize story appearance"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Shuffle className="h-3 w-3" />
              <span>Randomize</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {/* Sample Kind Badges + Relation Line */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                style={badgeStyleA}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: badgeStyle === 'solid' ? 'currentColor' : previewColorA }}
                />
                {sampleKindA?.name || 'Character'}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                style={badgeStyleB}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: badgeStyle === 'solid' ? 'currentColor' : previewColorB }}
                />
                {sampleKindB?.name || 'Location'}
              </span>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[10.5px] font-medium text-[var(--ink)] truncate">
                {sampleRel?.name || 'Allied with'}
              </span>
              <svg viewBox="0 0 88 12" className="h-3 flex-1 overflow-visible">
                <line
                  x1="2"
                  y1="6"
                  x2="78"
                  y2="6"
                  stroke={previewRelColor}
                  strokeWidth="2.2"
                  strokeDasharray={
                    sampleRel?.lineStyle === 'dashed'
                      ? '6 3'
                      : sampleRel?.lineStyle === 'dotted'
                        ? '2 3'
                        : undefined
                  }
                  strokeLinecap="round"
                />
                <polygon points="84,6 75,2 75,10" fill={previewRelColor} />
              </svg>
            </div>
          </div>

          {/* Sample Mini Map Territories */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 flex items-center justify-center">
            <svg viewBox="0 0 120 48" className="w-full h-11">
              <polygon
                points="8,10 56,6 64,28 48,42 12,38"
                fill={previewColorB}
                fillOpacity="0.22"
                stroke={previewColorB}
                strokeWidth="2"
              />
              <polygon
                points="56,6 108,10 112,36 64,42 64,28"
                fill={previewColorA}
                fillOpacity="0.22"
                stroke={previewColorA}
                strokeWidth="2"
              />
              <circle cx="34" cy="24" r="3.5" fill={previewColorB} stroke="#FFFFFF" strokeWidth="1.2" />
              <circle cx="86" cy="23" r="3.5" fill={previewColorA} stroke="#FFFFFF" strokeWidth="1.2" />
            </svg>
          </div>
        </div>
      </div>

      {/* Theme Selector (4 Themes incl. Warm Sepia) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink)]">Reading Theme</span>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={autoDarkContrast}
              onChange={(e) => updateSettingsWithUndo({ autoDarkContrast: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Auto dark contrast
          </label>
        </div>
        <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {THEME_OPTIONS.map((t) => {
            const active = settings.theme === t.mode;
            return (
              <button
                key={t.mode}
                type="button"
                onClick={() => updateSettingsWithUndo({ theme: t.mode })}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]/60'
                }`}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-black/15"
                  style={{ backgroundColor: t.swatchBg, color: t.swatchInk }}
                >
                  {t.icon}
                </span>
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* One-Click Story Visual Palettes */}
      <div className="space-y-2 pt-2 border-t border-[var(--border)]/70">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-[var(--ink)]">One-Click Story Palettes</div>
            <div className="text-[11px] text-[var(--muted)]">
              Harmonize Kinds, Relations &amp; Map tones in one tap (undoable).
            </div>
          </div>
          {justApplied && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Applied
            </span>
          )}
        </div>

        {/* Scope checkboxes */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={applyKinds}
              onChange={(e) => setApplyKinds(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Kinds
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={applyRelations}
              onChange={(e) => setApplyRelations(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Relations
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={applyLineStyles}
              onChange={(e) => setApplyLineStyles(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Semantic lines
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoApplyAccent}
              onChange={(e) => setAlsoApplyAccent(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Story accent
          </label>
        </div>

        <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {STORY_PALETTES.map((pal) => {
            const isCurrent = (story.appearance?.paletteId ?? 'archival') === pal.id;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => handleApplyPalette(pal.id)}
                className={`group flex flex-col gap-1.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                  isCurrent
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60'
                    : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink)]">{pal.name}</span>
                  <div className="flex items-center gap-1">
                    {pal.preview.map((hex) => (
                      <span
                        key={hex}
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--muted)]">
                  <span className="truncate">{pal.tagline}</span>
                  <span className="shrink-0 font-semibold text-[var(--accent)] opacity-80 group-hover:opacity-100">
                    {isCurrent ? 'Active' : 'Apply'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {onAutoStyleRelationsSemantic && (
          <button
            type="button"
            onClick={onAutoStyleRelationsSemantic}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[11.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Auto-Style Relations by Meaning (Allies solid · Rivals dashed · Mystery dotted)
          </button>
        )}
      </div>

      {/* Color Vibrancy & Badge Style */}
      <div className={`grid gap-2.5 pt-2 border-t border-[var(--border)]/70 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
        <div className="space-y-1.5">
          <span className="font-semibold text-[var(--ink)]">Color Vibrancy</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px]">
            {(
              [
                ['soft', 'Soft'],
                ['balanced', 'Balanced'],
                ['vivid', 'Vivid'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => updateSettingsWithUndo({ colorVibrancy: val })}
                className={`rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${
                  vibrancy === val
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="font-semibold text-[var(--ink)]">Kind Badge Style</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px]">
            {(
              [
                ['tint', 'Tint'],
                ['outline', 'Outline'],
                ['solid', 'Bold'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => updateSettingsWithUndo({ badgeStyle: val })}
                className={`rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${
                  badgeStyle === val
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Accent Color (Global or Per-Story) */}
      <div className="space-y-2 pt-2 border-t border-[var(--border)]/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink)]">
            {useStoryAccent ? `Accent for "${story.name}"` : 'Global App Accent'}
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={useStoryAccent}
              onChange={(e) =>
                onUpdateStory({
                  appearance: {
                    ...(story.appearance ?? {}),
                    useStoryAccent: e.target.checked,
                    accentColor:
                      story.appearance?.accentColor || settings.accentColor || activePalette.accent,
                  },
                })
              }
              className="accent-[var(--accent)]"
            />
            Custom accent per story
          </label>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <SmartColorPicker
            value={activeAccentHex}
            storyColors={storyColors}
            allowClear
            clearLabel="Reset accent"
            compact
            onChange={(hex) => {
              if (useStoryAccent) {
                updateStoryWithUndo({
                  appearance: {
                    ...(story.appearance ?? {}),
                    useStoryAccent: true,
                    accentColor: hex || undefined,
                  },
                });
              } else {
                updateSettingsWithUndo({ accentColor: hex || undefined });
              }
            }}
            onClear={() => {
              if (useStoryAccent) {
                updateStoryWithUndo({
                  appearance: {
                    ...(story.appearance ?? {}),
                    useStoryAccent: false,
                    accentColor: undefined,
                  },
                });
              } else {
                updateSettingsWithUndo({ accentColor: undefined });
              }
            }}
          />
        </div>
      </div>

      {compact && (
        <div className="border-t border-[var(--border)] pt-3">
          <QuickMotionPresetBar
            motion={settings.motion}
            onChange={(nextMotion) => onUpdateSettings({ motion: nextMotion })}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Slide-over Quick Appearance Drawer accessible from anywhere in the app via the top bar.
 */
export function AppearanceDrawer({
  open,
  onClose,
  onOpenFullStudioAppearance,
  ...controls
}: AppearanceControlsProps & {
  open: boolean;
  onClose: () => void;
  onOpenFullStudioAppearance: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const drawerNode = (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div
        className="chronicle-backdrop-enter fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Appearance and Visual Palettes"
        className="chronicle-drawer-enter relative z-10 flex h-full w-full max-w-[400px] flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--ink)]">Appearance &amp; Palettes</h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                controls.onUpdateSettings({
                  accentColor: undefined,
                  colorVibrancy: 'balanced',
                  badgeStyle: 'tint',
                  autoDarkContrast: true,
                  motion: { ...DEFAULT_MOTION_SETTINGS },
                });
              }}
              title="Reset visual intensity, motion, and accent"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close appearance drawer"
              className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <StoryAppearancePanel {...controls} compact />
        </div>

        <div className="border-t border-[var(--border)] px-4 py-3 flex items-center justify-between gap-2 text-xs bg-[var(--canvas)]/60">
          <span className="text-[11px] text-[var(--muted)]">
            Motion, navigation &amp; overlays live in Studio
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullStudioAppearance();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Sliders className="h-3 w-3" />
            All Interface Settings
          </button>
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
}
