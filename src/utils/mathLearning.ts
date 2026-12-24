/**
 * Purely mathematical local self-improving engine for Chronicle.
 * Uses Beta-Binomial Bayesian posterior calibration, additive perceptron/Naive-Bayes
 * token-to-schema weight matrices, exponential salience decay, and app-wide workflow priors.
 * Zero external APIs, zero hardcoding, 100% inspectable and resettable.
 */
import type {
  AppAdaptiveMemory,
  CategoryFeedbackStats,
  MathEngineMemory,
  ProposalCategory,
  ProposalLearningSignal,
} from '../types/chronicle';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
  'as', 'is', 'are', 'was', 'were', 'be', 'been', 'and', 'or', 'that', 'this',
  'into', 'onto', 'all', 'everyone', 'every', 'members', 'ch', 'chapter',
]);

export function createEmptyMathMemory(now = Date.now()): MathEngineMemory {
  return {
    categoryStats: {},
    tokenRelationWeights: {},
    tokenFieldWeights: {},
    entitySalience: {},
    dismissedRuleKeys: {},
    commandHistory: [],
    totalInteractions: 0,
    updatedAt: now,
  };
}

export function createEmptyAppMemory(now = Date.now()): AppAdaptiveMemory {
  return {
    routeVisits: {},
    kindViews: {},
    consoleQueriesRun: 0,
    proposalsAccepted: 0,
    proposalsModified: 0,
    proposalsRejected: 0,
    updatedAt: now,
  };
}

export function ensureMathMemory(memory?: MathEngineMemory | null): MathEngineMemory {
  if (!memory) return createEmptyMathMemory();
  return {
    categoryStats: memory.categoryStats ?? {},
    tokenRelationWeights: memory.tokenRelationWeights ?? {},
    tokenFieldWeights: memory.tokenFieldWeights ?? {},
    entitySalience: memory.entitySalience ?? {},
    dismissedRuleKeys: memory.dismissedRuleKeys ?? {},
    commandHistory: memory.commandHistory ?? [],
    totalInteractions: memory.totalInteractions ?? 0,
    updatedAt: memory.updatedAt ?? Date.now(),
  };
}

export function ensureAppMemory(memory?: AppAdaptiveMemory | null): AppAdaptiveMemory {
  if (!memory) return createEmptyAppMemory();
  return {
    routeVisits: memory.routeVisits ?? {},
    kindViews: memory.kindViews ?? {},
    consoleQueriesRun: memory.consoleQueriesRun ?? 0,
    proposalsAccepted: memory.proposalsAccepted ?? 0,
    proposalsModified: memory.proposalsModified ?? 0,
    proposalsRejected: memory.proposalsRejected ?? 0,
    updatedAt: memory.updatedAt ?? Date.now(),
  };
}

/**
 * Extracts normalized content tokens (single words + adjacent bigrams) for online learning.
 */
export function extractLearningTokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s'_-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const tokens = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    tokens.add(words[i]);
    if (i + 1 < words.length) {
      tokens.add(`${words[i]} ${words[i + 1]}`);
    }
  }
  return Array.from(tokens).slice(0, 12);
}

/**
 * Beta-Binomial posterior mean for a proposal category.
 * Prior Beta(alpha=2, beta=1) => optimistic 0.667 baseline before feedback.
 * Modified counts as 0.75 positive + 0.25 negative (useful direction, minor fix needed).
 */
export function getCategoryPosterior(
  memory: MathEngineMemory,
  category: ProposalCategory,
): number {
  const stats = memory.categoryStats[category];
  const alpha0 = 2;
  const beta0 = 1;
  if (!stats) return alpha0 / (alpha0 + beta0);
  const pos = stats.accepted + stats.modified * 0.75;
  const neg = stats.rejected + stats.modified * 0.25;
  return (alpha0 + pos) / (alpha0 + beta0 + pos + neg);
}

/**
 * Calibrates a raw mathematical confidence score (0..100) using the learned category posterior.
 * Keeps scores cleanly bounded in [15, 99].
 */
