/**
 * Purely mathematical Story & Workspace Advisor.
 * Detects story-level structural insights (temporal paradoxes, duplicate identities,
 * predicted missing links via Adamic-Adar) AND app-level improvements (phrase promotions,
 * smart roleMap detection, Library grouping upgrades, shortcut promotions, mobile nav tuning).
 * All suggestions become reviewable InboxProposals (Accept / Modify / Delete) feeding local learning.
 */
import type {
  AppAdaptiveMemory,
  CompiledStoryIndex,
  Entry,
  InboxProposal,
  Kind,
  MathEngineMemory,
  RelationType,
  RoleName,
  Story,
  UnitNumber,
} from '../types/chronicle';
import {
  createId,
  formatReference,
  formatUnitLabel,
  levenshtein,
  normalizeName,
  quoteString,
} from '../engine/normalize';
import {
  getActiveLinks,
  getVisibleEntrySnapshots,
} from '../engine/storyIndex';
import { getLocationKindIds } from './kindCapabilities';
import { buildActiveLinkIndex } from './linkIndex';
import { calibrateConfidence, ensureAppMemory, ensureMathMemory } from './mathLearning';
import { ensureMathSettings, getAuditThresholds } from './mathSettings';

export interface AdvisorContext {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  memory?: MathEngineMemory;
  appMemory?: AppAdaptiveMemory;
  existingProposals?: InboxProposal[];
}

export interface AuditReport {
  storySuggestions: InboxProposal[];
  appSuggestions: InboxProposal[];
  scannedEntries: number;
  scannedLinks: number;
}

function isSuppressed(
  ruleKey: string,
  memory: MathEngineMemory,
  existingProposals: InboxProposal[],
): boolean {
  if (memory.dismissedRuleKeys[ruleKey]) return true;
  if (existingProposals.some((p) => p.status === 'pending' && p.ruleKey === ruleKey)) return true;
  return false;
}

