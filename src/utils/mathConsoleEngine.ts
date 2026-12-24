/**
 * Purely mathematical Interactive Query & Command Engine for Chronicle.
 * Runs 100% locally with zero LLM calls and zero hardcoded genre/kind/relation names.
 * - Read queries: PageRank, Brandes betweenness centrality, BFS shortest path,
 *   Jaccard neighborhood comparison, temporal diffs, membership & field filtering.
 * - Write commands: deterministic parser + schema/learned-weight matcher that compiles
 *   verified canonical Chronicle formulas into InboxProposal drafts.
 */
import type {
  ActiveLinkView,
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  FolioDimensionSpec,
  FolioWidget,
  FolioWidgetType,
  InboxProposal,
  Kind,
  KindField,
  MathEngineMemory,
  ProposalCategory,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { buildDefaultLedgerColumns, DEFAULT_SCHEMA_QUERY } from './folioEngine';
import {
  createId,
  formatReference,
  formatUnitLabel,
  levenshtein,
  normalizeName,
  quoteString,
} from '../engine/normalize';
import {
  findShortestPath,
  getActiveLinks,
  getEntrySnapshot,
  getGroupDescendants,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import { compileFormulas } from '../engine/formulaEngine';
import { getLocationKindIds } from './kindCapabilities';
import { buildActiveLinkIndex } from './linkIndex';
import {
  calibrateConfidence,
  ensureMathMemory,
  extractLearningTokens,
  getEntitySalienceBoost,
  scoreLearnedField,
  scoreLearnedRelation,
} from './mathLearning';
import { ensureMathSettings, expandConsoleMacro } from './mathSettings';
import {
  buildPreviouslyOnRecap,
  clampChapterForSpoilerLock,
  findAbsentEntries,
  getChapterCast,
  getEffectiveWorkspaceSettings,
} from './temporalAnalytics';

export interface ConsoleContext {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  memory?: MathEngineMemory;
}

export interface CentralityRow {
  entryId: string;
  name: string;
  kindId: string;
  kindName: string;
  color: string;
  degree: number;
  pageRank: number; // 0..100 normalized
  betweenness: number; // 0..100 normalized
  composite: number; // 0..100 weighted blend
}

export interface PathStepView {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  relationName: string;
  relationColor: string;
  role?: string;
  chapter: UnitNumber;
}

export interface DiffSummaryView {
  fromChapter: UnitNumber;
  toChapter: UnitNumber;
  newEntries: Array<{ entryId: string; name: string; kindName: string }>;
  fieldChanges: Array<{ entryId: string; name: string; fieldLabel: string; before: string; after: string }>;
  openedLinks: Array<{ fromId: string; fromName: string; relationName: string; toId: string; toName: string }>;
  closedLinks: Array<{ fromId: string; fromName: string; relationName: string; toId: string; toName: string }>;
}

export interface CompareEntriesView {
  leftId: string;
  leftName: string;
  rightId: string;
  rightName: string;
  jaccardSimilarity: number; // 0..100
  sharedNeighbors: Array<{ entryId: string; name: string; kindName: string }>;
  leftOnlyCount: number;
  rightOnlyCount: number;
  fieldDiffs: Array<{ label: string; leftValue: string; rightValue: string }>;
}

export interface EntityListRow {
  entryId: string;
  name: string;
  kindId: string;
  kindName: string;
  color: string;
  detail: string;
  status?: string | null;
}

export interface RelationDisambiguationChoice {
  relationTypeId: string;
  relationName: string;
  reverseName: string;
  directed: boolean;
  color: string;
  score: number;
  previewFormula: string;
}

export type ConsoleResult =
  | {
      kind: 'centrality';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      rows: CentralityRow[];
      touchedEntryIds: string[];
    }
  | {
      kind: 'path';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      fromId: string;
      toId: string;
      steps: PathStepView[];
      connected: boolean;
      touchedEntryIds: string[];
    }
  | {
      kind: 'entries';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      rows: EntityListRow[];
      touchedEntryIds: string[];
    }
  | {
      kind: 'diff';
      title: string;
      subtitle: string;
      diff: DiffSummaryView;
      touchedEntryIds: string[];
    }
  | {
      kind: 'compare';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      comparison: CompareEntriesView;
      touchedEntryIds: string[];
    }
  | {
      kind: 'stats';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      metrics: Array<{ label: string; value: string }>;
      kindBreakdown: Array<{ kindId: string; name: string; color: string; count: number }>;
      touchedEntryIds: string[];
    }
  | {
      kind: 'dossier';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      entryId: string;
      snapshot: EntrySnapshot;
      links: Array<{
        otherId: string;
        otherName: string;
        relationLabel: string;
        role?: string;
        direction: 'out' | 'in' | 'mutual';
      }>;
      touchedEntryIds: string[];
    }
  | {
      kind: 'proposal_draft';
      title: string;
      subtitle: string;
      proposal: InboxProposal;
      compileErrors: string[];
      touchedEntryIds: string[];
    }
  | {
      kind: 'folio_draft';
      title: string;
      subtitle: string;
      boardName: string;
      createBoardOnly?: boolean;
      boardDescription?: string;
      widget?: FolioWidget;
      previewSummary: string[];
      touchedEntryIds: string[];
    }
  | {
      kind: 'disambiguate_relation';
      title: string;
      subtitle: string;
      chapter: UnitNumber;
      sourceEntryId: string;
      sourceName: string;
      targetEntryId: string;
      targetName: string;
      unknownPhrase: string;
      role?: string;
      choices: RelationDisambiguationChoice[];
      touchedEntryIds: string[];
    }
  | {
      kind: 'app_action';
      title: string;
      subtitle: string;
      action:
        | {
            type: 'navigate';
            route: string;
            focusEntryId?: string;
            kindId?: string;
            searchText?: string;
          }
        | { type: 'set_chapter'; chapter: UnitNumber }
        | { type: 'set_spoiler_lock'; locked: boolean; maxChapter?: UnitNumber };
      touchedEntryIds: string[];
    }
  | {
      kind: 'help';
      title: string;
      subtitle: string;
      suggestions: string[];
      touchedEntryIds: string[];
    };

// ──────────────────────────────────────────────────────────────
// Graph Math Primitives: PageRank & Brandes Betweenness Centrality
// ──────────────────────────────────────────────────────────────

export function computeGraphCentrality(
  snapshots: EntrySnapshot[],
  links: ActiveLinkView[],
  filterKindId?: string | null,
): CentralityRow[] {
  const activeIds = snapshots.map((s) => s.entry.id);
  const idSet = new Set(activeIds);
  const n = activeIds.length;
  if (n === 0) return [];

  const linkIdx = buildActiveLinkIndex(links);
  const adj = new Map<string, Set<string>>();
  for (const id of activeIds) {
    const raw = linkIdx.neighborsByEntryId.get(id);
    if (!raw) {
      adj.set(id, new Set());
    } else {
      const filtered = new Set<string>();
      for (const nb of raw) {
        if (idSet.has(nb)) filtered.add(nb);
      }
      adj.set(id, filtered);
    }
  }

  // 1. Iterative PageRank (d = 0.85, 20 iterations)
  const damping = 0.85;
  let pr = new Map<string, number>();
  for (const id of activeIds) pr.set(id, 1 / n);

  for (let iter = 0; iter < 20; iter++) {
    const next = new Map<string, number>();
    let sinkSum = 0;
    for (const id of activeIds) {
      if ((adj.get(id)?.size ?? 0) === 0) sinkSum += pr.get(id) ?? 0;
    }
    const base = (1 - damping) / n + (damping * sinkSum) / n;
    for (const id of activeIds) next.set(id, base);

    for (const u of activeIds) {
      const neighbors = adj.get(u)!;
      if (neighbors.size === 0) continue;
      const share = (damping * (pr.get(u) ?? 0)) / neighbors.size;
      for (const v of neighbors) {
        next.set(v, (next.get(v) ?? 0) + share);
      }
    }
    pr = next;
  }

  // 2. Exact Brandes Betweenness Centrality (capped at 350 highest-degree nodes for responsiveness)
  const betweenness = new Map<string, number>();
  for (const id of activeIds) betweenness.set(id, 0);

  const brandesNodes =
    n <= 350
      ? activeIds
      : activeIds
          .slice()
          .sort((a, b) => (adj.get(b)?.size ?? 0) - (adj.get(a)?.size ?? 0))
          .slice(0, 350);

  for (const s of brandesNodes) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();

    for (const v of activeIds) {
      pred.set(v, []);
      sigma.set(v, 0);
      dist.set(v, -1);
    }
    sigma.set(s, 1);
    dist.set(s, 0);

    const queue: string[] = [s];
    let head = 0;
    while (head < queue.length) {
      const v = queue[head++];
      stack.push(v);
      const dv = dist.get(v)!;
      const sv = sigma.get(v)!;
      for (const w of adj.get(v) ?? []) {
        const dw = dist.get(w)!;
        if (dw < 0) {
          queue.push(w);
          dist.set(w, dv + 1);
        }
        if (dist.get(w) === dv + 1) {
          sigma.set(w, (sigma.get(w) ?? 0) + sv);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<string, number>();
    for (const v of activeIds) delta.set(v, 0);
    while (stack.length > 0) {
      const w = stack.pop()!;
      const sw = sigma.get(w) || 1;
      const dw = delta.get(w) ?? 0;
      for (const v of pred.get(w) ?? []) {
        const sv = sigma.get(v) ?? 0;
        delta.set(v, (delta.get(v) ?? 0) + (sv / sw) * (1 + dw));
      }
      if (w !== s) {
        betweenness.set(w, (betweenness.get(w) ?? 0) + dw);
      }
    }
  }

  let maxPr = 0;
  let maxBet = 0;
  let maxDeg = 0;
  for (const id of activeIds) {
    maxPr = Math.max(maxPr, pr.get(id) ?? 0);
    maxBet = Math.max(maxBet, betweenness.get(id) ?? 0);
    maxDeg = Math.max(maxDeg, adj.get(id)?.size ?? 0);
  }

  const rows: CentralityRow[] = [];
  for (const snap of snapshots) {
    if (filterKindId && snap.kind.id !== filterKindId) continue;
    const id = snap.entry.id;
    const deg = adj.get(id)?.size ?? 0;
    const prNorm = maxPr > 0 ? Math.round(((pr.get(id) ?? 0) / maxPr) * 100) : 0;
    const betNorm = maxBet > 0 ? Math.round(((betweenness.get(id) ?? 0) / maxBet) * 100) : 0;
    const degNorm = maxDeg > 0 ? Math.round((deg / maxDeg) * 100) : 0;
    const composite = Math.round(prNorm * 0.45 + betNorm * 0.3 + degNorm * 0.25);

    rows.push({
      entryId: id,
      name: snap.entry.name,
      kindId: snap.kind.id,
      kindName: snap.kind.name,
      color: snap.kind.color,
      degree: deg,
      pageRank: prNorm,
      betweenness: betNorm,
      composite,
    });
  }

  rows.sort((a, b) => b.composite - a.composite || b.degree - a.degree || a.name.localeCompare(b.name));
  return rows;
}

// ──────────────────────────────────────────────────────────────
// Entity, Kind, Field & Relation Resolvers (Schema + Learned Priors)
// ──────────────────────────────────────────────────────────────

function cleanQueryFragment(raw: string): string {
  return raw
    .trim()
    .replace(/^["'`[\]()]+|["'`[\]()]+$/g, '')
    .replace(/^(?:the|a|an)\s+/i, '')
    .trim();
}

function scoreStringMatch(query: string, candidate: string): number {
  const q = normalizeName(query);
  const c = normalizeName(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1.0;
  if (c.startsWith(q) && q.length >= 2) return 0.9;
  if (q.startsWith(c) && c.length >= 3) return 0.84;
  if (c.includes(q) && q.length >= 3) return 0.78;
  const qTokens = new Set(q.split(/\s+/).filter(Boolean));
  const cTokens = new Set(c.split(/\s+/).filter(Boolean));
  let inter = 0;
  for (const t of qTokens) if (cTokens.has(t)) inter++;
  const union = new Set([...qTokens, ...cTokens]).size;
  const jaccard = union > 0 ? inter / union : 0;
  const maxLen = Math.max(q.length, c.length);
  const levSim = maxLen > 0 ? 1 - levenshtein(q, c) / maxLen : 0;
  return Math.max(jaccard * 0.85, levSim * 0.82);
}

export function resolveEntryByText(
  rawText: string,
  ctx: ConsoleContext,
  opts?: { kindIds?: Set<string>; minScore?: number },
): { entry: Entry; kind: Kind; score: number } | null {
  const memory = ensureMathMemory(ctx.memory);
  let cleaned = cleanQueryFragment(rawText);
  if (!cleaned) return null;

  let forcedKindId: string | null = null;
  for (const k of ctx.kinds) {
    if (k.sigil && cleaned.startsWith(k.sigil)) {
      forcedKindId = k.id;
      cleaned = cleanQueryFragment(cleaned.slice(k.sigil.length));
      break;
    }
  }
  if (!cleaned) return null;

  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
  let best: { entry: Entry; kind: Kind; score: number } | null = null;

  for (const entry of ctx.entries) {
    if (entry.deletedAt !== null) continue;
    if (forcedKindId && entry.kindId !== forcedKindId) continue;
    if (opts?.kindIds && !opts.kindIds.has(entry.kindId)) continue;
    const kind = kindsById.get(entry.kindId);
    if (!kind) continue;

    let baseScore = scoreStringMatch(cleaned, entry.name);
    const tl = ctx.index.entryTimelines.get(entry.id);
    if (tl) {
      for (const al of tl.aliases) {
        const alScore = scoreStringMatch(cleaned, al.name) * 0.96;
        if (alScore > baseScore) baseScore = alScore;
      }
    }

    if (baseScore <= 0.35) continue;
    const total = Math.min(1.12, baseScore + getEntitySalienceBoost(memory, entry.id));
    if (!best || total > best.score) {
      best = { entry, kind, score: total };
    }
  }

  const threshold = opts?.minScore ?? 0.62;
  if (!best || best.score < threshold) return null;
  return best;
}

function resolveKindByText(rawText: string, kinds: Kind[]): Kind | null {
  const q = normalizeName(cleanQueryFragment(rawText));
  if (!q) return null;
  let best: { kind: Kind; score: number } | null = null;
  for (const k of kinds) {
    const s = Math.max(scoreStringMatch(q, k.name), scoreStringMatch(q, k.plural));
    if (!best || s > best.score) best = { kind: k, score: s };
  }
  return best && best.score >= 0.72 ? best.kind : null;
}

function resolveFieldByText(
  rawText: string,
  kind: Kind,
  memory: MathEngineMemory,
): { field: KindField; score: number } | null {
  const clean = cleanQueryFragment(rawText);
  if (!clean) return null;
  const tokens = extractLearningTokens(clean);
  let best: { field: KindField; score: number } | null = null;
  for (const f of kind.fields) {
    if (f.archived) continue;
    const lex = Math.max(scoreStringMatch(clean, f.label), scoreStringMatch(clean, f.id));
    const learned = scoreLearnedField(memory, tokens, f.id) * 0.38;
    const total = lex + learned;
    if (!best || total > best.score) best = { field: f, score: total };
  }
  return best && best.score >= 0.58 ? best : null;
}

export function rankRelationsForPhrase(
  phrase: string,
  sourceKindId: string | null,
  targetKindId: string | null,
  relationTypes: RelationType[],
  memory: MathEngineMemory,
): Array<{ relation: RelationType; score: number; matchedLexical: boolean }> {
  const clean = cleanQueryFragment(phrase);
  const tokens = Array.from(new Set([clean.toLowerCase(), ...extractLearningTokens(clean)]));
  const active = relationTypes.filter((r) => !r.archived);

  const ranked = active.map((rel) => {
    let lex = scoreStringMatch(clean, rel.name);
    if (rel.reverseName) {
      lex = Math.max(lex, scoreStringMatch(clean, rel.reverseName) * 0.92);
    }
    for (const p of rel.phrases) {
      const ps = scoreStringMatch(clean, p);
      if (ps > lex) lex = ps;
    }

    const learnedBonus = scoreLearnedRelation(memory, tokens, rel.id);
    let kindScore = 0;
    if (sourceKindId && rel.allowedSourceKindIds.length > 0) {
      kindScore += rel.allowedSourceKindIds.includes(sourceKindId) ? 0.1 : -0.25;
    }
    if (targetKindId && rel.allowedTargetKindIds.length > 0) {
      kindScore += rel.allowedTargetKindIds.includes(targetKindId) ? 0.1 : -0.25;
    }

    const combined = lex * 0.72 + Math.max(0, learnedBonus) * 0.45 + kindScore;
    return {
      relation: rel,
      score: Number(combined.toFixed(3)),
      matchedLexical: lex >= 0.72 || learnedBonus >= 0.35,
    };
  });

  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}

/**
 * Extracts trailing/embedded chapter specifier like "at ch 120" or "in chapter 45"
 * dynamically using the active story's unit vocabulary.
 */
export function extractChapterClause(
  rawInput: string,
  story: Story,
  defaultChapter: UnitNumber,
): { text: string; chapter: UnitNumber; explicit: boolean } {
  const unitNames = Array.from(
    new Set(
      [
        'ch',
        'chap',
        'chapter',
        'ep',
        'episode',
        story.vocabulary.unitShort.toLowerCase().replace(/[^a-z0-9]/g, ''),
        story.vocabulary.unitSingular.toLowerCase().replace(/[^a-z0-9]/g, ''),
      ].filter(Boolean),
    ),
  );
  const unitAlt = unitNames.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(?:\\b(?:at|in|by|on|as of)\\s+)?\\b(?:${unitAlt})\\.?\\s*(\\d+(?:\\.\\d+)?)\\b`, 'i');
  const match = rawInput.match(re);
  if (!match) {
    return { text: rawInput.trim(), chapter: defaultChapter, explicit: false };
  }
  const ch = Number(match[1]);
  const stripped = (rawInput.slice(0, match.index) + ' ' + rawInput.slice((match.index ?? 0) + match[0].length))
    .replace(/\s+/g, ' ')
    .trim();
  return {
    text: stripped,
    chapter: Number.isFinite(ch) ? ch : defaultChapter,
    explicit: true,
  };
}

export function buildFormulaProposal(
  ctx: ConsoleContext,
  opts: {
    category: ProposalCategory;
    title: string;
    explanation: string;
    chapter: UnitNumber;
    formulas: string[];
    rawConfidence: number;
    phraseTokens?: string[];
    relationTypeId?: string;
    fieldId?: string;
    entryIds?: string[];
    evidence?: string;
  },
): { proposal: InboxProposal; compileErrors: string[] } {
  const memory = ensureMathMemory(ctx.memory);
  const plan = compileFormulas(opts.formulas.join('\n'), {
    story: ctx.story,
    kinds: ctx.kinds,
    relationTypes: ctx.relationTypes,
    entries: ctx.entries,
    index: ctx.index,
    defaultChapter: opts.chapter,
    allowSigilLess: false,
  });

  const compileErrors = plan.diagnostics
    .filter((d) => d.severity === 'error')
    .map((d) => d.headline);

  const calibrated = calibrateConfidence(
    compileErrors.length > 0 ? Math.min(opts.rawConfidence, 55) : opts.rawConfidence,
    memory,
    opts.category,
  );

  const proposal: InboxProposal = {
    id: createId('prop'),
    storyId: ctx.story.id,
    kind: 'formula',
    origin: 'console',
    category: opts.category,
    title: opts.title,
    explanation: opts.explanation,
    confidence: calibrated,
    chapter: opts.chapter,
    formulas: opts.formulas,
    evidence: opts.evidence,
    learningSignal: {
      category: opts.category,
      phraseTokens: opts.phraseTokens,
      relationTypeId: opts.relationTypeId,
      fieldId: opts.fieldId,
      entryIds: opts.entryIds,
    },
    status: 'pending',
    createdAt: Date.now(),
    resolvedAt: null,
  };

  return { proposal, compileErrors };
}

function getActiveMembersOfGroup(
  groupId: string,
  ctx: ConsoleContext,
  chapter: UnitNumber,
): Entry[] {
  const activeRels = ctx.relationTypes.filter((r) => !r.archived);
  const hierarchyIds = new Set(
    activeRels.filter((r) => r.hierarchy || r.id === ctx.story.roleMap.membership).map((r) => r.id),
  );
  const memberIds = new Set<string>();
  if (hierarchyIds.size > 0) {
    for (const d of getGroupDescendants(ctx.index, groupId, hierarchyIds, chapter)) {
      memberIds.add(d.entryId);
    }
  }
  if (memberIds.size === 0) {
    const links = getActiveLinks(ctx.index, chapter);
    for (const l of links) {
      if (l.toId === groupId) memberIds.add(l.fromId);
    }
  }
  const byId = new Map(ctx.entries.map((e) => [e.id, e]));
  return Array.from(memberIds)
    .map((id) => byId.get(id))
    .filter((e): e is Entry => Boolean(e && e.deletedAt === null));
}

function findLocationRelation(ctx: ConsoleContext): RelationType | null {
  const active = ctx.relationTypes.filter((r) => !r.archived);
  if (ctx.story.roleMap.location) {
    const mapped = active.find((r) => r.id === ctx.story.roleMap.location);
    if (mapped) return mapped;
  }
  const locKinds = getLocationKindIds(ctx.kinds, ctx.story, active);
  const byTarget = active.find((r) => r.allowedTargetKindIds.some((kid) => locKinds.has(kid)));
  if (byTarget) return byTarget;
  return active.find((r) => /locat|at|in|base|live|stay/i.test(r.name)) ?? null;
}

function findMembershipRelation(ctx: ConsoleContext): RelationType | null {
  const active = ctx.relationTypes.filter((r) => !r.archived);
  if (ctx.story.roleMap.membership) {
    const mapped = active.find((r) => r.id === ctx.story.roleMap.membership);
    if (mapped) return mapped;
  }
  return (
    active.find((r) => r.hierarchy) ??
    active.find((r) => /member|belong|join|part/i.test(r.name)) ??
    null
  );
}

// ──────────────────────────────────────────────────────────────
// Main Console Command & Query Evaluator
// ──────────────────────────────────────────────────────────────

export function evaluateConsoleInput(rawInput: string, ctx: ConsoleContext): ConsoleResult {
  const mathSettings = ensureMathSettings(ctx.story.mathSettings);
  const { expanded: trimmed } = expandConsoleMacro(rawInput, mathSettings.macros);
  const memory = ensureMathMemory(ctx.memory);
  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
  const entriesById = new Map(ctx.entries.map((e) => [e.id, e]));
  const relsById = new Map(ctx.relationTypes.map((r) => [r.id, r]));

  if (!trimmed || /^(help|\?|commands)$/i.test(trimmed)) {
    return {
      kind: 'help',
      title: 'Mathematical Query & Command Console',
      subtitle: 'Run instant graph queries or compile verified changes to your Inbox.',
      suggestions: generateStoryExamplePrompts(ctx),
      touchedEntryIds: [],
    };
  }

  // 0. Direct canonical formula pass-through
  const sigils = ctx.kinds.map((k) => k.sigil).filter(Boolean);
  const startsWithSigil = sigils.some((s) => trimmed.startsWith(s));
  const startsWithCanonicalOp =
    /^(?:MAYBE\s+)?(?:NEW|SET|ADD|DROP|DESC|ALIAS|LINK|UNLINK|MERGE|EVENT|QUOTE|NOTE|SEEN|CHAPTER|ARC|JOIN|OWN|MOVE)\s*\(/i.test(
      trimmed,
    );

  if (startsWithSigil || startsWithCanonicalOp) {
    const ch = ctx.story.readingChapter;
    const lines = trimmed
      .split(/\r?\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);
    const { proposal, compileErrors } = buildFormulaProposal(ctx, {
      category: lines.length > 1 ? 'console_bulk' : 'console_command',
      title: lines.length > 1 ? `Apply ${lines.length} formula statements` : `Formula: ${lines[0]}`,
      explanation: 'Compiled directly from Console formula input and verified against your story schema.',
      chapter: ch,
      formulas: lines,
      rawConfidence: 96,
      evidence: trimmed,
    });
    return {
      kind: 'proposal_draft',
      title: proposal.title,
      subtitle: `Ready to queue to Inbox (${formatUnitLabel(ctx.story.vocabulary.unitShort, ch)})`,
      proposal,
      compileErrors,
      touchedEntryIds: [],
    };
  }

  // 1. Temporal Diff Query
  const diffMatch = trimmed.match(
    /(?:diff|changes|what changed)\s+(?:between|from)?\s*(?:[a-z]+\.?\s*)?(\d+(?:\.\d+)?)\s*(?:to|and|-|->)\s*(?:[a-z]+\.?\s*)?(\d+(?:\.\d+)?)/i,
  );
  if (diffMatch) {
    const c1 = Math.min(Number(diffMatch[1]), Number(diffMatch[2]));
    const c2 = Math.max(Number(diffMatch[1]), Number(diffMatch[2]));
    const snaps1 = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, c1);
    const snaps2 = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, c2);
    const map1 = new Map(snaps1.map((s) => [s.entry.id, s]));
    const newEntries: DiffSummaryView['newEntries'] = [];
    const fieldChanges: DiffSummaryView['fieldChanges'] = [];
    const touched: string[] = [];

    for (const s2 of snaps2) {
      const s1 = map1.get(s2.entry.id);
      if (!s1) {
        newEntries.push({ entryId: s2.entry.id, name: s2.entry.name, kindName: s2.kind.name });
        touched.push(s2.entry.id);
      } else {
        for (const f of s2.kind.fields) {
          const v1 = s1.fields[f.id]?.value ?? '';
          const v2 = s2.fields[f.id]?.value ?? '';
          if (v1 !== v2 && v2) {
            fieldChanges.push({
              entryId: s2.entry.id,
              name: s2.entry.name,
              fieldLabel: f.label,
              before: v1 || '—',
              after: v2,
            });
            touched.push(s2.entry.id);
          }
        }
      }
    }

    const links1 = getActiveLinks(ctx.index, c1);
    const links2 = getActiveLinks(ctx.index, c2);
    const keyOf = (l: ActiveLinkView) => `${l.fromId}|${l.relationTypeId}|${l.toId}`;
    const set1 = new Set(links1.map(keyOf));
    const set2 = new Set(links2.map(keyOf));

    const openedLinks = links2
      .filter((l) => !set1.has(keyOf(l)))
      .map((l) => ({
        fromId: l.fromId,
        fromName: entriesById.get(l.fromId)?.name ?? l.fromId,
        relationName: relsById.get(l.relationTypeId)?.name ?? 'linked to',
        toId: l.toId,
        toName: entriesById.get(l.toId)?.name ?? l.toId,
      }));
    const closedLinks = links1
      .filter((l) => !set2.has(keyOf(l)))
      .map((l) => ({
        fromId: l.fromId,
        fromName: entriesById.get(l.fromId)?.name ?? l.fromId,
        relationName: relsById.get(l.relationTypeId)?.name ?? 'linked to',
        toId: l.toId,
        toName: entriesById.get(l.toId)?.name ?? l.toId,
      }));

    return {
      kind: 'diff',
      title: `Story diff: ${formatUnitLabel(ctx.story.vocabulary.unitShort, c1)} → ${formatUnitLabel(ctx.story.vocabulary.unitShort, c2)}`,
      subtitle: `${newEntries.length} new entries · ${fieldChanges.length} field updates · ${openedLinks.length} links opened · ${closedLinks.length} closed`,
      diff: {
        fromChapter: c1,
        toChapter: c2,
        newEntries: newEntries.slice(0, 40),
        fieldChanges: fieldChanges.slice(0, 40),
        openedLinks: openedLinks.slice(0, 40),
        closedLinks: closedLinks.slice(0, 40),
      },
      touchedEntryIds: Array.from(new Set(touched)).slice(0, 12),
    };
  }

  const isLikelyWrite =
    /^(?:move|set|mark|link|unlink|remove|add|create|new|alias|merge)\b/i.test(trimmed);
  const { text, chapter: rawChapter } = extractChapterClause(
    trimmed,
    ctx.story,
    isLikelyWrite ? ctx.story.readingChapter : ctx.story.viewChapter,
  );
  const chapter = isLikelyWrite ? rawChapter : clampChapterForSpoilerLock(ctx.story, rawChapter);

  // 1b. Direct Workspace Navigation & Control Actions
  const setChMatch = trimmed.match(/^(?:set|go to|jump to)\s+(?:ch|chapter|ep|episode)\s*(\d+(?:\.\d+)?)$/i);
  if (setChMatch) {
    const targetCh = Number(setChMatch[1]);
    return {
      kind: 'app_action',
      title: `Jump to ${formatUnitLabel(ctx.story.vocabulary.unitSingular, targetCh)}`,
      subtitle: 'Updating active timeline chapter across Chronicle.',
      action: { type: 'set_chapter', chapter: targetCh },
      touchedEntryIds: [],
    };
  }

  const lockMatch = trimmed.match(/^(?:lock spoilers?|spoiler lock)(?:\s+(?:at\s+)?(?:ch|chapter|ep|episode)?\s*(\d+(?:\.\d+)?))?$/i);
  if (lockMatch) {
    const maxCh = lockMatch[1] ? Number(lockMatch[1]) : ctx.story.viewChapter;
    return {
      kind: 'app_action',
      title: `Spoiler Lock → ${formatUnitLabel(ctx.story.vocabulary.unitShort, maxCh)}`,
      subtitle: 'Hiding all facts, links, and charts beyond this chapter.',
      action: { type: 'set_spoiler_lock', locked: true, maxChapter: maxCh },
      touchedEntryIds: [],
    };
  }
  if (/^unlock spoilers?$/i.test(trimmed)) {
    return {
      kind: 'app_action',
      title: 'Spoiler Lock disabled',
      subtitle: 'Full timeline range is now accessible.',
      action: { type: 'set_spoiler_lock', locked: false },
      touchedEntryIds: [],
    };
  }

  const mindmapAroundMatch = trimmed.match(/^(?:open\s+mindmap\s+(?:around|on|for)|show\s+on\s+mindmap|focus\s+mindmap\s+(?:on\s+)?)(.+)$/i);
  if (mindmapAroundMatch) {
    const resolved = resolveEntryByText(mindmapAroundMatch[1], ctx);
    if (resolved) {
      return {
        kind: 'app_action',
        title: `Focus Mindmap around ${resolved.entry.name}`,
        subtitle: 'Opening Mindmap centered on this entry.',
        action: { type: 'navigate', route: 'map', focusEntryId: resolved.entry.id },
        touchedEntryIds: [resolved.entry.id],
      };
    }
  }

  const navMatch = trimmed.match(/^(?:open|go to|switch to)\s+(overview|library|folio|charts?|ledgers?|mindmap|map|atlas|maps|timeline|capture|logs?|inbox|studio|settings|gallery)$/i);
  if (navMatch) {
    const rawDest = navMatch[1].toLowerCase();
    const routeMap: Record<string, string> = {
      overview: 'overview',
      library: 'library',
      folio: 'folio',
      chart: 'folio',
      charts: 'folio',
      ledger: 'folio',
      ledgers: 'folio',
      mindmap: 'map',
      map: 'map',
      atlas: 'atlas',
      maps: 'atlas',
      timeline: 'chart',
      capture: 'capture',
      log: 'logs',
      logs: 'logs',
      inbox: 'logs',
      studio: 'settings',
      settings: 'settings',
      gallery: 'gallery',
    };
    const route = routeMap[rawDest] ?? 'overview';
    return {
      kind: 'app_action',
      title: `Open ${rawDest.charAt(0).toUpperCase() + rawDest.slice(1)}`,
      subtitle: `Navigating to ${route} workspace.`,
      action: { type: 'navigate', route },
      touchedEntryIds: [],
    };
  }

  // 1b-folio. Direct Folio Creation Commands (Boards, Charts, Ledgers, Notes)
  const folioDraft = tryParseFolioCommand(trimmed, ctx, chapter);
  if (folioDraft) return folioDraft;

  // 1c. Common / Shared Links & Bridges Between Two or More Entries
  const commonMatch =
    text.match(/^(?:common|shared|mutual)\s+(?:links?|connections?|neighbors?)\s+(?:between|of|for)?\s*(.+)$/i) ??
    text.match(/^who\s+connects\s+(.+?)\s+(?:and|with|to)\s+(.+?)\??$/i);
  if (commonMatch) {
    const rawParts =
      commonMatch.length === 3 && commonMatch[2]
        ? [commonMatch[1], commonMatch[2]]
        : commonMatch[1]
            .split(/\s*,\s*|\s+and\s+/i)
            .map((s) => s.trim())
            .filter(Boolean);
    const resolvedTargets = rawParts
      .map((part) => resolveEntryByText(part, ctx))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (resolvedTargets.length >= 2) {
      const links = getActiveLinks(ctx.index, chapter);
      const targetIds = new Set(resolvedTargets.map((t) => t.entry.id));
      const neighborMaps = resolvedTargets.map((t) => {
        const m = new Map<string, string>();
        for (const l of links) {
          const rel = relsById.get(l.relationTypeId);
          if (l.fromId === t.entry.id && !targetIds.has(l.toId)) {
            m.set(l.toId, rel?.name ?? 'linked');
          } else if (l.toId === t.entry.id && !targetIds.has(l.fromId)) {
            m.set(l.fromId, rel?.reverseName || rel?.name || 'linked');
          }
        }
        return m;
      });
      const firstMap = neighborMaps[0];
      const commonIds = Array.from(firstMap.keys()).filter((id) =>
        neighborMaps.every((m) => m.has(id)),
      );
      const rows: EntityListRow[] = commonIds
        .map((id) => {
          const e = entriesById.get(id);
          if (!e) return null;
          const k = kindsById.get(e.kindId);
          const snap = getEntrySnapshot(ctx.index, entriesById, kindsById, id, chapter);
          const detail = resolvedTargets
            .map((t, idx) => `${t.entry.name} (${neighborMaps[idx].get(id)})`)
            .join(' · ');
          return {
            entryId: id,
            name: snap?.name ?? e.name,
            kindId: e.kindId,
            kindName: k?.name ?? 'Entry',
            color: k?.color ?? '#64748B',
            detail,
            status: snap?.status ?? null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => a.name.localeCompare(b.name));

      return {
        kind: 'entries',
        title: `Shared Connections · ${resolvedTargets.map((t) => t.entry.name).join(' & ')}`,
        subtitle: `${rows.length} mutual neighbor${rows.length === 1 ? '' : 's'} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
        chapter,
        rows,
        touchedEntryIds: [...resolvedTargets.map((t) => t.entry.id), ...rows.slice(0, 6).map((r) => r.entryId)],
      };
    }
  }

  // 1d. Communities / Clusters Detection (Deterministic Label Propagation)
  if (/^(?:detect\s+|find\s+|show\s+)?(?:communities|clusters|graph clusters|factions clusters)$/i.test(text)) {
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const links = getActiveLinks(ctx.index, chapter);
    const snapMap = new Map(snaps.map((s) => [s.entry.id, s]));
    const adj = new Map<string, string[]>();
    for (const s of snaps) adj.set(s.entry.id, []);
    for (const l of links) {
      if (snapMap.has(l.fromId) && snapMap.has(l.toId) && l.fromId !== l.toId) {
        adj.get(l.fromId)!.push(l.toId);
        adj.get(l.toId)!.push(l.fromId);
      }
    }
    const labels = new Map<string, string>();
    const orderedIds = snaps.map((s) => s.entry.id).sort();
    for (const id of orderedIds) labels.set(id, id);

    for (let iter = 0; iter < 12; iter++) {
      let changed = false;
      for (const id of orderedIds) {
        const nbs = adj.get(id) ?? [];
        if (nbs.length === 0) continue;
        const freq = new Map<string, number>();
        for (const nb of nbs) {
          const lb = labels.get(nb)!;
          freq.set(lb, (freq.get(lb) ?? 0) + 1);
        }
        let bestLabel = labels.get(id)!;
        let bestCount = -1;
        for (const [lb, cnt] of Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
          if (cnt > bestCount) {
            bestCount = cnt;
            bestLabel = lb;
          }
        }
        if (bestLabel !== labels.get(id)) {
          labels.set(id, bestLabel);
          changed = true;
        }
      }
      if (!changed) break;
    }

    const clusters = new Map<string, string[]>();
    for (const [id, lb] of labels.entries()) {
      const list = clusters.get(lb) ?? [];
      list.push(id);
      clusters.set(lb, list);
    }
    const sortedClusters = Array.from(clusters.values())
      .filter((members) => members.length >= 2)
      .sort((a, b) => b.length - a.length);

    const rows: EntityListRow[] = [];
    sortedClusters.slice(0, 8).forEach((members, cIdx) => {
      const rankedMembers = members
        .slice()
        .sort((a, b) => (adj.get(b)?.length ?? 0) - (adj.get(a)?.length ?? 0));
      const hubName = snapMap.get(rankedMembers[0])?.name ?? rankedMembers[0];
      for (const id of rankedMembers.slice(0, 8)) {
        const s = snapMap.get(id);
        if (!s) continue;
        rows.push({
          entryId: id,
          name: s.name,
          kindId: s.kind.id,
          kindName: s.kind.name,
          color: s.kind.color,
          detail: `Cluster #${cIdx + 1} (${members.length} entries) · Hub: ${hubName} · ${adj.get(id)?.length ?? 0} links`,
          status: `Cluster #${cIdx + 1}`,
        });
      }
    });

    return {
      kind: 'entries',
      title: `Detected Graph Communities (${sortedClusters.length})`,
      subtitle: `Label-propagation clusters at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
      chapter,
      rows: rows.slice(0, 60),
      touchedEntryIds: rows.slice(0, 8).map((r) => r.entryId),
    };
  }

  // 1e. Schema-Aware Continuity Anomaly Auditor
  if (/^(?:check\s+|audit\s+|find\s+)?(?:continuity|anomalies|paradoxes|continuity check)$/i.test(text)) {
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const snapMap = new Map(snaps.map((s) => [s.entry.id, s]));
    const links = getActiveLinks(ctx.index, chapter);
    const anomalies: EntityListRow[] = [];

    // Check 1: one_per_source cardinality collisions
    const bySourceRel = new Map<string, ActiveLinkView[]>();
    for (const l of links) {
      const rel = relsById.get(l.relationTypeId);
      if (!rel || rel.cardinality !== 'one_per_source') continue;
      const key = `${l.fromId}|${l.relationTypeId}`;
      const list = bySourceRel.get(key) ?? [];
      list.push(l);
      bySourceRel.set(key, list);
    }
    for (const [, list] of bySourceRel.entries()) {
      if (list.length > 1) {
        const src = snapMap.get(list[0].fromId);
        const rel = relsById.get(list[0].relationTypeId);
        if (!src || !rel) continue;
        const targets = list.map((l) => snapMap.get(l.toId)?.name ?? l.toId).join(', ');
        anomalies.push({
          entryId: src.entry.id,
          name: src.name,
          kindId: src.kind.id,
          kindName: src.kind.name,
          color: src.kind.color,
          detail: `Multiple simultaneous "${rel.name}" links (${targets}) despite single-target rule`,
          status: 'Cardinality conflict',
        });
      }
    }

    // Check 2: Inactive entries receiving new links after becoming inactive
    for (const s of snaps) {
      if (!s.statusInactive || !s.kind.statusFieldId) continue;
      const statusHist = ctx.index.entryTimelines.get(s.entry.id)?.fields[s.kind.statusFieldId] ?? [];
      const inactiveSet = new Set((s.kind.inactiveValues ?? []).map((v) => normalizeName(v)));
      const inactiveStep = statusHist.find((h) => h.chapter <= chapter && inactiveSet.has(normalizeName(h.value)));
      if (!inactiveStep) continue;
      const postLinks = links.filter(
        (l) => (l.fromId === s.entry.id || l.toId === s.entry.id) && l.interval.start > inactiveStep.chapter,
      );
      if (postLinks.length > 0) {
        const rel = relsById.get(postLinks[0].relationTypeId);
        anomalies.push({
          entryId: s.entry.id,
          name: s.name,
          kindId: s.kind.id,
          kindName: s.kind.name,
          color: s.kind.color,
          detail: `Marked "${s.status}" at ${formatUnitLabel(ctx.story.vocabulary.unitShort, inactiveStep.chapter)}, yet gained ${postLinks.length} link(s) later (e.g. "${rel?.name ?? 'link'}" at ${formatUnitLabel(ctx.story.vocabulary.unitShort, postLinks[0].interval.start)})`,
          status: 'Post-inactive link',
        });
      }
    }

    return {
      kind: 'entries',
      title: `Continuity Audit · ${anomalies.length} ${anomalies.length === 1 ? 'anomaly' : 'anomalies'}`,
      subtitle:
        anomalies.length === 0
          ? `Clean! No cardinality conflicts or post-inactive link anomalies at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}.`
          : `Checked live schema cardinalities & inactive statuses up to ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
      chapter,
      rows: anomalies.slice(0, 50),
      touchedEntryIds: anomalies.slice(0, 8).map((a) => a.entryId),
    };
  }

  // 1f. Compound `where` Schema Filter: "<kind|entries> where <field> = <val> [and ...]"
  const compoundWhereMatch = text.match(/^(?:find\s+|show\s+|list\s+)?(.+?)\s+where\s+(.+)$/i);
  if (compoundWhereMatch) {
    const subjectRaw = compoundWhereMatch[1].trim();
    const clausesRaw = compoundWhereMatch[2].split(/\s+and\s+/i).map((c) => c.trim()).filter(Boolean);
    const matchedKind = ctx.kinds.find(
      (k) =>
        normalizeName(k.name) === normalizeName(subjectRaw) ||
        normalizeName(k.plural) === normalizeName(subjectRaw),
    );
    const isGenericSubject = /^(?:entries|all|all entries|items|things)$/i.test(subjectRaw);
    if ((matchedKind || isGenericSubject) && clausesRaw.length > 0) {
      const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter).filter(
        (s) => !matchedKind || s.kind.id === matchedKind.id,
      );
      const links = getActiveLinks(ctx.index, chapter);
      const matchedSnaps = snaps.filter((s) =>
        clausesRaw.every((clause) => {
          const linkedMatch = clause.match(/^(?:linked\s+to|connected\s+to|in)\s+(.+)$/i);
          if (linkedMatch) {
            const target = resolveEntryByText(linkedMatch[1], ctx);
            if (!target) return false;
            return links.some(
              (l) =>
                (l.fromId === s.entry.id && l.toId === target.entry.id) ||
                (l.toId === s.entry.id && l.fromId === target.entry.id),
            );
          }
          const opMatch = clause.match(/^(.+?)\s*(!=|>=|<=|=|contains|is)\s*(.+)$/i);
          if (!opMatch) return true;
          const lhs = normalizeName(opMatch[1]);
          const op = opMatch[2].toLowerCase();
          const rhs = normalizeName(opMatch[3].replace(/^["']|["']$/g, ''));

          if (lhs === 'status') {
            if (rhs === 'active') return op === '!=' ? s.statusInactive : !s.statusInactive;
            if (rhs === 'inactive') return op === '!=' ? !s.statusInactive : s.statusInactive;
            const st = normalizeName(s.status ?? '');
            return op === '!=' ? st !== rhs : op === 'contains' ? st.includes(rhs) : st === rhs;
          }

          const field = s.kind.fields.find(
            (f) => !f.archived && (normalizeName(f.label) === lhs || normalizeName(f.id) === lhs),
          );
          if (!field) return false;
          const val = normalizeName(s.fields[field.id]?.value ?? (s.listFields[field.id]?.join(', ') ?? ''));
          if (op === '!=') return val !== rhs;
          if (op === 'contains') return val.includes(rhs);
          if (op === '>=' || op === '<=') {
            const a = Number(val.match(/-?\d+(\.\d+)?/)?.[0]);
            const b = Number(rhs.match(/-?\d+(\.\d+)?/)?.[0]);
            if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
            return op === '>=' ? a >= b : a <= b;
          }
          return val === rhs || val.includes(rhs);
        }),
      );

      const rows: EntityListRow[] = matchedSnaps.map((s) => ({
        entryId: s.entry.id,
        name: s.name,
        kindId: s.kind.id,
        kindName: s.kind.name,
        color: s.kind.color,
        detail: Object.entries(s.fields)
          .slice(0, 3)
          .map(([fid, fv]) => {
            const fLabel = s.kind.fields.find((f) => f.id === fid)?.label ?? fid;
            return `${fLabel}: ${fv.value}`;
          })
          .join(' · ') || `First seen ${formatUnitLabel(ctx.story.vocabulary.unitShort, s.firstSeen)}`,
        status: s.status,
      }));

      return {
        kind: 'entries',
        title: `${matchedKind ? matchedKind.plural : 'Entries'} where ${compoundWhereMatch[2]}`,
        subtitle: `${rows.length} matching entr${rows.length === 1 ? 'y' : 'ies'} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
        chapter,
        rows: rows.slice(0, 80),
        touchedEntryIds: rows.slice(0, 8).map((r) => r.entryId),
      };
    }
  }

  // 2. Shortest Path Query
  const pathMatch =
    text.match(/^(?:shortest\s+)?(?:path|connection|route|link)\s+(?:between|from)\s+(.+?)\s+(?:and|to)\s+(.+)$/i) ??
    text.match(/^how\s+(?:is|are)\s+(.+?)\s+(?:connected|linked|related)\s+to\s+(.+?)\??$/i);
  if (pathMatch) {
    const left = resolveEntryByText(pathMatch[1], ctx);
    const right = resolveEntryByText(pathMatch[2], ctx);
    if (left && right) {
      const rawPath = findShortestPath(ctx.index, left.entry.id, right.entry.id, chapter);
      const steps: PathStepView[] = (rawPath ?? []).map((step) => {
        const rel = relsById.get(step.link.relationTypeId);
        const fromId = step.forward ? step.link.fromId : step.link.toId;
        const toId = step.forward ? step.link.toId : step.link.fromId;
        return {
          fromId,
          fromName: entriesById.get(fromId)?.name ?? fromId,
          toId,
          toName: entriesById.get(toId)?.name ?? toId,
          relationName: step.forward
            ? (rel?.name ?? 'linked to')
            : (rel?.reverseName || rel?.name || 'linked from'),
          relationColor: rel?.color ?? '#4F46E5',
          role: step.link.role,
          chapter: step.link.interval.start,
        };
      });
      return {
        kind: 'path',
        title: `${left.entry.name} ↔ ${right.entry.name}`,
        subtitle: rawPath
          ? rawPath.length === 0
            ? 'Same entry'
            : `Shortest path: ${rawPath.length} ${rawPath.length === 1 ? 'hop' : 'hops'} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`
          : `No active connection path found at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
        chapter,
        fromId: left.entry.id,
        toId: right.entry.id,
        steps,
        connected: rawPath !== null,
        touchedEntryIds: [left.entry.id, right.entry.id],
      };
    }
  }

  // 3. Compare Two Entries
  const compareMatch = text.match(/^compare\s+(.+?)\s+(?:and|with|vs\.?)\s+(.+)$/i);
  if (compareMatch) {
    const left = resolveEntryByText(compareMatch[1], ctx);
    const right = resolveEntryByText(compareMatch[2], ctx);
    if (left && right) {
      const links = getActiveLinks(ctx.index, chapter);
      const leftNeighbors = new Set<string>();
      const rightNeighbors = new Set<string>();
      for (const l of links) {
        if (l.fromId === left.entry.id) leftNeighbors.add(l.toId);
        if (l.toId === left.entry.id) leftNeighbors.add(l.fromId);
        if (l.fromId === right.entry.id) rightNeighbors.add(l.toId);
        if (l.toId === right.entry.id) rightNeighbors.add(l.fromId);
      }
      leftNeighbors.delete(right.entry.id);
      rightNeighbors.delete(left.entry.id);

      const sharedIds = Array.from(leftNeighbors).filter((id) => rightNeighbors.has(id));
      const unionSize = new Set([...leftNeighbors, ...rightNeighbors]).size;
      const jaccard = unionSize > 0 ? Math.round((sharedIds.length / unionSize) * 100) : 0;

      const leftSnap = getEntrySnapshot(ctx.index, entriesById, kindsById, left.entry.id, chapter, { showFuture: true });
      const rightSnap = getEntrySnapshot(ctx.index, entriesById, kindsById, right.entry.id, chapter, { showFuture: true });

      const fieldDiffs: CompareEntriesView['fieldDiffs'] = [];
      const seenLabels = new Set<string>();
      for (const f of [...left.kind.fields, ...right.kind.fields]) {
        if (f.archived || seenLabels.has(f.label)) continue;
        seenLabels.add(f.label);
        const lv = leftSnap?.fields[f.id]?.value ?? '—';
        const rv = rightSnap?.fields[f.id]?.value ?? '—';
        if (lv !== '—' || rv !== '—') {
          fieldDiffs.push({ label: f.label, leftValue: lv, rightValue: rv });
        }
      }

      return {
        kind: 'compare',
        title: `Compare ${left.entry.name} vs ${right.entry.name}`,
        subtitle: `Jaccard neighborhood similarity: ${jaccard}% (${sharedIds.length} shared links)`,
        chapter,
        comparison: {
          leftId: left.entry.id,
          leftName: left.entry.name,
          rightId: right.entry.id,
          rightName: right.entry.name,
          jaccardSimilarity: jaccard,
          sharedNeighbors: sharedIds.map((id) => {
            const e = entriesById.get(id);
            const k = e ? kindsById.get(e.kindId) : undefined;
            return { entryId: id, name: e?.name ?? id, kindName: k?.name ?? 'Entry' };
          }),
          leftOnlyCount: leftNeighbors.size - sharedIds.length,
          rightOnlyCount: rightNeighbors.size - sharedIds.length,
          fieldDiffs,
        },
        touchedEntryIds: [left.entry.id, right.entry.id],
      };
    }
  }

  // 4. Centrality / Ranking Query
  if (/\b(rank|top|most connected|centrality|pagerank|important|hubs|bridges)\b/i.test(text)) {
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const links = getActiveLinks(ctx.index, chapter);
    let matchedKind: Kind | null = null;
    for (const k of ctx.kinds) {
      if (new RegExp(`\\b(?:${k.name}|${k.plural})\\b`, 'i').test(text)) {
        matchedKind = k;
        break;
      }
    }
    const rows = computeGraphCentrality(snaps, links, matchedKind?.id ?? null);
    if (/bridge|betweenness/i.test(text)) {
      rows.sort((a, b) => b.betweenness - a.betweenness || b.degree - a.degree);
    } else if (/pagerank/i.test(text)) {
      rows.sort((a, b) => b.pageRank - a.pageRank || b.degree - a.degree);
    } else if (/degree|links|connected/i.test(text)) {
      rows.sort((a, b) => b.degree - a.degree || b.composite - a.composite);
    }
    const topRows = rows.slice(0, 15);
    return {
      kind: 'centrality',
      title: matchedKind ? `Centrality ranking · ${matchedKind.plural}` : 'Story Graph Centrality Ranking',
      subtitle: `PageRank, Brandes betweenness & degree at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)} (${rows.length} analyzed)`,
      chapter,
      rows: topRows,
      touchedEntryIds: topRows.slice(0, 5).map((r) => r.entryId),
    };
  }

  // 5. Orphans / Unlinked entries
  if (/^(?:show\s+|list\s+|find\s+)?(?:orphans|unlinked|isolated|disconnected)(?:\s+(.+))?$/i.test(text)) {
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const links = getActiveLinks(ctx.index, chapter);
    const connected = new Set<string>();
    for (const l of links) {
      connected.add(l.fromId);
      connected.add(l.toId);
    }
    let matchedKind: Kind | null = null;
    for (const k of ctx.kinds) {
      if (new RegExp(`\\b(?:${k.name}|${k.plural})\\b`, 'i').test(text)) {
        matchedKind = k;
        break;
      }
    }
    const orphanRows: EntityListRow[] = snaps
      .filter((s) => !connected.has(s.entry.id) && (!matchedKind || s.kind.id === matchedKind.id))
      .map((s) => ({
        entryId: s.entry.id,
        name: s.entry.name,
        kindId: s.kind.id,
        kindName: s.kind.name,
        color: s.kind.color,
        detail: `First seen ${formatUnitLabel(ctx.story.vocabulary.unitShort, s.firstSeen)}`,
        status: s.status,
      }));
    return {
      kind: 'entries',
      title: matchedKind ? `Unlinked ${matchedKind.plural}` : 'Unlinked Entries',
      subtitle: `${orphanRows.length} entries with 0 active connections at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
      chapter,
      rows: orphanRows.slice(0, 60),
      touchedEntryIds: orphanRows.slice(0, 5).map((r) => r.entryId),
    };
  }

  // 5b. Chapter Cast: "cast", "cast ch 12", "who is in ch 12"
  const castMatch = text.match(/^(?:show\s+)?(?:chapter\s+)?(?:cast|active cast|who appeared|who is active)(?:\s+(?:in|at))?(?:\s+(?:ch|chapter|ep|episode)?\s*(\d+(?:\.\d+)?))?$/i);
  if (castMatch) {
    const targetCh = castMatch[1] ? Number(castMatch[1]) : chapter;
    const castList = getChapterCast(ctx.index, ctx.entries, ctx.kinds, targetCh, { limit: 60 });
    return {
      kind: 'entries',
      title: `Active Cast · ${formatUnitLabel(ctx.story.vocabulary.unitShort, targetCh)}`,
      subtitle: `${castList.length} entr${castList.length === 1 ? 'y' : 'ies'} active in ${formatUnitLabel(ctx.story.vocabulary.unitShort, targetCh)}`,
      chapter: targetCh,
      rows: castList.map((m) => ({
        entryId: m.entryId,
        name: m.name,
        kindId: m.kindId,
        kindName: m.kindName,
        color: m.color,
        detail: `${m.activityHint} · ${m.activityCount} log${m.activityCount === 1 ? '' : 's'}`,
        status: m.isFirstAppearance ? 'First appearance' : null,
      })),
      touchedEntryIds: castList.slice(0, 6).map((m) => m.entryId),
    };
  }

  // 5c. Absent / Missing characters: "absent", "absent 10", "missing since 15"
  const absentMatch = text.match(/^(?:show\s+|list\s+|find\s+)?(?:absent|missing|haven't seen|not seen)(?:\s+(?:for|since|over))?(?:\s+(\d+(?:\.\d+)?))?(?:\s*(?:ch|chapters?|ep|episodes?))?$/i);
  if (absentMatch) {
    const gap = absentMatch[1] ? Math.max(1, Number(absentMatch[1])) : 5;
    const absent = findAbsentEntries(ctx.index, ctx.entries, ctx.kinds, chapter, gap);
    return {
      kind: 'entries',
      title: `Absent for ${gap}+ ${ctx.story.vocabulary.unitPlural}`,
      subtitle: `${absent.length} active entr${absent.length === 1 ? 'y' : 'ies'} last seen before ${formatUnitLabel(ctx.story.vocabulary.unitShort, Math.max(0, chapter - gap))}`,
      chapter,
      rows: absent.slice(0, 60).map((a) => ({
        entryId: a.entryId,
        name: a.name,
        kindId: a.kindId,
        kindName: a.kindName,
        color: a.color,
        detail: `Last seen ${formatUnitLabel(ctx.story.vocabulary.unitShort, a.lastSeen)} (${a.chaptersAbsent} ${ctx.story.vocabulary.unitPlural.toLowerCase()} ago)`,
        status: a.status,
      })),
      touchedEntryIds: absent.slice(0, 6).map((a) => a.entryId),
    };
  }

  // 5d. Previously On / Recap: "recap", "recap 10..20", "recap last 5", "previously on"
  const recapMatch = text.match(/^(?:recap|previously on|catch ?up)(?:\s+(?:last\s+)?(\d+(?:\.\d+)?)(?:\s*(?:\.\.|-|to)\s*(\d+(?:\.\d+)?))?)?$/i);
  if (recapMatch) {
    const ws = getEffectiveWorkspaceSettings(ctx.story);
    let fromCh = Math.max(0, chapter - ws.recapLookbackChapters);
    let toCh = chapter;
    if (recapMatch[1] && recapMatch[2]) {
      fromCh = Number(recapMatch[1]);
      toCh = Number(recapMatch[2]);
    } else if (recapMatch[1]) {
      const n = Number(recapMatch[1]);
      fromCh = Math.max(0, chapter - n);
      toCh = chapter;
    }
    const recap = buildPreviouslyOnRecap(
      ctx.story,
      ctx.index,
      ctx.entries,
      ctx.kinds,
      ctx.relationTypes,
      fromCh,
      toCh,
    );
    return {
      kind: 'diff',
      title: `Previously On… (${formatUnitLabel(ctx.story.vocabulary.unitShort, recap.fromChapter)} → ${formatUnitLabel(ctx.story.vocabulary.unitShort, recap.toChapter)})`,
      subtitle: recap.headlineSummary,
      diff: {
        fromChapter: recap.fromChapter,
        toChapter: recap.toChapter,
        newEntries: recap.newEntries.map((e) => ({
          entryId: e.entryId,
          name: e.name,
          kindName: e.kindName,
        })),
        fieldChanges: recap.fieldChanges.map((f) => ({
          entryId: f.entryId,
          name: f.entryName,
          fieldLabel: f.fieldLabel,
          before: f.before,
          after: f.after,
        })),
        openedLinks: [
          ...recap.movements.map((m) => ({
            fromId: m.entryId,
            fromName: m.entryName,
            relationName: 'moved to',
            toId: m.toPlaceId,
            toName: m.toPlaceName,
          })),
          ...recap.newLinks.map((l) => ({
            fromId: l.fromId,
            fromName: l.fromName,
            relationName: l.relationName,
            toId: l.toId,
            toName: l.toName,
          })),
        ],
        closedLinks: recap.endedLinks.map((l) => ({
          fromId: l.fromId,
          fromName: l.fromName,
          relationName: l.relationName,
          toId: l.toId,
          toName: l.toName,
        })),
      },
      touchedEntryIds: recap.newEntries.slice(0, 6).map((e) => e.entryId),
    };
  }

  // 6. Stats / Graph Summary
  if (/^(?:stats|summary|overview|graph stats|health)$/i.test(text)) {
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const links = getActiveLinks(ctx.index, chapter);
    const n = snaps.length;
    const m = links.length;
    const density = n > 1 ? ((2 * m) / (n * (n - 1))) * 100 : 0;
    const avgDeg = n > 0 ? (2 * m) / n : 0;
    const connected = new Set<string>();
    for (const l of links) {
      connected.add(l.fromId);
      connected.add(l.toId);
    }
    const orphanCount = snaps.filter((s) => !connected.has(s.entry.id)).length;
    const countsByKind = new Map<string, number>();
    for (const s of snaps) countsByKind.set(s.kind.id, (countsByKind.get(s.kind.id) ?? 0) + 1);

    return {
      kind: 'stats',
      title: `${ctx.story.name} · Graph Metrics`,
      subtitle: `Snapshot at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
      chapter,
      metrics: [
        { label: 'Active Entries', value: String(n) },
        { label: 'Active Links', value: String(m) },
        { label: 'Avg Degree', value: avgDeg.toFixed(2) },
        { label: 'Graph Density', value: `${density.toFixed(2)}%` },
        { label: 'Unlinked Entries', value: String(orphanCount) },
        { label: 'Logged Facts', value: String(ctx.index.opsByChapter.length) },
      ],
      kindBreakdown: ctx.kinds.map((k) => ({
        kindId: k.id,
        name: k.plural,
        color: k.color,
        count: countsByKind.get(k.id) ?? 0,
      })),
      touchedEntryIds: [],
    };
  }

  // ──────────────────────────────────────────────────────────────
  // WRITE COMMANDS (Compile verified InboxProposal drafts)
  // ──────────────────────────────────────────────────────────────

  // 7. Bulk Move Group
  const bulkMoveMatch = text.match(
    /^move\s+(?:everyone|all(?:\s+members)?|all\s+[\w\s]+?)\s+(?:in|of|from)\s+(.+?)\s+to\s+(.+)$/i,
  );
  if (bulkMoveMatch) {
    const groupRes = resolveEntryByText(bulkMoveMatch[1], ctx);
    const locKindIds = getLocationKindIds(ctx.kinds, ctx.story, ctx.relationTypes);
    const locRes =
      resolveEntryByText(bulkMoveMatch[2], ctx, { kindIds: locKindIds }) ??
      resolveEntryByText(bulkMoveMatch[2], ctx);
    const locRel = findLocationRelation(ctx);

    if (groupRes && locRes && locRel) {
      const members = getActiveMembersOfGroup(groupRes.entry.id, ctx, chapter);
      if (members.length > 0) {
        const phrase = locRel.phrases[0] || locRel.name;
        const locRef = formatReference(locRes.kind.sigil, locRes.entry.name);
        const formulas = members.map((m) => {
          const mk = kindsById.get(m.kindId);
          return `${formatReference(mk?.sigil ?? '@', m.name)} ${phrase} ${locRef}`;
        });
        const { proposal, compileErrors } = buildFormulaProposal(ctx, {
          category: 'console_bulk',
          title: `Move ${members.length} members of ${groupRes.entry.name} → ${locRes.entry.name}`,
          explanation: `Expanded group "${groupRes.entry.name}" (${members.length} active members) using relation "${locRel.name}".`,
          chapter,
          formulas,
          rawConfidence: 91,
          phraseTokens: extractLearningTokens(text),
          relationTypeId: locRel.id,
          entryIds: [groupRes.entry.id, locRes.entry.id, ...members.map((m) => m.id)],
          evidence: rawInput,
        });
        return {
          kind: 'proposal_draft',
          title: proposal.title,
          subtitle: `${formulas.length} statements compiled for Inbox review`,
          proposal,
          compileErrors,
          touchedEntryIds: [groupRes.entry.id, locRes.entry.id],
        };
      }
    }
  }

  // 8. Bulk Set Field across Group
  const bulkFieldMatch =
    text.match(
      /^set\s+(.+?)\s+of\s+(?:everyone|all(?:\s+members)?)\s+(?:in|of)\s+(.+?)\s+(?:to|=)\s+(.+)$/i,
    ) ??
    text.match(/^mark\s+(?:everyone|all(?:\s+members)?)\s+(?:in|of)\s+(.+?)\s+as\s+(.+)$/i);
  if (bulkFieldMatch) {
    const isMark = bulkFieldMatch.length === 3;
    const fieldQuery = isMark ? null : bulkFieldMatch[1];
    const groupQuery = isMark ? bulkFieldMatch[1] : bulkFieldMatch[2];
    const valueQuery = cleanQueryFragment(isMark ? bulkFieldMatch[2] : bulkFieldMatch[3]);
    const groupRes = resolveEntryByText(groupQuery, ctx);
    if (groupRes && valueQuery) {
      const members = getActiveMembersOfGroup(groupRes.entry.id, ctx, chapter);
      const formulas: string[] = [];
      let matchedFieldId: string | undefined;
      for (const m of members) {
        const mk = kindsById.get(m.kindId);
        if (!mk) continue;
        let field: KindField | null = null;
        if (fieldQuery) {
          field = resolveFieldByText(fieldQuery, mk, memory)?.field ?? null;
        } else if (mk.statusFieldId) {
          field = mk.fields.find((f) => f.id === mk.statusFieldId) ?? null;
        }
        if (!field) continue;
        matchedFieldId = field.id;
        formulas.push(
          `SET(${formatReference(mk.sigil, m.name)}, ${quoteString(field.label)}, ${quoteString(valueQuery)})`,
        );
      }
      if (formulas.length > 0) {
        const { proposal, compileErrors } = buildFormulaProposal(ctx, {
          category: 'console_bulk',
          title: `Update ${formulas.length} members of ${groupRes.entry.name} → "${valueQuery}"`,
          explanation: `Batch field update expanded across active members of "${groupRes.entry.name}".`,
          chapter,
          formulas,
          rawConfidence: 89,
          phraseTokens: extractLearningTokens(fieldQuery ?? valueQuery),
          fieldId: matchedFieldId,
          entryIds: [groupRes.entry.id, ...members.map((m) => m.id)],
          evidence: rawInput,
        });
        return {
          kind: 'proposal_draft',
          title: proposal.title,
          subtitle: `${formulas.length} statements compiled for Inbox review`,
          proposal,
          compileErrors,
          touchedEntryIds: [groupRes.entry.id],
        };
      }
    }
  }

  // 9. Bulk Add to Group
  const bulkAddMatch = text.match(/^add\s+(.+?)\s+to\s+(.+)$/i);
  if (bulkAddMatch) {
    const groupRes = resolveEntryByText(bulkAddMatch[2], ctx);
    const memRel = findMembershipRelation(ctx);
    if (groupRes && memRel) {
      const rawNames = bulkAddMatch[1]
        .split(/,|\band\b/i)
        .map((s) => s.trim())
        .filter(Boolean);
      const resolved = rawNames
        .map((n) => resolveEntryByText(n, ctx))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));
      if (resolved.length > 0) {
        const phrase = memRel.phrases[0] || memRel.name;
        const groupRef = formatReference(groupRes.kind.sigil, groupRes.entry.name);
        const formulas = resolved.map(
          (r) => `${formatReference(r.kind.sigil, r.entry.name)} ${phrase} ${groupRef}`,
        );
        const { proposal, compileErrors } = buildFormulaProposal(ctx, {
          category: formulas.length > 1 ? 'console_bulk' : 'console_command',
          title: `Add ${resolved.map((r) => r.entry.name).join(', ')} → ${groupRes.entry.name}`,
          explanation: `Uses membership relation "${memRel.name}".`,
          chapter,
          formulas,
          rawConfidence: 92,
          phraseTokens: extractLearningTokens('add to'),
          relationTypeId: memRel.id,
          entryIds: [groupRes.entry.id, ...resolved.map((r) => r.entry.id)],
          evidence: rawInput,
        });
        return {
          kind: 'proposal_draft',
          title: proposal.title,
          subtitle: 'Ready to queue to Inbox',
          proposal,
          compileErrors,
          touchedEntryIds: [groupRes.entry.id, ...resolved.map((r) => r.entry.id)],
        };
      }
    }
  }

  // 10. Create Entry: "create <Kind> <Name>" / "new <Kind> <Name>"
  const createMatch = text.match(/^(?:create|new)\s+(.+)$/i);
  if (createMatch) {
    const restParts = createMatch[1].trim().split(/\s+/);
    let matchedKind: Kind | null = null;
    let entryName = '';

    // Check exact 2-word kind first (e.g. "Sequence Type"), then exact 1-word kind (e.g. "Character")
    if (restParts.length >= 3) {
      const twoWordNorm = normalizeName(`${restParts[0]} ${restParts[1]}`);
      const exactTwo = ctx.kinds.find(
        (k) => normalizeName(k.name) === twoWordNorm || normalizeName(k.plural) === twoWordNorm,
      );
      if (exactTwo) {
        matchedKind = exactTwo;
        entryName = restParts.slice(2).join(' ');
      }
    }
    if (!matchedKind && restParts.length >= 2) {
      const oneWordNorm = normalizeName(restParts[0]);
      const exactOne = ctx.kinds.find(
        (k) => normalizeName(k.name) === oneWordNorm || normalizeName(k.plural) === oneWordNorm,
      );
      if (exactOne) {
        matchedKind = exactOne;
        entryName = restParts.slice(1).join(' ');
      }
    }
    if (!matchedKind && restParts.length >= 2) {
      const fuzzyOne = resolveKindByText(restParts[0], ctx.kinds);
      if (fuzzyOne) {
        matchedKind = fuzzyOne;
        entryName = restParts.slice(1).join(' ');
      }
    }

    if (matchedKind && cleanQueryFragment(entryName)) {
      const cleanName = cleanQueryFragment(entryName);
      const formula = `NEW(${formatReference(matchedKind.sigil, cleanName)})`;
      const { proposal, compileErrors } = buildFormulaProposal(ctx, {
        category: 'console_command',
        title: `Create ${matchedKind.name}: ${cleanName}`,
        explanation: `Creates a new ${matchedKind.name} entry at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}.`,
        chapter,
        formulas: [formula],
        rawConfidence: 95,
        evidence: rawInput,
      });
      return {
        kind: 'proposal_draft',
        title: proposal.title,
        subtitle: 'Ready to queue to Inbox',
        proposal,
        compileErrors,
        touchedEntryIds: [],
      };
    }
  }

  // 11. Alias & Merge Commands
  const aliasMatch = text.match(/^alias\s+(.+?)\s+(?:as|=)\s+(.+)$/i);
  if (aliasMatch) {
    const target = resolveEntryByText(aliasMatch[1], ctx);
    const aliasName = cleanQueryFragment(aliasMatch[2]);
    if (target && aliasName) {
      const formula = `ALIAS(${formatReference(target.kind.sigil, target.entry.name)}, ${quoteString(aliasName)})`;
      const { proposal, compileErrors } = buildFormulaProposal(ctx, {
        category: 'console_command',
        title: `Add alias "${aliasName}" to ${target.entry.name}`,
        explanation: `Records "${aliasName}" as a known alias of ${target.entry.name}.`,
        chapter,
        formulas: [formula],
        rawConfidence: 95,
        entryIds: [target.entry.id],
        evidence: rawInput,
      });
      return {
        kind: 'proposal_draft',
        title: proposal.title,
        subtitle: 'Ready to queue to Inbox',
        proposal,
        compileErrors,
        touchedEntryIds: [target.entry.id],
      };
    }
  }

  const mergeMatch = text.match(/^merge\s+(.+?)\s+(?:and|with|into)\s+(.+)$/i);
  if (mergeMatch) {
    const left = resolveEntryByText(mergeMatch[1], ctx);
    const right = resolveEntryByText(mergeMatch[2], ctx);
    if (left && right && left.entry.id !== right.entry.id) {
      const formula = `MERGE(${formatReference(left.kind.sigil, left.entry.name)}, ${formatReference(right.kind.sigil, right.entry.name)})`;
      const { proposal, compileErrors } = buildFormulaProposal(ctx, {
        category: 'console_command',
        title: `Merge ${right.entry.name} into ${left.entry.name}`,
        explanation: `Soft-merges ${right.entry.name} into ${left.entry.name} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)} (preserves history before merge).`,
        chapter,
        formulas: [formula],
        rawConfidence: 92,
        entryIds: [left.entry.id, right.entry.id],
        evidence: rawInput,
      });
      return {
        kind: 'proposal_draft',
        title: proposal.title,
        subtitle: 'Ready to queue to Inbox',
        proposal,
        compileErrors,
        touchedEntryIds: [left.entry.id, right.entry.id],
      };
    }
  }

  // 12. Single Entry Field Update
  const markMatch = text.match(/^mark\s+(.+?)\s+as\s+(.+)$/i);
  if (markMatch) {
    const target = resolveEntryByText(markMatch[1], ctx);
    const val = cleanQueryFragment(markMatch[2]);
    if (target && val) {
      let field: KindField | undefined = target.kind.fields.find(
        (f) => !f.archived && f.choices.some((c) => normalizeName(c.value) === normalizeName(val)),
      );
      if (!field && target.kind.statusFieldId) {
        field = target.kind.fields.find((f) => f.id === target.kind.statusFieldId);
      }
      if (!field) {
        field = target.kind.fields.find((f) => !f.archived && f.type === 'choice');
      }
      if (field) {
        const canonicalVal =
          field.choices.find((c) => normalizeName(c.value) === normalizeName(val))?.value ?? val;
        const formula = `SET(${formatReference(target.kind.sigil, target.entry.name)}, ${quoteString(field.label)}, ${quoteString(canonicalVal)})`;
        const { proposal, compileErrors } = buildFormulaProposal(ctx, {
          category: 'console_command',
          title: `Set ${target.entry.name} · ${field.label} = ${canonicalVal}`,
          explanation: `Matched ${target.kind.name} field "${field.label}".`,
          chapter,
          formulas: [formula],
          rawConfidence: 93,
          phraseTokens: extractLearningTokens(`${field.label} ${canonicalVal}`),
          fieldId: field.id,
          entryIds: [target.entry.id],
          evidence: rawInput,
        });
        return {
          kind: 'proposal_draft',
          title: proposal.title,
          subtitle: 'Ready to queue to Inbox',
          proposal,
          compileErrors,
          touchedEntryIds: [target.entry.id],
        };
      }
    }
  }

  const setMatch = text.match(/^set\s+(.+?)\s+(?:to|=)\s+(.+)$/i);
  if (setMatch) {
    const lhs = setMatch[1].trim();
    const val = cleanQueryFragment(setMatch[2]);
    let target: ReturnType<typeof resolveEntryByText> = null;
    let field: KindField | null = null;
    let fieldText = '';

    const ofMatch = lhs.match(/^(.+?)\s+of\s+(.+)$/i);
    if (ofMatch) {
      target = resolveEntryByText(ofMatch[2], ctx);
      fieldText = ofMatch[1];
      if (target) field = resolveFieldByText(fieldText, target.kind, memory)?.field ?? null;
    } else if (lhs.includes("'s ")) {
      const [ePart, fPart] = lhs.split("'s ");
      target = resolveEntryByText(ePart, ctx);
      fieldText = fPart;
      if (target) field = resolveFieldByText(fieldText, target.kind, memory)?.field ?? null;
    } else {
      const words = lhs.split(/\s+/);
      for (let split = words.length - 1; split >= 1; split--) {
        const eCandidate = words.slice(0, split).join(' ');
        const fCandidate = words.slice(split).join(' ');
        const r = resolveEntryByText(eCandidate, ctx);
        if (r) {
          const fRes = resolveFieldByText(fCandidate, r.kind, memory);
          if (fRes) {
            target = r;
            field = fRes.field;
            fieldText = fCandidate;
            break;
          }
        }
      }
    }

    if (target && field && val) {
      const canonicalVal =
        field.choices.find((c) => normalizeName(c.value) === normalizeName(val))?.value ?? val;
      const formula = `SET(${formatReference(target.kind.sigil, target.entry.name)}, ${quoteString(field.label)}, ${quoteString(canonicalVal)})`;
      const { proposal, compileErrors } = buildFormulaProposal(ctx, {
        category: 'console_command',
        title: `Set ${target.entry.name} · ${field.label} = ${canonicalVal}`,
        explanation: `Updates "${field.label}" on ${target.entry.name} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}.`,
        chapter,
        formulas: [formula],
        rawConfidence: 94,
        phraseTokens: extractLearningTokens(fieldText),
        fieldId: field.id,
        entryIds: [target.entry.id],
        evidence: rawInput,
      });
      return {
        kind: 'proposal_draft',
        title: proposal.title,
        subtitle: 'Ready to queue to Inbox',
        proposal,
        compileErrors,
        touchedEntryIds: [target.entry.id],
      };
    }
  }

  // 13. Move single entry
  const moveOneMatch = text.match(/^move\s+(.+?)\s+to\s+(.+)$/i);
  if (moveOneMatch) {
    const target = resolveEntryByText(moveOneMatch[1], ctx);
    const locKindIds = getLocationKindIds(ctx.kinds, ctx.story, ctx.relationTypes);
    const loc =
      resolveEntryByText(moveOneMatch[2], ctx, { kindIds: locKindIds }) ??
      resolveEntryByText(moveOneMatch[2], ctx);
    const locRel = findLocationRelation(ctx);
    if (target && loc && locRel) {
      const phrase = locRel.phrases[0] || locRel.name;
      const formula = `${formatReference(target.kind.sigil, target.entry.name)} ${phrase} ${formatReference(loc.kind.sigil, loc.entry.name)}`;
      const { proposal, compileErrors } = buildFormulaProposal(ctx, {
        category: 'console_command',
        title: `Move ${target.entry.name} → ${loc.entry.name}`,
        explanation: `Uses location relation "${locRel.name}".`,
        chapter,
        formulas: [formula],
        rawConfidence: 93,
        phraseTokens: extractLearningTokens('move to'),
        relationTypeId: locRel.id,
        entryIds: [target.entry.id, loc.entry.id],
        evidence: rawInput,
      });
      return {
        kind: 'proposal_draft',
        title: proposal.title,
        subtitle: 'Ready to queue to Inbox',
        proposal,
        compileErrors,
        touchedEntryIds: [target.entry.id, loc.entry.id],
      };
    }
  }

  // 14. Unlink Command
  const unlinkMatch = text.match(/^(?:unlink|remove|disconnect)\s+(.+?)\s+(?:from|and)\s+(.+)$/i);
  if (unlinkMatch) {
    const left = resolveEntryByText(unlinkMatch[1], ctx);
    const right = resolveEntryByText(unlinkMatch[2], ctx);
    if (left && right) {
      const activeLinks = getActiveLinks(ctx.index, chapter).filter(
        (l) =>
          (l.fromId === left.entry.id && l.toId === right.entry.id) ||
          (l.fromId === right.entry.id && l.toId === left.entry.id),
      );
      if (activeLinks.length > 0) {
        const formulas = activeLinks.map((l) => {
          const fromE = entriesById.get(l.fromId)!;
          const toE = entriesById.get(l.toId)!;
          const fk = kindsById.get(fromE.kindId)!;
          const tk = kindsById.get(toE.kindId)!;
          const rel = relsById.get(l.relationTypeId);
          return `UNLINK(${formatReference(fk.sigil, fromE.name)}, ${quoteString(rel?.name ?? '')}, ${formatReference(tk.sigil, toE.name)})`;
        });
        const { proposal, compileErrors } = buildFormulaProposal(ctx, {
          category: 'console_command',
          title: `End ${activeLinks.length} active link(s) between ${left.entry.name} and ${right.entry.name}`,
          explanation: `Closes currently active link interval(s) at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}.`,
          chapter,
          formulas,
          rawConfidence: 93,
          relationTypeId: activeLinks[0].relationTypeId,
          entryIds: [left.entry.id, right.entry.id],
          evidence: rawInput,
        });
        return {
          kind: 'proposal_draft',
          title: proposal.title,
          subtitle: 'Ready to queue to Inbox',
          proposal,
          compileErrors,
          touchedEntryIds: [left.entry.id, right.entry.id],
        };
      }
    }
  }

  // 15. Explicit Link Command
  const explicitLinkMatch = text.match(/^link\s+(.+?)\s+(?:and|to|with)\s+(.+?)\s+(?:as|via|with)\s+(.+)$/i);
  if (explicitLinkMatch) {
    const left = resolveEntryByText(explicitLinkMatch[1], ctx);
    const right = resolveEntryByText(explicitLinkMatch[2], ctx);
    const relPhrase = cleanQueryFragment(explicitLinkMatch[3]);
    if (left && right && relPhrase) {
      return resolveRelationCommandOrDisambiguate(ctx, left, right, relPhrase, undefined, chapter, rawInput);
    }
  }

  // 16. Membership / Location / Links Query
  const whoInMatch = text.match(
    /^(?:who(?:'s|\s+is)?\s+(?:in|at)|members?\s+of|inside|links?\s+(?:of|for)|neighbors?\s+of|connections?\s+of)\s+(.+?)\??$/i,
  );
  if (whoInMatch) {
    const target = resolveEntryByText(whoInMatch[1], ctx);
    if (target) {
      const links = getActiveLinks(ctx.index, chapter);
      const rows: EntityListRow[] = [];
      const seen = new Set<string>();
      for (const l of links) {
        if (l.fromId !== target.entry.id && l.toId !== target.entry.id) continue;
        const otherId = l.fromId === target.entry.id ? l.toId : l.fromId;
        if (seen.has(`${otherId}|${l.relationTypeId}`)) continue;
        seen.add(`${otherId}|${l.relationTypeId}`);
        const other = entriesById.get(otherId);
        if (!other || other.deletedAt !== null) continue;
        const ok = kindsById.get(other.kindId);
        const rel = relsById.get(l.relationTypeId);
        const snap = getEntrySnapshot(ctx.index, entriesById, kindsById, otherId, chapter, { showFuture: true });
        const relText =
          l.fromId === target.entry.id
            ? rel?.name ?? 'linked to'
            : rel?.reverseName || rel?.name || 'linked from';
        rows.push({
          entryId: other.id,
          name: other.name,
          kindId: other.kindId,
          kindName: ok?.name ?? 'Entry',
          color: ok?.color ?? '#4F46E5',
          detail: l.role ? `${relText} · ${l.role}` : relText,
          status: snap?.status,
        });
      }
      return {
        kind: 'entries',
        title: `Connected to ${target.entry.name}`,
        subtitle: `${rows.length} active ${rows.length === 1 ? 'link' : 'links'} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
        chapter,
        rows,
        touchedEntryIds: [target.entry.id, ...rows.slice(0, 6).map((r) => r.entryId)],
      };
    }
  }

  const whereMatch = text.match(/^where\s+(?:is|are)\s+(.+?)\??$/i);
  if (whereMatch) {
    const target = resolveEntryByText(whereMatch[1], ctx);
    if (target) {
      const locRel = findLocationRelation(ctx);
      const locKinds = getLocationKindIds(ctx.kinds, ctx.story, ctx.relationTypes);
      const links = getActiveLinks(ctx.index, chapter).filter(
        (l) =>
          (l.fromId === target.entry.id || l.toId === target.entry.id) &&
          ((locRel && l.relationTypeId === locRel.id) ||
            locKinds.has(entriesById.get(l.fromId === target.entry.id ? l.toId : l.fromId)?.kindId ?? '')),
      );
      const rows: EntityListRow[] = links
        .map((l) => {
          const otherId = l.fromId === target.entry.id ? l.toId : l.fromId;
          const other = entriesById.get(otherId);
          if (!other) return null;
          const ok = kindsById.get(other.kindId);
          const rel = relsById.get(l.relationTypeId);
          return {
            entryId: other.id,
            name: other.name,
            kindId: other.kindId,
            kindName: ok?.name ?? 'Place',
            color: ok?.color ?? '#0D9488',
            detail: `${rel?.name ?? 'at'} (since ${formatUnitLabel(ctx.story.vocabulary.unitShort, l.interval.start)})`,
          };
        })
        .filter((x): x is EntityListRow => Boolean(x));

      return {
        kind: 'entries',
        title: `Location of ${target.entry.name}`,
        subtitle:
          rows.length > 0
            ? `${rows.length} recorded location link(s) at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`
            : `No active location link recorded for ${target.entry.name} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
        chapter,
        rows,
        touchedEntryIds: [target.entry.id, ...rows.map((r) => r.entryId)],
      };
    }
  }

  // 17. Field Filter Query
  const whereFieldMatch = text.match(
    /^(?:list|find|show|all)\s+(.+?)\s+where\s+(.+?)\s*(?:=|is|contains)\s*(.+)$/i,
  );
  if (whereFieldMatch) {
    const kind = resolveKindByText(whereFieldMatch[1], ctx.kinds);
    const fieldQuery = whereFieldMatch[2].trim();
    const valQuery = normalizeName(cleanQueryFragment(whereFieldMatch[3]));
    const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
    const matched = snaps.filter((s) => {
      if (kind && s.kind.id !== kind.id) return false;
      const f = resolveFieldByText(fieldQuery, s.kind, memory)?.field;
      if (!f) return false;
      const v = s.fields[f.id]?.value ?? '';
      return normalizeName(v).includes(valQuery);
    });
    return {
      kind: 'entries',
      title: `${kind ? kind.plural : 'Entries'} where ${fieldQuery} = ${cleanQueryFragment(whereFieldMatch[3])}`,
      subtitle: `${matched.length} matches at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
      chapter,
      rows: matched.map((s) => ({
        entryId: s.entry.id,
        name: s.entry.name,
        kindId: s.kind.id,
        kindName: s.kind.name,
        color: s.kind.color,
        detail: s.summary || `First seen ${formatUnitLabel(ctx.story.vocabulary.unitShort, s.firstSeen)}`,
        status: s.status,
      })),
      touchedEntryIds: matched.slice(0, 6).map((s) => s.entry.id),
    };
  }

  const allShortMatch = text.match(/^(?:all|list|show|find)\s+(.+?)\s+([^\s]+)$/i);
  if (allShortMatch) {
    const kind = resolveKindByText(allShortMatch[2], ctx.kinds);
    const valQuery = normalizeName(cleanQueryFragment(allShortMatch[1]));
    if (kind && valQuery) {
      const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter).filter(
        (s) => s.kind.id === kind.id,
      );
      const matched = snaps.filter((s) =>
        Object.values(s.fields).some((fv) => normalizeName(fv.value).includes(valQuery)),
      );
      if (matched.length > 0) {
        return {
          kind: 'entries',
          title: `${cleanQueryFragment(allShortMatch[1])} ${kind.plural}`,
          subtitle: `${matched.length} matches at ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)}`,
          chapter,
          rows: matched.map((s) => ({
            entryId: s.entry.id,
            name: s.entry.name,
            kindId: s.kind.id,
            kindName: s.kind.name,
            color: s.kind.color,
            detail: s.summary || kind.name,
            status: s.status,
          })),
          touchedEntryIds: matched.slice(0, 6).map((s) => s.entry.id),
        };
      }
    }
  }

  // 18. Natural Subject-Verb-Object Command
  const svoResult = tryParseSvoRelationCommand(text, ctx, chapter, rawInput);
  if (svoResult) return svoResult;

  // 19. Entry Dossier fallback
  const dossierText = text
    .replace(/^(?:about|inspect|dossier|show|info|who is|what is)\s+/i, '')
    .replace(/\?$/, '');
  const entryHit = resolveEntryByText(dossierText, ctx, { minScore: 0.7 });
  if (entryHit) {
    const snap = getEntrySnapshot(ctx.index, entriesById, kindsById, entryHit.entry.id, chapter, {
      showFuture: true,
    });
    if (snap) {
      const activeLinks = getActiveLinks(ctx.index, chapter).filter(
        (l) => l.fromId === entryHit.entry.id || l.toId === entryHit.entry.id,
      );
      const links = activeLinks
        .map((l) => {
          const isOut = l.fromId === entryHit.entry.id;
          const otherId = isOut ? l.toId : l.fromId;
          const other = entriesById.get(otherId);
          if (!other) return null;
          const rel = relsById.get(l.relationTypeId);
          return {
            otherId,
            otherName: other.name,
            relationLabel: !rel
              ? 'linked to'
              : !rel.directed
                ? rel.name
                : isOut
                  ? rel.name
                  : rel.reverseName || rel.name,
            role: l.role,
            direction: (!rel?.directed ? 'mutual' : isOut ? 'out' : 'in') as 'out' | 'in' | 'mutual',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      return {
        kind: 'dossier',
        title: snap.entry.name,
        subtitle: `${snap.kind.name} · ${formatUnitLabel(ctx.story.vocabulary.unitShort, chapter)} · ${links.length} active links`,
        chapter,
        entryId: snap.entry.id,
        snapshot: snap,
        links,
        touchedEntryIds: [snap.entry.id],
      };
    }
  }

  return {
    kind: 'help',
    title: `Could not match "${trimmed}"`,
    subtitle: 'Try one of these queries or commands tailored to your story:',
    suggestions: generateStoryExamplePrompts(ctx),
    touchedEntryIds: [],
  };
}

function resolveRelationCommandOrDisambiguate(
  ctx: ConsoleContext,
  left: { entry: Entry; kind: Kind; score: number },
  right: { entry: Entry; kind: Kind; score: number },
  relPhrase: string,
  role: string | undefined,
  chapter: UnitNumber,
  rawInput: string,
): ConsoleResult {
  const memory = ensureMathMemory(ctx.memory);
  const ranked = rankRelationsForPhrase(
    relPhrase,
    left.kind.id,
    right.kind.id,
    ctx.relationTypes,
    memory,
  );
  const top = ranked[0];
  const leftRef = formatReference(left.kind.sigil, left.entry.name);
  const rightRef = formatReference(right.kind.sigil, right.entry.name);
  const roleSuffix = role ? ` as ${quoteString(role)}` : '';

  if (top && top.matchedLexical && top.score >= 0.52) {
    const canonicalPhrase = top.relation.phrases[0] || top.relation.name;
    const formula = `${leftRef} ${canonicalPhrase} ${rightRef}${roleSuffix}`;
    const rawConf = Math.min(96, Math.round(58 + top.score * 38));
    const { proposal, compileErrors } = buildFormulaProposal(ctx, {
      category: 'console_command',
      title: `${left.entry.name} ${top.relation.name} ${right.entry.name}${role ? ` (${role})` : ''}`,
      explanation: `Matched phrase "${relPhrase}" → relation "${top.relation.name}" (score ${(top.score * 100).toFixed(0)}%).`,
      chapter,
      formulas: [formula],
      rawConfidence: rawConf,
      phraseTokens: Array.from(new Set([relPhrase.toLowerCase(), ...extractLearningTokens(relPhrase)])),
      relationTypeId: top.relation.id,
      entryIds: [left.entry.id, right.entry.id],
      evidence: rawInput,
    });
    return {
      kind: 'proposal_draft',
      title: proposal.title,
      subtitle: 'Ready to queue to Inbox',
      proposal,
      compileErrors,
      touchedEntryIds: [left.entry.id, right.entry.id],
    };
  }

  const choices: RelationDisambiguationChoice[] = ranked.slice(0, 6).map((item) => {
    const p = item.relation.phrases[0] || item.relation.name;
    return {
      relationTypeId: item.relation.id,
      relationName: item.relation.name,
      reverseName: item.relation.reverseName,
      directed: item.relation.directed,
      color: item.relation.color,
      score: Math.max(0, Math.round(item.score * 100)),
      previewFormula: `${leftRef} ${p} ${rightRef}${roleSuffix}`,
    };
  });

  return {
    kind: 'disambiguate_relation',
    title: `Teach phrase "${relPhrase}"`,
    subtitle: `Which relation connects ${left.entry.name} and ${right.entry.name}? Your choice trains the local math engine.`,
    chapter,
    sourceEntryId: left.entry.id,
    sourceName: left.entry.name,
    targetEntryId: right.entry.id,
    targetName: right.entry.name,
    unknownPhrase: relPhrase,
    role,
    choices,
    touchedEntryIds: [left.entry.id, right.entry.id],
  };
}

function tryParseSvoRelationCommand(
  text: string,
  ctx: ConsoleContext,
  chapter: UnitNumber,
  rawInput: string,
): ConsoleResult | null {
  let body = text;
  let role: string | undefined;
  const asRoleMatch = body.match(/\s+as\s+["']?([^"']+?)["']?$/i);
  if (asRoleMatch) {
    role = asRoleMatch[1].trim();
    body = body.slice(0, asRoleMatch.index).trim();
  }

  const words = body.split(/\s+/).filter(Boolean);
  if (words.length < 3) return null;

  let bestSplit: {
    left: NonNullable<ReturnType<typeof resolveEntryByText>>;
    right: NonNullable<ReturnType<typeof resolveEntryByText>>;
    phrase: string;
    totalScore: number;
  } | null = null;

  for (let i = 1; i <= Math.min(4, words.length - 2); i++) {
    const leftText = words.slice(0, i).join(' ');
    const left = resolveEntryByText(leftText, ctx, { minScore: 0.78 });
    if (!left) continue;
    for (let j = Math.max(i + 1, words.length - 4); j < words.length; j++) {
      const rightText = words.slice(j).join(' ');
      const right = resolveEntryByText(rightText, ctx, { minScore: 0.78 });
      if (!right || right.entry.id === left.entry.id) continue;
      const phrase = words.slice(i, j).join(' ').trim();
      if (!phrase) continue;
      const totalScore = left.score + right.score;
      if (!bestSplit || totalScore > bestSplit.totalScore) {
        bestSplit = { left, right, phrase, totalScore };
      }
    }
  }

  if (!bestSplit) return null;
  return resolveRelationCommandOrDisambiguate(
    ctx,
    bestSplit.left,
    bestSplit.right,
    bestSplit.phrase,
    role,
    chapter,
    rawInput,
  );
}

function resolveFolioDimensionFromText(
  raw: string,
  ctx: ConsoleContext,
  kindIds: string[],
): { spec: FolioDimensionSpec; label: string } | null {
  const norm = normalizeName(raw.replace(/^["']|["']$/g, '').trim());
  if (!norm) return null;
  if (norm === 'kind' || norm === 'kinds' || norm === 'type' || norm === 'types' || norm === 'category') {
    return { spec: { type: 'kind' }, label: 'Kind' };
  }
  if (norm === 'status' || norm === 'state') {
    return { spec: { type: 'status' }, label: 'Status' };
  }
  if (
    norm === 'chapter' ||
    norm === 'chapters' ||
    norm === 'debut' ||
    norm === 'first chapter' ||
    norm === 'introduced' ||
    norm === 'arc' ||
    norm === 'arcs' ||
    norm === normalizeName(ctx.story.vocabulary.unitSingular) ||
    norm === normalizeName(ctx.story.vocabulary.unitPlural)
  ) {
    return {
      spec: { type: 'first_seen_arc' },
      label: norm === 'arc' || norm === 'arcs' ? 'Arc' : `First ${ctx.story.vocabulary.unitSingular} / Arc`,
    };
  }

  // Prioritize fields belonging to matched kinds, then search all story kinds
  const prioritizedKinds =
    kindIds.length > 0
      ? [
          ...ctx.kinds.filter((k) => kindIds.includes(k.id)),
          ...ctx.kinds.filter((k) => !kindIds.includes(k.id)),
        ]
      : ctx.kinds;

  for (const k of prioritizedKinds) {
    const field = k.fields.find(
      (f) =>
        !f.archived &&
        (normalizeName(f.label) === norm ||
          normalizeName(f.id) === norm ||
          normalizeName(f.label).includes(norm)),
    );
    if (field) {
      return {
        spec: { type: 'field', fieldId: field.id },
        label: field.label,
      };
    }
  }

  const rel = ctx.relationTypes.find(
    (r) =>
      normalizeName(r.name) === norm ||
      normalizeName(r.reverseName) === norm ||
      r.phrases.some((p) => normalizeName(p) === norm),
  );
  if (rel) {
    return {
      spec: { type: 'relation', relationTypeId: rel.id, direction: 'out' },
      label: rel.name,
    };
  }
  return null;
}

function pickDefaultFolioDimension(
  ctx: ConsoleContext,
  kindIds: string[],
): { spec: FolioDimensionSpec; label: string } {
  if (kindIds.length === 1) {
    const kind = ctx.kinds.find((k) => k.id === kindIds[0]);
    if (kind?.statusFieldId) {
      return { spec: { type: 'status' }, label: 'Status' };
    }
    const firstChoiceField = kind?.fields.find(
      (f) => !f.archived && (f.type === 'choice' || f.type === 'text'),
    );
    if (firstChoiceField) {
      return {
        spec: { type: 'field', fieldId: firstChoiceField.id },
        label: firstChoiceField.label,
      };
    }
  }
  return { spec: { type: 'kind' }, label: 'Kind' };
}

function normalizeFolioWidgetType(raw: string): FolioWidgetType | null {
  const token = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (token === 'pie' || token === 'pie chart') return 'pie';
  if (token === 'donut' || token === 'doughnut' || token === 'donut chart') return 'donut';
  if (token === 'bar' || token === 'bar chart' || token === 'bars' || token === 'column') return 'bar';
  if (token === 'hbar' || token === 'horizontal bar' || token === 'horizontal bar chart') return 'hbar';
  if (token === 'ledger' || token === 'table' || token === 'sheet' || token === 'list') return 'ledger';
  if (token === 'evolution' || token === 'growth' || token === 'trend' || token === 'line' || token === 'line chart') return 'evolution';
  if (token === 'matrix' || token === 'crosstab' || token === 'heatmap' || token === 'grid') return 'matrix';
  if (token === 'kpi' || token === 'metric' || token === 'stat' || token === 'counter' || token === 'card') return 'kpi';
  if (token === 'leaderboard' || token === 'ranking' || token === 'top' || token === 'rank') return 'leaderboard';
  if (token === 'note' || token === 'memo' || token === 'text') return 'note';
  return null;
}

const FOLIO_WIDGET_TYPE_LABELS: Record<FolioWidgetType, string> = {
  pie: 'Pie Chart',
  donut: 'Donut Chart',
  bar: 'Bar Chart',
  hbar: 'Horizontal Bar Chart',
  ledger: 'Ledger Table',
  evolution: 'Evolution Line Chart',
  matrix: 'Cross-Tab Matrix',
  kpi: 'KPI Stat Card',
  leaderboard: 'Leaderboard',
  note: 'Editorial Note',
};

function tryParseFolioCommand(
  trimmed: string,
  ctx: ConsoleContext,
  _chapter: UnitNumber,
): ConsoleResult | null {
  // 1) Create Folio Board: `folio board "Name"` / `create folio board "Name" - "Desc"`
  const boardMatch = trimmed.match(
    /^(?:(?:create|new|add|make)\s+)?folio\s+board\s+(.+)$/i,
  );
  if (boardMatch) {
    let rest = boardMatch[1].trim();
    let description = 'Created from Chronicle Math Console';
    const descSplit = rest.match(/^["'](.+?)["']\s*(?:[-–—:]\s*["']?(.+?)["']?)?$/);
    let boardName = rest.replace(/^["']|["']$/g, '').trim();
    if (descSplit) {
      boardName = descSplit[1].trim();
      if (descSplit[2]?.trim()) description = descSplit[2].trim();
    } else if (rest.includes(':')) {
      const idx = rest.indexOf(':');
      boardName = rest.slice(0, idx).replace(/^["']|["']$/g, '').trim();
      const after = rest.slice(idx + 1).replace(/^["']|["']$/g, '').trim();
      if (after) description = after;
    }
    if (!boardName) return null;
    return {
      kind: 'folio_draft',
      title: `Create Folio Board: ${boardName}`,
      subtitle: 'Ready to add a new custom dashboard board in Folio.',
      boardName,
      createBoardOnly: true,
      boardDescription: description,
      previewSummary: [`Board: ${boardName}`, `Description: ${description}`],
      touchedEntryIds: [],
    };
  }

  // Extract optional trailing `in board "X"` / `to board "X"` clause
  let body = trimmed;
  let boardName = 'Console Folio';
  const boardClause = body.match(/\s+(?:in|to|on)\s+board\s+["']?([^"']+?)["']?$/i);
  if (boardClause) {
    boardName = boardClause[1].trim() || 'Console Folio';
    body = body.slice(0, boardClause.index).trim();
  }

  // Extract optional `named "Title"` / `titled "Title"` clause
  let customTitle = '';
  const titleClause = body.match(/\s+(?:named|titled|title)\s+["']([^"']+?)["']$/i);
  if (titleClause) {
    customTitle = titleClause[1].trim();
    body = body.slice(0, titleClause.index).trim();
  }

  // 2) Folio Note: `folio note "Title" "Body"` or `folio note "Body"` or `create folio note ...`
  const noteMatch =
    body.match(/^(?:(?:create|new|add|make)\s+)?folio\s+note\s+(.+)$/i) ??
    body.match(/^(?:create|new|add|make)\s+(?:a\s+)?note\s+(.+?)\s+(?:to|in)\s+folio$/i);
  if (noteMatch) {
    const rawNote = noteMatch[1].trim();
    const twoQuoted = rawNote.match(/^["']([^"']+)["']\s+["']([\s\S]+)["']$/);
    let noteTitle = customTitle || 'Console Note';
    let noteText = rawNote.replace(/^["']|["']$/g, '').trim();
    if (twoQuoted) {
      noteTitle = customTitle || twoQuoted[1].trim();
      noteText = twoQuoted[2].trim();
    } else if (rawNote.includes(':')) {
      const idx = rawNote.indexOf(':');
      const maybeTitle = rawNote.slice(0, idx).replace(/^["']|["']$/g, '').trim();
      const maybeBody = rawNote.slice(idx + 1).replace(/^["']|["']$/g, '').trim();
      if (maybeTitle && maybeBody) {
        noteTitle = customTitle || maybeTitle;
        noteText = maybeBody;
      }
    }
    const widget: FolioWidget = {
      id: createId('fw'),
      type: 'note',
      title: noteTitle,
      width: 'half',
      query: { ...DEFAULT_SCHEMA_QUERY },
      noteText,
    };
    return {
      kind: 'folio_draft',
      title: `Folio Note: ${noteTitle}`,
      subtitle: `Target board: ${boardName}`,
      boardName,
      widget,
      previewSummary: [
        'Type: Editorial Note',
        `Board: ${boardName}`,
        `Text: ${noteText.slice(0, 90)}${noteText.length > 90 ? '…' : ''}`,
      ],
      touchedEntryIds: [],
    };
  }

  // 3) Folio Widget / Chart / Ledger commands
  // Supports:
  //   - `folio pie [of Characters] [by Status]`
  //   - `create pie chart of Characters by Status [in folio]`
  //   - `make a bar chart by kind`
  //   - `add ledger of Locations to folio`
  let widgetTypeRaw = '';
  let clause = '';

  const explicitFolio = body.match(
    /^(?:(?:create|new|add|make|build)\s+)?folio\s+(horizontal\s+bar|pie|donut|doughnut|bar|hbar|ledger|table|evolution|growth|trend|line|matrix|crosstab|kpi|metric|leaderboard|ranking)(?:\s+(?:chart|graph|widget|card|table))?(?:\s+(.+))?$/i,
  );
  if (explicitFolio) {
    widgetTypeRaw = explicitFolio[1];
    clause = (explicitFolio[2] ?? '').trim();
  } else {
    const naturalChart = body.match(
      /^(?:create|new|add|make|build)\s+(?:a\s+)?(?:folio\s+)?(horizontal\s+bar|pie|donut|doughnut|bar|hbar|ledger|table|evolution|matrix|kpi|leaderboard)\s*(?:chart|graph|widget|card|table)?(?:\s+(.+?))?(?:\s+(?:to|in|for)\s+folio)?$/i,
    );
    if (!naturalChart) return null;
    // Require either explicit "chart/graph/widget/folio" or a clearly Folio-only widget keyword
    const hasSignal =
      /\b(?:folio|chart|graph|widget|ledger|donut|doughnut|hbar|kpi|leaderboard|matrix|evolution)\b/i.test(
        body,
      );
    if (!hasSignal) return null;
    widgetTypeRaw = naturalChart[1];
    clause = (naturalChart[2] ?? '').trim();
  }

  const widgetType = normalizeFolioWidgetType(widgetTypeRaw);
  if (!widgetType || widgetType === 'note') return null;

  // Strip trailing "to folio" / "in folio" if still present
  clause = clause.replace(/\s+(?:to|in|for)\s+folio$/i, '').trim();

  // Parse optional `of <kind>` and `by <dim1> [and <dim2>]`
  let kindFilterRaw = '';
  let groupRaw = '';
  let secondGroupRaw = '';

  const bySplit = clause.match(/^(.*?)\bby\s+(.+)$/i);
  if (bySplit) {
    kindFilterRaw = bySplit[1].replace(/^(?:of|for)\s+/i, '').trim();
    const dimPart = bySplit[2].trim();
    const multiDim = dimPart.match(/^(.+?)\s+(?:and|vs|x|×)\s+(.+)$/i);
    if (multiDim && (widgetType === 'matrix' || widgetType === 'bar' || widgetType === 'hbar')) {
      groupRaw = multiDim[1].trim();
      secondGroupRaw = multiDim[2].trim();
    } else {
      groupRaw = dimPart;
    }
  } else {
    kindFilterRaw = clause.replace(/^(?:of|for)\s+/i, '').trim();
  }

  // Resolve Kind filter if specified
  const matchedKinds: Kind[] = [];
  if (kindFilterRaw && !/^(?:all|all entries|entries|everything|story)$/i.test(kindFilterRaw)) {
    const tokens = kindFilterRaw.split(/\s*,\s*|\s+and\s+/i).map((t) => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      const nTok = normalizeName(tok);
      const found = ctx.kinds.find(
        (k) =>
          normalizeName(k.name) === nTok ||
          normalizeName(k.plural) === nTok ||
          normalizeName(k.name).startsWith(nTok) ||
          normalizeName(k.plural).startsWith(nTok),
      );
      if (found && !matchedKinds.some((x) => x.id === found.id)) {
        matchedKinds.push(found);
      }
    }
  }
  const kindIds = matchedKinds.map((k) => k.id);
  const scopeLabel =
    matchedKinds.length > 0 ? matchedKinds.map((k) => k.plural).join(' & ') : 'All Entries';

  const primaryDim =
    (groupRaw ? resolveFolioDimensionFromText(groupRaw, ctx, kindIds) : null) ??
    pickDefaultFolioDimension(ctx, kindIds);
  const secondaryDim = secondGroupRaw
    ? resolveFolioDimensionFromText(secondGroupRaw, ctx, kindIds)
    : widgetType === 'matrix'
      ? primaryDim.spec.type === 'kind'
        ? { spec: { type: 'status' } as FolioDimensionSpec, label: 'Status' }
        : { spec: { type: 'kind' } as FolioDimensionSpec, label: 'Kind' }
      : null;

  const autoTitle = (() => {
    if (customTitle) return customTitle;
    if (widgetType === 'ledger') return `${scopeLabel} Ledger`;
    if (widgetType === 'evolution') return `${scopeLabel} Growth Over Time`;
    if (widgetType === 'kpi') return `${scopeLabel} Count`;
    if (widgetType === 'leaderboard') return `Top Connected ${scopeLabel}`;
    if (widgetType === 'matrix') {
      return `${scopeLabel}: ${primaryDim.label} × ${secondaryDim?.label ?? 'Status'}`;
    }
    return `${scopeLabel} by ${primaryDim.label}`;
  })();

  const baseQuery = {
    ...DEFAULT_SCHEMA_QUERY,
    kindIds,
  };

  let widget: FolioWidget;
  if (widgetType === 'ledger') {
    widget = {
      id: createId('fw'),
      type: 'ledger',
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: 'full',
      query: baseQuery,
      ledgerColumns: buildDefaultLedgerColumns(ctx.kinds, ctx.relationTypes, kindIds),
      ledgerSortBy: 'col_degree',
      ledgerSortDir: 'desc',
      ledgerGroupBy: groupRaw ? primaryDim.spec : null,
    };
  } else if (widgetType === 'evolution') {
    widget = {
      id: createId('fw'),
      type: 'evolution',
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: 'full',
      query: baseQuery,
      evolutionMode: 'cumulative_entries',
    };
  } else if (widgetType === 'leaderboard') {
    widget = {
      id: createId('fw'),
      type: 'leaderboard',
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: 'half',
      query: baseQuery,
      metric: { type: 'degree' },
      limit: 12,
    };
  } else if (widgetType === 'kpi') {
    widget = {
      id: createId('fw'),
      type: 'kpi',
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: 'half',
      query: baseQuery,
      metric: { type: 'count' },
    };
  } else if (widgetType === 'matrix') {
    widget = {
      id: createId('fw'),
      type: 'matrix',
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: 'full',
      query: baseQuery,
      groupBy: primaryDim.spec,
      secondaryGroupBy: secondaryDim?.spec ?? { type: 'status' },
      metric: { type: 'count' },
    };
  } else {
    widget = {
      id: createId('fw'),
      type: widgetType,
      title: autoTitle,
      subtitle: `Created from Console: "${trimmed}"`,
      width: widgetType === 'bar' || widgetType === 'hbar' ? 'full' : 'half',
      query: baseQuery,
      groupBy: primaryDim.spec,
      ...(secondaryDim ? { secondaryGroupBy: secondaryDim.spec } : {}),
      metric: { type: 'count' },
      limit: 12,
    };
  }

  const previewSummary: string[] = [
    `Widget: ${FOLIO_WIDGET_TYPE_LABELS[widgetType]}`,
    `Scope: ${scopeLabel}`,
    `Board: ${boardName}`,
  ];
  if (widget.groupBy) {
    previewSummary.push(`Grouped by: ${primaryDim.label}`);
  }
  if (secondaryDim) {
    previewSummary.push(`Columns: ${secondaryDim.label}`);
  }

  return {
    kind: 'folio_draft',
    title: autoTitle,
    subtitle: `Ready to add this ${FOLIO_WIDGET_TYPE_LABELS[widgetType].toLowerCase()} to Folio (${boardName}).`,
    boardName,
    widget,
    previewSummary,
    touchedEntryIds: [],
  };
}

/**
 * Generates dynamic, story-grounded example queries & commands from real story entries/kinds.
 */
export function generateStoryExamplePrompts(ctx: ConsoleContext): string[] {
  const snaps = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, ctx.story.viewChapter);
  const links = getActiveLinks(ctx.index, ctx.story.viewChapter);
  const ranked = computeGraphCentrality(snaps, links);
  const prompts: string[] = ['rank by centrality'];

  const firstKind = ctx.kinds[0];
  if (firstKind) {
    prompts.push(`folio pie of ${firstKind.plural.toLowerCase()} by status`);
  } else {
    prompts.push('folio pie by kind');
  }

  const top1 = ranked[0];
  const top2 = ranked[1];
  if (top1 && top2) {
    prompts.push(`path between ${top1.name} and ${top2.name}`);
    prompts.push(`compare ${top1.name} and ${top2.name}`);
  }

  const groupKindIds = new Set(ctx.kinds.filter((k) => k.isGroup).map((k) => k.id));
  const locKindIds = getLocationKindIds(ctx.kinds, ctx.story, ctx.relationTypes);
  const nonLocGroupKindIds = new Set(
    ctx.kinds.filter((k) => k.isGroup && !locKindIds.has(k.id)).map((k) => k.id),
  );
  const topGroup =
    ranked.find((r) => nonLocGroupKindIds.has(r.kindId)) ??
    ranked.find((r) => groupKindIds.has(r.kindId));
  const topLoc = ranked.find((r) => locKindIds.has(r.kindId) && r.entryId !== topGroup?.entryId);

  if (topGroup) {
    prompts.push(`who is in ${topGroup.name}`);
  }
  if (topGroup && topLoc) {
    prompts.push(`move everyone in ${topGroup.name} to ${topLoc.name}`);
  }

  const maxCh = Math.max(ctx.index.maxChapter, ctx.story.readingChapter);
  if (maxCh >= 2) {
    const mid = Math.max(1, Math.floor(maxCh / 2));
    prompts.push(`recap`);
    prompts.push(`cast`);
    prompts.push(`diff ${ctx.story.vocabulary.unitShort.toLowerCase()} ${mid} to ${maxCh}`);
  } else {
    prompts.push('cast');
  }

  prompts.push('communities');
  prompts.push('continuity');
  prompts.push('absent');
  prompts.push('orphans');
  prompts.push('stats');
  return prompts.slice(0, 8);
}
