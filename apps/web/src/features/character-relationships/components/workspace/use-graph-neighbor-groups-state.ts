"use client";

import { useState } from "react";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type {
  GraphNeighborGroupShape,
  GraphNeighborGroupsSnapshot,
} from "../../model/workspace/graph-neighbor-group-state";

import {
  toGraphNeighborGroupsRetracked,
  toGraphNeighborGroupsTracked,
  toGraphNeighborQuerySnapshot,
  toGraphNeighborToggledSnapshot,
} from "../../model/workspace/graph-neighbor-group-state";

export type GraphNeighborGroupsState = {
  collapseAll: () => void;
  expandAll: () => void;
  setGroupOpen: (input: { groupId: GraphNeighborGroupId; isOpen: boolean }) => void;
  setQuery: (input: { matchingIds: readonly GraphNeighborGroupId[]; query: string }) => void;
  snapshot: GraphNeighborGroupsSnapshot;
};

export type GraphNeighborGroupsStateOptions = {
  groups: readonly GraphNeighborGroupShape<unknown>[];
  initialSnapshot?: GraphNeighborGroupsSnapshot;
  onSnapshotChange?: (snapshot: GraphNeighborGroupsSnapshot) => void;
};

export function useGraphNeighborGroupsState({
  groups,
  initialSnapshot,
  onSnapshotChange,
}: GraphNeighborGroupsStateOptions): GraphNeighborGroupsState {
  const [tracked, setTracked] = useState(() =>
    toGraphNeighborGroupsTracked({ groups, snapshot: initialSnapshot ?? null }),
  );
  const current = toGraphNeighborGroupsRetracked({ groups, tracked });
  if (current !== tracked) setTracked(current);
  const { snapshot } = current;

  function commit(next: GraphNeighborGroupsSnapshot) {
    setTracked({ ...current, snapshot: next });
    onSnapshotChange?.(next);
  }

  return {
    collapseAll: () => commit({ ...snapshot, expanded: [] }),
    expandAll: () => commit({ ...snapshot, expanded: groups.map((group) => group.id) }),
    setGroupOpen: ({ groupId, isOpen }) =>
      commit(toGraphNeighborToggledSnapshot({ groupId, isOpen, snapshot })),
    setQuery: ({ matchingIds, query }) =>
      commit(toGraphNeighborQuerySnapshot({ matchingIds, query, snapshot })),
    snapshot,
  };
}
