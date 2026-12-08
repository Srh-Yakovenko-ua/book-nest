import { describe, expect, it } from "vitest";

import type { RelationshipListQueryState } from "./relationship-list-query";

import { countRelationshipFilterValues } from "./relationship-list-query";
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
