import type {
  CharacterGraphEdgeView,
  CharacterGraphNodeView,
  CharacterRelationshipPathView,
  Nullable,
} from "@app/shared";

export type GraphPathPanel = GraphPathSelection | { kind: "help" };

export type GraphPathPanelContent =
  | { edge: CharacterGraphEdgeView; kind: "step" }
  | { kind: "character"; node: CharacterGraphNodeView }
  | { kind: "help" };

export type GraphPathSelection =
  { edgeId: string; kind: "step" } | { kind: "character"; nodeId: string };

export function resolveGraphPathPanel({
  panel,
  path,
}: {
  panel: Nullable<GraphPathPanel>;
  path: Nullable<CharacterRelationshipPathView>;
}): Nullable<GraphPathPanelContent> {
  if (panel === null) return null;
  if (panel.kind === "help") return panel;
  if (path === null) return null;
  if (panel.kind === "character") {
    const node = path.nodes.find((entry) => entry.id === panel.nodeId);
    return node === undefined ? null : { kind: "character", node };
  }
  const edge = path.edges.find((entry) => entry.id === panel.edgeId);
  return edge === undefined ? null : { edge, kind: "step" };
}
