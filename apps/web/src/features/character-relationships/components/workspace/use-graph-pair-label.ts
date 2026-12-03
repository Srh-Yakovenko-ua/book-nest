"use client";

import { useTranslations } from "next-intl";

import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { useGraphEdgeLabel } from "./use-graph-edge-label";

export const PAIR_LABEL = {
  typeSeparator: " · ",
} as const;

export function useGraphPairLabel(): (semantics: GraphPairSemantics) => string {
  const t = useTranslations("relationships.workspace.pair");
  const labels = useRelationshipLabels();
  const toEdgeLabel = useGraphEdgeLabel();

  return (semantics) => {
    if (semantics.relationshipCount > 1 && semantics.visibleTypes.length > 0) {
      const parts = semantics.visibleTypes.map(labels.type);
      return (semantics.maskedCount > 0 ? [...parts, t("masked")] : parts).join(
        PAIR_LABEL.typeSeparator,
      );
    }
    if (semantics.tone === "masked") return t("masked");
    if (semantics.singleEdge !== null) return toEdgeLabel(semantics.singleEdge);
    return t("count", { count: semantics.relationshipCount });
  };
}
