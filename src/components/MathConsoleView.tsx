import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Check,
  Clock,
  Download,
  GitBranch,
  HelpCircle,
  Inbox as InboxIcon,
  Library,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AppAdaptiveMemory,
  AuditSensitivity,
  CompiledStoryIndex,
  ConsoleMacro,
  Entry,
  ExecutionPlan,
  FolioWidget,
  InboxProposal,
  Kind,
  MathConsoleSettings,
  MathEngineMemory,
  MediaItem,
  OpSource,
  ProposalCategory,
  RelationType,
  SavedConsoleQuery,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatUnitLabel } from '../engine/normalize';
import { buildDefaultLedgerColumns, DEFAULT_SCHEMA_QUERY } from '../utils/folioEngine';
import {
  buildFormulaProposal,
  evaluateConsoleInput,
  generateStoryExamplePrompts,
  type ConsoleContext,
  type ConsoleResult,
  type RelationDisambiguationChoice,
} from '../utils/mathConsoleEngine';
import { runMathematicalAudit } from '../utils/mathAdvisor';
import {
  calibrateConfidence,
  ensureAppMemory,
  ensureMathMemory,
  extractLearningTokens,
  getCategoryPosterior,
} from '../utils/mathLearning';
import { ensureMathSettings } from '../utils/mathSettings';
import { ClickableFormulaText } from './ClickableFormulaText';
import { SearchableOptionSelect } from './SearchablePickers';
import { SearchInput, UnderlineTabs } from './UiPrimitives';
import {
  analyzeConsoleDraft,
  type ConsoleAutocompleteItem,
} from '../utils/consoleAssist';
import { loadStoryPageMemory, saveStoryPageMemoryPatch } from '../utils/pageMemory';
import {
  ConsoleCommandBuilder,
  ConsoleWritingGuide,
} from './ConsoleGuideAndBuilder';
import { AiDumpView } from './AiDumpView';
import { ChapterDiffPanel } from './TimelineInsightsPanels';

export type ConsoleTab = 'console' | 'audit' | 'diff' | 'extract' | 'memory';

interface TranscriptItem {
  id: string;
  input: string;
  result: ConsoleResult;
  queuedProposalId?: string;
  createdInFolio?: { boardName: string; isBoard?: boolean };
}

const CATEGORY_LABELS: Record<ProposalCategory, string> = {
  console_command: 'Console Command',
  console_bulk: 'Bulk Command',
  temporal_paradox: 'Continuity Audit',
  duplicate_identity: 'Duplicate / Persona',
  link_prediction: 'Link Prediction',
  phrase_promotion: 'Studio Phrase Upgrade',
  shortcut_suggestion: 'Shortcut Upgrade',
  role_mapping: 'Role Mapping Upgrade',
  library_grouping: 'Library Grouping Upgrade',
  nav_optimization: 'Mobile Nav Upgrade',
};

const ROUTE_LABELS: Record<string, string> = {
  overview: 'Overview',
  library: 'Library',
  atlas: 'Maps',
  capture: 'Capture',
  map: 'Mindmap',
  chart: 'Timeline',
  logs: 'Log',
  inbox: 'Inbox',
  console: 'Console',
  dump: 'Batch Extract',
  settings: 'Studio',
};

interface MathConsoleViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  pendingProposalsCount: number;
  appMemory?: AppAdaptiveMemory;
  onQueueProposal: (proposal: InboxProposal) => void;
  onDismissAuditSuggestion: (proposal: InboxProposal) => void;
  onTeachPhrase: (phrase: string, relationTypeId: string) => void;
  onForgetLearnedPhrase: (token: string, relationTypeId: string) => void;
  onRestoreDismissedRule: (ruleKey: string) => void;
  onResetStoryLearning: () => void;
  onRecordInteraction: (commandText: string, touchedEntryIds: string[]) => void;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  onOpenInbox: () => void;
  onUpdateMathSettings?: (patch: Partial<MathConsoleSettings>) => void;
  otherStoriesWithMemory?: Array<{
    id: string;
    name: string;
    emoji: string;
    learnedCount: number;
  }>;
  onImportLearnedPhrases?: (sourceStoryId: string) => number;
  initialTab?: ConsoleTab;
  media?: MediaItem[];
  batchExtractProps?: {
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
  };
  onUpdateSavedQueries?: (queries: SavedConsoleQuery[]) => void;
  onNavigateFromConsole?: (
    action: Extract<ConsoleResult, { kind: 'app_action' }>['action'],
  ) => void;
  onOpenFolioWithWidget?: (widget: FolioWidget, boardName?: string) => void;
  onAddFolioWidget?: (widget: FolioWidget, boardName?: string, openAfter?: boolean) => void;
  onCreateFolioBoard?: (name: string, description?: string, openAfter?: boolean) => void;
  onOpenLibraryWithKind?: (kindId: string | null, searchText?: string) => void;
  onOpenMindmapFocus?: (entryId: string) => void;
}

