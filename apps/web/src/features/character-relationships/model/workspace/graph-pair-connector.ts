import type { CharacterGraphEdgeView } from "@app/shared";

import { isMaskedGraphEdge } from "./graph-person-semantics";

export type GraphPairConnector =
  | { kind: "directed"; sourceId: string; targetId: string }
  | { kind: "neutral" }
  | { kind: "symmetric" };

const NEUTRAL_CONNECTOR: GraphPairConnector = { kind: "neutral" };

export function toGraphPairConnector(edges: readonly CharacterGraphEdgeView[]): GraphPairConnector {
  const [first, ...rest] = edges.map(toEdgeConnector);
  if (first === undefined) return NEUTRAL_CONNECTOR;
  return rest.every((connector) => isSameConnector({ left: first, right: connector }))
    ? first
    : NEUTRAL_CONNECTOR;
}

function isSameConnector({
  left,
  right,
}: {
  left: GraphPairConnector;
  right: GraphPairConnector;
}): boolean {
  if (left.kind === "directed" && right.kind === "directed") {
    return left.sourceId === right.sourceId && left.targetId === right.targetId;
  }
  return left.kind === right.kind;
}

function toEdgeConnector(edge: CharacterGraphEdgeView): GraphPairConnector {
  if (isMaskedGraphEdge(edge) || edge.directionality === null) return NEUTRAL_CONNECTOR;
  if (edge.directionality === "symmetric") return { kind: "symmetric" };
  return { kind: "directed", sourceId: edge.source, targetId: edge.target };
}
