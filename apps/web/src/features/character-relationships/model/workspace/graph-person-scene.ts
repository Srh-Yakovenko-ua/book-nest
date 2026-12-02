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

export type PersonLayoutScene = {
  edges: CharacterGraphEdgeView[];
  hopById: ReadonlyMap<string, number>;
  nodes: CharacterGraphNodeView[];
  rootId: string;
};

export type PersonScene = PersonLayoutScene & {
  branchById: ReadonlyMap<string, PersonBranch>;
  overSoftLimit: boolean;
};

type PersonSceneInput = {
  edges: readonly CharacterGraphEdgeView[];
  nodes: readonly CharacterGraphNodeView[];
  rootId: string;
};

type PersonVisibleFrame = PersonLayoutScene & {
  successorsById: ReadonlyMap<string, readonly string[]>;
  visible: ReadonlySet<string>;
  visibleIds: readonly string[];
};

export const EMPTY_PERSON_EXPANSION: PersonExpansion = {
  branches: new Map(),
};

export function buildPersonLayoutScene(input: PersonSceneInput): Nullable<PersonLayoutScene> {
  const frame = toPersonVisibleFrame({ ...input, collapsedIds: new Set<string>() });
  if (frame === null) return null;
  return { edges: frame.edges, hopById: frame.hopById, nodes: frame.nodes, rootId: frame.rootId };
}

export function buildPersonScene({
  expansion,
  ...input
}: PersonSceneInput & { expansion: PersonExpansion }): Nullable<PersonScene> {
  const collapsedIds = toCollapsedIds(expansion);
  const frame = toPersonVisibleFrame({ ...input, collapsedIds });
  if (frame === null) return null;
  const { rootId, successorsById, visible } = frame;

  return {
    branchById: new Map(
      frame.visibleIds.flatMap((id): [string, PersonBranch][] => {
        if (id === rootId || (successorsById.get(id) ?? []).length === 0) return [];
        const state = collapsedIds.has(id) ? "collapsed" : "expanded";
        const size = toPersonBranchDelta({
          collapsedIds,
          nodeId: id,
          rootId,
          successorsById,
          visibleIds: visible,
        });
        return state === "expanded" && size === 0 ? [] : [[id, { size, state }]];
      }),
    ),
    edges: frame.edges,
    hopById: frame.hopById,
    nodes: frame.nodes,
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

export function toPersonBranchDelta({
  collapsedIds,
  nodeId,
  rootId,
  successorsById,
  visibleIds,
}: {
  collapsedIds: ReadonlySet<string>;
  nodeId: string;
  rootId: string;
  successorsById: ReadonlyMap<string, readonly string[]>;
  visibleIds: ReadonlySet<string>;
}): number {
  const isCollapsed = collapsedIds.has(nodeId);
  const toggled = new Set(collapsedIds);
  if (isCollapsed) toggled.delete(nodeId);
  else toggled.add(nodeId);
  const next = toPersonVisibleIds({ collapsedIds: toggled, rootId, successorsById });
  const [wider, narrower] = isCollapsed ? [next, visibleIds] : [visibleIds, next];
  return [...wider].filter((id) => !narrower.has(id)).length;
}

export function toPersonVisibleIds({
  collapsedIds,
  rootId,
  successorsById,
}: {
  collapsedIds: ReadonlySet<string>;
  rootId: string;
  successorsById: ReadonlyMap<string, readonly string[]>;
}): ReadonlySet<string> {
  const visible = new Set([rootId]);
  const queue = [rootId];
  for (const id of queue) {
    if (id !== rootId && collapsedIds.has(id)) continue;
    for (const successorId of successorsById.get(id) ?? []) {
      if (visible.has(successorId)) continue;
      visible.add(successorId);
      queue.push(successorId);
    }
  }
  return visible;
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

function toCollapsedIds(expansion: PersonExpansion): ReadonlySet<string> {
  return new Set(
    [...expansion.branches].flatMap(([id, state]) => (state === "collapsed" ? [id] : [])),
  );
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

function toPersonVisibleFrame({
  collapsedIds,
  edges,
  nodes,
  rootId,
}: PersonSceneInput & { collapsedIds: ReadonlySet<string> }): Nullable<PersonVisibleFrame> {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  if (!nodeById.has(rootId)) return null;
  const adjacency = toAdjacency(edges);
  const hopById = toHopDistances({ adjacency, rootId });
  const degreeById = toDegrees(edges);
  const compare = (left: string, right: string) =>
    comparePersonPriority({ degreeById, left, nodeById, right });
  const successorsById = toRingSuccessors({ adjacency, hopById });
  const visible = toPersonVisibleIds({ collapsedIds, rootId, successorsById });
  const visibleIds = [...visible].sort(
    (left, right) => (hopById.get(left) ?? 0) - (hopById.get(right) ?? 0) || compare(left, right),
  );
  return {
    edges: edges.filter((edge) => visible.has(edge.source) && visible.has(edge.target)),
    hopById,
    nodes: visibleIds
      .map((id) => nodeById.get(id))
      .filter((node): node is CharacterGraphNodeView => node !== undefined),
    rootId,
    successorsById,
    visible,
    visibleIds,
  };
}

function toRingSuccessors({
  adjacency,
  hopById,
}: {
  adjacency: ReadonlyMap<string, readonly string[]>;
  hopById: ReadonlyMap<string, number>;
}): ReadonlyMap<string, readonly string[]> {
  return new Map(
    [...hopById].map(([id, hop]) => [
      id,
      (adjacency.get(id) ?? []).filter((neighbor) => hopById.get(neighbor) === hop + 1),
    ]),
  );
}
