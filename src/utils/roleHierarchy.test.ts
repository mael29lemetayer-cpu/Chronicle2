import test from 'node:test';
import assert from 'node:assert/strict';
import type { Entry, Kind, RoleHierarchyTier } from '../types/chronicle';
import {
  addRoleToHierarchy,
  computeOrgChartLayout,
  duplicateRoleInHierarchy,
  getEffectiveRoleHierarchy,
  groupMembersByHierarchy,
  mergeRoleWithTierAbove,
  moveRoleDown,
  moveRoleUp,
  removeRoleFromHierarchy,
  renameRoleInHierarchy,
  splitRoleToOwnTier,
} from './roleHierarchy';

const baseTiers: RoleHierarchyTier[] = [
  { id: 't1', roles: ['Commander'] },
  { id: 't2', roles: ['Officer', 'Sergeant'] },
  { id: 't3', roles: ['Sniper'] },
];

test('strictly gates role hierarchy to Kinds with isGroup checked', () => {
  const nonGroupKind = { id: 'k1', isGroup: false, defaultRoleHierarchy: baseTiers } as unknown as Kind;
  const groupKind = { id: 'k2', isGroup: true, defaultRoleHierarchy: baseTiers } as unknown as Kind;
  const orgEntry = { id: 'e1', roleHierarchy: null } as unknown as Entry;
  const customOrgEntry = {
    id: 'e2',
    roleHierarchy: [{ id: 'c1', roles: ['Boss'] }],
  } as unknown as Entry;

  // Non-group always disabled even if data existed
  const resNonGroup = getEffectiveRoleHierarchy(nonGroupKind, customOrgEntry);
  assert.equal(resNonGroup.isEnabled, false);
  assert.deepEqual(resNonGroup.tiers, []);

  // Group inherits Kind default
  const resInherit = getEffectiveRoleHierarchy(groupKind, orgEntry);
  assert.equal(resInherit.isEnabled, true);
  assert.equal(resInherit.isCustomOverride, false);
  assert.equal(resInherit.tiers.length, 3);

  // Group overrides with custom ladder
  const resCustom = getEffectiveRoleHierarchy(groupKind, customOrgEntry);
  assert.equal(resCustom.isEnabled, true);
  assert.equal(resCustom.isCustomOverride, true);
  assert.deepEqual(resCustom.tiers.map((t) => t.roles), [['Boss']]);
});

test('supports moving roles up/down, placing on same peer line, splitting, duplicating, renaming, removing', () => {
  // Move Sniper up swaps with Tier 2
  const up1 = moveRoleUp(baseTiers, 'Sniper');
  assert.deepEqual(up1.map((t) => t.roles), [['Commander'], ['Sniper'], ['Officer', 'Sergeant']]);

  // Merge Sniper onto same line as Commander
  const merged = mergeRoleWithTierAbove(up1, 'Sniper');
  assert.deepEqual(merged.map((t) => t.roles), [['Commander', 'Sniper'], ['Officer', 'Sergeant']]);

  // Split Sniper back to its own tier below Commander
  const split = splitRoleToOwnTier(merged, 'Sniper');
  assert.deepEqual(split.map((t) => t.roles), [['Commander'], ['Sniper'], ['Officer', 'Sergeant']]);

  // Move Commander down swaps with Sniper
  const down1 = moveRoleDown(split, 'Commander');
  assert.deepEqual(down1.map((t) => t.roles), [['Sniper'], ['Commander'], ['Officer', 'Sergeant']]);

  // Duplicate Officer creates Officer 2 on same peer line
  const dup = duplicateRoleInHierarchy(baseTiers, 'Officer');
  assert.equal(dup.createdRole, 'Officer 2');
  assert.deepEqual(dup.tiers[1].roles, ['Officer', 'Officer 2', 'Sergeant']);

  // Rename & remove & add
  const renamed = renameRoleInHierarchy(dup.tiers, 'Officer 2', 'Lieutenant');
  assert.deepEqual(renamed[1].roles, ['Officer', 'Lieutenant', 'Sergeant']);

  const added = addRoleToHierarchy(renamed, 'Scout');
  assert.deepEqual(added[added.length - 1].roles, ['Scout']);

  const removed = removeRoleFromHierarchy(added, 'Lieutenant');
  assert.deepEqual(removed[1].roles, ['Officer', 'Sergeant']);
});

test('groups members by hierarchy tiers and computes non-overlapping top-down and left-right Org Chart layouts', () => {
  const members = [
    { entryId: 'm1', name: 'Tsurumi', kindColor: '#111', kindSigil: '@', role: 'Commander' },
    { entryId: 'm2', name: 'Koito', kindColor: '#111', kindSigil: '@', role: 'Officer' },
    { entryId: 'm3', name: 'Tsukishima', kindColor: '#111', kindSigil: '@', role: 'Sergeant' },
    { entryId: 'm4', name: 'Ogata', kindColor: '#111', kindSigil: '@', role: 'Sniper' },
    { entryId: 'm5', name: 'Edogai', kindColor: '#111', kindSigil: '@', role: 'Taxidermist' },
  ];

  const grouped = groupMembersByHierarchy(baseTiers, members);
  assert.equal(grouped.groupedTiers.length, 3);
  assert.equal(grouped.groupedTiers[1].buckets.length, 2); // Officer & Sergeant on same tier
  assert.equal(grouped.unranked.length, 1);
  assert.deepEqual(grouped.unrankedRoleNames, ['Taxidermist']);

  for (const orientation of ['top-down', 'left-right'] as const) {
    const layout = computeOrgChartLayout({
      orgId: 'org_7th',
      orgName: '7th Division',
      orgColor: '#DC2626',
      tiers: baseTiers,
      members,
      subGroups: [{ entryId: 'sg1', name: 'Recon Squad', color: '#2563EB', memberCount: 3 }],
      orientation,
    });

    assert.ok(layout.width > 300);
    assert.ok(layout.height > 200);
    assert.ok(layout.edges.length > 0);
    // Root + 4 role cards + 1 unranked + 1 subgroup = 7 nodes
    assert.equal(layout.nodes.length, 7);

    // Verify pairwise zero overlap between all nodes
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const separated =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        assert.equal(
          separated,
          true,
          `Overlap detected in ${orientation} between ${a.id} and ${b.id}`,
        );
      }
    }
  }
});
