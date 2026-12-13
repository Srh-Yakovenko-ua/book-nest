import type { CharacterBookExploreSummaryView } from "@app/shared";

import {
  CHARACTER_GRAPH_EDGE_LIMIT,
  CHARACTER_GRAPH_NODE_LIMIT,
  FAMILY_TREE_GENERATIONS,
} from "@app/shared";

import type { GraphEdgeSource, GraphNodeIdentity } from "./character-graph.js";
import type { RelationshipReaderContext } from "./relationship-reader-projection.js";

import { computeVisibleGraphEdges } from "./character-graph.js";
import { selectFamilyTreeEdges } from "./family-tree.js";

type ExploreGraphInput = {
  characterId: string;
  edges: GraphEdgeSource[];
  readerContext: RelationshipReaderContext;
};

export function computeExploreGraphFlags({
  characterId,
  edges,
  readerContext,
}: ExploreGraphInput): CharacterBookExploreSummaryView["graph"] {
  const nodes = collectEndpointNodes(edges);
  const visibleEdges = computeVisibleGraphEdges({
    categoryFilter: null,
    edges,
    mode: "all",
    nodes,
    readerContext,
    revealEdgeIds: new Set(),
    typeFilter: null,
  });
  const familyTree = selectFamilyTreeEdges({
    ancestors: FAMILY_TREE_GENERATIONS.default,
    descendants: FAMILY_TREE_GENERATIONS.default,
    edgeLimit: CHARACTER_GRAPH_EDGE_LIMIT,
    edges,
    focusCharacterId: characterId,
    nodeLimit: CHARACTER_GRAPH_NODE_LIMIT,
    nodes,
    readerContext,
  });
  return {
    canExploreFamilyTree: familyTree.keptEdges.length > 0,
    canExplorePerson: visibleEdges.some(
      (edge) => edge.source === characterId || edge.target === characterId,
    ),
  };
}

function collectEndpointNodes(edges: GraphEdgeSource[]): GraphNodeIdentity[] {
  const ids = new Set(edges.flatMap((edge) => [edge.sourceCharacterId, edge.targetCharacterId]));
  return [...ids].map((id) => ({ id }));
}
