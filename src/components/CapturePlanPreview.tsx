import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import type {
  Diagnostic,
  Entry,
  ExecutionPlan,
  Kind,
  QuickFix,
  RelationType,
  Story,
} from '../types/chronicle';
import { ClickableFormulaText } from './ClickableFormulaText';
import { isOrganicTriggerEnabled, type OrganicActions } from '../utils/organicResolver';

export interface CapturePlanPreviewProps {
  story: Story;
  plan: ExecutionPlan;
  mode: 'tap' | 'batch' | 'text';
  hasBatchCompiledItems: boolean;
  entries: Entry[];
  kinds: Kind[];
  relationTypes: RelationType[];
  organicActions?: OrganicActions;
  addPhraseRelId: string;
  onSetAddPhraseRelId: (id: string) => void;
  onEditInText: () => void;
  onPeekEntry?: (entryId: string) => void;
  onQuickFix: (fix: QuickFix, diagnostic: Diagnostic) => void;
  onOpenMiniKind: (sigil: string) => void;
  onOpenMiniRelation: (name: string) => void;
}

export const CapturePlanPreview: React.FC<CapturePlanPreviewProps> = ({
  story,
  plan,
  mode,
  hasBatchCompiledItems,
  entries,
  kinds,
  relationTypes,
  organicActions,
  addPhraseRelId,
  onSetAddPhraseRelId,
  onEditInText,
  onPeekEntry,
  onQuickFix,
  onOpenMiniKind,
  onOpenMiniRelation,
}) => {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--text)]">
          Preview · {plan.validCount} of {plan.statements.length} ready
        </span>
        <div className="flex items-center gap-3">
          {plan.stubEntries.length > 0 && (
            <span className="text-[var(--accent)]">
              +{plan.stubEntries.length} new{' '}
              {plan.stubEntries.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
          {mode === 'batch' && hasBatchCompiledItems && (
            <button
              type="button"
              onClick={onEditInText}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Edit in Text
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
        {plan.statements.map((stmt) => (
          <div
            key={stmt.statementId}
            className="flex flex-col gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
          >
            <div className="flex items-start gap-2">
              {stmt.valid ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
              ) : stmt.diagnostics.some((d) => d.severity === 'error') ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
              )}
              {onPeekEntry ? (
                <ClickableFormulaText
                  text={stmt.plainPreview || stmt.rawText}
                  entries={entries}
                  kinds={kinds}
                  onClickEntry={onPeekEntry}
                  matchPlainNames
                  className="text-[var(--text)]"
                />
              ) : (
                <span className="text-[var(--text)]">{stmt.plainPreview || stmt.rawText}</span>
              )}
            </div>

            {stmt.diagnostics.map((d, di) => (
              <div
                key={di}
                className={`ml-5 flex flex-col gap-1 text-[11px] ${
                  d.severity === 'error' ? 'text-[var(--danger)]' : 'text-[var(--warning)]'
                }`}
              >
                <div>
                  {d.headline}
                  {d.detail ? ` — ${d.detail}` : ''}
                </div>
                {(d.quickFixes.length > 0 ||
                  (organicActions &&
                    isOrganicTriggerEnabled(
                      story,
                      'consoleUnknownSyntax',
                      'console_unknown_syntax',
                    ) &&
                    (d.code === 'E_UNKNOWN_SIGIL' ||
                      d.code === 'W_NEW_RELATION' ||
                      d.code === 'E_ROLE_UNASSIGNED'))) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {d.quickFixes.map((fix, fi) => (
                      <button
                        key={fi}
                        type="button"
                        onClick={() => onQuickFix(fix, d)}
                        className="rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:opacity-90 cursor-pointer"
                      >
                        {fix.label}
                      </button>
                    ))}
                    {organicActions &&
                      isOrganicTriggerEnabled(
                        story,
                        'consoleUnknownSyntax',
                        'console_unknown_syntax',
                      ) &&
                      d.code === 'E_UNKNOWN_SIGIL' &&
                      (() => {
                        const sigilMatch = d.headline.match(/["'`]([^"'`\s])["'`]/);
                        const sigilChar = sigilMatch ? sigilMatch[1] : '';
                        return (
                          <button
                            type="button"
                            onClick={() => onOpenMiniKind(sigilChar)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/60 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <Sparkles className="h-3 w-3" />
                            Create Kind {sigilChar ? `for "${sigilChar}"` : ''} in Mini-Studio…
                          </button>
                        );
                      })()}
                    {organicActions &&
                      isOrganicTriggerEnabled(
                        story,
                        'consoleUnknownSyntax',
                        'console_unknown_syntax',
                      ) &&
                      (d.code === 'W_NEW_RELATION' || d.code === 'E_ROLE_UNASSIGNED') &&
                      (() => {
                        const phraseMatch =
                          d.headline.match(/["'“]([^"'”]+)["'”]/) ??
                          d.detail?.match(/["'“]([^"'”]+)["'”]/);
                        const phraseGuess = phraseMatch ? phraseMatch[1] : '';
                        const activeRels = relationTypes.filter((r) => !r.archived);
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenMiniRelation(phraseGuess)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer"
                            >
                              <Sparkles className="h-3 w-3" />
                              Design {phraseGuess ? `"${phraseGuess}"` : 'Relation'} in Mini-Studio…
                            </button>
                            {d.code === 'W_NEW_RELATION' &&
                              phraseGuess &&
                              activeRels.length > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <select
                                    value={addPhraseRelId}
                                    onChange={(e) => {
                                      const rid = e.target.value;
                                      onSetAddPhraseRelId('');
                                      const targetRel = activeRels.find((r) => r.id === rid);
                                      if (!targetRel) return;
                                      organicActions.saveRelationAndMaybeLink({
                                        relation: {
                                          ...targetRel,
                                          phrases: Array.from(
                                            new Set([...targetRel.phrases, phraseGuess]),
                                          ),
                                        },
                                        isNew: false,
                                      });
                                    }}
                                    aria-label={`Add phrase ${phraseGuess} to existing relation`}
                                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                                  >
                                    <option value="">+ Add phrase to existing…</option>
                                    {activeRels.map((r) => (
                                      <option key={r.id} value={r.id}>
                                        {r.name}
                                      </option>
                                    ))}
                                  </select>
                                </span>
                              )}
                          </>
                        );
                      })()}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
