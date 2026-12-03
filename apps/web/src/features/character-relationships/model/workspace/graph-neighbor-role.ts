import {
  type CharacterGraphEdgeView,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type Nullable,
  type RelationshipCategory,
  type RelationshipType,
} from "@app/shared";

import { isMaskedGraphEdge } from "./graph-person-semantics";

export type GraphNeighborRole =
  | { category: RelationshipCategory; kind: "label"; text: string }
  | { category: RelationshipCategory; kind: "type"; type: RelationshipType }
  | { kind: "hidden" };

export function toGraphNeighborManualLabel({
  edge,
  selectedId,
}: {
  edge: CharacterGraphEdgeView;
  selectedId: string;
}): Nullable<string> {
  if (isMaskedGraphEdge(edge)) return null;
  const text = (edge.target === selectedId ? edge.sourceLabel : edge.targetLabel)?.trim() ?? "";
  return text === "" ? null : text;
}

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
  const { category, type } = edge;
  if (isMaskedGraphEdge(edge) || type === null || category === null) return { kind: "hidden" };
  const text = toGraphNeighborManualLabel({ edge, selectedId });
  if (text !== null) return { category, kind: "label", text };
  const neighborIsSource = edge.target === selectedId;
  if (neighborIsSource || !isCatalogRelationshipType(type)) return { category, kind: "type", type };
  return { category, kind: "type", type: getInverseRelationshipType(type) ?? type };
}
