"use client";

import type { CharacterGraphNodeView } from "@app/shared";

import type { RelationshipRoleLabel } from "../../model/use-relationship-role-label";
import type { GraphNeighborTypedRole } from "../../model/workspace/graph-neighbor-role";

import { toTargetSideRole } from "../../model/relationship-side-role";
import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { useRelationshipRoleLabel } from "../../model/use-relationship-role-label";

export function useGraphNeighborRoleLabel(): (input: {
  gender: CharacterGraphNodeView["gender"];
  role: GraphNeighborTypedRole;
}) => RelationshipRoleLabel {
  const labels = useRelationshipLabels();
  const toRoleLabel = useRelationshipRoleLabel();

  return ({ gender, role }) => {
    if (role.manualLabel !== null) return { hint: null, label: role.manualLabel };
    if (role.direction !== "selectedToOther") {
      return toRoleLabel({ gender, kind: "type", type: role.type });
    }
    const targetSide = toTargetSideRole(role.type);
    if (targetSide.kind === "targetSide") return toRoleLabel(targetSide);
    return { hint: null, label: labels.category(role.category) };
  };
}
