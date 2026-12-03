"use client";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { PAIR_LABEL, useGraphPairLabel } from "./use-graph-pair-label";

export function useGraphNeighborLabel(): (item: {
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
}) => string {
  const t = useTranslations("relationships.workspace.pair");
  const labels = useRelationshipLabels();
  const toPairLabel = useGraphPairLabel();

  function toRoleLabel(role: GraphNeighborRole): string {
    switch (role.kind) {
      case "hidden":
        return t("masked");
      case "label":
        return role.text;
      case "type":
        return labels.type(role.type);
      default:
        return assertNever(role);
    }
  }

  return ({ roles, semantics }) => {
    if (roles.length === 0) return toPairLabel(semantics);
    const hiddenLast = [
      ...roles.filter((role) => role.kind !== "hidden"),
      ...roles.filter((role) => role.kind === "hidden"),
    ];
    return [...new Set(hiddenLast.map(toRoleLabel))].join(PAIR_LABEL.typeSeparator);
  };
}
