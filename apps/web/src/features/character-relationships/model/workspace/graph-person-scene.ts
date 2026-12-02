import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";

import { BookCharacterImportanceSchema } from "@app/shared";

export const PERSON_SCENE_BUDGET = {
  softVisibleLimit: 60,
} as const;

export type PersonBranch = {
  size: number;
  state: PersonBranchState;
};

export type PersonBranchState = "collapsed" | "expanded";

export type PersonExpansion = {
  branches: ReadonlyMap<string, PersonBranchState>;
};

export type PersonScene = {
  branchById: ReadonlyMap<string, PersonBranch>;
  edges: CharacterGraphEdgeView[];
  hopById: ReadonlyMap<string, number>;
  nodes: CharacterGraphNodeView[];
  overSoftLimit: boolean;
  ownerById: ReadonlyMap<string, string>;
  rootId: string;
};

export const EMPTY_PERSON_EXPANSION: PersonExpansion = {
  branches: new Map(),
};

export function buildPersonScene({
  edges,
  expansion,
  nodes,
  rootId,
}: {
  edges: readonly CharacterGraphEdgeView[];
  expansion: PersonExpansion;
  nodes: readonly CharacterGraphNodeView[];
  rootId: string;
}): Nullable<PersonScene> {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  if (!nodeById.has(rootId)) return null;
  const adjacency = toAdjacency(edges);
  const hopById = toHopDistances({ adjacency, rootId });
  const degreeById = toDegrees(edges);
  const compare = (left: string, right: string) =>
    comparePersonPriority({ degreeById, left, nodeById, right });
  const ownerById = toOwners({ adjacency, compare, hopById });
  const childrenById = toOwnedChildren(ownerById);
  const isCollapsed = (id: string) => expansion.branches.get(id) === "collapsed";

  const visible = new Set<string>();
  const reveal = (id: string) => {
    visible.add(id);
    if (isCollapsed(id)) return;
    for (const childId of childrenById.get(id) ?? []) reveal(childId);
  };
  reveal(rootId);

  const branchSize = (id: string): number =>
    (childrenById.get(id) ?? []).reduce(
      (size, childId) => size + 1 + (isCollapsed(childId) ? 0 : branchSize(childId)),
      0,
    );
  const visibleIds = [...visible].sort(
    (left, right) => (hopById.get(left) ?? 0) - (hopById.get(right) ?? 0) || compare(left, right),
  );

  return {
    branchById: new Map(
      visibleIds.flatMap((id): [string, PersonBranch][] =>
        id === rootId || !childrenById.has(id)
          ? []
          : [[id, { size: branchSize(id), state: isCollapsed(id) ? "collapsed" : "expanded" }]],
      ),
    ),
    edges: edges.filter((edge) => visible.has(edge.source) && visible.has(edge.target)),
    hopById,
    nodes: visibleIds
      .map((id) => nodeById.get(id))
      .filter((node): node is CharacterGraphNodeView => node !== undefined),
    overSoftLimit: visible.size > PERSON_SCENE_BUDGET.softVisibleLimit,
    ownerById,
    rootId,
  };
}

export function comparePersonPriority({
  degreeById,
  left,
  nodeById,
  right,
}: {
  degreeById: ReadonlyMap<string, number>;
  left: string;
  nodeById: ReadonlyMap<string, CharacterGraphNodeView>;
  right: string;
}): number {
  const leftNode = nodeById.get(left);
  const rightNode = nodeById.get(right);
  return (
    importanceRank(leftNode) - importanceRank(rightNode) ||
    (degreeById.get(right) ?? 0) - (degreeById.get(left) ?? 0) ||
    (leftNode?.displayName ?? "").localeCompare(rightNode?.displayName ?? "") ||
    left.localeCompare(right)
  );
}

export function toAdjacency(
  edges: readonly CharacterGraphEdgeView[],
): ReadonlyMap<string, readonly string[]> {
  const adjacency = new Map<string, Set<string>>();
  const link = (from: string, to: string) => {
    const neighbors = adjacency.get(from) ?? new Set<string>();
    neighbors.add(to);
    adjacency.set(from, neighbors);
  };
  for (const edge of edges) {
    if (edge.source === edge.target) continue;
    link(edge.source, edge.target);
    link(edge.target, edge.source);
  }
  return new Map(
    [...adjacency.entries()].map(([id, neighbors]) => [id, [...neighbors].sort()] as const),
  );
}

export function toDegrees(edges: readonly CharacterGraphEdgeView[]): ReadonlyMap<string, number> {
  const degrees = new Map<string, number>();
  for (const edge of edges) {
    degrees.set(edge.source, (degrees.get(edge.source) ?? 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) ?? 0) + 1);
  }
  return degrees;
}

export function withPersonBranch({
  expansion,
  nodeId,
  state,
}: {
  expansion: PersonExpansion;
  nodeId: string;
  state: PersonBranchState;
}): PersonExpansion {
  return { ...expansion, branches: new Map(expansion.branches).set(nodeId, state) };
}

function importanceRank(node: CharacterGraphNodeView | undefined): number {
  const options = BookCharacterImportanceSchema.options;
  if (node?.importance === undefined || node.importance === null) return options.length;
  return options.indexOf(node.importance);
}

function toHopDistances({
  adjacency,
  rootId,
}: {
  adjacency: ReadonlyMap<string, readonly string[]>;
  rootId: string;
}): ReadonlyMap<string, number> {
  const hopById = new Map<string, number>([[rootId, 0]]);
  let frontier = [rootId];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      const hop = hopById.get(id) ?? 0;
      for (const neighbor of adjacency.get(id) ?? []) {
        if (hopById.has(neighbor)) continue;
        hopById.set(neighbor, hop + 1);
        next.push(neighbor);
      }
    }
    frontier = next;
  }
  return hopById;
}

function toOwnedChildren(
  ownerById: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly string[]> {
  const childrenById = new Map<string, string[]>();
  for (const [childId, ownerId] of ownerById) {
    childrenById.set(ownerId, [...(childrenById.get(ownerId) ?? []), childId]);
  }
  return childrenById;
}

function toOwners({
  adjacency,
  compare,
  hopById,
}: {
  adjacency: ReadonlyMap<string, readonly string[]>;
  compare: (left: string, right: string) => number;
  hopById: ReadonlyMap<string, number>;
}): ReadonlyMap<string, string> {
  const ownerById = new Map<string, string>();
  for (const [id, hop] of hopById) {
    const [ownerId] = (adjacency.get(id) ?? [])
      .filter((neighbor) => hopById.get(neighbor) === hop - 1)
      .sort(compare);
    if (ownerId !== undefined) ownerById.set(id, ownerId);
  }
  return ownerById;
}
