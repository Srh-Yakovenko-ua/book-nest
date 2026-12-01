import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

import { RelationshipCategorySchema } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphPairTone } from "./graph-person-semantics";

import { isMaskedGraphEdge, toGraphPairSemantics } from "./graph-person-semantics";

export type GraphPairStroke = { arrowTowardId: Nullable<string>; key: string; tone: GraphPairTone };

export const GRAPH_PERSON_STROKES = { maxPerPair: 4 } as const;

type RankedStroke = { rank: number; stroke: GraphPairStroke };

export function toGraphPairStrokes({
  connection,
  edgeById,
}: {
  connection: GraphConnection;
  edgeById: ReadonlyMap<string, CharacterGraphEdgeView>;
}): GraphPairStroke[] {
  const edges = connection.edgeIds.flatMap((id) => {
    const edge = edgeById.get(id);
    return edge === undefined ? [] : [edge];
  });
  if (edges.length === 0 || edges.length > GRAPH_PERSON_STROKES.maxPerPair) {
    return [toFallbackStroke({ connection, edgeById })];
  }
  return edges
    .map(toRankedStroke)
    .sort(
      (left, right) => left.rank - right.rank || left.stroke.key.localeCompare(right.stroke.key),
    )
    .map(({ stroke }) => stroke);
}

export function toGraphPairStrokesById({
  connections,
  edges,
}: {
  connections: readonly GraphConnection[];
  edges: readonly CharacterGraphEdgeView[];
}): ReadonlyMap<string, GraphPairStroke[]> {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge] as const));
  return new Map(
    connections.map(
      (connection) => [connection.id, toGraphPairStrokes({ connection, edgeById })] as const,
    ),
  );
}

function toFallbackStroke({
  connection,
  edgeById,
}: {
  connection: GraphConnection;
  edgeById: ReadonlyMap<string, CharacterGraphEdgeView>;
}): GraphPairStroke {
  const { tone } = toGraphPairSemantics({ connection, edgeById });
  const { direction } = connection;
  return {
    arrowTowardId: direction.kind === "directed" && tone !== "masked" ? direction.targetId : null,
    key: connection.id,
    tone,
  };
}

function toRankedStroke(edge: CharacterGraphEdgeView): RankedStroke {
  const category = isMaskedGraphEdge(edge) ? null : edge.category;
  if (category === null) {
    return {
      rank: RelationshipCategorySchema.options.length,
      stroke: { arrowTowardId: null, key: edge.id, tone: "masked" },
    };
  }
  return {
    rank: RelationshipCategorySchema.options.indexOf(category),
    stroke: {
      arrowTowardId: edge.directionality === "directed" ? edge.target : null,
      key: edge.id,
      tone: category,
    },
  };
}
