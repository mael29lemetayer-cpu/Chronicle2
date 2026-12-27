/**
 * Pure multi-stint relationship & affiliation resolver.
 * Distinguishes in-place role changes (continuous stint) from leave-and-rejoin
 * (numbered stints: 1st stint, 2nd stint · Rejoined) and builds chronological
 * tenure timelines with overlap & switch detection.
 */
import type {
  Certainty,
  CompiledStoryIndex,
  Entry,
  Kind,
  LinkInterval,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import { formatReference, quoteString } from '../engine/normalize';
import { resolveMergedId } from '../engine/storyIndex';

export interface RoleStep {
  role: string;
  chapter: UnitNumber;
}

export interface AffiliationStint {
  id: string;
  otherId: string;
  otherName: string;
  otherKind?: Kind;
  relationTypeId: string;
  direction: 'out' | 'in';
  stintNumber: number;
  totalStintsWithTarget: number;
  isRejoin: boolean;
  start: UnitNumber;
  end: UnitNumber | null;
  isActive: boolean;
  currentRole?: string;
  roleSteps: RoleStep[];
  certainty: Certainty;
  /** Other targets active during part of this stint's chapter window */
  concurrentWithNames: string[];
  /** If ended at the exact same chapter another target's stint started */
  switchedToName?: string;
}

function getCertaintyAt(iv: LinkInterval, chapter: UnitNumber): Certainty {
  let cert: Certainty = 'confirmed';
  for (const step of iv.certaintyTimeline) {
    if (step.chapter <= chapter) cert = step.certainty;
    else break;
  }
  return cert;
}

export function formatOrdinalStint(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th stint`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st stint`;
  if (mod10 === 2) return `${n}nd stint`;
  if (mod10 === 3) return `${n}rd stint`;
  return `${n}th stint`;
}

/**
 * Resolves all stints (both active and past) for a subject entry along a given
 * relation type & direction up to `viewChapter`.
 */
export function resolveRelationStints(params: {
  index: CompiledStoryIndex;
  subjectIds: Set<string>;
  relationType: RelationType;
  direction: 'out' | 'in';
  viewChapter: UnitNumber;
  entriesById: Map<string, Entry>;
  kindsById: Map<string, Kind>;
  hideTheories?: boolean;
}): {
  activeStints: AffiliationStint[];
  pastStints: AffiliationStint[];
  chronologicalTimeline: AffiliationStint[];
} {
  const {
    index,
    subjectIds,
    relationType,
    direction,
    viewChapter,
    entriesById,
    kindsById,
    hideTheories = false,
  } = params;

  // 1. Collect all intervals up to viewChapter matching this relation & direction, grouped by otherId
  const byOther = new Map<string, LinkInterval[]>();

  for (const iv of index.linkIntervals) {
    if (iv.relationTypeId !== relationType.id) continue;
    if (iv.start > viewChapter) continue;

    const fromId = resolveMergedId(index, iv.fromId, viewChapter);
    const toId = resolveMergedId(index, iv.toId, viewChapter);
    if (fromId === toId) continue;

    let otherId: string | null = null;
    if (direction === 'out') {
      if (subjectIds.has(fromId) && !subjectIds.has(toId)) {
        otherId = toId;
      } else if (!relationType.directed && subjectIds.has(toId) && !subjectIds.has(fromId)) {
        otherId = fromId;
      }
    } else {
      if (relationType.directed && subjectIds.has(toId) && !subjectIds.has(fromId)) {
        otherId = fromId;
      }
    }

    if (!otherId) continue;
    const effectiveChapter = iv.end !== null && iv.end <= viewChapter ? iv.end : viewChapter;
    const cert = getCertaintyAt(iv, effectiveChapter);
    if (hideTheories && cert === 'suspected') continue;

    const arr = byOther.get(otherId) ?? [];
    arr.push(iv);
    byOther.set(otherId, arr);
  }

  // 2. For each target, chain consecutive role_change intervals into a single continuous stint
  const allStints: AffiliationStint[] = [];

  for (const [otherId, intervals] of byOther.entries()) {
    const otherEntry = entriesById.get(otherId);
    if (!otherEntry) continue;
    const otherKind = kindsById.get(otherEntry.kindId);

    // Sort chronologically by start, startSeq
    const sorted = [...intervals].sort((a, b) => a.start - b.start || a.startSeq - b.startSeq);

    const groupedRaw: LinkInterval[][] = [];
    for (const iv of sorted) {
      const prevGroup = groupedRaw[groupedRaw.length - 1];
      const prevLast = prevGroup ? prevGroup[prevGroup.length - 1] : null;
      const isContinuation =
        prevLast !== null &&
        (prevLast.endReason === 'role_change' ||
          (prevLast.endReason === undefined &&
            prevLast.end !== null &&
            prevLast.end === iv.start &&
            prevLast.endOpId === iv.opId));

      if (isContinuation && prevGroup) {
        prevGroup.push(iv);
      } else {
        groupedRaw.push([iv]);
      }
    }

    const totalForTarget = groupedRaw.length;

    groupedRaw.forEach((chain, idx) => {
      const first = chain[0];
      const last = chain[chain.length - 1];
      const censoredEnd = last.end !== null && last.end <= viewChapter ? last.end : null;
      const isActive = censoredEnd === null;

      const roleSteps: RoleStep[] = [];
      for (const seg of chain) {
        const cleanRole = (seg.role ?? '').trim();
        if (!cleanRole) continue;
        const prevStep = roleSteps[roleSteps.length - 1];
        if (!prevStep || prevStep.role.toLowerCase() !== cleanRole.toLowerCase()) {
          roleSteps.push({ role: cleanRole, chapter: seg.start });
        }
      }

      const stintNumber = idx + 1;
      const currentRole =
        roleSteps.length > 0 ? roleSteps[roleSteps.length - 1].role : last.role?.trim() || undefined;
      const effectiveChapter = censoredEnd ?? viewChapter;

      allStints.push({
        id: `${otherId}:${relationType.id}:${stintNumber}:${first.start}`,
        otherId,
        otherName: otherEntry.name,
        otherKind,
        relationTypeId: relationType.id,
        direction,
        stintNumber,
        totalStintsWithTarget: totalForTarget,
        isRejoin: stintNumber > 1,
        start: first.start,
        end: censoredEnd,
        isActive,
        currentRole,
        roleSteps,
        certainty: getCertaintyAt(last, effectiveChapter),
        concurrentWithNames: [],
      });
    });
  }

  // 3. Detect concurrent overlaps and same-chapter switches across different targets
  for (let i = 0; i < allStints.length; i++) {
    const a = allStints[i];
    const aEnd = a.end ?? viewChapter;
    const overlapSet = new Set<string>();

    for (let j = 0; j < allStints.length; j++) {
      if (i === j) continue;
      const b = allStints[j];
      if (b.otherId === a.otherId) continue;

      // Exact switch: A ended on the same chapter B started
      if (a.end !== null && b.start === a.end && !a.switchedToName) {
        a.switchedToName = b.otherName;
      }

      // True overlap (strict interior overlap, or both active together)
      const bEnd = b.end ?? viewChapter;
      const overlaps =
        (a.isActive && b.isActive) ||
        (a.start < bEnd && b.start < aEnd) ||
        (a.start === b.start && a.end === b.end);
      if (overlaps) {
        overlapSet.add(b.otherName);
      }
    }

    a.concurrentWithNames = Array.from(overlapSet).sort((x, y) => x.localeCompare(y));
  }

  // 4. Produce sorted views
  const chronologicalTimeline = [...allStints].sort(
    (a, b) => a.start - b.start || (a.end ?? Infinity) - (b.end ?? Infinity) || a.otherName.localeCompare(b.otherName),
  );

  const activeStints = allStints
    .filter((s) => s.isActive)
    .sort((a, b) => b.start - a.start || a.otherName.localeCompare(b.otherName));

  const pastStints = allStints
    .filter((s) => !s.isActive)
    .sort((a, b) => (b.end ?? 0) - (a.end ?? 0) || b.start - a.start);

  return {
    activeStints,
    pastStints,
    chronologicalTimeline,
  };
}

/**
 * Builds an atomic multi-line formula to switch an entry from one affiliation/target
 * to another at the current chapter (UNLINK old + LINK new).
 */
export function buildSwitchAffiliationFormula(params: {
  story: Story;
  subjectRef: string;
  oldTargetRef: string;
  newTargetRef: string;
  relationType: RelationType;
  newRole?: string;
}): string {
  const { story, subjectRef, oldTargetRef, newTargetRef, relationType, newRole } = params;
  const isMembership = relationType.id === story.roleMap.membership;
  const cleanRole = (newRole ?? '').trim();
  const roleSuffix = cleanRole ? ` as ${quoteString(cleanRole)}` : '';

  if (isMembership) {
    return `${subjectRef} -${oldTargetRef}\n${subjectRef} +${newTargetRef}${roleSuffix}`;
  }

  const phrase = relationType.phrases[0] || relationType.name;
  return `UNLINK(${subjectRef}, ${oldTargetRef}, ${quoteString(relationType.name)})\n${subjectRef} ${phrase} ${newTargetRef}${roleSuffix}`;
}

/**
 * Builds a clean formula to update a member's role inside an existing organization
 * without ending their continuous stint.
 */
export function buildRoleUpdateFormula(params: {
  story: Story;
  memberKindSigil: string;
  memberName: string;
  orgKindSigil: string;
  orgName: string;
  relationType: RelationType;
  newRole: string;
}): string {
  const { story, memberKindSigil, memberName, orgKindSigil, orgName, relationType, newRole } = params;
  const memberRef = formatReference(memberKindSigil, memberName);
  const orgRef = formatReference(orgKindSigil, orgName);
  const cleanRole = newRole.trim();
  const roleSuffix = cleanRole ? ` as ${quoteString(cleanRole)}` : '';
  if (relationType.id === story.roleMap.membership) {
    return `${memberRef} +${orgRef}${roleSuffix}`;
  }
  const phrase = relationType.phrases[0] || relationType.name;
  return `${memberRef} ${phrase} ${orgRef}${roleSuffix}`;
}