export function calibrateConfidence(
  rawScore: number,
  memory: MathEngineMemory,
  category: ProposalCategory,
): number {
  const clampedRaw = Math.max(0, Math.min(100, rawScore));
  const posterior = getCategoryPosterior(memory, category);
  const blended = clampedRaw * 0.75 + posterior * 100 * 0.25;
  return Math.max(15, Math.min(99, Math.round(blended)));
}

/**
 * Computes learned score bonus for mapping a phrase/tokens to a specific relationTypeId.
 * Uses tanh saturation so extreme counts never overpower exact lexical matches.
 */
export function scoreLearnedRelation(
  memory: MathEngineMemory,
  tokens: string[],
  relationTypeId: string,
): number {
  let sum = 0;
  for (const tok of tokens) {
    const w = memory.tokenRelationWeights[tok]?.[relationTypeId];
    if (typeof w === 'number') sum += w;
  }
  return Math.tanh(sum / 2.5);
}

/**
 * Computes learned score bonus for mapping a phrase/tokens to a specific fieldId.
 */
export function scoreLearnedField(
  memory: MathEngineMemory,
  tokens: string[],
  fieldId: string,
): number {
  let sum = 0;
  for (const tok of tokens) {
    const w = memory.tokenFieldWeights[tok]?.[fieldId];
    if (typeof w === 'number') sum += w;
  }
  return Math.tanh(sum / 2.5);
}

/**
 * Computes bounded salience boost in [0, 0.14] for an entry based on historical interactions.
 */
export function getEntitySalienceBoost(memory: MathEngineMemory, entryId: string): number {
  const raw = memory.entitySalience[entryId] ?? 0;
  if (raw <= 0) return 0;
  return Math.min(0.14, Math.log1p(raw) * 0.045);
}

function bumpNestedWeight(
  matrix: Record<string, Record<string, number>>,
  token: string,
  targetId: string,
  delta: number,
): Record<string, Record<string, number>> {
  const prevRow = matrix[token] ?? {};
  const nextVal = Number(((prevRow[targetId] ?? 0) + delta).toFixed(3));
  const nextRow = { ...prevRow };
  if (Math.abs(nextVal) < 0.05) {
    delete nextRow[targetId];
  } else {
    nextRow[targetId] = Math.max(-6, Math.min(12, nextVal));
  }
  const nextMatrix = { ...matrix };
  if (Object.keys(nextRow).length === 0) {
    delete nextMatrix[token];
  } else {
    nextMatrix[token] = nextRow;
  }
  return nextMatrix;
}

/**
 * Applies online feedback ('accept' | 'modify' | 'reject') to per-story MathEngineMemory.
 * If 'modify' includes a correctedRelationTypeId or correctedFieldId, applies a perceptron
 * error-correction update: penalizes the original prediction and strongly reinforces the correction.
 */
