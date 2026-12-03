import {
  type CharacterGraphEdgeView,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type RelationshipType,
} from "@app/shared";

import { isMaskedGraphEdge } from "./graph-person-semantics";

export type GraphNeighborRole =
  { kind: "hidden" } | { kind: "label"; text: string } | { kind: "type"; type: RelationshipType };

export function toGraphNeighborRoles({
  edges,
  selectedId,
}: {
  edges: readonly CharacterGraphEdgeView[];
  selectedId: string;
}): GraphNeighborRole[] {
  return edges.map((edge) => toGraphNeighborRole({ edge, selectedId }));
}

function toGraphNeighborRole({
  edge,
  selectedId,
}: {
  edge: CharacterGraphEdgeView;
  selectedId: string;
}): GraphNeighborRole {
  const { type } = edge;
  if (isMaskedGraphEdge(edge) || type === null) return { kind: "hidden" };
  const neighborIsSource = edge.target === selectedId;
  const text = (neighborIsSource ? edge.sourceLabel : edge.targetLabel)?.trim() ?? "";
  if (text !== "") return { kind: "label", text };
  if (neighborIsSource || !isCatalogRelationshipType(type)) return { kind: "type", type };
  return { kind: "type", type: getInverseRelationshipType(type) ?? type };
}
