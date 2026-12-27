/**
 * Pure Group-only Role Hierarchy ladder operations and deterministic SVG Org Chart layout.
 * Strictly gated to Kinds with `isGroup === true`.
 */
import type { Entry, Kind, RoleHierarchyTier } from '../types/chronicle';

export interface HierarchyMemberItem {
  entryId: string;
  name: string;
  kindColor: string;
  kindSigil: string;
  pictureId?: string | null;
  role?: string;
  viaGroupName?: string;
}

export interface HierarchySubGroupItem {
  entryId: string;
  name: string;
  color: string;
  memberCount: number;
}

export interface GroupedRoleBucket {
  role: string;
  members: HierarchyMemberItem[];
}

export interface GroupedHierarchyTier {
  tierId: string;
  tierIndex: number;
  label?: string;
  buckets: GroupedRoleBucket[];
}

let tierSeq = 1;
export function makeTierId(prefix = 'tier'): string {
  return `${prefix}_${Date.now().toString(36)}_${(tierSeq++).toString(36)}`;
}

/**
 * Strictly gated to Group kinds: returns effective ladder (per-org override or Kind default).
 * Returns [] if the kind does not have `isGroup` checked.
 */
export function getEffectiveRoleHierarchy(
  kind: Kind | undefined | null,
  entry?: Entry | null,
): {
  tiers: RoleHierarchyTier[];
  isCustomOverride: boolean;
  isEnabled: boolean;
} {
  if (!kind || !kind.isGroup) {
    return { tiers: [], isCustomOverride: false, isEnabled: false };
  }
  if (entry && Array.isArray(entry.roleHierarchy)) {
    return {
      tiers: normalizeRoleHierarchy(entry.roleHierarchy),
      isCustomOverride: true,
      isEnabled: true,
    };
  }
  return {
    tiers: normalizeRoleHierarchy(kind.defaultRoleHierarchy ?? []),
    isCustomOverride: false,
    isEnabled: true,
  };
}

/**
 * Deduplicates roles case-insensitively and removes empty tiers.
 */
export function normalizeRoleHierarchy(tiers: RoleHierarchyTier[]): RoleHierarchyTier[] {
  const seen = new Set<string>();
  const out: RoleHierarchyTier[] = [];
  for (const tier of tiers) {
    const cleanRoles: string[] = [];
    for (const raw of tier.roles) {
      const r = raw.trim();
      if (!r) continue;
      const key = r.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleanRoles.push(r);
    }
    if (cleanRoles.length > 0) {
      out.push({
        id: tier.id || makeTierId(),
        label: tier.label?.trim() || undefined,
        roles: cleanRoles,
      });
    }
  }
  return out;
}

export function flattenHierarchyRoles(tiers: RoleHierarchyTier[]): string[] {
  const out: string[] = [];
  for (const t of tiers) {
    for (const r of t.roles) out.push(r);
  }
  return out;
}

function findRolePosition(
  tiers: RoleHierarchyTier[],
  role: string,
): { tierIdx: number; roleIdx: number } | null {
  const target = role.trim().toLowerCase();
  for (let i = 0; i < tiers.length; i++) {
    const j = tiers[i].roles.findIndex((r) => r.trim().toLowerCase() === target);
    if (j >= 0) return { tierIdx: i, roleIdx: j };
  }
  return null;
}

/**
 * Moves a role up one step in the hierarchy:
 * - If alone in its tier and not top tier: swaps with the tier above.
 * - If sharing a tier with peers: promotes it to its own tier directly above.
 */
export function moveRoleUp(tiers: RoleHierarchyTier[], role: string): RoleHierarchyTier[] {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos) return next;

  const tier = next[pos.tierIdx];
  const [picked] = tier.roles.splice(pos.roleIdx, 1);

  if (tier.roles.length > 0) {
    // Promote peer role to its own tier directly above current tier
    next.splice(pos.tierIdx, 0, { id: makeTierId(), roles: [picked] });
    return normalizeRoleHierarchy(next);
  }

  // Was alone in its tier — restore and swap tier upward if possible
  tier.roles.push(picked);
  if (pos.tierIdx === 0) return next;
  const above = next[pos.tierIdx - 1];
  next[pos.tierIdx - 1] = tier;
  next[pos.tierIdx] = above;
  return normalizeRoleHierarchy(next);
}

