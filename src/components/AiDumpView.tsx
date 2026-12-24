import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Edit3,
  Eye,
  FileText,
  Inbox,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  ExecutionPlan,
  InboxProposal,
  Kind,
  OpSource,
  PlannedStatement,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatUnitLabel } from '../engine/normalize';
import { compileFormulas } from '../engine/formulaEngine';
import {
  buildDefaultPromptTemplate,
  expandDumpPrompt,
  splitMultiUnitText,
  verifyEvidenceQuote,
  type EvidenceVerificationResult,
  type SplitUnitChunk,
} from '../engine/aiDump';
import { SearchInput } from './UiPrimitives';

interface AiDumpViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  initialChapter?: UnitNumber;
  onUpdatePromptTemplate: (template: string | null, pushHistory?: boolean) => void;
  onRestorePreviousPrompt: () => void;
  onApplyPlan: (
    plan: ExecutionPlan,
    source: OpSource,
    options?: { autoAcknowledgeRelations?: boolean },
  ) => void;
  onSendToInboxProposals?: (proposals: InboxProposal[]) => void;
  onRecordDumpMetric: (appliedUnedited: number, appliedEdited: number, rejected: number) => void;
}

interface ReviewItem {
  id: string;
  unitChapter: UnitNumber;
  originalLine: string;
  currentLine: string;
  edited: boolean;
  selected: boolean;
  alreadyInApp: boolean;
  statement: PlannedStatement | null;
  evidenceResult: EvidenceVerificationResult;
}

