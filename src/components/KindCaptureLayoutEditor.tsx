import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, Search } from 'lucide-react';
import type { Kind, RelationType } from '../types/chronicle';
import {
  getAvailableCaptureActions,
  moveCaptureLayoutAction,
  resolveOrderedCaptureActions,
  toggleCaptureLayoutAction,
} from '../utils/captureLayoutHelpers';

interface KindCaptureLayoutEditorProps {
  kindDraft: Kind;
  relationTypes: RelationType[];
  quotesEnabled: boolean;
  onChangeLayout: (nextLayout: string[]) => void;
}

export function KindCaptureLayoutEditor({
  kindDraft,
  relationTypes,
  quotesEnabled,
  onChangeLayout,
}: KindCaptureLayoutEditorProps) {
  const [query, setQuery] = useState('');

  const available = useMemo(
    () =>
      getAvailableCaptureActions(kindDraft, relationTypes).filter(
        (a) => (quotesEnabled || a.coreAction !== 'quote') && a.coreAction !== 'seen',
      ),
    [kindDraft, relationTypes, quotesEnabled],
  );

  const enabledOrdered = useMemo(
    () =>
      resolveOrderedCaptureActions(kindDraft, relationTypes).filter(
        (a) => (quotesEnabled || a.coreAction !== 'quote') && a.coreAction !== 'seen',
      ),
    [kindDraft, relationTypes, quotesEnabled],
  );

  const enabledIds = useMemo(() => new Set(enabledOrdered.map((a) => a.id)), [enabledOrdered]);
  const disabledActions = useMemo(
    () => available.filter((a) => !enabledIds.has(a.id)),
    [available, enabledIds],
  );

  const q = query.trim().toLowerCase();
  const filteredEnabled = useMemo(
    () => (q ? enabledOrdered.filter((a) => a.label.toLowerCase().includes(q)) : enabledOrdered),
    [enabledOrdered, q],
  );
  const filteredDisabled = useMemo(
    () => (q ? disabledActions.filter((a) => a.label.toLowerCase().includes(q)) : disabledActions),
    [disabledActions, q],
  );

  const isCustom = kindDraft.captureLayout.length > 0;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-[var(--text)]">Tap Capture Actions</span>
          <p className="text-[11px] text-[var(--muted)]">
            Choose which quick buttons appear for {kindDraft.name} in Tap Capture and in what order.
          </p>
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={() => onChangeLayout([])}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Default
          </button>
        )}
      </div>

      {available.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search capture actions…"
            aria-label="Search capture actions"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 pl-7 pr-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {/* Enabled actions (ordered) */}
      <div className="flex flex-col gap-1">
        {filteredEnabled.map((act) => {
          const realIdx = enabledOrdered.findIndex((a) => a.id === act.id);
          return (
            <div
              key={act.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5"
            >
              <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked
                  onChange={() =>
                    onChangeLayout(toggleCaptureLayoutAction(kindDraft, relationTypes, act.id))
                  }
                  className="accent-[var(--accent)]"
                />
                {act.color && (
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: act.color }}
                  />
                )}
                <span className="truncate font-medium text-[var(--text)]">{act.label}</span>
                <span className="text-[10px] text-[var(--muted)] uppercase">{act.kind}</span>
              </label>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={realIdx <= 0}
                  onClick={() =>
                    onChangeLayout(moveCaptureLayoutAction(kindDraft, relationTypes, act.id, -1))
                  }
                  aria-label={`Move ${act.label} up`}
                  className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={realIdx < 0 || realIdx >= enabledOrdered.length - 1}
                  onClick={() =>
                    onChangeLayout(moveCaptureLayoutAction(kindDraft, relationTypes, act.id, 1))
                  }
                  aria-label={`Move ${act.label} down`}
                  className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-25 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hidden actions (can re-enable) */}
      {filteredDisabled.length > 0 && (
        <div className="pt-1 border-t border-dashed border-[var(--border)] flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            Hidden in Tap Capture ({filteredDisabled.length})
          </span>
          {filteredDisabled.map((act) => (
            <label
              key={act.id}
              className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-2.5 py-1.5 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={false}
                onChange={() =>
                  onChangeLayout(toggleCaptureLayoutAction(kindDraft, relationTypes, act.id))
                }
                className="accent-[var(--accent)]"
              />
              {act.color && (
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: act.color }}
                />
              )}
              <span className="truncate text-[var(--text)]">{act.label}</span>
              <span className="text-[10px] text-[var(--muted)] uppercase">{act.kind}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
