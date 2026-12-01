import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

export type GraphPathStepDirection = "against" | "along" | "none" | "symmetric" | "unknown";

type GraphPathStep = {
  direction: GraphPathStepDirection;
  label: GraphPathStepLabel;
};

type GraphPathStepInput = {
  edge: CharacterGraphEdgeView;
  fromId: string;
  toId: string;
};

type GraphPathStepLabel = { kind: "hidden" } | { kind: "role"; text: string } | { kind: "type" };

export function toGraphPathStep({ edge, fromId, toId }: GraphPathStepInput): GraphPathStep {
  if (edge.typeHidden || edge.type === null) {
    return { direction: "unknown", label: { kind: "hidden" } };
  }
  const direction = toTypeDirection({ edge, fromId, toId });
  const role = toPreviousCharacterRole({ edge, fromId });
  if (role === null) return { direction, label: { kind: "type" } };
  return {
    direction: edge.directionality === "directed" ? "none" : direction,
    label: { kind: "role", text: role },
  };
}

function toPreviousCharacterRole({
  edge,
  fromId,
}: Omit<GraphPathStepInput, "toId">): Nullable<string> {
  const role = (edge.source === fromId ? edge.sourceLabel : edge.targetLabel)?.trim() ?? "";
  return role === "" ? null : role;
}

function toTypeDirection({ edge, fromId, toId }: GraphPathStepInput): GraphPathStepDirection {
  if (edge.directionality === null) return "unknown";
  if (edge.directionality === "symmetric") return "symmetric";
  if (edge.source === fromId && edge.target === toId) return "along";
  if (edge.source === toId && edge.target === fromId) return "against";
  return "unknown";
}
