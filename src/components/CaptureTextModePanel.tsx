import React from 'react';
import { HelpCircle } from 'lucide-react';
import type { Kind, Story } from '../types/chronicle';

export interface CaptureAutocompleteSuggestion {
  label: string;
  sublabel: string;
  insert: string;
  replaceLen: number;
}

export interface CaptureSignatureSpec {
  signature: string;
  description: string;
}

export interface CaptureTextModePanelProps {
  story: Story;
  kinds: Kind[];
  compactMode: boolean;
  textValue: string;
  onTextChange: (nextValue: string, cursorPos: number) => void;
  onCursorPosChange: (pos: number) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  autocompleteOpen: boolean;
  onSetAutocompleteOpen: (open: boolean) => void;
  autocompleteIdx: number;
  onSetAutocompleteIdx: React.Dispatch<React.SetStateAction<number>>;
  autocompleteSuggestions: CaptureAutocompleteSuggestion[];
  activeSignatureSpec: CaptureSignatureSpec | null;
  showSignatureHelp: boolean;
  onToggleSignatureHelp: () => void;
  recentFormulas: string[];
  onPickRecentFormula: (formula: string) => void;
  onInsertAtCursor: (snippet: string, replaceLen?: number, openAcAfter?: boolean) => void;
  onApply: () => void;
}

export const CaptureTextModePanel: React.FC<CaptureTextModePanelProps> = ({
  story,
  kinds,
  compactMode,
  textValue,
  onTextChange,
  onCursorPosChange,
  textareaRef,
  autocompleteOpen,
  onSetAutocompleteOpen,
  autocompleteIdx,
  onSetAutocompleteIdx,
  autocompleteSuggestions,
  activeSignatureSpec,
  showSignatureHelp,
  onToggleSignatureHelp,
  recentFormulas,
  onPickRecentFormula,
  onInsertAtCursor,
  onApply,
}) => {
  return (
    <div className="flex flex-col gap-2.5">
      {/* Sigil & Helper Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {kinds.map((k) => (
            <button
              key={k.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsertAtCursor(k.sigil, 0, true)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              title={`${k.name} (${k.sigil})`}
            >
              <span style={{ color: k.color }}>{k.sigil}</span>
              {!compactMode && (
                <span className="font-sans text-[11px] font-normal text-[var(--muted)]">
                  {k.name}
                </span>
              )}
            </button>
          ))}
          {story.features.theories && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsertAtCursor('maybe ', 0, false)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            >
              maybe
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleSignatureHelp}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Syntax
        </button>
      </div>

      {activeSignatureSpec && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
          <span className="font-mono font-semibold text-[var(--accent)]">
            {activeSignatureSpec.signature}
          </span>
          <span className="mx-2 text-[var(--muted)]">·</span>
          <span className="text-[var(--muted)]">{activeSignatureSpec.description}</span>
        </div>
      )}

      {/* Textarea with Kind-Aware Autocomplete */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={textValue}
          aria-label="Formula capture editor"
          onChange={(e) => {
            onTextChange(e.target.value, e.target.selectionStart ?? e.target.value.length);
          }}
          onClick={(e) => {
            const pos = e.currentTarget.selectionStart ?? textValue.length;
            onCursorPosChange(pos);
          }}
          onKeyUp={(e) => {
            if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
            const pos = e.currentTarget.selectionStart ?? textValue.length;
            onCursorPosChange(pos);
          }}
          onBlur={() => {
            window.setTimeout(() => onSetAutocompleteOpen(false), 120);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              onApply();
              return;
            }
            if (autocompleteSuggestions.length > 0 && autocompleteOpen) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                onSetAutocompleteIdx((i) => (i + 1) % autocompleteSuggestions.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                onSetAutocompleteIdx(
                  (i) => (i - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length,
                );
                return;
              }
              if (e.key === 'Tab' || e.key === 'Enter') {
                e.preventDefault();
                const picked =
                  autocompleteSuggestions[autocompleteIdx] ?? autocompleteSuggestions[0];
                if (picked) {
                  onInsertAtCursor(picked.insert, picked.replaceLen, false);
                }
                return;
              }
            }
            if (e.key === 'Escape') onSetAutocompleteOpen(false);
          }}
          rows={compactMode ? 4 : 6}
          placeholder={`Write quick lines or canonical formulas...\nTip: Type @Name. for Kind fields, @Name: "desc" to add a description, or @Name <verb> for relations`}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
        />
        {autocompleteSuggestions.length > 0 && (
          <div
            role="listbox"
            aria-label="Formula suggestions"
            className="absolute left-2 right-2 top-full z-20 mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg max-h-52 overflow-y-auto"
          >
            {autocompleteSuggestions.map((s, idx) => (
              <button
                key={s.label + s.sublabel}
                type="button"
                role="option"
                aria-selected={idx === autocompleteIdx}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onInsertAtCursor(s.insert, s.replaceLen, false);
                }}
                onMouseEnter={() => onSetAutocompleteIdx(idx)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                  idx === autocompleteIdx
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'hover:bg-[var(--surface-2)]'
                }`}
              >
                <span className="font-medium text-[var(--text)]">{s.label}</span>
                <span className="font-mono text-[11px] text-[var(--muted)]">{s.sublabel}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {showSignatureHelp && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div>
            <code className="text-[var(--text)]">@Name: "desc"</code> — describe entry
          </div>
          <div>
            <code className="text-[var(--text)]">@Name.field = val</code> — set field
          </div>
          <div>
            <code className="text-[var(--text)]">@Name.list += val</code> — add list item
          </div>
          <div>
            <code className="text-[var(--text)]">@A +#Group as "Role"</code> — join group
          </div>
          <div>
            <code className="text-[var(--text)]">@A phrase @B as "Lvl"</code> — link entries
          </div>
          <div>
            <code className="text-[var(--text)]">!"Event" @A at %Place</code> — log event
          </div>
          <div>
            <code className="text-[var(--text)]">maybe ...</code> — log as theory
          </div>
          <div>
            <code className="text-[var(--text)]">{story.vocabulary.unitShort} 12: "Title"</code>{' '}
            — set chapter
          </div>
        </div>
      )}

      {recentFormulas.length > 0 && !textValue.trim() && !compactMode && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[var(--muted)]">Recent:</span>
          {recentFormulas.slice(0, 4).map((f, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onPickRecentFormula(f)}
              className="max-w-[200px] truncate rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
