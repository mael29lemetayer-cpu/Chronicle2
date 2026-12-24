import type { ActiveLinkView } from '../types/chronicle';

export interface ActiveLinkIndex {
  /** All active links touching an entry (either as fromId or toId). */
  byEntry: Map<string, ActiveLinkView[]>;
  /** Outgoing active links keyed by fromId. */
  byFrom: Map<string, ActiveLinkView[]>;
  /** Incoming active links keyed by toId. */
  byTo: Map<string, ActiveLinkView[]>;
  /** Undirected unique neighbor entry IDs keyed by entryId (excluding self-loops). */
  neighborsByEntryId: Map<string, Set<string>>;
  /** Active relationTypeIds present in this snapshot. */
  activeRelationIds: Set<string>;
}

/**
 * Builds O(1) lookup maps over ActiveLinkView[] so Library, Entry Sheets,
 * Mindmap, Console, Advisor, and Capture avoid O(Entries × Links) scans
 * and redundant adjacency-map construction.
 */
export function buildActiveLinkIndex(activeLinks: ActiveLinkView[]): ActiveLinkIndex {
  const byEntry = new Map<string, ActiveLinkView[]>();
  const byFrom = new Map<string, ActiveLinkView[]>();
  const byTo = new Map<string, ActiveLinkView[]>();
  const neighborsByEntryId = new Map<string, Set<string>>();
  const activeRelationIds = new Set<string>();

  for (const link of activeLinks) {
    activeRelationIds.add(link.relationTypeId);

    const fromArr = byFrom.get(link.fromId);
    if (fromArr) fromArr.push(link);
    else byFrom.set(link.fromId, [link]);

    const toArr = byTo.get(link.toId);
    if (toArr) toArr.push(link);
    else byTo.set(link.toId, [link]);

    const entryFromArr = byEntry.get(link.fromId);
    if (entryFromArr) entryFromArr.push(link);
    else byEntry.set(link.fromId, [link]);

    if (link.toId !== link.fromId) {
      const entryToArr = byEntry.get(link.toId);
      if (entryToArr) entryToArr.push(link);
      else byEntry.set(link.toId, [link]);

      let nf = neighborsByEntryId.get(link.fromId);
      if (!nf) {
        nf = new Set();
        neighborsByEntryId.set(link.fromId, nf);
      }
      nf.add(link.toId);

      let nt = neighborsByEntryId.get(link.toId);
      if (!nt) {
        nt = new Set();
        neighborsByEntryId.set(link.toId, nt);
      }
      nt.add(link.fromId);
    }
  }

  return { byEntry, byFrom, byTo, neighborsByEntryId, activeRelationIds };
}

/**
 * Returns active links for an entry filtered by relationTypeId and direction in O(degree).
 */
export function getLinksForEntryAndRelation(
  linkIndex: ActiveLinkIndex,
  entryId: string,
  relationTypeId: string,
  direction: 'out' | 'in' | 'both' = 'out',
): ActiveLinkView[] {
  const pool =
    direction === 'out'
      ? linkIndex.byFrom.get(entryId)
      : direction === 'in'
        ? linkIndex.byTo.get(entryId)
        : linkIndex.byEntry.get(entryId);
  if (!pool || pool.length === 0) return [];
  const out: ActiveLinkView[] = [];
  for (const l of pool) {
    if (l.relationTypeId === relationTypeId) out.push(l);
  }
  return out;
}
