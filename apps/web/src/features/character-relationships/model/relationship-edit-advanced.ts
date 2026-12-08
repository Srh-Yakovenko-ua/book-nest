import type { Nullable } from "@app/shared";

import type { RelationshipFormField, RelationshipFormInput } from "./relationship-form-schema";

export type RelationshipEditAdvancedSummary = "canonical" | "canonicalAndLabels" | "labels";

type RelationshipEditAdvancedField = (typeof RELATIONSHIP_EDIT_ADVANCED_FIELDS)[number];

const RELATIONSHIP_EDIT_ADVANCED_FIELDS = [
  "isCanonical",
  "sourceLabel",
  "targetLabel",
] as const satisfies readonly RelationshipFormField[];

export function hasRelationshipEditAdvancedError(
  isFieldInvalid: (field: RelationshipEditAdvancedField) => boolean,
): boolean {
  return RELATIONSHIP_EDIT_ADVANCED_FIELDS.some(isFieldInvalid);
}

export function isRelationshipEditAdvancedField(field: RelationshipFormField): boolean {
  return RELATIONSHIP_EDIT_ADVANCED_FIELDS.some((advanced) => advanced === field);
}

export function toRelationshipEditAdvancedSummary({
  isCanonical,
  sourceLabel,
  targetLabel,
}: Pick<
  RelationshipFormInput,
  "isCanonical" | "sourceLabel" | "targetLabel"
>): Nullable<RelationshipEditAdvancedSummary> {
  const hasLabels = sourceLabel.trim() !== "" || targetLabel.trim() !== "";
  if (isCanonical && hasLabels) return "canonicalAndLabels";
  if (isCanonical) return "canonical";
  if (hasLabels) return "labels";
  return null;
}
