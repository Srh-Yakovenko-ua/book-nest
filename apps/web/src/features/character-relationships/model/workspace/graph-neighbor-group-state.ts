import type { Nullable } from "@app/shared";

import type { GraphNeighborGroupId } from "./graph-neighbor-group-config";

import { normalizeGenealogyQuery } from "./graph-genealogy-navigation";

export type GraphNeighborGroupShape<Member> = {
  id: GraphNeighborGroupId;
  members: readonly Member[];
};

export type GraphNeighborGroupsSnapshot = {
  expanded: readonly GraphNeighborGroupId[];
  preSearchExpanded: Nullable<readonly GraphNeighborGroupId[]>;
  query: string;
};

export type GraphNeighborGroupsTracked = {
  groupsKey: string;
  isInitialized: boolean;
  snapshot: GraphNeighborGroupsSnapshot;
};

const NEIGHBOR_GROUP_STATE = {
  openAllUpToRows: 5,
} as const;

export function countGraphNeighborMembers(
  groups: readonly GraphNeighborGroupShape<{ otherId: string }>[],
): number {
  return new Set(groups.flatMap((group) => group.members.map((member) => member.otherId))).size;
}

export function filterGraphNeighborGroups<Member>({
  groupLabelOf,
  groups,
  query,
  textsOf,
}: {
  groupLabelOf: (groupId: GraphNeighborGroupId) => string;
  groups: readonly GraphNeighborGroupShape<Member>[];
  query: string;
  textsOf: (member: Member) => readonly string[];
}): readonly GraphNeighborGroupShape<Member>[] {
  const needle = normalizeGenealogyQuery(query);
  if (needle === "") return groups;
  const matches = (text: string) => normalizeGenealogyQuery(text).includes(needle);
  return groups.flatMap((group) => {
    if (matches(groupLabelOf(group.id))) return [group];
    const members = group.members.filter((member) => textsOf(member).some(matches));
    return members.length === 0 ? [] : [{ id: group.id, members }];
  });
}

export function isGraphNeighborSearchActive(query: string): boolean {
  return normalizeGenealogyQuery(query) !== "";
}

export function toDefaultGraphNeighborGroupsSnapshot(
  groups: readonly GraphNeighborGroupShape<unknown>[],
): GraphNeighborGroupsSnapshot {
  return { expanded: toDefaultExpandedGroups(groups), preSearchExpanded: null, query: "" };
}

export function toGraphNeighborGroupsRetracked({
  groups,
  tracked,
}: {
  groups: readonly GraphNeighborGroupShape<unknown>[];
  tracked: GraphNeighborGroupsTracked;
}): GraphNeighborGroupsTracked {
  const groupsKey = toGraphNeighborGroupsKey(groups);
  if (groupsKey === tracked.groupsKey) return tracked;
  if (!tracked.isInitialized) return toGraphNeighborGroupsTracked({ groups, snapshot: null });
  return {
    groupsKey,
    isInitialized: true,
    snapshot: toGraphNeighborReconciledSnapshot({ groups, snapshot: tracked.snapshot }),
  };
}

export function toGraphNeighborGroupsTracked({
  groups,
  snapshot,
}: {
  groups: readonly GraphNeighborGroupShape<unknown>[];
  snapshot: Nullable<GraphNeighborGroupsSnapshot>;
}): GraphNeighborGroupsTracked {
  return {
    groupsKey: toGraphNeighborGroupsKey(groups),
    isInitialized: snapshot !== null || groups.length > 0,
    snapshot:
      snapshot === null
        ? toDefaultGraphNeighborGroupsSnapshot(groups)
        : toGraphNeighborReconciledSnapshot({ groups, snapshot }),
  };
}

export function toGraphNeighborQuerySnapshot({
  matchingIds,
  query,
  snapshot,
}: {
  matchingIds: readonly GraphNeighborGroupId[];
  query: string;
  snapshot: GraphNeighborGroupsSnapshot;
}): GraphNeighborGroupsSnapshot {
  const browseExpanded = snapshot.preSearchExpanded ?? snapshot.expanded;
  if (!isGraphNeighborSearchActive(query)) {
    return { expanded: browseExpanded, preSearchExpanded: null, query };
  }
  return { expanded: matchingIds, preSearchExpanded: browseExpanded, query };
}

export function toGraphNeighborReconciledSnapshot({
  groups,
  snapshot,
}: {
  groups: readonly GraphNeighborGroupShape<unknown>[];
  snapshot: GraphNeighborGroupsSnapshot;
}): GraphNeighborGroupsSnapshot {
  const presentIds = new Set(groups.map((group) => group.id));
  const isPresent = (groupId: GraphNeighborGroupId) => presentIds.has(groupId);
  return {
    expanded: snapshot.expanded.filter(isPresent),
    preSearchExpanded: snapshot.preSearchExpanded?.filter(isPresent) ?? null,
    query: snapshot.query,
  };
}

export function toGraphNeighborToggledSnapshot({
  groupId,
  isOpen,
  snapshot,
}: {
  groupId: GraphNeighborGroupId;
  isOpen: boolean;
  snapshot: GraphNeighborGroupsSnapshot;
}): GraphNeighborGroupsSnapshot {
  const others = snapshot.expanded.filter((id) => id !== groupId);
  return { ...snapshot, expanded: isOpen ? [...others, groupId] : others };
}

function toDefaultExpandedGroups(
  groups: readonly GraphNeighborGroupShape<unknown>[],
): GraphNeighborGroupId[] {
  const rows = groups.reduce((total, group) => total + group.members.length, 0);
  if (groups.length === 1 || rows <= NEIGHBOR_GROUP_STATE.openAllUpToRows) {
    return groups.map((group) => group.id);
  }
  return groups.slice(0, 1).map((group) => group.id);
}

function toGraphNeighborGroupsKey(groups: readonly GraphNeighborGroupShape<unknown>[]): string {
  return groups.map((group) => group.id).join(" ");
}
