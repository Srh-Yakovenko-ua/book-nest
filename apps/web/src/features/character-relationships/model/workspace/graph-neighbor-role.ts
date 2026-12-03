import {
  type CharacterGraphEdgeView,
  getInverseRelationshipType,
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
  type Nullable,
  type RelationshipCategory,
  type RelationshipType,
} from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import { isMaskedGraphEdge } from "./graph-person-semantics";
import { TREE_SCENE, type TreeEdgeEntry } from "./graph-tree-scene";

export type GraphNeighborHiddenRole = { edgeId: string; kind: "hidden" };

export type GraphNeighborRole = GraphNeighborHiddenRole | GraphNeighborTypedRole;

export type GraphNeighborRoleDirection = "otherToSelected" | "selectedToOther" | "symmetric";

export type GraphNeighborTypedRole = {
  category: RelationshipCategory;
  direction: GraphNeighborRoleDirection;
  edgeId: string;
  kind: "diagnostic" | "visible";
  manualLabel: Nullable<string>;
  type: RelationshipType;
};

type NeighborPerspective = Pick<GraphNeighborTypedRole, "direction" | "type">;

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

export function toGraphNeighborRoleKey(role: GraphNeighborRole): string {
  if (role.kind === "hidden") return role.kind;
  return JSON.stringify([role.kind, role.type, role.direction, role.category, role.manualLabel]);
}

export function toGraphNeighborRoles({
  edges,
  selectedId,
}: {
  edges: readonly CharacterGraphEdgeView[];
  selectedId: string;
}): GraphNeighborRole[] {
  return edges.map((edge) => toEdgeRole({ edge, selectedId }));
}

export function toGraphNeighborTreeRole({
  entry,
  selectedId,
}: {
  entry: TreeEdgeEntry;
  selectedId: string;
}): GraphNeighborRole {
  switch (entry.kind) {
    case "auxiliary":
      return toEdgeRole({ edge: entry.edge, selectedId });
    case "conflict": {
      const role = toEdgeRole({ edge: entry.edge, selectedId });
      return role.kind === "hidden" ? role : { ...role, kind: "diagnostic" };
    }
    case "lineage": {
      const otherSide = entry.childId === selectedId ? "parent" : "child";
      return {
        category: "family",
        direction: "otherToSelected",
        edgeId: entry.edge.id,
        kind: "visible",
        manualLabel: toGraphNeighborManualLabel({ edge: entry.edge, selectedId }),
        type: TREE_SCENE.lineageRoleTypes[entry.lineageKind][otherSide],
      };
    }
    default:
      return assertNever(entry);
  }
}

function toEdgeRole({
  edge,
  selectedId,
}: {
  edge: CharacterGraphEdgeView;
  selectedId: string;
}): GraphNeighborRole {
  const { category, type } = edge;
  if (isMaskedGraphEdge(edge) || type === null || category === null) {
    return { edgeId: edge.id, kind: "hidden" };
  }
  return {
    ...toNeighborPerspective({ edge, selectedId, type }),
    category,
    edgeId: edge.id,
    kind: "visible",
    manualLabel: toGraphNeighborManualLabel({ edge, selectedId }),
  };
}

function toNeighborPerspective({
  edge,
  selectedId,
  type,
}: {
  edge: CharacterGraphEdgeView;
  selectedId: string;
  type: RelationshipType;
}): NeighborPerspective {
  const directionality = isCatalogRelationshipType(type)
    ? getRelationshipTypeDirectionality(type)
    : edge.directionality;
  if (directionality === "symmetric") return { direction: "symmetric", type };
  if (edge.target === selectedId) return { direction: "otherToSelected", type };
  const inverse = isCatalogRelationshipType(type) ? getInverseRelationshipType(type) : null;
  if (inverse === null) return { direction: "selectedToOther", type };
  return { direction: "otherToSelected", type: inverse };
}