export function runMathematicalAudit(ctx: AdvisorContext): AuditReport {
  const memory = ensureMathMemory(ctx.memory);
  const appMemory = ensureAppMemory(ctx.appMemory);
  const mathSettings = ensureMathSettings(ctx.story.mathSettings);
  const thresholds = getAuditThresholds(mathSettings.sensitivity);
  const existing = ctx.existingProposals ?? [];
  const chapter = Math.max(ctx.story.readingChapter, ctx.story.viewChapter, ctx.index.maxChapter);
  const snapshots = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);
  const activeLinks = getActiveLinks(ctx.index, chapter);
  const linkIdx = buildActiveLinkIndex(activeLinks);
  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
  const entriesById = new Map(ctx.entries.map((e) => [e.id, e]));
  const activeRels = ctx.relationTypes.filter((r) => !r.archived);

  const storySuggestions: InboxProposal[] = [];
  const appSuggestions: InboxProposal[] = [];

  // 1. Temporal Paradoxes
  if (mathSettings.enableContinuityAudit) for (const snap of snapshots) {
    if (!snap.kind.statusFieldId || snap.kind.inactiveValues.length === 0) continue;
    const statusField = snap.fields[snap.kind.statusFieldId];
    if (!statusField) continue;

    let inactiveChapter: UnitNumber | null = null;
    let inactiveLabel = '';
    for (const h of statusField.history) {
      const isInact = snap.kind.inactiveValues.some(
        (iv) => iv.toLowerCase() === h.value.toLowerCase(),
      );
      if (isInact) {
        inactiveChapter = h.chapter;
        inactiveLabel = h.value;
        break;
      }
    }
    if (inactiveChapter === null) continue;

    const reactivated = statusField.history.some(
      (h) =>
        h.chapter > inactiveChapter! &&
        !snap.kind.inactiveValues.some((iv) => iv.toLowerCase() === h.value.toLowerCase()),
    );
    if (reactivated) continue;

    const laterLinks = ctx.index.linkIntervals.filter(
      (iv) => (iv.fromId === snap.entry.id || iv.toId === snap.entry.id) && iv.start > inactiveChapter!,
    );
    if (laterLinks.length > 0) {
      const latestLink = laterLinks[laterLinks.length - 1];
      const ruleKey = `paradox:${snap.entry.id}:${inactiveChapter}:${latestLink.start}`;
      if (!isSuppressed(ruleKey, memory, existing)) {
        const ref = formatReference(snap.kind.sigil, snap.entry.name);
        const formula = `NOTE(${ref}, ${quoteString(
          `Continuity check: marked "${inactiveLabel}" at ${formatUnitLabel(ctx.story.vocabulary.unitShort, inactiveChapter)}, but linked again at ${formatUnitLabel(ctx.story.vocabulary.unitShort, latestLink.start)}.`,
        )})`;
        storySuggestions.push({
          id: createId('prop'),
          storyId: ctx.story.id,
          kind: 'formula',
          origin: 'story_audit',
          category: 'temporal_paradox',
          title: `Continuity check: ${snap.entry.name} active after "${inactiveLabel}"`,
          explanation: `Marked "${inactiveLabel}" at ${formatUnitLabel(ctx.story.vocabulary.unitShort, inactiveChapter)}, yet gained ${laterLinks.length} new link(s) up to ${formatUnitLabel(ctx.story.vocabulary.unitShort, latestLink.start)}.`,
          confidence: calibrateConfidence(86, memory, 'temporal_paradox'),
          chapter: latestLink.start,
          formulas: [formula],
          ruleKey,
          learningSignal: {
            category: 'temporal_paradox',
            entryIds: [snap.entry.id],
            ruleKey,
          },
          status: 'pending',
          createdAt: Date.now(),
          resolvedAt: null,
        });
      }
    }
  }

  const snapIdSet = new Set(snapshots.map((s) => s.entry.id));
  const adj = new Map<string, Set<string>>();
  for (const s of snapshots) {
    const rawNeighbors = linkIdx.neighborsByEntryId.get(s.entry.id);
    if (!rawNeighbors) {
      adj.set(s.entry.id, new Set());
    } else {
      const filtered = new Set<string>();
      for (const nId of rawNeighbors) {
        if (snapIdSet.has(nId)) filtered.add(nId);
      }
      adj.set(s.entry.id, filtered);
    }
  }

  // 2. Duplicate / Shared Identity Candidates
  const byKind = new Map<string, typeof snapshots>();
  for (const s of snapshots) {
    const arr = byKind.get(s.kind.id) ?? [];
    arr.push(s);
    byKind.set(s.kind.id, arr);
  }

  const duplicateCandidates: Array<{
    a: (typeof snapshots)[number];
    b: (typeof snapshots)[number];
    score: number;
    nameSim: number;
    jaccard: number;
  }> = [];

  if (mathSettings.enableDuplicateAudit) for (const group of byKind.values()) {
    const capped = group.slice(0, 120);
    for (let i = 0; i < capped.length; i++) {
      for (let j = i + 1; j < capped.length; j++) {
        const a = capped[i];
        const b = capped[j];
        const na = normalizeName(a.entry.name);
        const nb = normalizeName(b.entry.name);
        if (!na || !nb) continue;
        const maxLen = Math.max(na.length, nb.length);
        const nameSim = maxLen > 0 ? 1 - levenshtein(na, nb) / maxLen : 0;

        const setA = adj.get(a.entry.id) ?? new Set<string>();
        const setB = adj.get(b.entry.id) ?? new Set<string>();
        let inter = 0;
        for (const x of setA) if (setB.has(x)) inter++;
        const union = setA.size + setB.size - inter;
        const jaccard = union > 0 ? inter / union : 0;

        const combined = nameSim * 0.6 + jaccard * 0.4;
        const isEventPair = a.kind.isTimeline || b.kind.isTimeline;
        const qualifies = isEventPair
          ? nameSim >= thresholds.duplicateEventNameSim
          : nameSim >= thresholds.duplicateNameSim ||
            (nameSim >= thresholds.duplicateSoftNameSim && jaccard >= thresholds.duplicateSoftJaccard) ||
            (inter >= thresholds.duplicateMinShared && jaccard >= thresholds.duplicateMinJaccard);
        if (qualifies) {
          duplicateCandidates.push({ a, b, score: combined, nameSim, jaccard });
        }
      }
    }
  }

  duplicateCandidates.sort((x, y) => y.score - x.score);
  for (const cand of duplicateCandidates.slice(0, 4)) {
    const pairKey = [cand.a.entry.id, cand.b.entry.id].sort().join('|');
    const ruleKey = `dup:${pairKey}`;
    if (isSuppressed(ruleKey, memory, existing)) continue;
    const refA = formatReference(cand.a.kind.sigil, cand.a.entry.name);
    const refB = formatReference(cand.b.kind.sigil, cand.b.entry.name);
    const formula = `MERGE(${refA}, ${refB})`;
    storySuggestions.push({
      id: createId('prop'),
      storyId: ctx.story.id,
      kind: 'formula',
      origin: 'story_audit',
      category: 'duplicate_identity',
      title: `Possible duplicate or persona: ${cand.a.entry.name} & ${cand.b.entry.name}`,
      explanation: `Name similarity ${Math.round(cand.nameSim * 100)}% · shared-link Jaccard ${Math.round(cand.jaccard * 100)}%.`,
      confidence: calibrateConfidence(Math.round(50 + cand.score * 46), memory, 'duplicate_identity'),
      chapter,
      formulas: [formula],
      ruleKey,
      learningSignal: {
        category: 'duplicate_identity',
        entryIds: [cand.a.entry.id, cand.b.entry.id],
        ruleKey,
      },
      status: 'pending',
      createdAt: Date.now(),
      resolvedAt: null,
    });
  }

  // 3. Missing Link Prediction via Adamic-Adar Index
  const defaultMutualRel =
    activeRels.find((r) => !r.directed && !r.identity) ??
    activeRels.find((r) => !r.identity) ??
    activeRels[0];

  if (mathSettings.enableLinkPrediction && defaultMutualRel) {
    const candidates: Array<{ u: string; v: string; aa: number; shared: string[] }> = [];
    const ids = Array.from(adj.keys()).slice(0, 140);
    for (let i = 0; i < ids.length; i++) {
      const u = ids[i];
      const nu = adj.get(u)!;
      if (nu.size < 2) continue;
      for (let j = i + 1; j < ids.length; j++) {
        const v = ids[j];
        if (nu.has(v)) continue;
        const nv = adj.get(v)!;
        if (nv.size < 2) continue;

        const eu = entriesById.get(u);
        const ev = entriesById.get(v);
        if (!eu || !ev || eu.kindId !== ev.kindId) continue;

        let aa = 0;
        const shared: string[] = [];
        for (const z of nu) {
          if (nv.has(z)) {
            shared.push(z);
            const degZ = adj.get(z)?.size ?? 1;
            aa += 1 / Math.log(Math.E + degZ);
          }
        }
        if (shared.length >= thresholds.linkPredMinShared) {
          candidates.push({ u, v, aa, shared });
        }
      }
    }

    candidates.sort((a, b) => b.aa - a.aa);
    for (const c of candidates.slice(0, thresholds.linkPredMaxResults)) {
      const pairKey = [c.u, c.v].sort().join('|');
      const ruleKey = `linkpred:${pairKey}`;
      if (isSuppressed(ruleKey, memory, existing)) continue;
      const eu = entriesById.get(c.u);
      const ev = entriesById.get(c.v);
      const ku = eu ? kindsById.get(eu.kindId) : undefined;
      const kv = ev ? kindsById.get(ev.kindId) : undefined;
      if (!eu || !ev || !ku || !kv) continue;
      const phrase = defaultMutualRel.phrases[0] || defaultMutualRel.name;
      const sharedNames = c.shared
        .slice(0, 3)
        .map((id) => entriesById.get(id)?.name ?? id)
        .join(', ');
      const formula = `${formatReference(ku.sigil, eu.name)} ${phrase} ${formatReference(kv.sigil, ev.name)}`;
      storySuggestions.push({
        id: createId('prop'),
        storyId: ctx.story.id,
        kind: 'formula',
        origin: 'story_audit',
        category: 'link_prediction',
        title: `Unlinked pair sharing ${c.shared.length} connections: ${eu.name} & ${ev.name}`,
        explanation: `Both connect to ${sharedNames}${c.shared.length > 3 ? ` (+${c.shared.length - 3} more)` : ''} (Adamic-Adar ${c.aa.toFixed(2)}). Edit the relation in Inbox if needed.`,
        confidence: calibrateConfidence(Math.min(88, Math.round(54 + c.aa * 14)), memory, 'link_prediction'),
        chapter,
        formulas: [formula],
        ruleKey,
        learningSignal: {
          category: 'link_prediction',
          relationTypeId: defaultMutualRel.id,
          entryIds: [eu.id, ev.id],
          ruleKey,
        },
        status: 'pending',
        createdAt: Date.now(),
        resolvedAt: null,
      });
    }
  }

  // APP-WISE UPGRADES (gated by mathSettings.enableWorkspaceUpgrades)
  if (mathSettings.enableWorkspaceUpgrades) {
  // APP-WISE 1: Promote Learned Console Phrases into Studio (prefer longest multi-word phrases)
  const phraseCandidates: Array<{ token: string; rel: RelationType; weight: number }> = [];
  for (const [token, relWeights] of Object.entries(memory.tokenRelationWeights)) {
    for (const [relId, weight] of Object.entries(relWeights)) {
      if (weight < thresholds.phraseMinWeight) continue;
      const rel = activeRels.find((r) => r.id === relId);
      if (!rel) continue;
      const alreadyExists =
        normalizeName(rel.name) === normalizeName(token) ||
        rel.phrases.some((p) => normalizeName(p) === normalizeName(token));
      if (alreadyExists) continue;
      phraseCandidates.push({ token, rel, weight });
    }
  }
  phraseCandidates.sort(
    (a, b) =>
      b.token.split(/\s+/).length - a.token.split(/\s+/).length ||
      b.weight - a.weight ||
      b.token.length - a.token.length,
  );
  const chosenPhrasesByRel = new Map<string, string[]>();
  for (const { token, rel, weight } of phraseCandidates) {
    const normToken = normalizeName(token);
    const chosen = chosenPhrasesByRel.get(rel.id) ?? [];
    const coveredByLonger = chosen.some(
      (longer) => longer === normToken || longer.split(/\s+/).includes(normToken),
    );
    if (coveredByLonger) continue;

    const ruleKey = `app:phrase:${rel.id}:${normToken}`;
    if (isSuppressed(ruleKey, memory, existing)) continue;
    chosen.push(normToken);
    chosenPhrasesByRel.set(rel.id, chosen);

    appSuggestions.push({
      id: createId('prop'),
      storyId: ctx.story.id,
      kind: 'app_action',
      origin: 'app_advisor',
      category: 'phrase_promotion',
      title: `Teach Studio: add "${token}" to relation "${rel.name}"`,
      explanation: `You mapped "${token}" to "${rel.name}" (learned weight ${weight.toFixed(1)}). Promoting it lets Capture Text & Console recognize it natively.`,
      confidence: calibrateConfidence(Math.min(96, Math.round(70 + weight * 8)), memory, 'phrase_promotion'),
      chapter,
      appAction: {
        type: 'add_relation_phrase',
        relationTypeId: rel.id,
        phrase: token,
      },
      ruleKey,
      learningSignal: {
        category: 'phrase_promotion',
        phraseTokens: [token],
        relationTypeId: rel.id,
        ruleKey,
      },
      status: 'pending',
      createdAt: Date.now(),
      resolvedAt: null,
    });
  }

  // APP-WISE 2: Smart RoleMap Inference
  const groupKindIds = new Set(ctx.kinds.filter((k) => k.isGroup).map((k) => k.id));
  const locKindIds = getLocationKindIds(ctx.kinds, ctx.story, activeRels);
  const timelineKindIds = new Set(ctx.kinds.filter((k) => k.isTimeline).map((k) => k.id));

  const inferRoleCandidate = (role: RoleName, targetKindSet: Set<string>): RelationType | null => {
    if (ctx.story.roleMap[role]) return null;
    let best: { rel: RelationType; score: number } | null = null;
    for (const rel of activeRels) {
      let score = 0;
      if (rel.allowedTargetKindIds.some((k) => targetKindSet.has(k))) score += 3;
      if (role === 'membership' && rel.hierarchy) score += 4;
      const matchingLinks = activeLinks.filter((l) => {
        if (l.relationTypeId !== rel.id) return false;
        const target = entriesById.get(l.toId);
        return target ? targetKindSet.has(target.kindId) : false;
      }).length;
      score += Math.min(5, matchingLinks);
      if (score >= 3 && (!best || score > best.score)) best = { rel, score };
    }
    return best?.rel ?? null;
  };

  const roleChecks: Array<{ role: RoleName; kinds: Set<string>; label: string }> = [
    { role: 'membership', kinds: groupKindIds, label: 'Membership (JOIN)' },
    { role: 'location', kinds: locKindIds, label: 'Location (MOVE)' },
    { role: 'participation', kinds: timelineKindIds, label: 'Participation (EVENT)' },
  ];

  for (const rc of roleChecks) {
    const candRel = inferRoleCandidate(rc.role, rc.kinds);
    if (!candRel) continue;
    const ruleKey = `app:rolemap:${rc.role}:${candRel.id}`;
    if (isSuppressed(ruleKey, memory, existing)) continue;
    appSuggestions.push({
      id: createId('prop'),
      storyId: ctx.story.id,
      kind: 'app_action',
      origin: 'app_advisor',
      category: 'role_mapping',
      title: `Bind ${rc.label} shortcut to "${candRel.name}"`,
      explanation: `Your ${rc.role} shortcut role is currently unassigned, and "${candRel.name}" predominantly connects into matching kinds.`,
      confidence: calibrateConfidence(86, memory, 'role_mapping'),
      chapter,
      appAction: {
        type: 'set_role_map',
        role: rc.role,
        relationTypeId: candRel.id,
      },
      ruleKey,
      learningSignal: {
        category: 'role_mapping',
        relationTypeId: candRel.id,
        ruleKey,
      },
      status: 'pending',
      createdAt: Date.now(),
      resolvedAt: null,
    });
  }

  // APP-WISE 3: Promote High-Signal Relation to Library Grouping
  const linksByRel = new Map<string, { count: number; distinctTargets: Set<string> }>();
  for (const l of activeLinks) {
    const rec = linksByRel.get(l.relationTypeId) ?? { count: 0, distinctTargets: new Set<string>() };
    rec.count += 1;
    rec.distinctTargets.add(l.toId);
    linksByRel.set(l.relationTypeId, rec);
  }

  for (const rel of activeRels) {
    if (rel.groupInLibrary || rel.identity) continue;
    const stats = linksByRel.get(rel.id);
    if (!stats || stats.count < thresholds.groupingMinLinks) continue;
    if (stats.distinctTargets.size >= 2 && stats.count / stats.distinctTargets.size >= 1.5) {
      const ruleKey = `app:libgroup:${rel.id}`;
      if (isSuppressed(ruleKey, memory, existing)) continue;
      appSuggestions.push({
        id: createId('prop'),
        storyId: ctx.story.id,
        kind: 'app_action',
        origin: 'app_advisor',
        category: 'library_grouping',
        title: `Enable Library grouping by "${rel.name}"`,
        explanation: `"${rel.name}" organizes ${stats.count} active links cleanly across ${stats.distinctTargets.size} hubs. Enabling it adds a "${rel.name}" group-by option in Library.`,
        confidence: calibrateConfidence(84, memory, 'library_grouping'),
        chapter,
        appAction: {
          type: 'enable_relation_library_group',
          relationTypeId: rel.id,
        },
        ruleKey,
        learningSignal: {
          category: 'library_grouping',
          relationTypeId: rel.id,
          ruleKey,
        },
        status: 'pending',
        createdAt: Date.now(),
        resolvedAt: null,
      });
      break;
    }
  }

  // APP-WISE 4: Hot Relation Shortcut Promotion
  const existingShortcutRels = new Set(
    (ctx.story.customShortcuts ?? []).map((s) => s.relationTypeId).filter(Boolean),
  );
  const topUsedRel = activeRels
    .filter((r) => !existingShortcutRels.has(r.id) && (linksByRel.get(r.id)?.count ?? 0) >= thresholds.shortcutMinLinks)
    .sort((a, b) => (linksByRel.get(b.id)?.count ?? 0) - (linksByRel.get(a.id)?.count ?? 0))[0];

  if (topUsedRel) {
    const count = linksByRel.get(topUsedRel.id)?.count ?? 0;
    const ruleKey = `app:shortcut:${topUsedRel.id}`;
    if (!isSuppressed(ruleKey, memory, existing)) {
      appSuggestions.push({
        id: createId('prop'),
        storyId: ctx.story.id,
        kind: 'app_action',
        origin: 'app_advisor',
        category: 'shortcut_suggestion',
        title: `Add 1-tap Capture shortcut for "${topUsedRel.name}"`,
        explanation: `"${topUsedRel.name}" is your most active relation (${count} links) without a custom shortcut yet.`,
        confidence: calibrateConfidence(80, memory, 'shortcut_suggestion'),
        chapter,
        appAction: {
          type: 'add_custom_shortcut',
          shortcut: {
            id: createId('sc'),
            name: `Quick ${topUsedRel.name}`,
            relationTypeId: topUsedRel.id,
            kindId: null,
            color: topUsedRel.color,
          },
        },
        ruleKey,
        learningSignal: {
          category: 'shortcut_suggestion',
          relationTypeId: topUsedRel.id,
          ruleKey,
        },
        status: 'pending',
        createdAt: Date.now(),
        resolvedAt: null,
      });
    }
  }

  // APP-WISE 5: Adaptive Mobile Navigation Optimization
  const validMobileRoutes = new Set([
    'overview',
    'library',
    'atlas',
    'capture',
    'map',
    'logs',
    'inbox',
    'chart',
    'console',
    'settings',
  ]);
  const legacyRouteAlias: Record<string, string> = {
    home: 'overview',
    maps: 'atlas',
    timeline: 'chart',
    ai: 'console',
    dump: 'console',
    studio: 'settings',
  };
  const aggregatedVisits = new Map<string, number>();
  for (const [rawRoute, count] of Object.entries(appMemory.routeVisits)) {
    const canonical = legacyRouteAlias[rawRoute] ?? rawRoute;
    if (!validMobileRoutes.has(canonical)) continue;
    aggregatedVisits.set(canonical, (aggregatedVisits.get(canonical) ?? 0) + count);
  }
  const totalVisits = Array.from(aggregatedVisits.values()).reduce((sum, c) => sum + c, 0);

  if (totalVisits >= 12) {
    const top4 = Array.from(aggregatedVisits.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([r]) => r);

    const currentTabs = (
      ctx.story.navConfig?.mobileTabs ?? ['overview', 'library', 'capture', 'atlas']
    ).map((t) => legacyRouteAlias[t] ?? t);
    const sameSet = top4.length === 4 && top4.every((t) => currentTabs.includes(t));

    if (top4.length === 4 && !sameSet) {
      const ruleKey = `app:nav:${top4.slice().sort().join(',')}`;
      if (!isSuppressed(ruleKey, memory, existing)) {
        appSuggestions.push({
          id: createId('prop'),
          storyId: ctx.story.id,
          kind: 'app_action',
          origin: 'app_advisor',
          category: 'nav_optimization',
          title: `Adapt mobile bar to your top 4 tools (${top4.join(', ')})`,
          explanation: `Based on ${totalVisits} recorded workspace visits, these are your 4 most-used views.`,
          confidence: calibrateConfidence(78, memory, 'nav_optimization'),
          chapter,
          appAction: {
            type: 'update_mobile_tabs',
            mobileTabs: top4,
          },
          ruleKey,
          learningSignal: {
            category: 'nav_optimization',
            ruleKey,
          },
          status: 'pending',
          createdAt: Date.now(),
          resolvedAt: null,
        });
      }
    }
  }
  } // end if (mathSettings.enableWorkspaceUpgrades)

  storySuggestions.sort((a, b) => b.confidence - a.confidence);
  appSuggestions.sort((a, b) => b.confidence - a.confidence);

  return {
    storySuggestions,
    appSuggestions,
    scannedEntries: snapshots.length,
    scannedLinks: activeLinks.length,
  };
}