/**
 * Moves a role down one step in the hierarchy:
 * - If alone in its tier and not bottom tier: swaps with the tier below.
 * - If sharing a tier with peers: demotes it to its own tier directly below.
 */
export function moveRoleDown(tiers: RoleHierarchyTier[], role: string): RoleHierarchyTier[] {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos) return next;

  const tier = next[pos.tierIdx];
  const [picked] = tier.roles.splice(pos.roleIdx, 1);

  if (tier.roles.length > 0) {
    // Demote peer role to its own tier directly below current tier
    next.splice(pos.tierIdx + 1, 0, { id: makeTierId(), roles: [picked] });
    return normalizeRoleHierarchy(next);
  }

  tier.roles.push(picked);
  if (pos.tierIdx >= next.length - 1) return next;
  const below = next[pos.tierIdx + 1];
  next[pos.tierIdx + 1] = tier;
  next[pos.tierIdx] = below;
  return normalizeRoleHierarchy(next);
}

/**
 * Places a role onto the SAME horizontal rank line as the tier immediately above it.
 */
export function mergeRoleWithTierAbove(
  tiers: RoleHierarchyTier[],
  role: string,
): RoleHierarchyTier[] {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos || pos.tierIdx === 0) return next;

  const [picked] = next[pos.tierIdx].roles.splice(pos.roleIdx, 1);
  next[pos.tierIdx - 1].roles.push(picked);
  return normalizeRoleHierarchy(next);
}

/**
 * Splits a role out of a shared peer tier onto its own rank line directly below.
 */
export function splitRoleToOwnTier(
  tiers: RoleHierarchyTier[],
  role: string,
): RoleHierarchyTier[] {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos || next[pos.tierIdx].roles.length <= 1) return next;

  const [picked] = next[pos.tierIdx].roles.splice(pos.roleIdx, 1);
  next.splice(pos.tierIdx + 1, 0, { id: makeTierId(), roles: [picked] });
  return normalizeRoleHierarchy(next);
}

export function addRoleToHierarchy(
  tiers: RoleHierarchyTier[],
  role: string,
  options?: { tierId?: string },
): RoleHierarchyTier[] {
  const clean = role.trim();
  if (!clean) return normalizeRoleHierarchy(tiers);
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  if (findRolePosition(next, clean)) return next;

  if (options?.tierId) {
    const target = next.find((t) => t.id === options.tierId);
    if (target) {
      target.roles.push(clean);
      return normalizeRoleHierarchy(next);
    }
  }
  next.push({ id: makeTierId(), roles: [clean] });
  return normalizeRoleHierarchy(next);
}

export function duplicateRoleInHierarchy(
  tiers: RoleHierarchyTier[],
  role: string,
): { tiers: RoleHierarchyTier[]; createdRole: string | null } {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos) return { tiers: next, createdRole: null };

  const existingLower = new Set(flattenHierarchyRoles(next).map((r) => r.toLowerCase()));
  const base = next[pos.tierIdx].roles[pos.roleIdx];
  let idx = 2;
  let candidate = `${base} ${idx}`;
  while (existingLower.has(candidate.toLowerCase())) {
    idx += 1;
    candidate = `${base} ${idx}`;
  }

  next[pos.tierIdx].roles.splice(pos.roleIdx + 1, 0, candidate);
  return { tiers: normalizeRoleHierarchy(next), createdRole: candidate };
}

export function renameRoleInHierarchy(
  tiers: RoleHierarchyTier[],
  oldRole: string,
  newRole: string,
): RoleHierarchyTier[] {
  const cleanNew = newRole.trim();
  if (!cleanNew) return normalizeRoleHierarchy(tiers);
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, oldRole);
  if (!pos) return next;

  // Prevent colliding with a different existing role
  const existingPos = findRolePosition(next, cleanNew);
  if (existingPos && (existingPos.tierIdx !== pos.tierIdx || existingPos.roleIdx !== pos.roleIdx)) {
    return next;
  }

  next[pos.tierIdx].roles[pos.roleIdx] = cleanNew;
  return normalizeRoleHierarchy(next);
}

export function removeRoleFromHierarchy(
  tiers: RoleHierarchyTier[],
  role: string,
): RoleHierarchyTier[] {
  const next = normalizeRoleHierarchy(tiers).map((t) => ({ ...t, roles: [...t.roles] }));
  const pos = findRolePosition(next, role);
  if (!pos) return next;
  next[pos.tierIdx].roles.splice(pos.roleIdx, 1);
  return normalizeRoleHierarchy(next);
}

