import { describe, expect, it } from "vitest";

import type { RelationshipListQueryState } from "./relationship-list-query";
import type { RelationshipScope } from "./relationship-scope";

import {
  countRelationshipPanelFilters,
  hasActiveRelationshipCriteria,
  RELATIONSHIP_LIST_PARSERS,
  toScopedRelationshipListState,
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

describe("countRelationshipPanelFilters", () => {
  it("counts the type, status and canonical groups once each", () => {
    expect(
      countRelationshipPanelFilters({
        relBook: null,
        relCanon: "false",
        relStatus: ["ended"],
        relType: ["ally_of", "friend_of"],
      }),
    ).toBe(3);
  });

  it("counts nothing for the legacy book filter, the search, the categories and the sort", () => {
    const state: RelationshipListQueryState = {
      ...EMPTY_STATE,
      relBook: RELATIONSHIP_FIXTURE.book.id,
      relCat: ["family", "romantic"],
      relQ: "Цірі",
      relSort: "name_desc",
    };

    expect(countRelationshipPanelFilters(state)).toBe(0);
  });
});

describe("hasActiveRelationshipCriteria", () => {
  it("treats the legacy book filter alone as active", () => {
    expect(
      hasActiveRelationshipCriteria({ ...EMPTY_STATE, relBook: RELATIONSHIP_FIXTURE.book.id }),
    ).toBe(true);
  });

  it("treats a sort alone as inactive", () => {
    expect(hasActiveRelationshipCriteria({ ...EMPTY_STATE, relSort: "name_desc" })).toBe(false);
  });
});

describe("toScopedRelationshipListState", () => {
  const FILTERED_STATE: RelationshipListQueryState = {
    ...EMPTY_STATE,
    relBook: RELATIONSHIP_FIXTURE.secondBook.id,
    relCat: ["family"],
  };

  it.each<{ name: string; scope: RelationshipScope }>([
    {
      name: "a character in all books",
      scope: {
        characterId: RELATIONSHIP_FIXTURE.geralt.id,
        contextBookId: null,
        kind: "character",
      },
    },
    {
      name: "a character inside another book",
      scope: {
        characterId: RELATIONSHIP_FIXTURE.geralt.id,
        contextBookId: RELATIONSHIP_FIXTURE.book.id,
        kind: "character",
      },
    },
  ])("keeps the book filter for $name", ({ scope }) => {
    expect(toScopedRelationshipListState({ scope, state: FILTERED_STATE })).toEqual(FILTERED_STATE);
  });

  it.each<{ name: string; scope: RelationshipScope }>([
    { name: "a book", scope: { bookId: RELATIONSHIP_FIXTURE.book.id, kind: "book" } },
    {
      name: "a series",
      scope: { contextBookId: null, kind: "series", seriesId: "series-1" },
    },
  ])("drops only the book filter for $name", ({ scope }) => {
    expect(toScopedRelationshipListState({ scope, state: FILTERED_STATE })).toEqual({
      ...FILTERED_STATE,
      relBook: null,
    });
  });
});

describe("RELATIONSHIP_LIST_PARSERS", () => {
  it("keeps a malformed book filter so that the page can offer recovery", () => {
    expect(RELATIONSHIP_LIST_PARSERS.relBook.parse("not-a-book-id")).toBe("not-a-book-id");
  });
});