export function recordProposalFeedback(
  currentMemory: MathEngineMemory | undefined,
  signal: ProposalLearningSignal,
  outcome: 'accept' | 'modify' | 'reject',
  correction?: {
    relationTypeId?: string;
    fieldId?: string;
  },
  now = Date.now(),
): MathEngineMemory {
  const mem = ensureMathMemory(currentMemory);
  const prevStat: CategoryFeedbackStats = mem.categoryStats[signal.category] ?? {
    accepted: 0,
    modified: 0,
    rejected: 0,
  };
  const nextStat: CategoryFeedbackStats = {
    accepted: prevStat.accepted + (outcome === 'accept' ? 1 : 0),
    modified: prevStat.modified + (outcome === 'modify' ? 1 : 0),
    rejected: prevStat.rejected + (outcome === 'reject' ? 1 : 0),
  };

  let tokenRelationWeights = { ...mem.tokenRelationWeights };
  let tokenFieldWeights = { ...mem.tokenFieldWeights };
  const tokens = (signal.phraseTokens ?? []).filter((t) => t.trim().length >= 2);

  if (tokens.length > 0) {
    if (outcome === 'accept') {
      if (signal.relationTypeId) {
        for (const tok of tokens) {
          tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, signal.relationTypeId, 1.0);
        }
      }
      if (signal.fieldId) {
        for (const tok of tokens) {
          tokenFieldWeights = bumpNestedWeight(tokenFieldWeights, tok, signal.fieldId, 1.0);
        }
      }
    } else if (outcome === 'reject') {
      if (signal.relationTypeId) {
        for (const tok of tokens) {
          tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, signal.relationTypeId, -0.8);
        }
      }
      if (signal.fieldId) {
        for (const tok of tokens) {
          tokenFieldWeights = bumpNestedWeight(tokenFieldWeights, tok, signal.fieldId, -0.8);
        }
      }
    } else if (outcome === 'modify') {
      const nextRel = correction?.relationTypeId;
      if (nextRel && nextRel !== signal.relationTypeId) {
        for (const tok of tokens) {
          if (signal.relationTypeId) {
            tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, signal.relationTypeId, -0.6);
          }
          tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, nextRel, 1.5);
        }
      } else if (signal.relationTypeId) {
        for (const tok of tokens) {
          tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, signal.relationTypeId, 0.5);
        }
      }

      const nextField = correction?.fieldId;
      if (nextField && nextField !== signal.fieldId) {
        for (const tok of tokens) {
          if (signal.fieldId) {
            tokenFieldWeights = bumpNestedWeight(tokenFieldWeights, tok, signal.fieldId, -0.6);
          }
          tokenFieldWeights = bumpNestedWeight(tokenFieldWeights, tok, nextField, 1.5);
        }
      } else if (signal.fieldId) {
        for (const tok of tokens) {
          tokenFieldWeights = bumpNestedWeight(tokenFieldWeights, tok, signal.fieldId, 0.5);
        }
      }
    }
  }

  const entitySalience = { ...mem.entitySalience };
  if (outcome !== 'reject' && signal.entryIds && signal.entryIds.length > 0) {
    for (const eid of signal.entryIds) {
      entitySalience[eid] = Number(((entitySalience[eid] ?? 0) * 0.96 + 1).toFixed(3));
    }
  }

  const dismissedRuleKeys = { ...mem.dismissedRuleKeys };
  if (outcome === 'reject' && signal.ruleKey) {
    dismissedRuleKeys[signal.ruleKey] = now;
  } else if (outcome !== 'reject' && signal.ruleKey && dismissedRuleKeys[signal.ruleKey]) {
    delete dismissedRuleKeys[signal.ruleKey];
  }

  return {
    ...mem,
    categoryStats: {
      ...mem.categoryStats,
      [signal.category]: nextStat,
    },
    tokenRelationWeights,
    tokenFieldWeights,
    entitySalience,
    dismissedRuleKeys,
    totalInteractions: mem.totalInteractions + 1,
    updatedAt: now,
  };
}

/**
 * Records an explicit user teaching binding (e.g., "treat 'betrayed' as relation 'enemy of'").
 */
export function teachPhraseToRelation(
  currentMemory: MathEngineMemory | undefined,
  phrase: string,
  relationTypeId: string,
  now = Date.now(),
): MathEngineMemory {
  const mem = ensureMathMemory(currentMemory);
  const cleanPhrase = phrase.trim().toLowerCase();
  if (!cleanPhrase) return mem;
  const tokens = Array.from(new Set([cleanPhrase, ...extractLearningTokens(cleanPhrase)]));
  let tokenRelationWeights = { ...mem.tokenRelationWeights };
  for (const tok of tokens) {
    tokenRelationWeights = bumpNestedWeight(tokenRelationWeights, tok, relationTypeId, 2.0);
  }
  return {
    ...mem,
    tokenRelationWeights,
    totalInteractions: mem.totalInteractions + 1,
    updatedAt: now,
  };
}

/**
 * Removes a specific learned token-to-relation mapping (full user transparency & control).
 */
