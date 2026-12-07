"use client";

import type { RelationshipCreateEdge } from "./relationship-create-semantics";

import { findRelationshipTypeOption } from "./relationship-type-options";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipTypeOptionText } from "./use-relationship-type-option-text";

export function useRelationshipCreateTypeLabel() {
  const labels = useRelationshipLabels();
  const optionText = useRelationshipTypeOptionText();

  return ({ customName, type }: Pick<RelationshipCreateEdge, "customName" | "type">): string => {
    const option = findRelationshipTypeOption(type);
    if (option !== null) return optionText.label(option);
    return customName ?? labels.type(type);
  };
}
