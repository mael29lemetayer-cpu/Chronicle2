import type { Kind, RelationType, Story } from '../types/chronicle';

/**
 * Returns all Kinds marked as Timeline Events Kinds (`isTimeline === true`).
 * Never hardcodes a single event kind — stories can define multiple event kinds
 * (e.g. Events, Battles, Prophecies, Arc Milestones).
 */
export function getTimelineKinds(kinds: Kind[]): Kind[] {
  return kinds.filter((k) => k.isTimeline);
}

/**
 * Resolves the set of Kind IDs designated as Place / Setting kinds (`isLocation`).
 *
 * Resolution order (zero-hardcoding, backwards-compatible):
 * 1. Any Kind with `k.isLocation === true` explicitly checked in Studio → Kinds.
 * 2. Fallback for older saved stories that predate `isLocation`: target kinds of
 *    `story.roleMap.location` (if configured).
 * 3. If neither is configured, returns an empty Set (callers can decide whether
 *    to show all non-timeline entries or prompt the user to mark a Place kind).
 */
export function getLocationKindIds(
  kinds: Kind[],
  story: Story,
  relationTypes: RelationType[],
): Set<string> {
  const explicit = kinds.filter((k) => k.isLocation === true);
  if (explicit.length > 0) {
    return new Set(explicit.map((k) => k.id));
  }

  // Legacy fallback: only if no kind has explicit `isLocation` configured yet
  const hasAnyExplicitBoolean = kinds.some((k) => typeof k.isLocation === 'boolean');
  if (!hasAnyExplicitBoolean && story.roleMap.location) {
    const locRel = relationTypes.find((r) => r.id === story.roleMap.location);
    if (locRel && locRel.allowedTargetKindIds.length > 0) {
      return new Set(locRel.allowedTargetKindIds);
    }
  }

  return new Set<string>();
}

/**
 * Helper to determine if a specific Kind acts as a Place / Setting kind.
 */
export function isLocationKind(
  kind: Kind,
  allKinds: Kind[],
  story: Story,
  relationTypes: RelationType[],
): boolean {
  if (typeof kind.isLocation === 'boolean') return kind.isLocation;
  return getLocationKindIds(allKinds, story, relationTypes).has(kind.id);
}