export function forgetLearnedRelationToken(
  currentMemory: MathEngineMemory | undefined,
  token: string,
  relationTypeId: string,
  now = Date.now(),
): MathEngineMemory {
  const mem = ensureMathMemory(currentMemory);
  const prevRow = mem.tokenRelationWeights[token];
  if (!prevRow) return mem;
  const nextRow = { ...prevRow };
  delete nextRow[relationTypeId];
  const nextMatrix = { ...mem.tokenRelationWeights };
  if (Object.keys(nextRow).length === 0) delete nextMatrix[token];
  else nextMatrix[token] = nextRow;
  return {
    ...mem,
    tokenRelationWeights: nextMatrix,
    updatedAt: now,
  };
}

/**
 * Restores a previously dismissed advisor rule key.
 */
export function restoreDismissedRuleKey(
  currentMemory: MathEngineMemory | undefined,
  ruleKey: string,
  now = Date.now(),
): MathEngineMemory {
  const mem = ensureMathMemory(currentMemory);
  if (!mem.dismissedRuleKeys[ruleKey]) return mem;
  const next = { ...mem.dismissedRuleKeys };
  delete next[ruleKey];
  return {
    ...mem,
    dismissedRuleKeys: next,
    updatedAt: now,
  };
}

/**
 * Records a console query/command into command history and boosts queried entity salience.
 */
export function recordConsoleInteraction(
  currentMemory: MathEngineMemory | undefined,
  commandText: string,
  touchedEntryIds: string[],
  now = Date.now(),
): MathEngineMemory {
  const mem = ensureMathMemory(currentMemory);
  const clean = commandText.trim();
  const nextHistory = clean
    ? [clean, ...mem.commandHistory.filter((c) => c !== clean)].slice(0, 30)
    : mem.commandHistory;

  const entitySalience = { ...mem.entitySalience };
  if (mem.totalInteractions > 0 && mem.totalInteractions % 15 === 0) {
    for (const key of Object.keys(entitySalience)) {
      entitySalience[key] = Number((entitySalience[key] * 0.92).toFixed(3));
      if (entitySalience[key] < 0.05) delete entitySalience[key];
    }
  }
  for (const eid of touchedEntryIds) {
    entitySalience[eid] = Number(((entitySalience[eid] ?? 0) + 0.6).toFixed(3));
  }

  return {
    ...mem,
    entitySalience,
    commandHistory: nextHistory,
    totalInteractions: mem.totalInteractions + 1,
    updatedAt: now,
  };
}

/**
 * Records app-wide navigation or kind filter usage to adapt workspace recommendations.
 */
export function recordAppRouteVisit(
  currentMemory: AppAdaptiveMemory | undefined,
  route: string,
  now = Date.now(),
): AppAdaptiveMemory {
  const mem = ensureAppMemory(currentMemory);
  return {
    ...mem,
    routeVisits: {
      ...mem.routeVisits,
      [route]: (mem.routeVisits[route] ?? 0) + 1,
    },
    updatedAt: now,
  };
}

export function recordAppProposalOutcome(
  currentMemory: AppAdaptiveMemory | undefined,
  outcome: 'accept' | 'modify' | 'reject',
  now = Date.now(),
): AppAdaptiveMemory {
  const mem = ensureAppMemory(currentMemory);
  return {
    ...mem,
    proposalsAccepted: mem.proposalsAccepted + (outcome === 'accept' ? 1 : 0),
    proposalsModified: mem.proposalsModified + (outcome === 'modify' ? 1 : 0),
    proposalsRejected: mem.proposalsRejected + (outcome === 'reject' ? 1 : 0),
    updatedAt: now,
  };
}

export function recordAppConsoleQuery(
  currentMemory: AppAdaptiveMemory | undefined,
  now = Date.now(),
): AppAdaptiveMemory {
  const mem = ensureAppMemory(currentMemory);
  return {
    ...mem,
    consoleQueriesRun: mem.consoleQueriesRun + 1,
    updatedAt: now,
  };
}
