import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";

import { describe, expect, it } from "vitest";

import type {
  RelationshipTypeCategoryFilter,
  RelationshipTypeOption,
} from "./relationship-type-options";

import {
  filterRelationshipTypeOptions,
  findRelationshipTypeOption,
  RELATIONSHIP_TYPE_PICKER,
  toRelationshipTypeCategoryFilter,
  toRelationshipTypeOptionMembers,
} from "./relationship-type-options";

const STEP_PAIR: RelationshipTypeOption = {
  category: "family",
  inverse: "step_child_of",
  kind: "pair",
  type: "step_parent_of",
};

const { options } = RELATIONSHIP_TYPE_PICKER;

describe("RELATIONSHIP_TYPE_PICKER", () => {
  it("offers 52 items for the 71 catalog types", () => {
    expect(options).toHaveLength(52);
  });

  it.each<{ count: number; kind: RelationshipTypeOption["kind"] }>([
    { count: 19, kind: "pair" },
    { count: 26, kind: "symmetric" },
    { count: 7, kind: "oneWay" },
  ])("offers $count items of kind $kind", ({ count, kind }) => {
    expect(options.filter((option) => option.kind === kind)).toHaveLength(count);
  });

  it("covers each of the 71 catalog types exactly once and never the custom type", () => {
    const members = options.flatMap(toRelationshipTypeOptionMembers);

    expect(members).toHaveLength(71);
    expect(new Set(members).size).toBe(71);
    expect(members).not.toContain("custom");
  });

  it("shows the step pair as one item valued by step_parent_of", () => {
    const stepItems = options.filter((option) =>
      toRelationshipTypeOptionMembers(option).some(
        (type) => type === "step_parent_of" || type === "step_child_of",
      ),
    );

    expect(stepItems).toEqual([STEP_PAIR]);
  });

  it("offers the seven standard categories and no custom one", () => {
    expect(RELATIONSHIP_TYPE_PICKER.categories).toEqual([
      "family",
      "romantic",
      "social",
      "conflict",
      "mentorship",
      "hierarchy",
      "supernatural",
    ]);
  });
});

describe("findRelationshipTypeOption", () => {
  it.each<{
    inverse: CatalogRelationshipType;
    member: CatalogRelationshipType;
    type: CatalogRelationshipType;
  }>([
    { inverse: "step_child_of", member: "step_child_of", type: "step_parent_of" },
    { inverse: "step_child_of", member: "step_parent_of", type: "step_parent_of" },
    { inverse: "teacher_of", member: "teacher_of", type: "student_of" },
    { inverse: "hunted_by", member: "hunted_by", type: "hunts" },
    { inverse: "employee_of", member: "employee_of", type: "employer_of" },
    { inverse: "creation_of", member: "creation_of", type: "creator_of" },
    { inverse: "possessed_by", member: "possessed_by", type: "possesses" },
  ])("values the pair of $member by the catalog-first $type", ({ inverse, member, type }) => {
    expect(findRelationshipTypeOption(member)).toMatchObject({ inverse, kind: "pair", type });
  });

  it.each<RelationshipTypeOption>([
    { category: "family", kind: "symmetric", type: "sibling_of" },
    { category: "conflict", kind: "symmetric", type: "enemy_of" },
    { category: "social", kind: "oneWay", type: "distrusts" },
    { category: "romantic", kind: "oneWay", type: "unrequited_love_for" },
  ])("keeps $type as a single $kind item", (expected) => {
    expect(findRelationshipTypeOption(expected.type)).toEqual(expected);
  });

  it.each<{ type: Nullable<RelationshipType> }>([{ type: "custom" }, { type: null }])(
    "finds no item for $type",
    ({ type }) => {
      expect(findRelationshipTypeOption(type)).toBeNull();
    },
  );
});

describe("toRelationshipTypeOptionMembers", () => {
  it("lists both members of a pair, the canonical one first", () => {
    const members = toRelationshipTypeOptionMembers(STEP_PAIR);

    expect(members).toEqual(["step_parent_of", "step_child_of"]);
  });

  it("lists the one type of a single item", () => {
    expect(
      toRelationshipTypeOptionMembers({ category: "social", kind: "oneWay", type: "distrusts" }),
    ).toEqual(["distrusts"]);
  });
});

describe("filterRelationshipTypeOptions", () => {
  it("keeps every item for a blank query across all categories", () => {
    expect(
      filterRelationshipTypeOptions({
        category: RELATIONSHIP_TYPE_PICKER.allCategories,
        query: "   ",
        searchTermsOf: toRelationshipTypeOptionMembers,
      }),
    ).toHaveLength(52);
  });

  it("narrows a blank query to the twelve family items", () => {
    const familyTypes = filterRelationshipTypeOptions({
      category: "family",
      query: "",
      searchTermsOf: toRelationshipTypeOptionMembers,
    }).map(({ type }) => type);

    expect(familyTypes).toHaveLength(12);
    expect(familyTypes).toEqual(
      expect.arrayContaining([
        "biological_parent_of",
        "adoptive_parent_of",
        "step_parent_of",
        "guardian_of",
        "ancestor_of",
        "sibling_of",
        "half_sibling_of",
        "step_sibling_of",
        "twin_of",
        "spouse_of",
        "ex_spouse_of",
        "relative_of",
      ]),
    );
  });

  it("finds a pair by its second member, ignoring case and surrounding spaces", () => {
    expect(
      filterRelationshipTypeOptions({
        category: RELATIONSHIP_TYPE_PICKER.allCategories,
        query: "  STEP_CHILD ",
        searchTermsOf: toRelationshipTypeOptionMembers,
      }),
    ).toEqual([STEP_PAIR]);
  });

  it.each<{ category: RelationshipTypeCategoryFilter; found: RelationshipTypeOption[] }>([
    { category: "family", found: [STEP_PAIR] },
    { category: "social", found: [] },
  ])("finds the step pair in $category only when it belongs there", ({ category, found }) => {
    expect(
      filterRelationshipTypeOptions({
        category,
        query: "step_child",
        searchTermsOf: toRelationshipTypeOptionMembers,
      }),
    ).toEqual(found);
  });
});

describe("toRelationshipTypeCategoryFilter", () => {
  it.each<{ expected: Nullable<RelationshipTypeCategoryFilter>; value: string }>([
    { expected: "all", value: "all" },
    { expected: "family", value: "family" },
    { expected: "supernatural", value: "supernatural" },
    { expected: null, value: "custom" },
    { expected: null, value: "unknown" },
    { expected: null, value: "" },
  ])("reads $value as $expected", ({ expected, value }) => {
    expect(toRelationshipTypeCategoryFilter(value)).toBe(expected);
  });
});
