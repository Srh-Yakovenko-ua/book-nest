import type { CharacterGender, Nullable, RelationshipType, ValueOf } from "@app/shared";

export const RELATIONSHIP_KIN = {
  genders: ["female", "male", "other"],
  hintedRole: "halfSibling",
  roleByType: {
    adoptive_child_of: "adoptiveChild",
    adoptive_parent_of: "adoptiveParent",
    biological_child_of: "child",
    biological_parent_of: "parent",
    half_sibling_of: "halfSibling",
    sibling_of: "sibling",
    spouse_of: "spouse",
    step_child_of: "stepChild",
    step_parent_of: "stepParent",
    step_sibling_of: "stepSibling",
  },
} as const satisfies {
  genders: readonly string[];
  hintedRole: string;
  roleByType: Partial<Record<RelationshipType, string>>;
};

export type RelationshipKinGender = (typeof RELATIONSHIP_KIN.genders)[number];

export type RelationshipKinRole = ValueOf<typeof RELATIONSHIP_KIN.roleByType>;

export function isHintedRelationshipKinRole(role: RelationshipKinRole): boolean {
  return role === RELATIONSHIP_KIN.hintedRole;
}

export function toRelationshipKinGender(
  gender: Nullable<CharacterGender> | undefined,
): RelationshipKinGender {
  return gender === "female" || gender === "male" ? gender : "other";
}

export function toRelationshipKinRole(type: RelationshipType): Nullable<RelationshipKinRole> {
  const roleByType: Partial<Record<RelationshipType, RelationshipKinRole>> =
    RELATIONSHIP_KIN.roleByType;
  return roleByType[type] ?? null;
}
