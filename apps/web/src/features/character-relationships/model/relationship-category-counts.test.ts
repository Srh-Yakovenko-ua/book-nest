import type { RelationshipCategoryCounts } from "@app/shared";

import { describe, expect, it } from "vitest";

import { toVisibleRelationshipCategories } from "./relationship-category-counts";

const COUNTS: RelationshipCategoryCounts = {
  all: 9,
  byCategory: {
    conflict: 0,
    custom: 1,
    family: 3,
    hierarchy: 0,
    mentorship: 0,
    romantic: 0,
    social: 5,
    supernatural: 0,
  },
};

describe("toVisibleRelationshipCategories", () => {
  it("offers every category in schema order before any counts are known", () => {
    expect(toVisibleRelationshipCategories({ selected: [], visibilityBasis: null })).toEqual([
      "family",
      "romantic",
      "social",
      "conflict",
      "mentorship",
      "hierarchy",
      "supernatural",
      "custom",
    ]);
  });

  it("leaves out the categories with no relationships and keeps the schema order", () => {
    expect(toVisibleRelationshipCategories({ selected: [], visibilityBasis: COUNTS })).toEqual([
      "family",
      "social",
      "custom",
    ]);
  });

  it("keeps a selected category with no relationships in its schema place", () => {
    expect(
      toVisibleRelationshipCategories({ selected: ["hierarchy"], visibilityBasis: COUNTS }),
    ).toEqual(["family", "social", "hierarchy", "custom"]);
  });
});
