import { describe, expect, it } from "vitest";

import type { RelationshipListQueryState } from "./relationship-list-query";

import {
  countRelationshipFilterValues,
  toRelationshipCategoryLink,
} from "./relationship-list-query";
import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";

const EMPTY_STATE: RelationshipListQueryState = {
  relBook: null,
  relCanon: null,
  relCat: [],
  relQ: "",
  relSort: "name_asc",
  relStatus: [],
  relType: [],
};

describe("countRelationshipFilterValues", () => {
  it("counts every type and status value plus the canonical and book filters", () => {
    expect(
      countRelationshipFilterValues({
        relBook: RELATIONSHIP_FIXTURE.book.id,
        relCanon: "false",
        relStatus: ["ended"],
        relType: ["ally_of", "friend_of"],
      }),
    ).toBe(5);
  });

  it("counts nothing for the search, the categories and the sort", () => {
    const state: RelationshipListQueryState = {
      ...EMPTY_STATE,
      relCat: ["family", "romantic"],
      relQ: "Цірі",
      relSort: "name_desc",
    };

    expect(countRelationshipFilterValues(state)).toBe(0);
  });
});

describe("toRelationshipCategoryLink", () => {
  const LINKED_STATE: RelationshipListQueryState = {
    relBook: RELATIONSHIP_FIXTURE.book.id,
    relCanon: "true",
    relCat: ["family", "conflict"],
    relQ: "Цірі",
    relSort: "name_desc",
    relStatus: ["ended"],
    relType: ["ally_of", "enemy_of", "friend_of", "adoptive_parent_of"],
  };

  it.each<{
    category: Parameters<typeof toRelationshipCategoryLink>[0]["category"];
    expected: Pick<RelationshipListQueryState, "relCat" | "relType">;
  }>([
    {
      category: "social",
      expected: { relCat: ["social"], relType: ["ally_of", "friend_of"] },
    },
    { category: "conflict", expected: { relCat: ["conflict"], relType: ["enemy_of"] } },
    { category: "mentorship", expected: { relCat: ["mentorship"], relType: [] } },
    {
      category: null,
      expected: {
        relCat: [],
        relType: ["ally_of", "enemy_of", "friend_of", "adoptive_parent_of"],
      },
    },
  ])(
    "replaces the categories with $category and touches no other list param",
    ({ category, expected }) => {
      expect(toRelationshipCategoryLink({ category, state: LINKED_STATE })).toEqual(expected);
    },
  );
});
