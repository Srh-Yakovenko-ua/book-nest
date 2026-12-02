import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphPairTone } from "./graph-person-semantics";

import { toGraphPersonPairTone } from "./graph-person-semantics";

export type GraphPairStroke = { arrowTowardId: Nullable<string>; tone: GraphPairTone };

export function toGraphPairStroke({
  connection,
  edgeById,
}: {
  connection: GraphConnection;
  edgeById: ReadonlyMap<string, CharacterGraphEdgeView>;
}): GraphPairStroke {
  const edges = connection.edgeIds.flatMap((id) => {
    const edge = edgeById.get(id);
    return edge === undefined ? [] : [edge];
  });
  const tone = toGraphPersonPairTone({ connection, edges });
  const { direction } = connection;
  return {
    arrowTowardId: direction.kind === "directed" && tone !== "masked" ? direction.targetId : null,
    tone,
  };
}

export function toGraphPairStrokesById({
  connections,
  edges,
}: {
  connections: readonly GraphConnection[];
  edges: readonly CharacterGraphEdgeView[];
}): ReadonlyMap<string, GraphPairStroke> {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  return new Map(
    connections.map(
      (connection) => [connection.id, toGraphPairStroke({ connection, edgeById })] as const,
    ),
  );
}