/**
 * Groups organization members into the ordered role tiers + an unranked bucket.
 */
export function groupMembersByHierarchy(
  tiers: RoleHierarchyTier[],
  members: HierarchyMemberItem[],
): {
  groupedTiers: GroupedHierarchyTier[];
  unranked: HierarchyMemberItem[];
  unrankedRoleNames: string[];
} {
  const cleanTiers = normalizeRoleHierarchy(tiers);
  const roleLookup = new Map<string, { tierIdx: number; bucketIdx: number }>();

  const groupedTiers: GroupedHierarchyTier[] = cleanTiers.map((tier, tIdx) => ({
    tierId: tier.id,
    tierIndex: tIdx,
    label: tier.label,
    buckets: tier.roles.map((r, bIdx) => {
      roleLookup.set(r.toLowerCase(), { tierIdx: tIdx, bucketIdx: bIdx });
      return { role: r, members: [] };
    }),
  }));

  const unranked: HierarchyMemberItem[] = [];
  const unrankedRoleSet = new Set<string>();

  for (const m of members) {
    const cleanRole = (m.role ?? '').trim();
    const hit = cleanRole ? roleLookup.get(cleanRole.toLowerCase()) : undefined;
    if (hit) {
      groupedTiers[hit.tierIdx].buckets[hit.bucketIdx].members.push(m);
    } else {
      unranked.push(m);
      if (cleanRole) unrankedRoleSet.add(cleanRole);
    }
  }

  return {
    groupedTiers,
    unranked,
    unrankedRoleNames: Array.from(unrankedRoleSet).sort((a, b) => a.localeCompare(b)),
  };
}

/* ==================== DETERMINISTIC SVG ORG CHART LAYOUT ==================== */

export type OrgChartOrientation = 'top-down' | 'left-right';

export interface OrgChartNode {
  id: string;
  kind: 'root' | 'role' | 'unranked' | 'subgroup';
  title: string;
  subtitle?: string;
  tierIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  members: HierarchyMemberItem[];
  subGroupEntryId?: string;
  accentColor?: string;
}

export interface OrgChartEdge {
  id: string;
  d: string;
  dashed?: boolean;
}

export interface OrgChartLayout {
  width: number;
  height: number;
  orientation: OrgChartOrientation;
  nodes: OrgChartNode[];
  edges: OrgChartEdge[];
}

function estimateRoleCardHeight(memberCount: number): number {
  const visible = Math.min(memberCount, 6);
  const extraRow = memberCount > 6 ? 1 : 0;
  return 44 + Math.max(1, visible + extraRow) * 26 + 10;
}

/**
 * Pure deterministic, zero-overlap Org Chart / Hierarchy Mindmap layout engine.
 * Supports both 'top-down' (desktop default) and 'left-right' (narrow mobile friendly)
 * orientations, peer-rank rows, unranked bucket, and sub-group branch nodes.
 */
