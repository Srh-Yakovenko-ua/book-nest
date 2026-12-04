import type { Nullable, RelationshipType } from "@app/shared";

export type RelationshipKinship = "adoptive" | "blood" | "step";

const RELATIONSHIP_KINSHIP = {
  adoptive: ["adoptive_child_of", "adoptive_parent_of"],
  blood: [
    "ancestor_of",
    "biological_child_of",
    "biological_parent_of",
    "descendant_of",
    "half_sibling_of",
    "sibling_of",
    "twin_of",
  ],
  step: ["step_child_of", "step_parent_of", "step_sibling_of"],
} as const satisfies Record<RelationshipKinship, readonly RelationshipType[]>;

export function toRelationshipKinship(
  type: Nullable<RelationshipType>,
): Nullable<RelationshipKinship> {
  if (type === null) return null;
  const kinshipTypes: Record<RelationshipKinship, readonly RelationshipType[]> =
    RELATIONSHIP_KINSHIP;
  if (kinshipTypes.blood.includes(type)) return "blood";
  if (kinshipTypes.adoptive.includes(type)) return "adoptive";
  if (kinshipTypes.step.includes(type)) return "step";
  return null;
}
