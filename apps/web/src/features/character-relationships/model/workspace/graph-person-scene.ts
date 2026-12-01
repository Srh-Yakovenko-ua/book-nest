import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";

import { BookCharacterImportanceSchema } from "@app/shared";

export const PERSON_SCENE_BUDGET = {
  softVisibleLimit: 60,
} as const;

export type PersonBranchState = "collapsed" | "expanded";

export type PersonExpansion = {
  branches: ReadonlyMap<string, PersonBranchState>;
};

export type PersonScene = {
  edges: CharacterGraphEdgeView[];
  expandableIds: ReadonlySet<string>;
  hopById: ReadonlyMap<string, number>;
  nodes: CharacterGraphNodeView[];
  overSoftLimit: boolean;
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

  const visible = new Set<string>([rootId]);
  const maxHop = Math.max(0, ...hopById.values());
  const isOpenParent = ({ hop, id }: { hop: number; id: string }) =>
    visible.has(id) && hopById.get(id) === hop - 1 && expansion.branches.get(id) !== "collapsed";

  for (let hop = 1; hop <= maxHop; hop += 1) {
    const ring = [...hopById]
      .filter(
        ([id, distance]) =>
          distance === hop &&
          (adjacency.get(id) ?? []).some((neighbor) => isOpenParent({ hop, id: neighbor })),
      )
      .map(([id]) => id)
      .sort(compare);
    for (const id of ring) visible.add(id);
  }

  const expandableIds = new Set(
    [...visible].filter((id) => {
      const hop = hopById.get(id) ?? 0;
      return (adjacency.get(id) ?? []).some(
        (neighbor) => hopById.get(neighbor) === hop + 1 && !visible.has(neighbor),
      );
    }),
  );

  return {
    edges: edges.filter((edge) => visible.has(edge.source) && visible.has(edge.target)),
    expandableIds,
    hopById,
    nodes: [...visible]
      .map((id) => nodeById.get(id))
      .filter((node): node is CharacterGraphNodeView => node !== undefined),
    overSoftLimit: visible.size > PERSON_SCENE_BUDGET.softVisibleLimit,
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
