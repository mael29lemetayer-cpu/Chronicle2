import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Palette, RotateCcw, Shuffle, SlidersHorizontal, Sparkles, Undo2, X } from 'lucide-react';
import type {
  AtlasSettings,
  MapBackdropStyle,
  TerritoryCartoStyle,
  TerritoryColorMode,
} from '../types/chronicle';
import {
  canPopCustomizeUndo,
  clearCustomizeUndo,
  createCustomizeUndo,
  popCustomizeUndo,
  pushCustomizeUndo,
  randomizeAtlasDisplaySettings,
} from '../utils/customizeHelpers';

interface AtlasDisplayPopoverProps {
  open: boolean;
  onClose: () => void;
  atlasSettings?: AtlasSettings;
  onUpdateAtlasSettings: (patch: Partial<AtlasSettings>) => void;
  territoryCount?: number;
  onAutoColorTerritories?: () => void;
  onOpenStudioSettings?: () => void;
}

export function AtlasDisplayPopover({
  open,
  onClose,
  atlasSettings,
  onUpdateAtlasSettings,
  territoryCount = 0,
  onAutoColorTerritories,
  onOpenStudioSettings,
}: AtlasDisplayPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [undoStack, setUndoStack] = useState(() => createCustomizeUndo<AtlasSettings>(30));

  useEffect(() => {
    if (!open) {
      setUndoStack((prev) => (prev.past.length > 0 ? clearCustomizeUndo(prev) : prev));
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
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

  const pinStyle = atlasSettings?.pinStyle ?? 'icon';
  const pinSizeScale = atlasSettings?.pinSizeScale ?? 1;
  const labelSizeScale = atlasSettings?.labelSizeScale ?? 1;
  const territoryFillOpacity = atlasSettings?.territoryFillOpacity ?? 0.22;
  const territoryBorderWidth = atlasSettings?.territoryBorderWidth ?? 2.5;
  const mapImageOpacity = atlasSettings?.mapImageOpacity ?? 1;
  const pinOpacity = atlasSettings?.pinOpacity ?? 1;
  const mapBackdrop: MapBackdropStyle = atlasSettings?.mapBackdrop ?? 'original';
  const territoryStyle: TerritoryCartoStyle = atlasSettings?.territoryStyle ?? 'classic';
  const territoryColorMode: TerritoryColorMode = atlasSettings?.territoryColorMode ?? 'custom';
  const showLabels = atlasSettings?.showLabels !== false;
  const showPortraitsOnPins = atlasSettings?.showPortraitsOnPins !== false;
  const showOccupantPortraitsOnMap = atlasSettings?.showOccupantPortraitsOnMap !== false;
  const showOccupantsOnPins = atlasSettings?.showOccupantsOnPins !== false;
  const showJourneyChapterLabels = atlasSettings?.showJourneyChapterLabels !== false;

  const currentSnapshot: AtlasSettings = {
    pinStyle,
    pinSizeScale,
    labelSizeScale,
    territoryFillOpacity,
    territoryBorderWidth,
    mapImageOpacity,
    pinOpacity,
    mapBackdrop,
    territoryStyle,
    territoryColorMode,
    showLabels,
    showPortraitsOnPins,
    showOccupantPortraitsOnMap,
    showOccupantsOnPins,
    showJourneyChapterLabels,
  };

  const applyWithUndo = (patch: Partial<AtlasSettings>) => {
    setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot));
    onUpdateAtlasSettings(patch);
  };

  const handleReturnUndo = () => {
    const popped = popCustomizeUndo(undoStack);
    if (!popped) return;
    setUndoStack(popped.stack);
    onUpdateAtlasSettings(popped.value);
  };

  const handleRandomize = () => {
    applyWithUndo(randomizeAtlasDisplaySettings(currentSnapshot));
  };

  const handleReset = () => {
    applyWithUndo({
      pinStyle: 'icon',
      pinSizeScale: 1,
      labelSizeScale: 1,
      territoryFillOpacity: 0.22,
      territoryBorderWidth: 2.5,
      mapImageOpacity: 1,
      pinOpacity: 1,
      mapBackdrop: 'original',
      territoryStyle: 'classic',
      territoryColorMode: 'custom',
      showLabels: true,
      showPortraitsOnPins: true,
      showOccupantPortraitsOnMap: true,
      showOccupantsOnPins: true,
      showJourneyChapterLabels: true,
    });
  };

  const popoverNode = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Map display settings"
      className="chronicle-popover-enter fixed inset-x-3 top-14 sm:inset-auto sm:right-4 sm:top-16 sm:w-[348px] z-[75] max-h-[min(78dvh,640px)] overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xl space-y-3"
    >
      <div className="flex items-center justify-between gap-1.5 pb-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] min-w-0 truncate">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">Map Display &amp; Style</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleReturnUndo}
            disabled={!canPopCustomizeUndo(undoStack)}
            title="Return to previous display setting"
            aria-label="Return previous display setting"
            className="inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--canvas)] p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleRandomize}
            title="Randomize map backdrop, territory style & pin look"
            aria-label="Randomize map display style"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>Random</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset display settings to defaults"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map display settings"
            className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Map Backdrop Treatment */}
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--ink)]">Map Backdrop</span>
          <span className="text-[10.5px] text-[var(--ink-muted)]">Helps pins &amp; borders pop</span>
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
          {(
            [
              ['original', 'Original'],
              ['muted', 'Muted'],
              ['parchment', 'Sepia'],
              ['night', 'Night'],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => applyWithUndo({ mapBackdrop: val })}
              className={`rounded-md py-1 font-medium transition-colors cursor-pointer ${
                mapBackdrop === val
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Territory Color Lens + Smart Auto-Color */}
      <div className="space-y-2 pt-2 border-t border-[var(--border)]/70 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--ink)] flex items-center gap-1">
            <Palette className="w-3.5 h-3.5 text-[var(--accent)]" />
            Color Territories By
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
            {(
              [
                ['custom', 'Custom'],
                ['faction', 'Faction'],
                ['kind', 'Kind'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => applyWithUndo({ territoryColorMode: val })}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  territoryColorMode === val
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {territoryCount > 0 && onAutoColorTerritories && (
          <button
            type="button"
            onClick={onAutoColorTerritories}
            title="Assign harmonious palette colors so bordering territories never clash"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            Auto-Color {territoryCount} {territoryCount === 1 ? 'Territory' : 'Territories'} (Neighbor-Safe)
          </button>
        )}

        {/* Cartographic Territory Style Presets */}
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-[var(--ink)]">Territory Style</span>
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
            {(
              [
                ['classic', 'Classic'],
                ['parchment', 'Parchment'],
                ['outline', 'Outline'],
                ['contrast', 'Contrast'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => applyWithUndo({ territoryStyle: val })}
                className={`rounded-md py-1 font-medium transition-colors cursor-pointer ${
                  territoryStyle === val
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pin Marker Style */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]/70 text-xs">
        <span className="font-medium text-[var(--ink)]">Location Marker Style</span>
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => applyWithUndo({ pinStyle: 'icon' })}
            className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
              pinStyle === 'icon'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            Icon / Photo
          </button>
          <button
            type="button"
            onClick={() => applyWithUndo({ pinStyle: 'dot' })}
            className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
              pinStyle === 'dot'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            Clean Dot
          </button>
        </div>
      </div>

      {/* Global Dot Size Slider — wide 25%..350% spectrum */}
      <label className="block space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--ink)]">All Location Dots</span>
          <span className="font-mono-code tabular-nums text-[11px] text-[var(--accent)] font-semibold">
            {Math.round(pinSizeScale * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.25}
          max={3.5}
          step={0.05}
          value={pinSizeScale}
          aria-label="Global location dot size"
          onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
          onChange={(e) => onUpdateAtlasSettings({ pinSizeScale: Number(e.target.value) })}
          className="w-full accent-[var(--accent)] cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-[var(--ink-muted)] font-mono-code">
          <span>25%</span>
          <span>100%</span>
          <span>350%</span>
        </div>
      </label>

      {/* Global Label Size Slider — wide 40%..300% spectrum */}
      <label className="block space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--ink)]">All Location Names</span>
          <span className="font-mono-code tabular-nums text-[11px] text-[var(--accent)] font-semibold">
            {Math.round(labelSizeScale * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.4}
          max={3.0}
          step={0.05}
          value={labelSizeScale}
          aria-label="Global location name size"
          onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
          onChange={(e) => onUpdateAtlasSettings({ labelSizeScale: Number(e.target.value) })}
          className="w-full accent-[var(--accent)] cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-[var(--ink-muted)] font-mono-code">
          <span>40%</span>
          <span>100%</span>
          <span>300%</span>
        </div>
      </label>

      {/* Transparency & Border Sliders — full 0%..100% territory fill, map image & pin opacity */}
      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]/70">
        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--ink)]">Territory Fill</span>
            <span className="font-mono-code tabular-nums text-[var(--accent)] font-semibold">
              {Math.round(territoryFillOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={territoryFillOpacity}
            aria-label="Global territory fill opacity"
            onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
            onChange={(e) =>
              onUpdateAtlasSettings({ territoryFillOpacity: Number(e.target.value) })
            }
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--ink)]">Border Width</span>
            <span className="font-mono-code tabular-nums text-[var(--ink-muted)]">
              {territoryBorderWidth.toFixed(1)}px
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={10}
            step={0.5}
            value={territoryBorderWidth}
            aria-label="Global territory border width"
            onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
            onChange={(e) =>
              onUpdateAtlasSettings({ territoryBorderWidth: Number(e.target.value) })
            }
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--ink)]">Map Image</span>
            <span className="font-mono-code tabular-nums text-[var(--accent)] font-semibold">
              {Math.round(mapImageOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.02}
            value={mapImageOpacity}
            aria-label="Map artwork opacity"
            onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
            onChange={(e) =>
              onUpdateAtlasSettings({ mapImageOpacity: Number(e.target.value) })
            }
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[var(--ink)]">Pins &amp; Labels</span>
            <span className="font-mono-code tabular-nums text-[var(--accent)] font-semibold">
              {Math.round(pinOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={pinOpacity}
            aria-label="Global pin and marker opacity"
            onPointerDown={() => setUndoStack((prev) => pushCustomizeUndo(prev, currentSnapshot))}
            onChange={(e) =>
              onUpdateAtlasSettings({ pinOpacity: Number(e.target.value) })
            }
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </div>

      {/* Quick Toggles */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--border)]/70 text-xs">
        <label className="flex items-center justify-between gap-2 text-[var(--ink)] cursor-pointer">
          <span>Show location names</span>
          <input
            type="checkbox"
            checked={showLabels}
            onChange={(e) => applyWithUndo({ showLabels: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-[var(--ink)] cursor-pointer">
          <span>Place portraits on pins</span>
          <input
            type="checkbox"
            checked={showPortraitsOnPins}
            onChange={(e) => applyWithUndo({ showPortraitsOnPins: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-[var(--ink)] cursor-pointer">
          <span>Character portraits on map</span>
          <input
            type="checkbox"
            checked={showOccupantPortraitsOnMap}
            onChange={(e) => applyWithUndo({ showOccupantPortraitsOnMap: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-[var(--ink)] cursor-pointer">
          <span>Occupant counts on pins</span>
          <input
            type="checkbox"
            checked={showOccupantsOnPins}
            onChange={(e) => applyWithUndo({ showOccupantsOnPins: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-[var(--ink)] cursor-pointer">
          <span>Journey chapter tags</span>
          <input
            type="checkbox"
            checked={showJourneyChapterLabels}
            onChange={(e) => applyWithUndo({ showJourneyChapterLabels: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>
      </div>

      {onOpenStudioSettings && (
        <div className="pt-2 border-t border-[var(--border)]/70 flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-[var(--ink-muted)]">
            Override any pin individually via Customize.
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStudioSettings();
            }}
            className="text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
          >
            All Studio →
          </button>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : popoverNode;
}