export function computeOrgChartLayout(params: {
  orgId: string;
  orgName: string;
  orgColor: string;
  tiers: RoleHierarchyTier[];
  members: HierarchyMemberItem[];
  subGroups?: HierarchySubGroupItem[];
  orientation?: OrgChartOrientation;
  hideEmptyRoles?: boolean;
}): OrgChartLayout {
  const {
    orgId,
    orgName,
    orgColor,
    tiers,
    members,
    subGroups = [],
    orientation = 'top-down',
    hideEmptyRoles = false,
  } = params;

  const { groupedTiers, unranked } = groupMembersByHierarchy(tiers, members);

  // Build rank levels (each level holds 1+ peer role cards)
  type RawLevel = {
    tierIndex: number;
    cards: Array<{
      id: string;
      kind: 'role' | 'unranked' | 'subgroup';
      title: string;
      subtitle?: string;
      members: HierarchyMemberItem[];
      subGroupEntryId?: string;
      accentColor?: string;
    }>;
  };

  const levels: RawLevel[] = [];
  for (const gt of groupedTiers) {
    const cards = gt.buckets
      .filter((b) => !hideEmptyRoles || b.members.length > 0)
      .map((b) => ({
        id: `role_${gt.tierId}_${b.role}`,
        kind: 'role' as const,
        title: b.role,
        subtitle: `Tier ${gt.tierIndex + 1}`,
        members: b.members,
        accentColor: orgColor,
      }));
    if (cards.length > 0) {
      levels.push({ tierIndex: gt.tierIndex, cards });
    }
  }

  if (unranked.length > 0) {
    levels.push({
      tierIndex: levels.length,
      cards: [
        {
          id: 'role_unranked',
          kind: 'unranked',
          title: 'Other / Unranked',
          subtitle: `${unranked.length} member${unranked.length === 1 ? '' : 's'}`,
          members: unranked,
        },
      ],
    });
  }

  if (subGroups.length > 0) {
    levels.push({
      tierIndex: levels.length,
      cards: subGroups.map((sg) => ({
        id: `subgroup_${sg.entryId}`,
        kind: 'subgroup',
        title: sg.name,
        subtitle: `Sub-group · ${sg.memberCount}`,
        members: [],
        subGroupEntryId: sg.entryId,
        accentColor: sg.color,
      })),
    });
  }

  const PAD = 28;
  const CARD_W = 204;
  const ROOT_W = 228;
  const ROOT_H = 58;
  const GAP_X = 24;
  const GAP_Y = 44;

  const nodes: OrgChartNode[] = [];
  const edges: OrgChartEdge[] = [];

  if (orientation === 'top-down') {
    const levelWidths = levels.map(
      (lvl) => lvl.cards.length * CARD_W + Math.max(0, lvl.cards.length - 1) * GAP_X,
    );
    const maxContentW = Math.max(ROOT_W, ...levelWidths, 320);
    const totalW = maxContentW + PAD * 2;
    const centerX = totalW / 2;

    const rootNode: OrgChartNode = {
      id: `root_${orgId}`,
      kind: 'root',
      title: orgName,
      subtitle: `${members.length} active member${members.length === 1 ? '' : 's'}`,
      x: centerX - ROOT_W / 2,
      y: PAD,
      width: ROOT_W,
      height: ROOT_H,
      members: [],
      accentColor: orgColor,
    };
    nodes.push(rootNode);

    let cursorY = PAD + ROOT_H + GAP_Y;
    let prevRowAnchorNodes: OrgChartNode[] = [rootNode];

    levels.forEach((lvl, lvlIdx) => {
      const rowW = lvl.cards.length * CARD_W + Math.max(0, lvl.cards.length - 1) * GAP_X;
      const startX = centerX - rowW / 2;
      const rowNodes: OrgChartNode[] = [];
      let rowMaxH = 0;

      lvl.cards.forEach((card, cIdx) => {
        const h = card.kind === 'subgroup' ? 56 : estimateRoleCardHeight(card.members.length);
        rowMaxH = Math.max(rowMaxH, h);
        const node: OrgChartNode = {
          id: card.id,
          kind: card.kind,
          title: card.title,
          subtitle: card.subtitle,
          tierIndex: lvl.tierIndex,
          x: startX + cIdx * (CARD_W + GAP_X),
          y: cursorY,
          width: CARD_W,
          height: h,
          members: card.members,
          subGroupEntryId: card.subGroupEntryId,
          accentColor: card.accentColor,
        };
        rowNodes.push(node);
        nodes.push(node);
      });

      // Draw crisp orthogonal bus connector from previous tier down to this tier
      const prevBottomY = Math.max(...prevRowAnchorNodes.map((n) => n.y + n.height));
      const midY = prevBottomY + (cursorY - prevBottomY) / 2;
      const isSubgroupRow = lvl.cards.every((c) => c.kind === 'subgroup');

      // Vertical drops from previous row centers to bus
      const parentXs = prevRowAnchorNodes.map((n) => n.x + n.width / 2);
      const childXs = rowNodes.map((n) => n.x + n.width / 2);
      const minX = Math.min(...parentXs, ...childXs);
      const maxX = Math.max(...parentXs, ...childXs);

      prevRowAnchorNodes.forEach((pn, pIdx) => {
        const px = pn.x + pn.width / 2;
        const py = pn.y + pn.height;
        edges.push({
          id: `e_p_${lvlIdx}_${pIdx}`,
          d: `M ${px} ${py} L ${px} ${midY}`,
          dashed: isSubgroupRow,
        });
      });

      if (maxX > minX) {
        edges.push({
          id: `e_bus_${lvlIdx}`,
          d: `M ${minX} ${midY} L ${maxX} ${midY}`,
          dashed: isSubgroupRow,
        });
      }

      rowNodes.forEach((cn, cIdx) => {
        const cx = cn.x + cn.width / 2;
        edges.push({
          id: `e_c_${lvlIdx}_${cIdx}`,
          d: `M ${cx} ${midY} L ${cx} ${cn.y}`,
          dashed: isSubgroupRow,
        });
      });

      cursorY += rowMaxH + GAP_Y;
      prevRowAnchorNodes = rowNodes;
    });

    const totalH = Math.max(cursorY - GAP_Y + PAD, ROOT_H + PAD * 2);
    return { width: totalW, height: totalH, orientation, nodes, edges };
  }

  // Left-to-Right orientation (ideal for narrow mobile screens & wide hierarchies)
  const COL_GAP = 48;
  const ROW_GAP = 18;
  const colHeights = levels.map((lvl) => {
    let sum = 0;
    lvl.cards.forEach((card, idx) => {
      sum += card.kind === 'subgroup' ? 56 : estimateRoleCardHeight(card.members.length);
      if (idx > 0) sum += ROW_GAP;
    });
    return sum;
  });

  const maxColH = Math.max(ROOT_H, ...colHeights, 220);
  const totalH = maxColH + PAD * 2;
  const centerY = totalH / 2;

  const rootNode: OrgChartNode = {
    id: `root_${orgId}`,
    kind: 'root',
    title: orgName,
    subtitle: `${members.length} active member${members.length === 1 ? '' : 's'}`,
    x: PAD,
    y: centerY - ROOT_H / 2,
    width: ROOT_W,
    height: ROOT_H,
    members: [],
    accentColor: orgColor,
  };
  nodes.push(rootNode);

  let cursorX = PAD + ROOT_W + COL_GAP;
  let prevColNodes: OrgChartNode[] = [rootNode];

  levels.forEach((lvl, lvlIdx) => {
    const colH = colHeights[lvlIdx];
    let cardY = centerY - colH / 2;
    const colNodes: OrgChartNode[] = [];

    lvl.cards.forEach((card) => {
      const h = card.kind === 'subgroup' ? 56 : estimateRoleCardHeight(card.members.length);
      const node: OrgChartNode = {
        id: card.id,
        kind: card.kind,
        title: card.title,
        subtitle: card.subtitle,
        tierIndex: lvl.tierIndex,
        x: cursorX,
        y: cardY,
        width: CARD_W,
        height: h,
        members: card.members,
        subGroupEntryId: card.subGroupEntryId,
        accentColor: card.accentColor,
      };
      colNodes.push(node);
      nodes.push(node);
      cardY += h + ROW_GAP;
    });

    const prevRightX = Math.max(...prevColNodes.map((n) => n.x + n.width));
    const midX = prevRightX + (cursorX - prevRightX) / 2;
    const isSubgroupCol = lvl.cards.every((c) => c.kind === 'subgroup');

    const parentYs = prevColNodes.map((n) => n.y + n.height / 2);
    const childYs = colNodes.map((n) => n.y + n.height / 2);
    const minY = Math.min(...parentYs, ...childYs);
    const maxY = Math.max(...parentYs, ...childYs);

    prevColNodes.forEach((pn, pIdx) => {
      const py = pn.y + pn.height / 2;
      edges.push({
        id: `e_lr_p_${lvlIdx}_${pIdx}`,
        d: `M ${pn.x + pn.width} ${py} L ${midX} ${py}`,
        dashed: isSubgroupCol,
      });
    });

    if (maxY > minY) {
      edges.push({
        id: `e_lr_bus_${lvlIdx}`,
        d: `M ${midX} ${minY} L ${midX} ${maxY}`,
        dashed: isSubgroupCol,
      });
    }

    colNodes.forEach((cn, cIdx) => {
      const cy = cn.y + cn.height / 2;
      edges.push({
        id: `e_lr_c_${lvlIdx}_${cIdx}`,
        d: `M ${midX} ${cy} L ${cn.x} ${cy}`,
        dashed: isSubgroupCol,
      });
    });

    cursorX += CARD_W + COL_GAP;
    prevColNodes = colNodes;
  });

  const totalW = Math.max(cursorX - COL_GAP + PAD, ROOT_W + PAD * 2);
  return { width: totalW, height: totalH, orientation, nodes, edges };
}
