import { assertNever } from "@/lib/assert-never";

import type { GraphNeighborRole } from "./graph-neighbor-role";

import { GRAPH_NEIGHBOR_GROUPS, type GraphNeighborGroupId } from "./graph-neighbor-group-config";

export type GraphNeighborGroup<Item> = {
  id: GraphNeighborGroupId;
  members: readonly GraphNeighborGroupMember<Item>[];
};

export type GraphNeighborGroupMember<Item> = {
  item: Item;
  key: string;
  otherId: string;
  roles: readonly GraphNeighborRole[];
};

export type GraphNeighborStats = {
  characterCount: number;
  relationshipCount: number;
};

type GraphNeighborSource<Item> = {
  items: readonly Item[];
  otherIdOf: (item: Item) => string;
  rolesOf: (item: Item) => readonly GraphNeighborRole[];
};

type Neighbor<Item> = {
  groupIds: ReadonlySet<GraphNeighborGroupId>;
  item: Item;
  otherId: string;
  roles: readonly GraphNeighborRole[];
};

export function toGraphNeighborGroups<Item>({
  items,
  nameOf,
  otherIdOf,
  rolesOf,
}: GraphNeighborSource<Item> & { nameOf: (id: string) => string }): GraphNeighborGroup<Item>[] {
  const neighbors = toNeighbors({ items, otherIdOf, rolesOf });
  neighbors.sort(
    (left, right) =>
      nameOf(left.otherId).localeCompare(nameOf(right.otherId), undefined, {
        sensitivity: "base",
      }) || left.otherId.localeCompare(right.otherId),
  );
  return GRAPH_NEIGHBOR_GROUPS.order.flatMap((groupId): GraphNeighborGroup<Item>[] => {
    const members = neighbors
      .filter((neighbor) => neighbor.groupIds.has(groupId))
      .map((neighbor) => ({
        item: neighbor.item,
        key: `${groupId}:${neighbor.otherId}`,
        otherId: neighbor.otherId,
        roles: toMemberRoles({ groupId, roles: neighbor.roles }),
      }));
    return members.length === 0 ? [] : [{ id: groupId, members }];
  });
}

export function toGraphNeighborRoleGroupId(role: GraphNeighborRole): GraphNeighborGroupId {
  switch (role.kind) {
    case "diagnostic":
      return GRAPH_NEIGHBOR_GROUPS.diagnosticGroup;
    case "hidden":
      return GRAPH_NEIGHBOR_GROUPS.maskedGroup;
    case "visible":
      return (
        GRAPH_NEIGHBOR_GROUPS.familyTypeGroup[role.type] ??
        GRAPH_NEIGHBOR_GROUPS.categoryGroup[role.category]
      );
    default:
      return assertNever(role);
  }
}

export function toGraphNeighborStats<Item>({
  items,
  otherIdOf,
  rolesOf,
}: GraphNeighborSource<Item>): GraphNeighborStats {
  const edgeIds = items.flatMap((item) => rolesOf(item).map((role) => role.edgeId));
  return {
    characterCount: new Set(items.map((item) => otherIdOf(item))).size,
    relationshipCount: new Set(edgeIds).size,
  };
}

function toGroupRank(role: GraphNeighborRole): number {
  return GRAPH_NEIGHBOR_GROUPS.order.indexOf(toGraphNeighborRoleGroupId(role));
}

function toMemberRoles({
  groupId,
  roles,
}: {
  groupId: GraphNeighborGroupId;
  roles: readonly GraphNeighborRole[];
}): GraphNeighborRole[] {
  const isInGroup = (role: GraphNeighborRole) => toGraphNeighborRoleGroupId(role) === groupId;
  return [...roles].sort(
    (left, right) =>
      Number(isInGroup(right)) - Number(isInGroup(left)) ||
      toGroupRank(left) - toGroupRank(right) ||
      left.edgeId.localeCompare(right.edgeId),
  );
}

function toNeighbors<Item>({
  items,
  otherIdOf,
  rolesOf,
}: GraphNeighborSource<Item>): Neighbor<Item>[] {
  const byOtherId = new Map<string, { item: Item; roles: GraphNeighborRole[] }>();
  for (const item of items) {
    const otherId = otherIdOf(item);
    const current = byOtherId.get(otherId) ?? { item, roles: [] };
    const seenEdgeIds = new Set(current.roles.map((role) => role.edgeId));
    for (const role of rolesOf(item)) {
      if (seenEdgeIds.has(role.edgeId)) continue;
      seenEdgeIds.add(role.edgeId);
      current.roles.push(role);
    }
    byOtherId.set(otherId, current);
  }
  return [...byOtherId].map(([otherId, { item, roles }]) => ({
    groupIds: new Set(
      roles.length === 0
        ? [GRAPH_NEIGHBOR_GROUPS.maskedGroup]
        : roles.map((role) => toGraphNeighborRoleGroupId(role)),
    ),
    item,
    otherId,
    roles,
  }));
}