export function AiDumpView({
  story,
  kinds,
  relationTypes,
  entries,
  index,
  initialChapter,
  onUpdatePromptTemplate,
  onRestorePreviousPrompt,
  onApplyPlan,
  onSendToInboxProposals,
  onRecordDumpMetric,
}: AiDumpViewProps) {
  const [pastedText, setPastedText] = useState('');
  const [startChapter, setStartChapter] = useState<UnitNumber>(
    initialChapter ?? story.readingChapter,
  );
  const [customChunks, setCustomChunks] = useState<SplitUnitChunk[] | null>(null);

  // Server Gemini status
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; model: string } | null>(null);

  // Prompt template editor modal
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [promptDraft, setPromptDraft] = useState(
    story.aiPromptTemplate ?? buildDefaultPromptTemplate(story),
  );
  const [showAsSent, setShowAsSent] = useState(false);

  // Execution & review state
  const [running, setRunning] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [repairedNotice, setRepairedNotice] = useState(false);
  const [reviewItems, setReviewItems] = useState<ReviewItem[] | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [expandedSnippetId, setExpandedSnippetId] = useState<string | null>(null);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'verified' | 'attention' | 'errors'>(
    'all',
  );

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((data) => setAiStatus({ configured: Boolean(data.configured), model: data.model ?? '' }))
      .catch(() => setAiStatus({ configured: false, model: '' }));
  }, []);

  useEffect(() => {
    setPromptDraft(story.aiPromptTemplate ?? buildDefaultPromptTemplate(story));
  }, [story.id, story.aiPromptTemplate]);

  // Auto-split pasted text
  const autoChunks = useMemo(
    () => splitMultiUnitText(pastedText, startChapter, story.vocabulary.unitSingular),
    [pastedText, startChapter, story.vocabulary.unitSingular],
  );

  const chunks = customChunks ?? autoChunks;

  // Live expanded prompt preview for the first chunk
  const previewExpansion = useMemo(() => {
    const sampleChunk = chunks[0];
    return expandDumpPrompt(
      { ...story, aiPromptTemplate: promptDraft },
      kinds,
      relationTypes,
      entries,
      index,
      sampleChunk?.chapter ?? startChapter,
      sampleChunk?.text ?? '(Paste chapter text to preview)',
    );
  }, [story, promptDraft, kinds, relationTypes, entries, index, chunks, startChapter]);

  // Helper to re-verify a single edited line
  const buildReviewItem = (
    id: string,
    unitChapter: UnitNumber,
    unitText: string,
    line: string,
    originalLine: string,
    edited: boolean,
  ): ReviewItem => {
    const compiled = compileFormulas(line, {
      story,
      kinds,
      relationTypes,
      entries,
      index,
      defaultChapter: unitChapter,
      allowSigilLess: false,
    });
    const stmt = compiled.statements[0] ?? null;
    const opNames = stmt ? stmt.ops.map((o) => o.op) : [];
    const evRes = verifyEvidenceQuote(
      stmt?.evidence,
      unitText,
      opNames,
      story.aiSettings.evidenceRequired,
    );

    const hasError = !stmt || stmt.diagnostics.some((d) => d.severity === 'error');
    const alreadyInApp = Boolean(
      stmt?.diagnostics.some((d) => d.code === 'W_ALREADY_IN_APP'),
    );
    const preChecked =
      !hasError &&
      !alreadyInApp &&
      (evRes.status === 'verified' || evRes.status === 'not_required');

    return {
      id,
      unitChapter,
      originalLine,
      currentLine: line,
      edited,
      selected: preChecked,
      alreadyInApp,
      statement: stmt,
      evidenceResult: evRes,
    };
  };

  // Run AI Dump across all chunks with 1 automatic repair pass
  const handleRunDump = async () => {
    if (chunks.length === 0) return;
    setRunning(true);
    setErrorMsg(null);
    setRepairedNotice(false);
    const collected: ReviewItem[] = [];
    const pendingEntries: Array<{ sigil: string; kindName: string; name: string }> = [];
    const kindsById = new Map(kinds.map((k) => [k.id, k]));

    try {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        setProgressLabel(
          `Extracting ${formatUnitLabel(story.vocabulary.unitShort, chunk.chapter)} (${i + 1} of ${chunks.length})...`,
        );

        const expanded = expandDumpPrompt(
          story,
          kinds,
          relationTypes,
          entries,
          index,
          chunk.chapter,
          chunk.text,
          pendingEntries,
        );

        const res = await fetch('/api/ai/dump', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemPrompt: expanded.systemPrompt,
            userPrompt: expanded.userPrompt,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'AI extraction request failed');
        }

        let rawOutput: string = String(data.text ?? '').trim();
        // Strip markdown code fences if model included them
        rawOutput = rawOutput.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

        // Check syntax errors & run 1 automatic repair pass if needed (A11.6)
        const initialPlan = compileFormulas(rawOutput, {
          story,
          kinds,
          relationTypes,
          entries,
          index,
          defaultChapter: chunk.chapter,
          allowSigilLess: false,
        });

        const syntaxErrors = initialPlan.diagnostics.filter((d) => d.severity === 'error');
        if (syntaxErrors.length > 0) {
          setProgressLabel(
            `Repairing ${syntaxErrors.length} syntax issue${syntaxErrors.length === 1 ? '' : 's'} in ${formatUnitLabel(story.vocabulary.unitShort, chunk.chapter)}...`,
          );
          const repairRes = await fetch('/api/ai/dump', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemPrompt: expanded.systemPrompt,
              userPrompt: expanded.userPrompt,
              previousOutput: rawOutput,
              repairErrors: syntaxErrors.map((e) => e.headline).join('\n'),
            }),
          });
          const repairData = await repairRes.json();
          if (repairRes.ok && repairData.text) {
            rawOutput = String(repairData.text)
              .replace(/^```[a-z]*\n?/i, '')
              .replace(/\n?```$/i, '')
              .trim();
            setRepairedNotice(true);
          }
        }

        const lines = rawOutput
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0 && !l.startsWith('//'));

        // Feed newly proposed entries to next chunk's context
        const verifiedPlan = compileFormulas(lines.join('\n'), {
          story,
          kinds,
          relationTypes,
          entries,
          index,
          defaultChapter: chunk.chapter,
          allowSigilLess: false,
        });
        for (const stub of verifiedPlan.stubEntries) {
          const k = kindsById.get(stub.kindId);
          if (k) {
            pendingEntries.push({ sigil: k.sigil, kindName: k.name, name: stub.name });
          }
        }

        lines.forEach((line, lineIdx) => {
          collected.push(
            buildReviewItem(
              `rev_${i}_${lineIdx}`,
              chunk.chapter,
              chunk.text,
              line,
              line,
              false,
            ),
          );
        });
      }

      setReviewItems(collected);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected error running AI Dump.');
    } finally {
      setRunning(false);
      setProgressLabel('');
    }
  };

  const applyReviewSelection = (onlyVerified: boolean) => {
    if (!reviewItems) return;
    const chosen = reviewItems.filter((item) => {
      if (onlyVerified) {
        return (
          item.statement?.valid &&
          !item.alreadyInApp &&
          (item.evidenceResult.status === 'verified' ||
            item.evidenceResult.status === 'not_required')
        );
      }
      return item.selected && item.statement && !item.statement.diagnostics.some((d) => d.severity === 'error');
    });

    if (chosen.length === 0) return;

    // Group by chapter prefix so each line executes at its own chapter
    const script = chosen
      .map((item) => {
        const clean = item.currentLine.trim();
        return `${story.vocabulary.unitShort} ${item.unitChapter}\n${clean}`;
      })
      .join('\n');

    const plan = compileFormulas(script, {
      story,
      kinds,
      relationTypes,
      entries,
      index,
      defaultChapter: chosen[0].unitChapter,
      allowSigilLess: false,
    });

    onApplyPlan(plan, 'ai', { autoAcknowledgeRelations: true });

    const appliedUnedited = chosen.filter((c) => !c.edited).length;
    const appliedEdited = chosen.filter((c) => c.edited).length;
    const rejected = reviewItems.length - chosen.length;
    onRecordDumpMetric(appliedUnedited, appliedEdited, rejected);

    setReviewItems(null);
    if (!story.aiSettings.keepPastedText) {
      setPastedText('');
      setCustomChunks(null);
    }
  };

  const sendReviewSelectionToInbox = () => {
    if (!reviewItems || !onSendToInboxProposals) return;
    const chosen = reviewItems.filter(
      (item) =>
        item.selected &&
        item.statement &&
        !item.statement.diagnostics.some((d) => d.severity === 'error'),
    );
    if (chosen.length === 0) return;

    const byChapter = new Map<UnitNumber, ReviewItem[]>();
    for (const item of chosen) {
      const list = byChapter.get(item.unitChapter) ?? [];
      list.push(item);
      byChapter.set(item.unitChapter, list);
    }

    const now = Date.now();
    const proposals: InboxProposal[] = Array.from(byChapter.entries()).map(([ch, items]) => {
      const verified = items.filter(
        (i) => i.evidenceResult.status === 'verified' || i.evidenceResult.status === 'not_required',
      ).length;
      const confidence = Math.round(78 + (verified / items.length) * 18);
      return {
        id: createId('prop'),
        storyId: story.id,
        kind: 'formula',
        origin: 'ai_dump',
        category: 'console_command',
        title: `Batch Extract · ${formatUnitLabel(story.vocabulary.unitShort, ch)} (${items.length} ${items.length === 1 ? 'change' : 'changes'})`,
        explanation: `${verified}/${items.length} extracted ${items.length === 1 ? 'line' : 'lines'} verified against chapter text. Review, edit, or accept here.`,
        confidence,
        chapter: ch,
        formulas: items.map((i) => i.currentLine.trim()),
        learningSignal: {
          category: 'console_command',
        },
        status: 'pending',
        createdAt: now,
        resolvedAt: null,
      };
    });

    onSendToInboxProposals(proposals);
    setReviewItems(null);
    if (!story.aiSettings.keepPastedText) {
      setPastedText('');
      setCustomChunks(null);
    }
  };

  const verifiedCount =
    reviewItems?.filter(
      (i) =>
        i.statement?.valid &&
        !i.alreadyInApp &&
        (i.evidenceResult.status === 'verified' || i.evidenceResult.status === 'not_required'),
    ).length ?? 0;

  const alreadyInAppCount = reviewItems?.filter((i) => i.alreadyInApp).length ?? 0;
  const unverifiedCount =
    reviewItems?.filter(
      (i) =>
        !i.alreadyInApp &&
        (i.evidenceResult.status === 'unverified' || i.evidenceResult.status === 'no_evidence'),
    ).length ?? 0;

  const selectableItems =
    reviewItems?.filter(
      (i) => Boolean(i.statement && !i.statement.diagnostics.some((d) => d.severity === 'error')),
    ) ?? [];
  const allSelectableSelected =
    selectableItems.length > 0 && selectableItems.every((i) => i.selected);

  const selectedCount = reviewItems?.filter((i) => i.selected).length ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">Batch Extract</h1>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Paste one or more {story.vocabulary.unitPlural.toLowerCase()} to extract verified
            formulas. Every line is reviewed before touching your log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPromptModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
        >
          <Code2 className="h-3.5 w-3.5 text-[var(--accent)]" />
          Prompt Template
        </button>
      </div>

      {/* Availability notice if server Gemini key is not set */}
      {aiStatus && !aiStatus.configured && (
        <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
          <div>
            Server-side Gemini extraction is currently unavailable in this environment. You can
            still preview the expanded prompt template, split chapters, and inspect entry context
            budgets below.
          </div>
        </div>
      )}

      {/* REVIEW SCREEN (Mandatory before apply) */}
      {reviewItems ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[var(--text)]">
                Review {reviewItems.length} proposed{' '}
                {reviewItems.length === 1 ? 'change' : 'changes'}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">
                {verifiedCount} verified · {unverifiedCount} unverified
                {alreadyInAppCount > 0 ? ` · ${alreadyInAppCount} already in app` : ''} ·{' '}
                {selectedCount} selected
                {repairedNotice ? ' · 1 automatic syntax repair pass completed' : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectableItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setReviewItems((prev) =>
                      prev
                        ? prev.map((r) => {
                            const hasErr =
                              !r.statement ||
                              r.statement.diagnostics.some((d) => d.severity === 'error');
                            return hasErr ? r : { ...r, selected: !allSelectableSelected };
                          })
                        : prev,
                    )
                  }
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                >
                  {allSelectableSelected ? 'Deselect All' : 'Select All'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setReviewItems(null)}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Discard
              </button>
              {verifiedCount > 0 && (
                <button
                  type="button"
                  onClick={() => applyReviewSelection(true)}
                  className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90"
                >
                  Apply Verified ({verifiedCount})
                </button>
              )}
              {onSendToInboxProposals && (
                <button
                  type="button"
                  disabled={selectedCount === 0}
                  onClick={sendReviewSelectionToInbox}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40 cursor-pointer"
                >
                  <Inbox className="h-3.5 w-3.5" />
                  Send to Inbox ({selectedCount})
                </button>
              )}
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => applyReviewSelection(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                Apply Selected ({selectedCount})
              </button>
            </div>
          </div>

          {(() => {
            const rq = reviewSearch.trim().toLowerCase();
            const itemHasErr = (item: ReviewItem) =>
              !item.statement || item.statement.diagnostics.some((d) => d.severity === 'error');
            const itemIsVerified = (item: ReviewItem) =>
              !itemHasErr(item) && item.evidenceResult.status === 'verified';
            const itemNeedsAttention = (item: ReviewItem) =>
              !itemHasErr(item) &&
              (item.evidenceResult.status === 'unverified' ||
                item.evidenceResult.status === 'no_evidence');
            const errorCount = reviewItems.filter(itemHasErr).length;
            const attentionCount = reviewItems.filter(itemNeedsAttention).length;

            const filteredReviewItems = reviewItems.filter((item) => {
              if (reviewFilter === 'verified' && !itemIsVerified(item)) return false;
              if (reviewFilter === 'attention' && !itemNeedsAttention(item)) return false;
              if (reviewFilter === 'errors' && !itemHasErr(item)) return false;
              if (!rq) return true;
              return (
                item.currentLine.toLowerCase().includes(rq) ||
                item.originalLine.toLowerCase().includes(rq) ||
                (item.statement?.plainPreview ?? '').toLowerCase().includes(rq) ||
                formatUnitLabel(story.vocabulary.unitShort, item.unitChapter)
                  .toLowerCase()
                  .includes(rq)
              );
            });

            return (
              <>
                {reviewItems.length > 2 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <SearchInput
                      value={reviewSearch}
                      onChange={setReviewSearch}
                      placeholder="Search extracted lines, entries, or chapters…"
                      ariaLabel="Search proposed changes"
                      size="sm"
                      className="min-w-[200px] flex-1"
                      count={
                        rq || reviewFilter !== 'all'
                          ? { shown: filteredReviewItems.length, total: reviewItems.length }
                          : undefined
                      }
                    />
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
                      {(
                        [
                          { id: 'all', label: `All (${reviewItems.length})` },
                          { id: 'verified', label: `Verified (${verifiedCount})` },
                          { id: 'attention', label: `Needs review (${attentionCount})` },
                          { id: 'errors', label: `Errors (${errorCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setReviewFilter(tab.id)}
                          className={`rounded-md px-2 py-1 font-medium cursor-pointer transition-colors ${
                            reviewFilter === tab.id
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  {filteredReviewItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--muted)]">
                      No proposed changes match your filter.{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setReviewSearch('');
                          setReviewFilter('all');
                        }}
                        className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Reset filter
                      </button>
                    </div>
                  ) : (
                    filteredReviewItems.map((item) => {
                      const hasErr = itemHasErr(item);
                      const ev = item.evidenceResult;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-[var(--surface)] p-3.5 flex flex-col gap-2 ${
                    hasErr
                      ? 'border-[var(--danger)]/50'
                      : ev.status === 'unverified' || ev.status === 'no_evidence'
                        ? 'border-[var(--warning)]/50'
                        : 'border-[var(--border)]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      disabled={hasErr}
                      onChange={(e) =>
                        setReviewItems((prev) =>
                          prev
                            ? prev.map((r) =>
                                r.id === item.id ? { ...r, selected: e.target.checked } : r,
                              )
                            : prev,
                        )
                      }
                      className="mt-1 accent-[var(--accent)]"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold tabular-nums text-[var(--muted)]">
                          {formatUnitLabel(story.vocabulary.unitShort, item.unitChapter)}
                        </span>
                        <span>·</span>
                        {ev.status === 'verified' && (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--success)]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified
                          </span>
                        )}
                        {ev.status === 'unverified' && (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--warning)]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Unverified quote
                          </span>
                        )}
                        {ev.status === 'no_evidence' && (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--warning)]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            No evidence
                          </span>
                        )}
                        {ev.status === 'not_required' && (
                          <span className="text-[var(--muted)]">Context line</span>
                        )}
                        {item.alreadyInApp && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-[var(--muted)]">Already in app</span>
                          </>
                        )}
                      </div>

                      {editingItemId === item.id ? (
                        <div className="mt-2 flex flex-col gap-2">
                          <input
                            type="text"
                            value={editingDraft}
                            onChange={(e) => setEditingDraft(e.target.value)}
                            className="w-full rounded-lg border border-[var(--accent)] bg-[var(--surface-2)] px-2.5 py-1.5 font-mono text-xs text-[var(--text)] outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="text-xs text-[var(--muted)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const chunk = chunks.find((c) => c.chapter === item.unitChapter);
                                const rebuilt = buildReviewItem(
                                  item.id,
                                  item.unitChapter,
                                  chunk?.text ?? pastedText,
                                  editingDraft,
                                  item.originalLine,
                                  true,
                                );
                                setReviewItems((prev) =>
                                  prev ? prev.map((r) => (r.id === item.id ? rebuilt : r)) : prev,
                                );
                                setEditingItemId(null);
                              }}
                              className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Save line
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="mt-1 text-sm font-medium text-[var(--text)]">
                            {item.statement?.plainPreview || item.currentLine}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-[var(--muted)] break-all">
                            {item.currentLine}
                          </div>
                        </>
                      )}

                      {ev.quote && (
                        <div className="mt-1.5 text-xs text-[var(--muted)]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSnippetId(expandedSnippetId === item.id ? null : item.id)
                            }
                            className="italic hover:text-[var(--text)] text-left"
                          >
                            “{ev.quote}”
                          </button>
                          {expandedSnippetId === item.id && ev.contextSnippet && (
                            <div className="mt-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[11px] not-italic text-[var(--text)]">
                              {ev.contextSnippet}
                            </div>
                          )}
                        </div>
                      )}

                      {item.statement?.diagnostics.map((d, di) => (
                        <div
                          key={di}
                          className={`mt-1 flex items-center gap-1 text-xs ${
                            d.severity === 'error'
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--warning)]'
                          }`}
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {d.headline}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItemId(item.id);
                          setEditingDraft(item.currentLine);
                        }}
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                        title="Edit line"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReviewItems((prev) =>
                            prev ? prev.filter((r) => r.id !== item.id) : prev,
                          )
                        }
                        className="rounded-lg p-1.5 text-[var(--muted)] hover:text-[var(--danger)]"
                        title="Remove line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                      );
                    })
                  )}
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        /* PASTE & SPLIT SCREEN */
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--text)]">
                  Starting {story.vocabulary.unitSingular}:
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={startChapter}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isNaN(n)) {
                      setStartChapter(n);
                      setCustomChunks(null);
                    }
                  }}
                  className="w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs font-semibold tabular-nums text-[var(--text)] outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const clip = await navigator.clipboard.readText();
                      if (clip) {
                        setPastedText((prev) => (prev ? `${prev}\n\n${clip}` : clip));
                        setCustomChunks(null);
                      }
                    } catch {
                      setErrorMsg('Clipboard access unavailable — paste directly into the box below.');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <ClipboardPaste className="h-3 w-3" />
                  Paste
                </button>
                {!pastedText.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      const u = story.vocabulary.unitSingular;
                      const ch1 = Math.floor(startChapter) + 1;
                      const ch2 = ch1 + 1;
                      setPastedText(
                        `${u} ${ch1}: Lanterns in the Mist\n\nA cold mist rolled down the cobbled street as the bell struck midnight. At the corner table, an unsealed letter awaited inspection.\n\n${u} ${ch2}: The Quiet Agreement\n\nBy dawn the harbor fog lifted, revealing a new insignia etched onto the iron gate.`,
                      );
                      setCustomChunks(null);
                    }}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                  >
                    Load sample
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                <span>
                  Context: {previewExpansion.entryCount} entries ({previewExpansion.usedDetailLevel}
                  )
                </span>
                <span>·</span>
                <span>~{previewExpansion.tokenEstimate.toLocaleString()} tokens</span>
              </div>
            </div>

            <textarea
              value={pastedText}
              onChange={(e) => {
                setPastedText(e.target.value);
                setCustomChunks(null);
              }}
              rows={10}
              placeholder={`Paste one or multiple ${story.vocabulary.unitPlural.toLowerCase()} here...\nHeadings like "Chapter 61: Title", "Ch. 62", "Session 5", or "---" are detected automatically.`}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
            />

            {/* Multi-Unit Split Preview */}
            {chunks.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">
                    Detected {chunks.length}{' '}
                    {chunks.length === 1
                      ? story.vocabulary.unitSingular.toLowerCase()
                      : story.vocabulary.unitPlural.toLowerCase()}
                  </span>
                  <span className="text-[var(--muted)]">
                    {chunks.reduce((s, c) => s + c.wordCount, 0).toLocaleString()} words total
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                  {chunks.map((c, idx) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                        <span className="truncate font-medium text-[var(--text)]">
                          {c.detectedHeading}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-[var(--muted)] tabular-nums">
                          {c.wordCount} words
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          value={c.chapter}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isNaN(val)) return;
                            const next = chunks.map((item, i) =>
                              i === idx ? { ...item, chapter: val } : item,
                            );
                            setCustomChunks(next);
                          }}
                          className="w-16 rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-right text-xs font-semibold tabular-nums text-[var(--text)]"
                          title={`Edit ${story.vocabulary.unitSingular.toLowerCase()} number`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[var(--muted)]">
                {story.aiSettings.evidenceRequired
                  ? 'Evidence quotes required & verified locally'
                  : 'Evidence quotes optional'}
              </span>
              <button
                type="button"
                disabled={running || chunks.length === 0 || (aiStatus !== null && !aiStatus.configured)}
                onClick={handleRunDump}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-40"
              >
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {progressLabel || 'Extracting...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Extract Facts
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Template Editor Modal (A11.3) */}
      {showPromptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                  Extraction Prompt Template
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Placeholders: {'{FORMULA_REFERENCE}'}, {'{KINDS}'}, {'{RELATIONS}'},{' '}
                  {'{AI_NOTES}'}, {'{FEWSHOT}'}, {'{ENTRIES}'}, {'{CHAPTER}'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPromptModal(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)] px-5 py-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAsSent((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                    showAsSent
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showAsSent ? 'Edit Template' : 'Show as sent'}
                </button>
                <button
                  type="button"
                  onClick={() => setPromptDraft(buildDefaultPromptTemplate(story))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to Default
                </button>
                {story.aiPromptHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onRestorePreviousPrompt();
                      setShowPromptModal(false);
                    }}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--text)]"
                  >
                    Restore Previous
                  </button>
                )}
              </div>
              <span className="tabular-nums text-[var(--muted)]">
                ~{previewExpansion.tokenEstimate.toLocaleString()} tokens
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {previewExpansion.missingPlaceholders.length > 0 && !showAsSent && (
                <div className="mb-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3 py-2 text-xs text-[var(--warning)]">
                  Missing recommended placeholders:{' '}
                  {previewExpansion.missingPlaceholders.join(', ')}
                </div>
              )}

              {showAsSent ? (
                <pre className="whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 font-mono text-[11px] leading-relaxed text-[var(--text)]">
                  {previewExpansion.systemPrompt}
                  {'\n\n---\n\n'}
                  {previewExpansion.userPrompt}
                </pre>
              ) : (
                <textarea
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  rows={16}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
              <button
                type="button"
                onClick={() => setShowPromptModal(false)}
                className="rounded-xl px-3 py-2 text-xs font-medium text-[var(--muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const defaultTpl = buildDefaultPromptTemplate(story);
                  onUpdatePromptTemplate(
                    promptDraft.trim() === defaultTpl.trim() ? null : promptDraft,
                    true,
                  );
                  setShowPromptModal(false);
                }}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Prompt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
