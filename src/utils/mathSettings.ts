import type {
  AuditSensitivity,
  ConsoleMacro,
  MathConsoleSettings,
  MathEngineMemory,
} from '../types/chronicle';
import { ensureMathMemory } from './mathLearning';

export const DEFAULT_MATH_SETTINGS: MathConsoleSettings = {
  sensitivity: 'balanced',
  enableContinuityAudit: true,
  enableDuplicateAudit: true,
  enableLinkPrediction: true,
  enableWorkspaceUpgrades: true,
  autoAcceptThreshold: 85,
  macros: [],
};

export function ensureMathSettings(
  settings?: Partial<MathConsoleSettings> | null,
): MathConsoleSettings {
  if (!settings) {
    return { ...DEFAULT_MATH_SETTINGS, macros: [] };
  }
  const threshold = Number(settings.autoAcceptThreshold);
  return {
    sensitivity:
      settings.sensitivity === 'strict' ||
      settings.sensitivity === 'balanced' ||
      settings.sensitivity === 'exploratory'
        ? settings.sensitivity
        : 'balanced',
    enableContinuityAudit: settings.enableContinuityAudit ?? true,
    enableDuplicateAudit: settings.enableDuplicateAudit ?? true,
    enableLinkPrediction: settings.enableLinkPrediction ?? true,
    enableWorkspaceUpgrades: settings.enableWorkspaceUpgrades ?? true,
    autoAcceptThreshold: Number.isFinite(threshold)
      ? Math.max(50, Math.min(99, Math.round(threshold)))
      : 85,
    macros: Array.isArray(settings.macros) ? settings.macros : [],
  };
}

export interface AuditThresholds {
  duplicateNameSim: number;
  duplicateEventNameSim: number;
  duplicateSoftNameSim: number;
  duplicateSoftJaccard: number;
  duplicateMinShared: number;
  duplicateMinJaccard: number;
  linkPredMinShared: number;
  linkPredMaxResults: number;
  phraseMinWeight: number;
  groupingMinLinks: number;
  shortcutMinLinks: number;
}

export function getAuditThresholds(sensitivity: AuditSensitivity): AuditThresholds {
  if (sensitivity === 'strict') {
    return {
      duplicateNameSim: 0.84,
      duplicateEventNameSim: 0.82,
      duplicateSoftNameSim: 0.65,
      duplicateSoftJaccard: 0.55,
      duplicateMinShared: 4,
      duplicateMinJaccard: 0.72,
      linkPredMinShared: 4,
      linkPredMaxResults: 4,
      phraseMinWeight: 2.2,
      groupingMinLinks: 10,
      shortcutMinLinks: 10,
    };
  }
  if (sensitivity === 'exploratory') {
    return {
      duplicateNameSim: 0.68,
      duplicateEventNameSim: 0.66,
      duplicateSoftNameSim: 0.48,
      duplicateSoftJaccard: 0.35,
      duplicateMinShared: 2,
      duplicateMinJaccard: 0.5,
      linkPredMinShared: 2,
      linkPredMaxResults: 8,
      phraseMinWeight: 1.2,
      groupingMinLinks: 4,
      shortcutMinLinks: 4,
    };
  }
  // Balanced (default)
  return {
    duplicateNameSim: 0.76,
    duplicateEventNameSim: 0.72,
    duplicateSoftNameSim: 0.55,
    duplicateSoftJaccard: 0.45,
    duplicateMinShared: 3,
    duplicateMinJaccard: 0.6,
    linkPredMinShared: 3,
    linkPredMaxResults: 5,
    phraseMinWeight: 1.5,
    groupingMinLinks: 6,
    shortcutMinLinks: 6,
  };
}

/**
 * Expands a user-defined Console macro if the input matches a macro trigger.
 * Supports exact trigger ("cast") and arguments ("team Nighthawks" -> replaces $1 or $*).
 */
export function expandConsoleMacro(
  rawInput: string,
  macros: ConsoleMacro[],
): { expanded: string; matchedMacro: ConsoleMacro | null } {
  const trimmed = rawInput.trim();
  if (!trimmed || macros.length === 0) {
    return { expanded: trimmed, matchedMacro: null };
  }
  const lower = trimmed.toLowerCase();
  const sorted = [...macros].sort((a, b) => b.trigger.length - a.trigger.length);

  for (const macro of sorted) {
    const trig = macro.trigger.trim().toLowerCase();
    if (!trig) continue;
    if (lower === trig) {
      return { expanded: macro.command.trim(), matchedMacro: macro };
    }
    if (lower.startsWith(`${trig} `)) {
      const rest = trimmed.slice(trig.length).trim();
      const args = rest.split(/\s+/);
      let expanded = macro.command.trim();
      if (expanded.includes('$*')) {
        expanded = expanded.replaceAll('$*', rest);
      } else if (/\$\d+/.test(expanded)) {
        expanded = expanded.replace(/\$(\d+)/g, (_, idx) => args[Number(idx) - 1] ?? '');
      } else if (rest) {
        expanded = `${expanded} ${rest}`;
      }
      return { expanded: expanded.trim(), matchedMacro: macro };
    }
  }

  return { expanded: trimmed, matchedMacro: null };
}

/**
 * Merges learned phrase-to-relation weights from another story by matching relation names
 * so vocabulary taught in one novel carries smoothly into another.
 */
export function importLearnedPhrasesByRelationName(
  targetMemory: MathEngineMemory | undefined,
  sourceMemory: MathEngineMemory | undefined,
  sourceRelationNamesById: Map<string, string>,
  targetRelationIdsByNormName: Map<string, string>,
): { nextMemory: MathEngineMemory; importedCount: number } {
  const target = ensureMathMemory(targetMemory);
  const source = ensureMathMemory(sourceMemory);
  const nextWeights: Record<string, Record<string, number>> = {};
  for (const [tok, relMap] of Object.entries(target.tokenRelationWeights)) {
    nextWeights[tok] = { ...relMap };
  }

  let importedCount = 0;
  for (const [token, relMap] of Object.entries(source.tokenRelationWeights)) {
    for (const [srcRelId, weight] of Object.entries(relMap)) {
      if (weight <= 0.4) continue;
      const srcRelName = sourceRelationNamesById.get(srcRelId);
      if (!srcRelName) continue;
      const targetRelId = targetRelationIdsByNormName.get(srcRelName.trim().toLowerCase());
      if (!targetRelId) continue;
      if (!nextWeights[token]) nextWeights[token] = {};
      const existing = nextWeights[token][targetRelId] ?? 0;
      if (weight > existing) {
        nextWeights[token][targetRelId] = Math.round(weight * 100) / 100;
        importedCount++;
      }
    }
  }

  return {
    nextMemory: {
      ...target,
      tokenRelationWeights: nextWeights,
      updatedAt: Date.now(),
    },
    importedCount,
  };
}
