import { describe, expect, it } from "vitest";

import { genreShares } from "./genre-shares";

const TOP_GENRES = [
  { count: 4, key: "fantasy", name: "Фентезі" },
  { count: 3, key: "detective", name: "Детектив" },
  { count: 1, key: "horror", name: "Горор" },
];

const REMAINDER_NAME = "Інші";

describe("genreShares", () => {
  it("measures every genre against all assignments and shows the rest as the remainder", () => {
    const shares = genreShares({
      assignmentsTotal: 16,
      genres: TOP_GENRES,
      remainderName: REMAINDER_NAME,
    });

    expect(shares.map(({ count, name, percent }) => ({ count, name, percent }))).toEqual([
      { count: 4, name: "Фентезі", percent: 25 },
      { count: 3, name: "Детектив", percent: 19 },
      { count: 1, name: "Горор", percent: 6 },
      { count: 8, name: REMAINDER_NAME, percent: 50 },
    ]);
  });

  it("adds no remainder when the shown genres cover every assignment", () => {
    const shares = genreShares({
      assignmentsTotal: 8,
      genres: TOP_GENRES,
      remainderName: REMAINDER_NAME,
    });

    expect(shares.map(({ name }) => name)).toEqual(["Фентезі", "Детектив", "Горор"]);
    expect(shares.map(({ percent }) => percent)).toEqual([50, 38, 13]);
  });

  it("falls back to the shown genres when the server sends no assignments total", () => {
    const shares = genreShares({
      assignmentsTotal: undefined,
      genres: TOP_GENRES,
      remainderName: REMAINDER_NAME,
    });

    expect(shares.map(({ percent }) => percent)).toEqual([50, 38, 13]);
    expect(shares.some(({ isRemainder }) => isRemainder)).toBe(false);
  });
});