export function MathConsoleView({
  story,
  kinds,
  relationTypes,
  entries,
  index,
  pendingProposalsCount,
  appMemory,
  onQueueProposal,
  onDismissAuditSuggestion,
  onTeachPhrase,
  onForgetLearnedPhrase,
  onRestoreDismissedRule,
  onResetStoryLearning,
  onRecordInteraction,
  onPeekEntry,
  onOpenEntry,
  onOpenInbox,
  onUpdateMathSettings,
  otherStoriesWithMemory = [],
  onImportLearnedPhrases,
  initialTab,
  media = [],
  batchExtractProps,
  onUpdateSavedQueries,
  onNavigateFromConsole,
  onOpenFolioWithWidget,
  onAddFolioWidget,
  onCreateFolioBoard,
  onOpenLibraryWithKind,
  onOpenMindmapFocus,
}: MathConsoleViewProps) {
  const [activeTab, setActiveTab] = useState<ConsoleTab>(() => {
    if (initialTab) return initialTab;
    const saved = loadStoryPageMemory(story.id).consoleTab as ConsoleTab | undefined;
    return saved ?? 'console';
  });
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    saveStoryPageMemoryPatch(story.id, { consoleTab: activeTab });
  }, [story.id, activeTab]);
  const [input, setInput] = useState('');
  const [historyCursor, setHistoryCursor] = useState(-1);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [queuedRuleKeys, setQueuedRuleKeys] = useState<Set<string>>(() => new Set());
  const [auditNonce, setAuditNonce] = useState(0);
  const [activeHelperPanel, setActiveHelperPanel] = useState<
    'none' | 'builder' | 'guide' | 'history' | 'macros'
  >('none');
  const [macroTrigger, setMacroTrigger] = useState('');
  const [macroTemplate, setMacroTemplate] = useState('');
  const [macroDesc, setMacroDesc] = useState('');
  const [importSourceStoryId, setImportSourceStoryId] = useState(
    otherStoriesWithMemory[0]?.id ?? '',
  );
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [macroSearch, setMacroSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [phraseSearch, setPhraseSearch] = useState('');
  const [showAllLearnedPhrases, setShowAllLearnedPhrases] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const mathSettings = useMemo(
    () => ensureMathSettings(story.mathSettings),
    [story.mathSettings],
  );
  const memory: MathEngineMemory = useMemo(
    () => ensureMathMemory(story.mathMemory),
    [story.mathMemory],
  );
  const safeAppMemory: AppAdaptiveMemory = useMemo(
    () => ensureAppMemory(appMemory),
    [appMemory],
  );

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const relsById = useMemo(() => new Map(relationTypes.map((r) => [r.id, r])), [relationTypes]);

  const consoleCtx: ConsoleContext = useMemo(
    () => ({
      story,
      kinds,
      relationTypes,
      entries,
      index,
      memory,
    }),
    [story, kinds, relationTypes, entries, index, memory],
  );

  const examplePrompts = useMemo(
    () => generateStoryExamplePrompts(consoleCtx),
    [consoleCtx],
  );

  const auditReport = useMemo(
    () => {
      void auditNonce;
      return runMathematicalAudit({
        story,
        kinds,
        relationTypes,
        entries,
        index,
        memory,
        appMemory: safeAppMemory,
        existingProposals: story.proposals ?? [],
      });
    },
    [auditNonce, story, kinds, relationTypes, entries, index, memory, safeAppMemory],
  );

  const totalAuditCount =
    auditReport.storySuggestions.length + auditReport.appSuggestions.length;

  // Context-aware live intent indicator + smart autocomplete (starters, kinds, phrases, entries, macros)
  const draftAssist = useMemo(
    () =>
      analyzeConsoleDraft(input, {
        story,
        kinds,
        relationTypes,
        entries,
        index,
        memory,
        macros: mathSettings.macros,
      }),
    [input, story, kinds, relationTypes, entries, index, memory, mathSettings.macros],
  );

  const savedQueries = story.savedConsoleQueries ?? [];

  const handleSaveQuery = (queryText: string, label?: string) => {
    if (!onUpdateSavedQueries) return;
    const clean = queryText.trim();
    if (!clean) return;
    if (savedQueries.some((q) => q.prompt.toLowerCase() === clean.toLowerCase())) return;
    const next: SavedConsoleQuery = {
      id: createId('sq'),
      name: (label || clean).slice(0, 48),
      prompt: clean,
      createdAt: Date.now(),
    };
    onUpdateSavedQueries([next, ...savedQueries]);
  };

  const handleDeleteSavedQuery = (id: string) => {
    if (!onUpdateSavedQueries) return;
    onUpdateSavedQueries(savedQueries.filter((q) => q.id !== id));
  };

  const runPrompt = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    const result = evaluateConsoleInput(clean, consoleCtx);
    setTranscript((prev) => [{ id: createId('tr'), input: clean, result }, ...prev].slice(0, 25));
    onRecordInteraction(clean, result.touchedEntryIds);
    setInput('');
    setHistoryCursor(-1);
    if (result.kind === 'app_action' && onNavigateFromConsole) {
      onNavigateFromConsole(result.action);
    }
  };

  const applyAutocompleteItem = (item: ConsoleAutocompleteItem) => {
    if (item.mode === 'replace_all') {
      setInput(item.insertValue);
    } else if (item.mode === 'replace_trailing') {
      const parts = input.trim().split(/\s+/);
      parts[parts.length - 1] = item.insertValue;
      setInput(`${parts.join(' ')} `);
    } else {
      setInput(`${input}${item.insertValue}`);
    }
    inputRef.current?.focus();
  };

  const handleInsertPrompt = (text: string) => {
    setInput(text);
    window.setTimeout(() => {
      inputRef.current?.focus();
      const len = text.length;
      inputRef.current?.setSelectionRange(len, len);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && draftAssist.suggestions.length > 0) {
      e.preventDefault();
      applyAutocompleteItem(draftAssist.suggestions[0]);
      return;
    }
    if (e.key === 'Escape' && input) {
      e.preventDefault();
      setInput('');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      runPrompt(input);
      return;
    }
    if (e.key === 'ArrowUp' && memory.commandHistory.length > 0) {
      e.preventDefault();
      const nextIdx = Math.min(historyCursor + 1, memory.commandHistory.length - 1);
      setHistoryCursor(nextIdx);
      setInput(memory.commandHistory[nextIdx]);
      return;
    }
    if (e.key === 'ArrowDown' && historyCursor >= 0) {
      e.preventDefault();
      const nextIdx = historyCursor - 1;
      setHistoryCursor(nextIdx);
      setInput(nextIdx < 0 ? '' : memory.commandHistory[nextIdx]);
    }
  };

  const handleQueueFromTranscript = (itemId: string, proposal: InboxProposal) => {
    onQueueProposal(proposal);
    setTranscript((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, queuedProposalId: proposal.id } : item,
      ),
    );
  };

  const handleTeachAndQueueDisambiguation = (
    itemId: string,
    res: Extract<ConsoleResult, { kind: 'disambiguate_relation' }>,
    choice: RelationDisambiguationChoice,
    alsoProposeStudioPhrase: boolean,
  ) => {
    onTeachPhrase(res.unknownPhrase, choice.relationTypeId);
    const { proposal } = buildFormulaProposal(consoleCtx, {
      category: 'console_command',
      title: `${res.sourceName} ${choice.relationName} ${res.targetName}${res.role ? ` (${res.role})` : ''}`,
      explanation: `Learned "${res.unknownPhrase}" → "${choice.relationName}" from your selection.`,
      chapter: res.chapter,
      formulas: [choice.previewFormula],
      rawConfidence: 94,
      phraseTokens: Array.from(
        new Set([res.unknownPhrase.toLowerCase(), ...extractLearningTokens(res.unknownPhrase)]),
      ),
      relationTypeId: choice.relationTypeId,
      entryIds: [res.sourceEntryId, res.targetEntryId],
      evidence: `${res.sourceName} ${res.unknownPhrase} ${res.targetName}`,
    });
    onQueueProposal(proposal);

    if (alsoProposeStudioPhrase) {
      const studioProp: InboxProposal = {
        id: createId('prop'),
        storyId: story.id,
        kind: 'app_action',
        origin: 'app_advisor',
        category: 'phrase_promotion',
        title: `Teach Studio: add "${res.unknownPhrase}" to "${choice.relationName}"`,
        explanation: `Adds "${res.unknownPhrase}" as a native phrase on "${choice.relationName}" across Capture Text and Console.`,
        confidence: calibrateConfidence(92, memory, 'phrase_promotion'),
        chapter: res.chapter,
        appAction: {
          type: 'add_relation_phrase',
          relationTypeId: choice.relationTypeId,
          phrase: res.unknownPhrase,
        },
        ruleKey: `app:phrase:${choice.relationTypeId}:${res.unknownPhrase.toLowerCase()}`,
        learningSignal: {
          category: 'phrase_promotion',
          phraseTokens: [res.unknownPhrase.toLowerCase()],
          relationTypeId: choice.relationTypeId,
        },
        status: 'pending',
        createdAt: Date.now(),
        resolvedAt: null,
      };
      onQueueProposal(studioProp);
    }

    setTranscript((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, queuedProposalId: proposal.id } : item,
      ),
    );
  };

  const learnedTokenRows = useMemo(() => {
    const out: Array<{
      token: string;
      relationTypeId: string;
      relationName: string;
      weight: number;
      alreadyInStudio: boolean;
    }> = [];
    for (const [token, map] of Object.entries(memory.tokenRelationWeights)) {
      for (const [relId, weight] of Object.entries(map)) {
        const rel = relsById.get(relId);
        if (!rel || rel.archived) continue;
        const alreadyInStudio =
          rel.name.toLowerCase() === token.toLowerCase() ||
          rel.phrases.some((p) => p.toLowerCase() === token.toLowerCase());
        out.push({
          token,
          relationTypeId: relId,
          relationName: rel.name,
          weight,
          alreadyInStudio,
        });
      }
    }
    out.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
    return out;
  }, [memory.tokenRelationWeights, relsById]);

  const topSalienceEntries = useMemo(() => {
    return Object.entries(memory.entitySalience)
      .map(([id, score]) => {
        const entry = entriesById.get(id);
        const kind = entry ? kindsById.get(entry.kindId) : undefined;
        return entry && entry.deletedAt === null ? { entry, kind, score } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [memory.entitySalience, entriesById, kindsById]);

  const categoryRows = useMemo(() => {
    return (Object.entries(memory.categoryStats) as Array<
      [ProposalCategory, { accepted: number; modified: number; rejected: number }]
    >)
      .filter(([, s]) => Boolean(s) && s.accepted + s.modified + s.rejected > 0)
      .map(([cat, s]) => ({
        category: cat,
        label: CATEGORY_LABELS[cat] ?? cat,
        ...s,
        posteriorPct: Math.round(getCategoryPosterior(memory, cat) * 100),
      }))
      .sort((a, b) => b.accepted + b.modified + b.rejected - (a.accepted + a.modified + a.rejected));
  }, [memory]);

  const dismissedKeys = useMemo(
    () => Object.entries(memory.dismissedRuleKeys).sort((a, b) => b[1] - a[1]),
    [memory.dismissedRuleKeys],
  );

  const routeUsageRows = useMemo(() => {
    const rows = Object.entries(safeAppMemory.routeVisits)
      .filter(([r]) => Boolean(ROUTE_LABELS[r]))
      .map(([r, count]) => ({ route: r, label: ROUTE_LABELS[r], count }))
      .sort((a, b) => b.count - a.count);
    const max = rows[0]?.count ?? 1;
    return rows.map((r) => ({ ...r, pct: Math.round((r.count / max) * 100) }));
  }, [safeAppMemory.routeVisits]);

  const renderResultCard = (item: TranscriptItem) => {
    const { result } = item;
    return (
      <section
        key={item.id}
        className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
      >
        {/* Prompt echo + result header */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[var(--muted)] truncate">
              {item.input}
            </div>
            <h2 className="mt-0.5 text-sm sm:text-base font-semibold text-[var(--text)]">
              {result.title}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">{result.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onUpdateSavedQueries && (
              <button
                type="button"
                onClick={() => handleSaveQuery(item.input, result.title)}
                disabled={savedQueries.some(
                  (q) => q.prompt.toLowerCase() === item.input.trim().toLowerCase(),
                )}
                title="Save this query for 1-click re-run"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInput(item.input);
                inputRef.current?.focus();
              }}
              className="text-xs font-medium text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0"
            >
              Reuse
            </button>
          </div>
        </div>

        {/* 1. Centrality Table */}
        {result.kind === 'centrality' && (
          <div className="overflow-x-auto">
            {result.rows.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-3">
                No entries visible at this chapter yet.
              </p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Entry</th>
                    <th className="py-2 pr-3 font-medium">Kind</th>
                    <th className="py-2 px-2 text-right font-medium">Links</th>
                    <th className="py-2 px-2 text-right font-medium">PageRank</th>
                    <th className="py-2 px-2 text-right font-medium">Bridge</th>
                    <th className="py-2 pl-2 text-right font-medium">Index</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {result.rows.map((row, idx) => (
                    <tr key={row.entryId} className="hover:bg-[var(--surface-2)] transition-colors">
                      <td className="py-2 pr-3 tabular-nums text-[var(--muted)]">{idx + 1}</td>
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => onPeekEntry(row.entryId)}
                          className="font-semibold text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer text-left"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2 pr-3 text-[var(--muted)]">{row.kindName}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--text)]">
                        {row.degree}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--text)]">
                        {row.pageRank}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[var(--text)]">
                        {row.betweenness}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums text-[var(--accent)]">
                        {row.composite}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* 2. Shortest Path Chain */}
        {result.kind === 'path' && (
          <div className="flex flex-col gap-2">
            {!result.connected ? (
              <p className="text-xs text-[var(--muted)]">
                These entries belong to separate components at this chapter.
              </p>
            ) : result.steps.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">Both names resolve to the same entry.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {result.steps.map((step, i) => (
                  <li
                    key={`${step.fromId}-${step.toId}-${i}`}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                  >
                    <span className="font-mono tabular-nums text-[var(--muted)]">{i + 1}.</span>
                    <button
                      type="button"
                      onClick={() => onPeekEntry(step.fromId)}
                      className="font-semibold text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {step.fromName}
                    </button>
                    <span className="text-[var(--muted)]">→</span>
                    <span className="font-medium" style={{ color: step.relationColor }}>
                      {step.relationName}
                      {step.role ? ` (${step.role})` : ''}
                    </span>
                    <span className="text-[var(--muted)]">→</span>
                    <button
                      type="button"
                      onClick={() => onPeekEntry(step.toId)}
                      className="font-semibold text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {step.toName}
                    </button>
                    <span className="ml-auto text-[11px] tabular-nums text-[var(--muted)]">
                      {formatUnitLabel(story.vocabulary.unitShort, step.chapter)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* 3. Entry List */}
        {result.kind === 'entries' && (
          <div>
            {result.rows.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-2">No matching entries found.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {result.rows.map((row) => (
                  <li
                    key={`${row.entryId}-${row.detail}`}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 py-2.5 sm:py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onPeekEntry(row.entryId)}
                        className="font-semibold text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer truncate max-w-full text-left"
                      >
                        {row.name}
                      </button>
                      <span className="text-[var(--muted)]">·</span>
                      <span className="text-[var(--muted)]">{row.kindName}</span>
                      {row.status && (
                        <>
                          <span className="text-[var(--muted)]">·</span>
                          <span className="text-[var(--muted)]">{row.status}</span>
                        </>
                      )}
                    </div>
                    <span className="text-[var(--muted)] leading-snug sm:truncate sm:max-w-[300px]">
                      {row.detail}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* 4. Temporal Diff */}
        {result.kind === 'diff' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[var(--text)]">
                New Entries ({result.diff.newEntries.length})
              </div>
              {result.diff.newEntries.length === 0 ? (
                <p className="text-[var(--muted)]">None in this range.</p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {result.diff.newEntries.map((ne) => (
                    <li key={ne.entryId} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPeekEntry(ne.entryId)}
                        className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {ne.name}
                      </button>
                      <span className="text-[var(--muted)]">· {ne.kindName}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="font-semibold text-[var(--text)] pt-2">
                Field Changes ({result.diff.fieldChanges.length})
              </div>
              {result.diff.fieldChanges.length === 0 ? (
                <p className="text-[var(--muted)]">None in this range.</p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {result.diff.fieldChanges.map((fc, idx) => (
                    <li key={`${fc.entryId}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => onPeekEntry(fc.entryId)}
                        className="font-medium text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {fc.name}
                      </button>
                      <span className="text-[var(--muted)]">
                        {' '}
                        · {fc.fieldLabel}: {fc.before} → <strong className="text-[var(--text)]">{fc.after}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--text)]">
                Links Opened ({result.diff.openedLinks.length})
              </div>
              {result.diff.openedLinks.length === 0 ? (
                <p className="text-[var(--muted)]">None in this range.</p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {result.diff.openedLinks.map((ol, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => onPeekEntry(ol.fromId)}
                        className="font-medium text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {ol.fromName}
                      </button>{' '}
                      <span className="text-[var(--muted)]">{ol.relationName}</span>{' '}
                      <button
                        type="button"
                        onClick={() => onPeekEntry(ol.toId)}
                        className="font-medium text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {ol.toName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="font-semibold text-[var(--text)] pt-2">
                Links Ended ({result.diff.closedLinks.length})
              </div>
              {result.diff.closedLinks.length === 0 ? (
                <p className="text-[var(--muted)]">None in this range.</p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {result.diff.closedLinks.map((cl, idx) => (
                    <li key={idx} className="text-[var(--muted)]">
                      {cl.fromName} · {cl.relationName} · {cl.toName}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* 5. Entry Comparison */}
        {result.kind === 'compare' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <div>
                <div className="text-[var(--muted)]">Jaccard Overlap</div>
                <div className="text-lg font-semibold tabular-nums text-[var(--accent)]">
                  {result.comparison.jaccardSimilarity}%
                </div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Shared Connections</div>
                <div className="text-lg font-semibold tabular-nums text-[var(--text)]">
                  {result.comparison.sharedNeighbors.length}
                </div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Unique Links</div>
                <div className="text-lg font-semibold tabular-nums text-[var(--text)]">
                  {result.comparison.leftOnlyCount} / {result.comparison.rightOnlyCount}
                </div>
              </div>
            </div>

            {result.comparison.sharedNeighbors.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--muted)]">Shared:</span>
                {result.comparison.sharedNeighbors.map((n) => (
                  <button
                    key={n.entryId}
                    type="button"
                    onClick={() => onPeekEntry(n.entryId)}
                    className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {n.name}
                  </button>
                ))}
              </div>
            )}

            {result.comparison.fieldDiffs.length > 0 && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-1.5 pr-3 font-medium">Field</th>
                    <th className="py-1.5 pr-3 font-medium">{result.comparison.leftName}</th>
                    <th className="py-1.5 font-medium">{result.comparison.rightName}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {result.comparison.fieldDiffs.map((fd) => (
                    <tr key={fd.label}>
                      <td className="py-1.5 pr-3 text-[var(--muted)]">{fd.label}</td>
                      <td className="py-1.5 pr-3 text-[var(--text)]">{fd.leftValue}</td>
                      <td className="py-1.5 text-[var(--text)]">{fd.rightValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* 6. Stats */}
        {result.kind === 'stats' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {result.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
                >
                  <div className="text-[11px] text-[var(--muted)]">{m.label}</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text)]">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--muted)]">By Kind</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {result.kindBreakdown.map((kb) => (
                  <div
                    key={kb.kindId}
                    className="flex items-center justify-between text-xs border-b border-[var(--border)] py-1.5"
                  >
                    <span className="text-[var(--text)] font-medium">{kb.name}</span>
                    <span className="font-mono tabular-nums text-[var(--muted)]">{kb.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7. Entry Dossier */}
        {result.kind === 'dossier' && (
          <div className="space-y-3 text-xs">
            {result.snapshot.description && (
              <p className="text-sm text-[var(--text)] leading-relaxed">
                {result.snapshot.description}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {result.snapshot.kind.fields
                .filter((f) => !f.archived && result.snapshot.fields[f.id]?.value)
                .map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between border-b border-[var(--border)] py-1"
                  >
                    <span className="text-[var(--muted)]">{f.label}</span>
                    <span className="font-medium text-[var(--text)]">
                      {result.snapshot.fields[f.id].value}
                    </span>
                  </div>
                ))}
            </div>
            {result.links.length > 0 && (
              <div className="space-y-1">
                <div className="font-medium text-[var(--muted)]">Active Links</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {result.links.slice(0, 12).map((l, idx) => (
                    <span key={`${l.otherId}-${idx}`}>
                      <span className="text-[var(--muted)]">{l.relationLabel}</span>{' '}
                      <button
                        type="button"
                        onClick={() => onPeekEntry(l.otherId)}
                        className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {l.otherName}
                      </button>
                      {l.role ? <span className="text-[var(--muted)]"> ({l.role})</span> : null}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onOpenEntry(result.entryId)}
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open Full Sheet
              </button>
            </div>
          </div>
        )}

        {/* 8. Compiled Proposal Draft -> Send to Inbox */}
        {result.kind === 'proposal_draft' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span>{CATEGORY_LABELS[result.proposal.category]}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatUnitLabel(story.vocabulary.unitShort, result.proposal.chapter)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-[var(--text)]">
                {result.proposal.confidence}% calibrated match
              </span>
            </div>

            <p className="text-xs text-[var(--muted)]">{result.proposal.explanation}</p>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-xs text-[var(--text)] space-y-1 max-h-56 overflow-y-auto">
              {(result.proposal.formulas ?? []).map((line, i) => (
                <div key={i} className="break-words">
                  <ClickableFormulaText
                    text={line}
                    entries={entries}
                    kinds={kinds}
                    onClickEntry={onPeekEntry}
                  />
                </div>
              ))}
            </div>

            {result.compileErrors.length > 0 && (
              <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {result.compileErrors.join(' · ')}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {item.queuedProposalId ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--success)]">
                    <Check className="h-3.5 w-3.5" />
                    Sent to Inbox
                  </span>
                  <button
                    type="button"
                    onClick={onOpenInbox}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Review in Inbox
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleQueueFromTranscript(item.id, result.proposal)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send to Inbox
                </button>
              )}
            </div>
          </div>
        )}

        {/* 8b. Direct Folio Widget / Board Creation Draft */}
        {result.kind === 'folio_draft' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {result.previewSummary.map((line, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-medium text-[var(--text)]"
                >
                  {line}
                </span>
              ))}
            </div>

            {result.widget?.type === 'note' && result.widget.noteText && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text)] whitespace-pre-wrap">
                {result.widget.noteText}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {item.createdInFolio ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--success)]">
                    <Check className="h-3.5 w-3.5" />
                    {item.createdInFolio.isBoard
                      ? `Created board "${item.createdInFolio.boardName}"`
                      : `Added to "${item.createdInFolio.boardName}"`}
                  </span>
                  {onNavigateFromConsole && (
                    <button
                      type="button"
                      onClick={() => onNavigateFromConsole({ type: 'navigate', route: 'folio' })}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Open Folio
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              ) : result.createBoardOnly ? (
                <>
                  {onCreateFolioBoard && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onCreateFolioBoard(result.boardName, result.boardDescription, false);
                          setTranscript((prev) =>
                            prev.map((t) =>
                              t.id === item.id
                                ? { ...t, createdInFolio: { boardName: result.boardName, isBoard: true } }
                                : t,
                            ),
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create Board
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onCreateFolioBoard(result.boardName, result.boardDescription, true);
                          setTranscript((prev) =>
                            prev.map((t) =>
                              t.id === item.id
                                ? { ...t, createdInFolio: { boardName: result.boardName, isBoard: true } }
                                : t,
                            ),
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        Create &amp; Open Folio
                      </button>
                    </>
                  )}
                </>
              ) : (
                result.widget && (onAddFolioWidget || onOpenFolioWithWidget) && (
                  <>
                    {onAddFolioWidget && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddFolioWidget(result.widget!, result.boardName, false);
                          setTranscript((prev) =>
                            prev.map((t) =>
                              t.id === item.id
                                ? { ...t, createdInFolio: { boardName: result.boardName } }
                                : t,
                            ),
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add to Folio
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (onAddFolioWidget) {
                          onAddFolioWidget(result.widget!, result.boardName, true);
                        } else if (onOpenFolioWithWidget) {
                          onOpenFolioWithWidget(result.widget!, result.boardName);
                        }
                        setTranscript((prev) =>
                          prev.map((t) =>
                            t.id === item.id
                              ? { ...t, createdInFolio: { boardName: result.boardName } }
                              : t,
                          ),
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      Add &amp; Open Folio
                    </button>
                  </>
                )
              )}
            </div>
          </div>
        )}

        {/* 9. Interactive Relation Disambiguation & Online Phrase Teaching */}
        {result.kind === 'disambiguate_relation' && (
          <div className="space-y-3">
            {item.queuedProposalId ? (
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--success)]">
                  <Check className="h-3.5 w-3.5" />
                  Learned "{result.unknownPhrase}" & sent proposal to Inbox
                </span>
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Open Inbox →
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {result.choices.map((ch) => (
                  <div
                    key={ch.relationTypeId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text)]">
                        {ch.relationName}
                        <span className="ml-2 font-normal text-[var(--muted)]">
                          {ch.directed ? `→ ${ch.reverseName}` : '↔ mutual'}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[var(--muted)] truncate mt-0.5">
                        {ch.previewFormula}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleTeachAndQueueDisambiguation(item.id, result, ch, false)
                        }
                        className="rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer whitespace-nowrap"
                      >
                        Teach & Queue
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleTeachAndQueueDisambiguation(item.id, result, ch, true)
                        }
                        title="Also propose permanently adding this phrase to Studio Relations"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                      >
                        + Studio Phrase
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 10. Direct Workspace App Action */}
        {result.kind === 'app_action' && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--muted)]">Workspace command executed.</span>
            {onNavigateFromConsole && (
              <button
                type="button"
                onClick={() => onNavigateFromConsole(result.action)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent)] cursor-pointer"
              >
                Run action again
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* 11. Help / Suggestions */}
        {result.kind === 'help' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {result.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => runPrompt(s)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)]/70 pt-2.5 text-xs">
              <span className="text-[var(--muted)]">Not sure how to phrase it?</span>
              <button
                type="button"
                onClick={() => setActiveHelperPanel('builder')}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Open Command Builder
              </button>
              <span className="text-[var(--muted)]">·</span>
              <button
                type="button"
                onClick={() => setActiveHelperPanel('guide')}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open Writing Guide
              </button>
            </div>
          </div>
        )}

        {/* Cross-App Action Bar for Analytical Results */}
        {(result.kind === 'entries' ||
          result.kind === 'centrality' ||
          result.kind === 'stats' ||
          result.kind === 'path') && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border)]/70 text-xs">
            <span className="text-[11px] text-[var(--muted)] mr-1">Act on results:</span>
            {onOpenFolioWithWidget && (
              <button
                type="button"
                onClick={() => {
                  const uniqueKindIds =
                    result.kind === 'entries'
                      ? Array.from(new Set(result.rows.map((r) => r.kindId)))
                      : result.kind === 'centrality'
                        ? Array.from(new Set(result.rows.map((r) => r.kindId)))
                        : [];
                  const widget: FolioWidget =
                    result.kind === 'centrality'
                      ? {
                          id: createId('fw'),
                          type: 'leaderboard',
                          title: result.title,
                          subtitle: `Saved from Console: "${item.input}"`,
                          width: 'half',
                          query: {
                            ...DEFAULT_SCHEMA_QUERY,
                            kindIds: uniqueKindIds.length === 1 ? uniqueKindIds : [],
                          },
                          metric: { type: 'degree' },
                          limit: 12,
                        }
                      : result.kind === 'stats'
                        ? {
                            id: createId('fw'),
                            type: 'donut',
                            title: result.title,
                            subtitle: `Saved from Console: "${item.input}"`,
                            width: 'half',
                            query: { ...DEFAULT_SCHEMA_QUERY },
                            groupBy: { type: 'kind' },
                            metric: { type: 'count' },
                            limit: 12,
                          }
                        : {
                            id: createId('fw'),
                            type: 'ledger',
                            title: result.title,
                            subtitle: `Saved from Console: "${item.input}"`,
                            width: 'full',
                            query: {
                              ...DEFAULT_SCHEMA_QUERY,
                              kindIds: uniqueKindIds.length === 1 ? uniqueKindIds : [],
                            },
                            ledgerColumns: buildDefaultLedgerColumns(
                              kinds,
                              relationTypes,
                              uniqueKindIds.length === 1 ? uniqueKindIds : [],
                            ),
                            ledgerSortBy: 'col_degree',
                            ledgerSortDir: 'desc',
                          };
                  onOpenFolioWithWidget(widget, 'Console Exports');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Save to Folio
              </button>
            )}
            {onOpenMindmapFocus && result.touchedEntryIds.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenMindmapFocus(result.touchedEntryIds[0])}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Visualize on Mindmap
              </button>
            )}
            {onOpenLibraryWithKind && (
              <button
                type="button"
                onClick={() => {
                  const kindIds =
                    result.kind === 'entries'
                      ? Array.from(new Set(result.rows.map((r) => r.kindId)))
                      : result.kind === 'centrality'
                        ? Array.from(new Set(result.rows.map((r) => r.kindId)))
                        : [];
                  onOpenLibraryWithKind(kindIds.length === 1 ? kindIds[0] : null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <Library className="h-3.5 w-3.5" />
                Open in Library
              </button>
            )}
            {(result.kind === 'entries' || result.kind === 'centrality') &&
              result.rows.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    runPrompt(`compare ${result.rows[0].name} and ${result.rows[1].name}`)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Compare Top 2
                </button>
              )}
          </div>
        )}
      </section>
    );
  };

  const renderAuditCard = (prop: InboxProposal) => {
    const isQueued = Boolean(prop.ruleKey && queuedRuleKeys.has(prop.ruleKey));
    return (
      <article
        key={prop.id}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--text)]">
              {CATEGORY_LABELS[prop.category]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{prop.confidence}% confidence</span>
            {prop.kind === 'formula' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatUnitLabel(story.vocabulary.unitShort, prop.chapter)}
                </span>
              </>
            )}
          </div>
          <span>{prop.kind === 'app_action' ? 'Workspace upgrade' : 'Story formula'}</span>
        </div>

        <h3 className="text-sm font-semibold text-[var(--text)]">{prop.title}</h3>
        <p className="text-xs text-[var(--muted)] leading-relaxed">{prop.explanation}</p>

        {prop.formulas && prop.formulas.length > 0 && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs text-[var(--text)]">
            {prop.formulas.map((f, i) => (
              <div key={i}>{f}</div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
          {isQueued ? (
            <>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                <Check className="h-3.5 w-3.5" />
                Sent to Inbox
              </span>
              <button
                type="button"
                onClick={onOpenInbox}
                className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Open Inbox →
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onQueueProposal(prop);
                  if (prop.ruleKey) {
                    setQueuedRuleKeys((prev) => new Set(prev).add(prop.ruleKey!));
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                Send to Inbox
              </button>
              <button
                type="button"
                onClick={() => onDismissAuditSuggestion(prop)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                Dismiss
              </button>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--text)]">
            Math Console
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Local graph queries, bulk commands, custom macros, and self-improving story & workspace
            proposals. Every change goes to Inbox for your approval.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenInbox}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <InboxIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
          Inbox Queue
          <span className="font-mono tabular-nums text-[var(--accent)]">
            ({pendingProposalsCount})
          </span>
        </button>
      </div>

      {/* Single-Row Editorial Underline Tabs */}
      <UnderlineTabs
        ariaLabel="Console sections"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'console',
            label: 'Query & Command',
            shortLabel: 'Query',
            count: transcript.length || undefined,
          },
          {
            id: 'audit',
            label: 'Story & Workspace Audit',
            shortLabel: 'Audit',
            count: totalAuditCount,
          },
          {
            id: 'diff',
            label: 'Recap & Diff',
            shortLabel: 'Diff',
          },
          ...(batchExtractProps
            ? [
                {
                  id: 'extract' as const,
                  label: 'Batch Extract',
                  shortLabel: 'Extract',
                },
              ]
            : []),
          {
            id: 'memory',
            label: 'Learning Memory',
            shortLabel: 'Memory',
            count: memory.totalInteractions || undefined,
          },
        ]}
      />

      {/* TAB 1: QUERY & COMMAND */}
      {activeTab === 'console' && (
        <div className="flex flex-col gap-4">
          {/* Interactive Command Bar */}
          <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPrompt(input);
              }}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15 transition-[border-color,box-shadow]"
            >
              <Terminal className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='Type a question ("rank by centrality", "who is in ...") or command ("move everyone in ...")...'
                aria-label="Console query or command input"
                className="w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
              />
              {input && (
                <button
                  type="button"
                  onClick={() => setInput('')}
                  aria-label="Clear command input"
                  className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Run
              </button>
            </form>

            {/* Live Intent Indicator + Context-Aware Autocomplete */}
            {(draftAssist.intent || draftAssist.suggestions.length > 0) && (
              <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)]/80 bg-[var(--surface-2)]/55 px-3 py-2.5 text-xs">
                {draftAssist.intent && (
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        draftAssist.intent.kind === 'query'
                          ? 'text-[var(--accent)]'
                          : draftAssist.intent.kind === 'command' ||
                              draftAssist.intent.kind === 'bulk'
                            ? 'text-[var(--success)]'
                            : 'text-[var(--text)]'
                      }`}
                    >
                      {draftAssist.intent.label}
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      {draftAssist.intent.detail}
                    </span>
                  </div>
                )}

                {draftAssist.suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--muted)] mr-0.5">
                      Autocomplete <kbd className="font-mono text-[10px] opacity-80">(Tab)</kbd>:
                    </span>
                    {draftAssist.suggestions.map((sug, idx) => (
                      <button
                        key={sug.id}
                        type="button"
                        onClick={() => applyAutocompleteItem(sug)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium cursor-pointer transition-colors ${
                          idx === 0
                            ? 'border-[var(--accent)]/60 bg-[var(--surface)] text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {sug.sigil && (
                          <span className="font-mono font-bold" style={{ color: sug.color }}>
                            {sug.sigil}
                          </span>
                        )}
                        <span>{sug.label}</span>
                        {sug.sublabel && (
                          <span className="text-[10px] text-[var(--muted)]">{sug.sublabel}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Helper Toolbar + Story-Grounded Quick Starters */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border)] pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setActiveHelperPanel((p) => (p === 'builder' ? 'none' : 'builder'))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    activeHelperPanel === 'builder'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Command Builder
                </button>
                <button
                  type="button"
                  onClick={() => setActiveHelperPanel((p) => (p === 'guide' ? 'none' : 'guide'))}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    activeHelperPanel === 'guide'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Writing Guide
                </button>
                {memory.commandHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveHelperPanel((p) => (p === 'history' ? 'none' : 'history'))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      activeHelperPanel === 'history'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    History ({memory.commandHistory.length})
                  </button>
                )}
                {onUpdateMathSettings && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveHelperPanel((p) => (p === 'macros' ? 'none' : 'macros'))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      activeHelperPanel === 'macros'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Macros ({mathSettings.macros.length})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--muted)] mr-0.5">Quick try:</span>
                {examplePrompts.slice(0, 4).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => runPrompt(prompt)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {prompt}
                  </button>
                ))}
                {mathSettings.macros.slice(0, 3).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    title={m.description || m.command}
                    onClick={() => {
                      if (/\$[\d*]/.test(m.command)) {
                        handleInsertPrompt(`${m.trigger} `);
                      } else {
                        runPrompt(m.trigger);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="h-3 w-3" />
                    {m.trigger}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved Queries Strip */}
            {savedQueries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)]/70 pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)] mr-1">
                  <Bookmark className="h-3 w-3 text-[var(--accent)]" />
                  Saved:
                </span>
                {savedQueries.map((sq) => (
                  <div
                    key={sq.id}
                    className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => runPrompt(sq.prompt)}
                      title={sq.prompt}
                      className="px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      {sq.name}
                    </button>
                    {onUpdateSavedQueries && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedQuery(sq.id)}
                        aria-label={`Remove saved query ${sq.name}`}
                        className="px-1.5 py-1 text-[var(--muted)] hover:text-[var(--danger)] border-l border-[var(--border)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Active Helper Drawer: Guided Command Builder */}
            {activeHelperPanel === 'builder' && (
              <ConsoleCommandBuilder
                story={story}
                kinds={kinds}
                relationTypes={relationTypes}
                entries={entries}
                index={index}
                memory={memory}
                macros={mathSettings.macros}
                onInsertPrompt={handleInsertPrompt}
                onRunPrompt={runPrompt}
                onClose={() => setActiveHelperPanel('none')}
              />
            )}

            {/* Active Helper Drawer: Recent Command History */}
            {activeHelperPanel === 'history' && memory.commandHistory.length > 0 && (() => {
              const hq = historySearch.trim().toLowerCase();
              const uniqueHistory = Array.from(new Set(memory.commandHistory));
              const filteredHistory = hq
                ? uniqueHistory.filter((cmd) => cmd.toLowerCase().includes(hq))
                : uniqueHistory;
              return (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[var(--text)]">Recent Commands</div>
                    <button
                      type="button"
                      onClick={() => setActiveHelperPanel('none')}
                      aria-label="Close history"
                      className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {uniqueHistory.length > 3 && (
                    <SearchInput
                      value={historySearch}
                      onChange={setHistorySearch}
                      placeholder="Filter past commands…"
                      ariaLabel="Filter command history"
                      size="sm"
                      surface="surface"
                      count={
                        hq
                          ? { shown: filteredHistory.length, total: uniqueHistory.length }
                          : undefined
                      }
                    />
                  )}
                  <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)] max-h-48 overflow-y-auto">
                    {filteredHistory.length === 0 ? (
                      <div className="px-3 py-2 text-center text-[11px] text-[var(--muted)]">
                        No past commands match “{historySearch}”.
                      </div>
                    ) : (
                      filteredHistory.slice(0, 20).map((cmd) => (
                        <div
                          key={cmd}
                          className="flex items-center justify-between gap-2 px-3 py-1.5"
                        >
                          <code className="font-mono text-[11px] text-[var(--text)] truncate">
                            {cmd}
                          </code>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                handleInsertPrompt(cmd);
                                setActiveHelperPanel('none');
                              }}
                              className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                runPrompt(cmd);
                                setActiveHelperPanel('none');
                              }}
                              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              Run
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Active Helper Drawer: Macros Manager */}
            {activeHelperPanel === 'macros' && onUpdateMathSettings && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--text)]">Custom Console Macros</div>
                    <div className="text-[11px] text-[var(--muted)]">
                      Create short triggers that expand into commands. Use{' '}
                      <span className="font-mono">$1</span>, <span className="font-mono">$2</span>,
                      or <span className="font-mono">$*</span> for arguments.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveHelperPanel('none')}
                    aria-label="Close macros panel"
                    className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-2">
                  <input
                    type="text"
                    value={macroTrigger}
                    onChange={(e) => setMacroTrigger(e.target.value)}
                    placeholder="Trigger (e.g. /top)"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                  <input
                    type="text"
                    value={macroTemplate}
                    onChange={(e) => setMacroTemplate(e.target.value)}
                    placeholder="Expands to (e.g. rank by centrality or path between $1 and $2)"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    disabled={!macroTrigger.trim() || !macroTemplate.trim()}
                    onClick={() => {
                      const nextMacro: ConsoleMacro = {
                        id: createId('macro'),
                        trigger: macroTrigger.trim(),
                        command: macroTemplate.trim(),
                        description: macroDesc.trim() || undefined,
                      };
                      onUpdateMathSettings({
                        macros: [
                          ...mathSettings.macros.filter(
                            (m) => m.trigger.toLowerCase() !== nextMacro.trigger.toLowerCase(),
                          ),
                          nextMacro,
                        ],
                      });
                      setMacroTrigger('');
                      setMacroTemplate('');
                      setMacroDesc('');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                {mathSettings.macros.length > 0 && (() => {
                  const mq = macroSearch.trim().toLowerCase();
                  const visibleMacros = mq
                    ? mathSettings.macros.filter(
                        (m) =>
                          m.trigger.toLowerCase().includes(mq) ||
                          m.command.toLowerCase().includes(mq) ||
                          (m.description ?? '').toLowerCase().includes(mq),
                      )
                    : mathSettings.macros;
                  return (
                    <div className="space-y-1.5">
                      {mathSettings.macros.length > 2 && (
                        <SearchInput
                          value={macroSearch}
                          onChange={setMacroSearch}
                          placeholder="Filter macros…"
                          ariaLabel="Filter console macros"
                          size="sm"
                          surface="surface"
                          count={
                            mq
                              ? { shown: visibleMacros.length, total: mathSettings.macros.length }
                              : undefined
                          }
                        />
                      )}
                      {visibleMacros.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-center text-[11px] text-[var(--muted)]">
                          No macros match "{macroSearch}".
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                          {visibleMacros.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-[var(--accent)] mr-2">
                                  {m.trigger}
                                </span>
                                <span className="text-[var(--muted)]">→</span>
                                <span className="ml-2 font-mono text-[11px] text-[var(--text)]">
                                  {m.command}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMathSettings({
                                    macros: mathSettings.macros.filter((x) => x.id !== m.id),
                                  })
                                }
                                aria-label={`Delete macro ${m.trigger}`}
                                className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* On-demand Writing Guide (also shown automatically when transcript is empty) */}
          {(activeHelperPanel === 'guide' || transcript.length === 0) && (
            <ConsoleWritingGuide
              story={story}
              kinds={kinds}
              relationTypes={relationTypes}
              entries={entries}
              index={index}
              memory={memory}
              macros={mathSettings.macros}
              onInsertPrompt={(text) => {
                handleInsertPrompt(text);
                if (transcript.length > 0) setActiveHelperPanel('none');
              }}
              onRunPrompt={(text) => {
                runPrompt(text);
                setActiveHelperPanel('none');
              }}
              onClose={
                transcript.length > 0 ? () => setActiveHelperPanel('none') : undefined
              }
            />
          )}

          {/* Results Transcript */}
          {transcript.length === 0 ? null : (() => {
            const tq = transcriptSearch.trim().toLowerCase();
            const visibleTranscript = tq
              ? transcript.filter((item) => {
                  const res = item.result;
                  if (item.input.toLowerCase().includes(tq)) return true;
                  if (res.title.toLowerCase().includes(tq)) return true;
                  if (res.subtitle.toLowerCase().includes(tq)) return true;
                  if (
                    res.kind === 'centrality' &&
                    res.rows.some(
                      (r) =>
                        r.name.toLowerCase().includes(tq) ||
                        r.kindName.toLowerCase().includes(tq),
                    )
                  ) {
                    return true;
                  }
                  if (
                    res.kind === 'entries' &&
                    res.rows.some(
                      (r) =>
                        r.name.toLowerCase().includes(tq) ||
                        r.kindName.toLowerCase().includes(tq) ||
                        r.detail.toLowerCase().includes(tq),
                    )
                  ) {
                    return true;
                  }
                  if (
                    res.kind === 'proposal_draft' &&
                    (res.proposal.explanation.toLowerCase().includes(tq) ||
                      (res.proposal.formulas ?? []).some((f) => f.toLowerCase().includes(tq)))
                  ) {
                    return true;
                  }
                  if (
                    res.kind === 'path' &&
                    res.steps.some(
                      (s) =>
                        s.fromName.toLowerCase().includes(tq) ||
                        s.toName.toLowerCase().includes(tq) ||
                        s.relationName.toLowerCase().includes(tq),
                    )
                  ) {
                    return true;
                  }
                  if (
                    res.kind === 'dossier' &&
                    (res.snapshot.entry.name.toLowerCase().includes(tq) ||
                      res.links.some(
                        (l) =>
                          l.otherName.toLowerCase().includes(tq) ||
                          l.relationLabel.toLowerCase().includes(tq),
                      ))
                  ) {
                    return true;
                  }
                  return false;
                })
              : transcript;
            return (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span className="tabular-nums">
                    {tq
                      ? `${visibleTranscript.length} of ${transcript.length} result(s)`
                      : `${transcript.length} result(s)`}
                  </span>
                  <div className="flex items-center gap-2">
                    {transcript.length > 1 && (
                      <SearchInput
                        value={transcriptSearch}
                        onChange={setTranscriptSearch}
                        placeholder="Search transcript…"
                        ariaLabel="Search console transcript"
                        size="sm"
                        className="w-48 sm:w-56"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTranscript([]);
                        setTranscriptSearch('');
                      }}
                      className="hover:text-[var(--text)] cursor-pointer whitespace-nowrap"
                    >
                      Clear transcript
                    </button>
                  </div>
                </div>
                {visibleTranscript.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-xs text-[var(--muted)]">
                    No transcript results match "{transcriptSearch}".
                  </div>
                ) : (
                  visibleTranscript.map((item) => renderResultCard(item))
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: STORY & WORKSPACE AUDIT */}
      {activeTab === 'audit' && (
        <div className="flex flex-col gap-5">
          {/* Customizable Audit Sensitivity & Category Controls */}
          {onUpdateMathSettings && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--text)]">Audit Sensitivity</span>
                  <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
                    {(['strict', 'balanced', 'exploratory'] as AuditSensitivity[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateMathSettings({ sensitivity: lvl })}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                          mathSettings.sensitivity === lvl
                            ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-[var(--muted)]">
                  <span>Inbox quick-accept threshold</span>
                  <input
                    type="number"
                    min={50}
                    max={99}
                    value={mathSettings.autoAcceptThreshold}
                    onChange={(e) => {
                      const v = Math.max(50, Math.min(99, Number(e.target.value) || 85));
                      onUpdateMathSettings({ autoAcceptThreshold: v });
                    }}
                    className="w-16 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs font-mono tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                  <span>%</span>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)]/70 pt-2.5">
                {(
                  [
                    { key: 'enableContinuityAudit', label: 'Continuity Paradoxes' },
                    { key: 'enableDuplicateAudit', label: 'Duplicate / Persona Detection' },
                    { key: 'enableLinkPrediction', label: 'Link Predictions' },
                    { key: 'enableWorkspaceUpgrades', label: 'Workspace Upgrades' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-1.5 text-[var(--text)] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={mathSettings[item.key]}
                      onChange={(e) => onUpdateMathSettings({ [item.key]: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {(() => {
            const aq = auditSearch.trim().toLowerCase();
            const matchesAudit = (prop: InboxProposal) => {
              if (!aq) return true;
              const catLabel = CATEGORY_LABELS[prop.category] ?? prop.category;
              return (
                prop.title.toLowerCase().includes(aq) ||
                prop.explanation.toLowerCase().includes(aq) ||
                catLabel.toLowerCase().includes(aq) ||
                (prop.formulas ?? []).some((f) => f.toLowerCase().includes(aq))
              );
            };
            const filteredAppSuggestions = auditReport.appSuggestions.filter(matchesAudit);
            const filteredStorySuggestions = auditReport.storySuggestions.filter(matchesAudit);
            const totalAuditItems =
              auditReport.appSuggestions.length + auditReport.storySuggestions.length;
            const shownAuditItems =
              filteredAppSuggestions.length + filteredStorySuggestions.length;

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span className="tabular-nums">
                    Scanned {auditReport.scannedEntries} entries and {auditReport.scannedLinks}{' '}
                    active links · {auditReport.storySuggestions.length} story insights ·{' '}
                    {auditReport.appSuggestions.length} workspace upgrades
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {totalAuditItems > 1 && (
                      <SearchInput
                        value={auditSearch}
                        onChange={setAuditSearch}
                        placeholder="Filter insights & upgrades…"
                        ariaLabel="Filter audit insights and upgrades"
                        size="sm"
                        className="w-52 sm:w-64"
                        count={aq ? { shown: shownAuditItems, total: totalAuditItems } : undefined}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setAuditNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-scan
                    </button>
                  </div>
                </div>

                {/* Workspace & App-Wise Improvements */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-[var(--accent)]" />
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      Workspace & App Improvements ({filteredAppSuggestions.length}
                      {aq ? ` / ${auditReport.appSuggestions.length}` : ''})
                    </h2>
                  </div>
                  {auditReport.appSuggestions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] p-5 text-xs text-[var(--muted)]">
                      Your workspace schema, phrases, shortcuts, and mobile tabs are well tuned
                      right now. As you use Console and teach new phrases, app-level upgrade
                      proposals appear here.
                    </div>
                  ) : filteredAppSuggestions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] p-4 text-xs text-[var(--muted)]">
                      No workspace improvements match "{auditSearch}".
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredAppSuggestions.map((prop) => renderAuditCard(prop))}
                    </div>
                  )}
                </div>

                {/* Story-Wise Mathematical Audits */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-[var(--accent)]" />
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      Story Graph & Continuity Insights ({filteredStorySuggestions.length}
                      {aq ? ` / ${auditReport.storySuggestions.length}` : ''})
                    </h2>
                  </div>
                  {auditReport.storySuggestions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] p-5 text-xs text-[var(--muted)]">
                      No continuity paradoxes, likely duplicates, or high-confidence missing links
                      detected right now.
                    </div>
                  ) : filteredStorySuggestions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] p-4 text-xs text-[var(--muted)]">
                      No story insights match "{auditSearch}".
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredStorySuggestions.map((prop) => renderAuditCard(prop))}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 3: LOCAL SELF-IMPROVING MEMORY */}
      {activeTab === 'memory' && (
        <div className="flex flex-col gap-5">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-xs text-[var(--muted)]">Story Interactions</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                {memory.totalInteractions}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-xs text-[var(--muted)]">Learned Phrase Weights</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                {learnedTokenRows.length}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-xs text-[var(--muted)]">Proposals Accepted</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--success)]">
                {safeAppMemory.proposalsAccepted}
                {safeAppMemory.proposalsModified > 0 && (
                  <span className="ml-1 text-xs font-normal text-[var(--muted)]">
                    (+{safeAppMemory.proposalsModified} edited)
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-xs text-[var(--muted)]">Proposals Rejected</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--muted)]">
                {safeAppMemory.proposalsRejected}
              </div>
            </div>
          </div>

          {/* Learned Phrase -> Relation Matrix */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  Learned Phrase-to-Relation Weights
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Updated automatically whenever you teach a verb, accept, edit, or reject proposals
                  in Inbox.
                </p>
              </div>
              {onImportLearnedPhrases && otherStoriesWithMemory.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-48">
                    <SearchableOptionSelect
                      value={importSourceStoryId || otherStoriesWithMemory[0]?.id || ''}
                      onChange={(v) => v && setImportSourceStoryId(v)}
                      options={otherStoriesWithMemory.map((s) => ({
                        value: s.id,
                        label: s.name,
                        sigil: s.emoji,
                        sublabel: `${s.learnedCount} phrases`,
                      }))}
                      allowClear={false}
                      placeholder="Source story…"
                      searchPlaceholder="Search stories…"
                      ariaLabel="Import learned phrases from story"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = importSourceStoryId || otherStoriesWithMemory[0]?.id;
                      if (!targetId) return;
                      const count = onImportLearnedPhrases(targetId);
                      setImportFeedback(
                        count > 0
                          ? `Imported ${count} matching phrase ${count === 1 ? 'weight' : 'weights'}.`
                          : 'No matching relation names found to import.',
                      );
                      window.setTimeout(() => setImportFeedback(null), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Import Phrases
                  </button>
                </div>
              )}
            </div>
            {importFeedback && (
              <div className="text-xs font-medium text-[var(--accent)]">{importFeedback}</div>
            )}

            {learnedTokenRows.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-2">
                No learned phrase weights yet. Try running a natural command like "
                {entries[0]?.name ?? 'Entry A'} mentored {entries[1]?.name ?? 'Entry B'}" in Query &
                Command to teach the engine your vocabulary.
              </p>
            ) : (() => {
              const pq = phraseSearch.trim().toLowerCase();
              const filteredPhrases = pq
                ? learnedTokenRows.filter(
                    (row) =>
                      row.token.toLowerCase().includes(pq) ||
                      row.relationName.toLowerCase().includes(pq),
                  )
                : learnedTokenRows;
              const visiblePhrases =
                showAllLearnedPhrases || pq
                  ? filteredPhrases
                  : filteredPhrases.slice(0, 20);
              return (
                <div className="space-y-2.5">
                  {learnedTokenRows.length > 2 && (
                    <SearchInput
                      value={phraseSearch}
                      onChange={setPhraseSearch}
                      placeholder="Search learned phrases or relations…"
                      ariaLabel="Search learned phrases"
                      size="sm"
                      surface="surface-2"
                      count={
                        pq
                          ? { shown: filteredPhrases.length, total: learnedTokenRows.length }
                          : undefined
                      }
                    />
                  )}
                  {filteredPhrases.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] py-2">
                      No learned phrases match "{phraseSearch}".
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                              <th className="py-2 pr-3 font-medium">Phrase / Token</th>
                              <th className="py-2 pr-3 font-medium">Relation</th>
                              <th className="py-2 px-2 text-right font-medium">Weight</th>
                              <th className="py-2 pl-3 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {visiblePhrases.map((row) => (
                              <tr key={`${row.token}|${row.relationTypeId}`}>
                                <td className="py-2 pr-3 font-mono text-[var(--text)]">
                                  {row.token}
                                </td>
                                <td className="py-2 pr-3 text-[var(--text)]">
                                  {row.relationName}
                                </td>
                                <td
                                  className={`py-2 px-2 text-right font-mono tabular-nums font-semibold ${
                                    row.weight > 0
                                      ? 'text-[var(--success)]'
                                      : 'text-[var(--danger)]'
                                  }`}
                                >
                                  {row.weight > 0
                                    ? `+${row.weight.toFixed(1)}`
                                    : row.weight.toFixed(1)}
                                </td>
                                <td className="py-2 pl-3 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    {!row.alreadyInStudio && row.weight > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onQueueProposal({
                                            id: createId('prop'),
                                            storyId: story.id,
                                            kind: 'app_action',
                                            origin: 'app_advisor',
                                            category: 'phrase_promotion',
                                            title: `Teach Studio: add "${row.token}" to "${row.relationName}"`,
                                            explanation: `Promotes learned phrase "${row.token}" into Studio Relations permanently.`,
                                            confidence: 94,
                                            chapter: story.readingChapter,
                                            appAction: {
                                              type: 'add_relation_phrase',
                                              relationTypeId: row.relationTypeId,
                                              phrase: row.token,
                                            },
                                            ruleKey: `app:phrase:${row.relationTypeId}:${row.token}`,
                                            learningSignal: {
                                              category: 'phrase_promotion',
                                              phraseTokens: [row.token],
                                              relationTypeId: row.relationTypeId,
                                            },
                                            status: 'pending',
                                            createdAt: Date.now(),
                                            resolvedAt: null,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 text-[var(--accent)] font-medium hover:underline cursor-pointer"
                                      >
                                        <Sparkles className="h-3 w-3" />
                                        Promote
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onForgetLearnedPhrase(row.token, row.relationTypeId)
                                      }
                                      aria-label={`Forget learned mapping ${row.token}`}
                                      className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {!pq && filteredPhrases.length > 20 && (
                        <button
                          type="button"
                          onClick={() => setShowAllLearnedPhrases((v) => !v)}
                          className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {showAllLearnedPhrases
                            ? 'Show top 20 phrases'
                            : `Show all ${filteredPhrases.length} learned phrases`}
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </section>

          {/* Category Calibration + App Usage Side-by-Side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text)]">
                Category Calibration (Bayesian Posterior)
              </h2>
              {categoryRows.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  Accept, edit, or reject proposals in Inbox to calibrate category confidence.
                </p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                      <th className="py-1.5 pr-2 font-medium">Category</th>
                      <th className="py-1.5 px-1 text-right font-medium">OK</th>
                      <th className="py-1.5 px-1 text-right font-medium">Edit</th>
                      <th className="py-1.5 px-1 text-right font-medium">No</th>
                      <th className="py-1.5 pl-2 text-right font-medium">Trust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {categoryRows.map((cr) => (
                      <tr key={cr.category}>
                        <td className="py-1.5 pr-2 text-[var(--text)]">{cr.label}</td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-[var(--success)]">
                          {cr.accepted}
                        </td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-[var(--accent)]">
                          {cr.modified}
                        </td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-[var(--muted)]">
                          {cr.rejected}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-mono tabular-nums font-semibold text-[var(--text)]">
                          {cr.posteriorPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text)]">
                Workspace Usage Profile (App-Wide)
              </h2>
              {routeUsageRows.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  Navigation habits accumulate locally to tailor mobile tab suggestions.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {routeUsageRows.map((r) => (
                    <div key={r.route} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--text)] font-medium">{r.label}</span>
                        <span className="font-mono tabular-nums text-[var(--muted)]">
                          {r.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${r.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Entity Salience + Dismissed Rules + Reset */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--text)]">
                Top Entity Priors (Tie-Breaking Salience)
              </h2>
              {topSalienceEntries.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  Entries you frequently query or update rise here to disambiguate short names.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)] text-xs">
                  {topSalienceEntries.map(({ entry, kind, score }) => (
                    <li key={entry.id} className="flex items-center justify-between py-1.5">
                      <button
                        type="button"
                        onClick={() => onPeekEntry(entry.id)}
                        className="font-medium text-[var(--text)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {entry.name}
                        {kind ? (
                          <span className="ml-1.5 text-[var(--muted)] font-normal">
                            · {kind.name}
                          </span>
                        ) : null}
                      </button>
                      <span className="font-mono tabular-nums text-[var(--muted)]">
                        {score.toFixed(1)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  Dismissed Audit Rules ({dismissedKeys.length})
                </h2>
                {dismissedKeys.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    Dismissed suggestions are remembered so they do not keep reappearing.
                  </p>
                ) : (
                  <ul className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {dismissedKeys.map(([key]) => (
                      <li
                        key={key}
                        className="flex items-center justify-between gap-2 text-[var(--muted)]"
                      >
                        <span className="font-mono truncate">{key}</span>
                        <button
                          type="button"
                          onClick={() => onRestoreDismissedRule(key)}
                          className="text-[var(--accent)] font-medium hover:underline cursor-pointer shrink-0"
                        >
                          Restore
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-[var(--border)] pt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--muted)]">
                  All learning stays 100% local in your browser.
                </span>
                <button
                  type="button"
                  onClick={onResetStoryLearning}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Story Learning
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB: RECAP & DIFF (Zero-AI deterministic chapter comparison) */}
      {activeTab === 'diff' && (
        <ChapterDiffPanel
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          entries={entries}
          media={media}
          index={index}
          onPeekEntry={onPeekEntry}
          onOpenEntry={onOpenEntry}
        />
      )}

      {/* TAB: BATCH EXTRACT (Consolidated AI Dump & Evidence Review) */}
      {activeTab === 'extract' && batchExtractProps && (
        <AiDumpView
          story={story}
          kinds={kinds}
          relationTypes={relationTypes}
          entries={entries}
          index={index}
          initialChapter={batchExtractProps.initialChapter}
          onUpdatePromptTemplate={batchExtractProps.onUpdatePromptTemplate}
          onRestorePreviousPrompt={batchExtractProps.onRestorePreviousPrompt}
          onApplyPlan={batchExtractProps.onApplyPlan}
          onSendToInboxProposals={batchExtractProps.onSendToInboxProposals}
          onRecordDumpMetric={batchExtractProps.onRecordDumpMetric}
        />
      )}
    </div>
  );
}
