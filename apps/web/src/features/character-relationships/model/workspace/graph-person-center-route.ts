import type { GraphConnection } from "./graph-connections";
import type { PersonPredecessors } from "./graph-person-skeleton";

import { toGraphConnectionId } from "./graph-connections";

export type GraphPersonRouteLink = {
  connectionId: string;
  fromId: string;
  toId: string;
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
