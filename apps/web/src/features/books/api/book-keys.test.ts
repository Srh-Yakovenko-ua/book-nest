import { describe, expect, it } from "vitest";

import {
  bookKeys,
  matchesBookDeletePreview,
  matchesTitledBookKey,
  sharesBookFacetsScope,
} from "./book-keys";

const PUBLISHER = {
  first: "0b7e8f3a-5c2d-4e1f-9a6b-1c2d3e4f5a6b",
  second: "7d9c2e41-3b8a-4f6c-8e2d-5a1b9c0d7e3f",
};

const BOOK = {
  first: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  second: "9f8e7d6c-5b4a-4938-8271-6f5e4d3c2b1a",
};

describe("bookKeys.deletePreview", () => {
  it("gives the same key to the same books in any order and with repeats", () => {
    expect(bookKeys.deletePreview([BOOK.second, BOOK.first, BOOK.second])).toEqual(
      bookKeys.deletePreview([BOOK.first, BOOK.second]),
    );
  });

  it("still finds the preview by any book it covers", () => {
    const queryKey = bookKeys.deletePreview([BOOK.second, BOOK.first]);

    expect(matchesBookDeletePreview([BOOK.second])({ queryKey })).toBe(true);
    expect(matchesBookDeletePreview([PUBLISHER.first])({ queryKey })).toBe(false);
  });
});

describe("matchesTitledBookKey", () => {
  it.each([
    ["the book itself", bookKeys.detail(BOOK.first), true],
    ["its chapters", bookKeys.chapters(BOOK.first), false],
    ["the facets", bookKeys.facets({ scope: "my" }), false],
    ["the facets under a text search", bookKeys.facets({ q: "dune", scope: "my" }), true],
    ["the favorites summary", bookKeys.favoritesSummary, false],
    ["another resource", ["/api/publishers", "list", { q: "dune" }], false],
  ] as const)("%s", (_, queryKey, isTitled) => {
    expect(matchesTitledBookKey({ queryKey })).toBe(isTitled);
  });
});

describe("sharesBookFacetsScope", () => {
  it("keeps the previous facets when only the search changes inside the same scope", () => {
    expect(
      sharesBookFacetsScope({
        next: bookKeys.facets({ q: "herbert", scope: "my" }),
        previous: bookKeys.facets({ q: "dune", scope: "my" }),
      }),
    ).toBe(true);
  });

  it("keeps the previous facets when a search is added inside the same scope", () => {
    expect(
      sharesBookFacetsScope({
        next: bookKeys.facets({ q: "dune", scope: "my" }),
        previous: bookKeys.facets({ scope: "my" }),
      }),
    ).toBe(true);
  });

  it("keeps the previous facets when only the search changes inside the same publisher", () => {
    expect(
      sharesBookFacetsScope({
        next: bookKeys.facets({ publisher: PUBLISHER.first, q: "herbert", scope: "all" }),
        previous: bookKeys.facets({ publisher: PUBLISHER.first, q: "dune", scope: "all" }),
      }),
    ).toBe(true);
  });

  it("drops the previous facets when the scope changes", () => {
    expect(
      sharesBookFacetsScope({
        next: bookKeys.facets({ scope: "my" }),
        previous: bookKeys.facets({ scope: "all" }),
      }),
    ).toBe(false);
  });

  it("drops the previous facets when the publisher changes inside the same scope", () => {
    expect(
      sharesBookFacetsScope({
        next: bookKeys.facets({ publisher: PUBLISHER.second, scope: "all" }),
        previous: bookKeys.facets({ publisher: PUBLISHER.first, scope: "all" }),
      }),
    ).toBe(false);
  });

  it.each([
    {
      next: bookKeys.facets({ publisher: PUBLISHER.first, scope: "all" }),
      previous: bookKeys.facets({ scope: "all" }),
      side: "only the next key",
    },
    {
      next: bookKeys.facets({ scope: "all" }),
      previous: bookKeys.facets({ publisher: PUBLISHER.first, scope: "all" }),
      side: "only the previous key",
    },
  ])("drops the previous facets when $side carries a publisher", ({ next, previous }) => {
    expect(sharesBookFacetsScope({ next, previous })).toBe(false);
  });

  it("drops the previous facets when there is no previous query", () => {
    expect(
      sharesBookFacetsScope({ next: bookKeys.facets({ scope: "all" }), previous: undefined }),
    ).toBe(false);
  });

  it.each([
    { previous: ["/api/books/list", { page: 1 }], source: "another resource" },
    {
      previous: ["/api/books/quick-counts", { scope: "all" }],
      source: "another resource with the same scope",
    },
    { previous: ["/api/books/facets", { q: "dune" }], source: "params without a scope" },
  ])("drops the previous facets when the previous key has $source", ({ previous }) => {
    expect(sharesBookFacetsScope({ next: bookKeys.facets({ scope: "all" }), previous })).toBe(
      false,
    );
  });
});
