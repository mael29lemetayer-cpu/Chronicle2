import React, { useEffect, useRef, useState } from 'react';
import { Check, Pipette, RotateCcw, Shuffle, Undo2, X } from 'lucide-react';
import type { LineStyle } from '../types/chronicle';
import { CURATED_SWATCH_ROWS } from '../utils/appearancePalettes';
import {
  canPopCustomizeUndo,
  clearCustomizeUndo,
  createCustomizeUndo,
  pickRandomColor,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizeRelationAppearance,
} from '../utils/customizeHelpers';

interface SmartColorPickerProps {
  label?: string;
  value: string;
  onChange: (hex: string) => void;
  storyColors?: string[];
  allowClear?: boolean;
  clearLabel?: string;
  onClear?: () => void;
  compact?: boolean;
  ariaLabel?: string;
}

/**
 * Unified zero-friction color picker used across Studio, Maps, Library, and Mindmap:
 * 1. "In This Story" swatches (harmonious with existing kinds/relations/pins)
 * 2. Curated editorial + muted swatch rows
 * 3. Native color wheel + hex input + optional Reset/Clear
 */
export function SmartColorPicker({
  label,
  value,
  onChange,
  storyColors = [],
  allowClear = false,
  clearLabel = 'Default',
  onClear,
  compact = false,
  ariaLabel = 'Choose color',
}: SmartColorPickerProps) {
  const normalized = (value || '').trim().toUpperCase();
  const [hexDraft, setHexDraft] = useState(normalized || '#3730A3');

  useEffect(() => {
    if (normalized) setHexDraft(normalized);
  }, [normalized]);

  const commitHex = (raw: string) => {
    const clean = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      onChange(clean.toUpperCase());
    }
  };

  const swatchSize = compact ? 'h-5 w-5' : 'h-6 w-6';

  return (
    <div className="space-y-2.5" aria-label={ariaLabel}>
      {label && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[var(--muted)]">{label}</span>
          {normalized && (
            <span className="font-mono-code text-[11px] uppercase text-[var(--muted)]">
              {normalized}
            </span>
          )}
        </div>
      )}
      {storyColors.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10.5px] font-medium text-[var(--muted)]">In This Story</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {allowClear && (
              <button
                type="button"
                onClick={() => (onClear ? onClear() : onChange(''))}
                title={`Reset to ${clearLabel}`}
                className={`inline-flex items-center justify-center rounded-full border text-[10px] font-semibold transition-transform hover:scale-110 cursor-pointer ${swatchSize} ${
                  !normalized
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 bg-[var(--surface-2)] text-[var(--accent)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                <RotateCcw className="h-2.5 w-2.5" />
              </button>
            )}
            {storyColors.map((col) => {
              const active = normalized === col.toUpperCase();
              return (
                <button
                  key={`story_${col}`}
                  type="button"
                  onClick={() => onChange(col)}
                  title={col}
                  aria-label={`Select story color ${col}`}
                  className={`relative flex items-center justify-center rounded-full border transition-transform hover:scale-110 cursor-pointer ${swatchSize} ${
                    active
                      ? 'border-[var(--ink)] ring-2 ring-[var(--accent)]/50 scale-110'
                      : 'border-black/15 dark:border-white/20'
                  }`}
                  style={{ backgroundColor: col }}
                >
                  {active && <Check className="h-3 w-3 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {CURATED_SWATCH_ROWS.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="text-[10.5px] font-medium text-[var(--muted)]">{row.label}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {row.colors.map((col) => {
              const active = normalized === col.toUpperCase();
              return (
                <button
                  key={`${row.label}_${col}`}
                  type="button"
                  onClick={() => onChange(col)}
                  title={col}
                  aria-label={`Select ${row.label} color ${col}`}
                  className={`relative flex items-center justify-center rounded-full border transition-transform hover:scale-110 cursor-pointer ${swatchSize} ${
                    active
                      ? 'border-[var(--ink)] ring-2 ring-[var(--accent)]/50 scale-110'
                      : 'border-black/15 dark:border-white/20'
                  }`}
                  style={{ backgroundColor: col }}
                >
                  {active && <Check className="h-3 w-3 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Custom Color Wheel + Hex Input + Randomize + Optional Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]/70">
        <div className="flex items-center gap-1.5">
          <label
            title="Open custom color wheel"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Pipette className="h-3 w-3 text-[var(--accent)]" />
            <span>Custom</span>
            <input
              type="color"
              value={/^#[0-9A-F]{6}$/.test(normalized) ? normalized : '#3730A3'}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              aria-label="Custom color wheel"
              className="h-4 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </label>
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => {
              setHexDraft(e.target.value.toUpperCase());
              commitHex(e.target.value);
            }}
            onBlur={() => {
              if (!/^#[0-9A-F]{6}$/.test(hexDraft) && normalized) {
                setHexDraft(normalized);
              }
            }}
            maxLength={7}
            aria-label="Hex color code"
            className="w-[72px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 font-mono-code text-[11px] uppercase text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => onChange(pickRandomColor(normalized, storyColors))}
            title="Pick a random curated color"
            aria-label="Randomize color"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Shuffle className="h-3 w-3" />
            <span className="hidden sm:inline">Random</span>
          </button>
        </div>

        {allowClear && normalized && (
          <button
            type="button"
            onClick={() => (onClear ? onClear() : onChange(''))}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            {clearLabel}
          </button>
        )}
      </div>
    </div>
  );
}

interface InlineStylePopoverProps {
  open: boolean;
  title: string;
  subtitle?: string;
  color: string;
  storyColors?: string[];
  lineStyle?: LineStyle;
  directed?: boolean;
  onChangeColor: (hex: string) => void;
  onChangeLineStyle?: (style: LineStyle) => void;
  onClose: () => void;
  align?: 'left' | 'right';
  placement?: 'popover' | 'inline';
}

/**
 * Floating edit-in-place popover (or inline card inside scrollable panels) for Kind & Relation
 * appearance right inside Library, Mindmap, or Maps (no trip to Studio needed).
 */
export function InlineStylePopover({
  open,
  title,
  subtitle,
  color,
  storyColors = [],
  lineStyle,
  directed = true,
  onChangeColor,
  onChangeLineStyle,
  onClose,
  align = 'left',
  placement = 'popover',
}: InlineStylePopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [undoStack, setUndoStack] = useState(() =>
    createCustomizeUndo<{ color: string; lineStyle?: LineStyle }>(25),
  );

  useEffect(() => {
    if (!open) {
      setUndoStack((prev) => (prev.past.length > 0 ? clearCustomizeUndo(prev) : prev));
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const pushCurrent = () => {
    setUndoStack((prev) => pushCustomizeUndo(prev, { color, lineStyle }));
  };

  const handleColorWithUndo = (nextHex: string) => {
    if (nextHex.toUpperCase() === color.toUpperCase()) return;
    pushCurrent();
    onChangeColor(nextHex);
  };

  const handleLineStyleWithUndo = (nextStyle: LineStyle) => {
    if (!onChangeLineStyle || nextStyle === lineStyle) return;
    pushCurrent();
    onChangeLineStyle(nextStyle);
  };

  const handleRandomizeInline = () => {
    pushCurrent();
    if (onChangeLineStyle && lineStyle) {
      const next = randomizeRelationAppearance({ color, lineStyle }, storyColors);
      onChangeColor(next.color);
      onChangeLineStyle(next.lineStyle);
    } else {
      onChangeColor(pickRandomColor(color, storyColors));
    }
  };

  const handleReturnUndo = () => {
    const popped = popCustomizeUndo(undoStack);
    if (!popped) return;
    setUndoStack(popped.stack);
    onChangeColor(popped.value.color);
    if (onChangeLineStyle && popped.value.lineStyle) {
      onChangeLineStyle(popped.value.lineStyle);
    }
  };

  const dashArray =
    lineStyle === 'dashed' ? '7 4' : lineStyle === 'dotted' ? '2 4' : undefined;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Style ${title}`}
      onClick={(e) => e.stopPropagation()}
      className={
        placement === 'inline'
          ? 'chronicle-popover-enter mt-2 w-full rounded-xl border border-[var(--accent)]/45 bg-[var(--canvas)] p-3 shadow-md space-y-3'
          : `chronicle-popover-enter absolute top-full mt-1.5 z-[80] w-[284px] sm:w-[304px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xl space-y-3 ${
              align === 'right' ? 'right-0' : 'left-0'
            }`
      }
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--border)]/70">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] truncate">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
              style={{ backgroundColor: color }}
            />
            <span className="truncate">{title}</span>
          </div>
          {subtitle && (
            <div className="text-[11px] text-[var(--muted)] truncate mt-0.5">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleReturnUndo}
            disabled={!canPopCustomizeUndo(undoStack)}
            title="Return to previous style"
            aria-label="Return previous style"
            className="inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-1 text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Undo2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleRandomizeInline}
            title={onChangeLineStyle ? 'Randomize color & line style' : 'Randomize color'}
            aria-label="Randomize style"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Shuffle className="h-3 w-3" />
            <span>Random</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close style popover"
            className="p-0.5 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Line Preview + Style Selector when editing a Relation */}
      {onChangeLineStyle && lineStyle && (
        <div className="space-y-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 flex items-center justify-center">
            <svg viewBox="0 0 180 22" className="w-full h-5 overflow-visible">
              <circle cx="10" cy="11" r="4" fill={color} />
              <line
                x1="16"
                y1="11"
                x2={directed ? '160' : '168'}
                y2="11"
                stroke={color}
                strokeWidth="2.4"
                strokeDasharray={dashArray}
                strokeLinecap="round"
              />
              {directed ? (
                <polygon points="168,11 157,6 157,16" fill={color} />
              ) : (
                <circle cx="170" cy="11" r="4" fill={color} />
              )}
            </svg>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-[11px]">
            {(['solid', 'dashed', 'dotted'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => handleLineStyleWithUndo(st)}
                className={`rounded-md py-1 font-medium capitalize transition-colors cursor-pointer ${
                  lineStyle === st
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      )}

      <SmartColorPicker
        value={color}
        onChange={handleColorWithUndo}
        storyColors={storyColors}
        compact
        ariaLabel={`Color for ${title}`}
      />
    </div>
  );
}
