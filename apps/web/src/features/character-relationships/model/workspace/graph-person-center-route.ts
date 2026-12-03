import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphNeighborRole } from "./graph-neighbor-role";
import type { GraphPairSemantics } from "./graph-person-semantics";
import type { PersonPredecessors } from "./graph-person-skeleton";
import type { GraphPresentationCharacter } from "./graph-workspace-presentation";

import { toGraphConnectionId } from "./graph-connections";
import { toGraphNeighborRoles } from "./graph-neighbor-role";
import { toGraphPairEdges } from "./graph-person-semantics";

export type GraphPersonRouteLink = {
  connectionId: string;
  fromId: string;
  toId: string;
};

export type GraphPersonRouteStep = {
  isRoot: boolean;
  link: Nullable<GraphPersonRouteStepLink>;
  node: CharacterGraphNodeView;
};

export type GraphPersonRouteStepLink = {
  connectionId: string;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
  target: CharacterGraphNodeView;
};

export function toGraphPersonCenterRoute({
  characterId,
  connections,
  predecessorById,
  rootId,
}: {
  characterId: string;
  connections: readonly Pick<GraphConnection, "id" | "sourceId" | "targetId">[];
  predecessorById: PersonPredecessors;
  rootId: string;
}): readonly GraphPersonRouteLink[] {
  const connectionIdByPair = new Map(
    connections.map(
      (connection) =>
        [toGraphConnectionId(connection.sourceId, connection.targetId), connection.id] as const,
    ),
  );
  const visited = new Set([characterId]);
  const links: GraphPersonRouteLink[] = [];
  let fromId = characterId;
  while (fromId !== rootId) {
    const toId = predecessorById.get(fromId);
    if (toId === undefined || visited.has(toId)) return [];
    const connectionId = connectionIdByPair.get(toGraphConnectionId(fromId, toId));
    if (connectionId === undefined) return [];
    links.push({ connectionId, fromId, toId });
    visited.add(toId);
    fromId = toId;
  }
  return links;
}

export function toGraphPersonRouteSteps({
  characters,
  connections,
  edges,
  links,
  semantics,
}: {
  characters: ReadonlyMap<string, GraphPresentationCharacter>;
  connections: readonly GraphConnection[];
  edges: readonly CharacterGraphEdgeView[];
  links: readonly GraphPersonRouteLink[];
  semantics: ReadonlyMap<string, GraphPairSemantics>;
}): Nullable<GraphPersonRouteStep[]> {
  const [first] = links;
  if (first === undefined) return null;
  const connectionById = new Map(
    connections.map((connection) => [connection.id, connection] as const),
  );
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  const steps: GraphPersonRouteStep[] = [];
  for (const [index, id] of [first.fromId, ...links.map((link) => link.toId)].entries()) {
    const character = characters.get(id);
    if (character === undefined) return null;
    const link = links[index];
    if (link === undefined) {
      steps.push({ isRoot: character.isRoot, link: null, node: character.node });
      continue;
    }
    const connection = connectionById.get(link.connectionId);
    const pair = semantics.get(link.connectionId);
    const target = characters.get(link.toId)?.node;
    if (connection === undefined || pair === undefined || target === undefined) return null;
    steps.push({
      isRoot: character.isRoot,
      link: {
        connectionId: link.connectionId,
        roles: toGraphNeighborRoles({
          edges: toGraphPairEdges({ connection, edgeById }),
          selectedId: link.fromId,
        }),
        semantics: pair,
        target,
      },
      node: character.node,
    });
  }
  return steps;
}
