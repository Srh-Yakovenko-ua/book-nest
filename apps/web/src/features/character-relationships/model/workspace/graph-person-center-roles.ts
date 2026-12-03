import type { CharacterGraphEdgeView } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphNeighborRole } from "./graph-neighbor-role";
import type { GraphPairSemantics } from "./graph-person-semantics";

import { toGraphNeighborRoles } from "./graph-neighbor-role";
import { toGraphPairEdges, toGraphPairSemanticsById } from "./graph-person-semantics";

export type GraphPersonCenterRoles = {
  roles: GraphNeighborRole[];
  semantics: GraphPairSemantics;
};

export function toGraphPersonCenterRoles({
  connections,
  edges,
  rootId,
}: {
  connections: readonly GraphConnection[];
  edges: readonly CharacterGraphEdgeView[];
  rootId: string;
}): ReadonlyMap<string, GraphPersonCenterRoles> {
  const centerConnections = connections.filter(
    (connection) => connection.sourceId === rootId || connection.targetId === rootId,
  );
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  const semanticsById = toGraphPairSemanticsById({ connections: centerConnections, edges });
  return new Map(
    centerConnections.flatMap((connection) => {
      const semantics = semanticsById.get(connection.id);
      const roles = toGraphNeighborRoles({
        edges: toGraphPairEdges({ connection, edgeById }),
        selectedId: rootId,
      });
      if (semantics === undefined || roles.every((role) => role.kind === "hidden")) return [];
      const otherId = connection.sourceId === rootId ? connection.targetId : connection.sourceId;
      return [[otherId, { roles, semantics }] as const];
    }),
  );
}
