import type { RelationshipType } from "@app/shared";

import { RelationshipTypeSchema } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { RelationshipKinship } from "./relationship-kinship";

import { toRelationshipKinship } from "./relationship-kinship";

const KINSHIP_TYPES = {
  adoptive_child_of: "adoptive",
  adoptive_parent_of: "adoptive",
  ancestor_of: "blood",
  biological_child_of: "blood",
  biological_parent_of: "blood",
  descendant_of: "blood",
  half_sibling_of: "blood",
  sibling_of: "blood",
  step_child_of: "step",
  step_parent_of: "step",
  step_sibling_of: "step",
  twin_of: "blood",
} as const satisfies Partial<Record<RelationshipType, RelationshipKinship>>;

const NON_KIN_TYPES = RelationshipTypeSchema.options.filter(
  (type) => !Object.hasOwn(KINSHIP_TYPES, type),
);

describe("toRelationshipKinship", () => {
  it.each(Object.entries(KINSHIP_TYPES))("files %s under %s kinship", (type, kinship) => {
    expect(toRelationshipKinship(RelationshipTypeSchema.parse(type))).toBe(kinship);
  });

  it.each<RelationshipType>([
    "spouse_of",
    "ex_spouse_of",
    "guardian_of",
    "ward_of",
    "relative_of",
    "custom",
  ])("gives no kinship to the family type %s", (type) => {
    expect(toRelationshipKinship(type)).toBeNull();
  });

  it("gives no kinship to any type outside the twelve kin types", () => {
    expect(NON_KIN_TYPES.map((type) => toRelationshipKinship(type))).toEqual(
      NON_KIN_TYPES.map(() => null),
    );
  });

  it("gives no kinship to an unknown type", () => {
    expect(toRelationshipKinship(null)).toBeNull();
  });
});
