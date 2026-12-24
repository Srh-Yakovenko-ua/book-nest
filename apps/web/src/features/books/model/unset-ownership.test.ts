import { describe, expect, it } from "vitest";

import { shownBooksToAdd, UNSET_OWNERSHIP } from "./unset-ownership";

function numberedBooks({ count, from }: { count: number; from: number }) {
  return Array.from({ length: count }, (_, index) => ({ id: `book-${from + index}` }));
}

describe("shownBooksToAdd", () => {
  it("adds only the shown books that are not chosen yet", () => {
    const chosen = numberedBooks({ count: 3, from: 1 });
    const shown = numberedBooks({ count: 4, from: 3 });

    expect(shownBooksToAdd({ chosen, shown })).toEqual({
      fitting: [{ id: "book-4" }, { id: "book-5" }, { id: "book-6" }],
      missingCount: 3,
    });
  });

  it("offers only as many books as the limit still allows", () => {
    const chosen = numberedBooks({ count: UNSET_OWNERSHIP.selectedMax - 2, from: 1 });
    const shown = numberedBooks({ count: 5, from: 1000 });

    expect(shownBooksToAdd({ chosen, shown })).toEqual({
      fitting: [{ id: "book-1000" }, { id: "book-1001" }],
      missingCount: 5,
    });
  });

  it("offers nothing at the limit", () => {
    const chosen = numberedBooks({ count: UNSET_OWNERSHIP.selectedMax, from: 1 });

    expect(shownBooksToAdd({ chosen, shown: [{ id: "book-1000" }] })).toEqual({
      fitting: [],
      missingCount: 1,
    });
  });
});
