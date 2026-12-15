import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { ReadingQueueQueryState } from "./reading-queue-query";

import { countActiveReadingQueueFilters, readingQueueQueryParsers } from "./reading-queue-query";

const loadReadingQueueQuery = createLoader(readingQueueQueryParsers);

function stateFrom(search: string): ReadingQueueQueryState {
  return loadReadingQueueQuery(new URLSearchParams(search));
}

describe("reading the queue rating range from the URL", () => {
  it.each([
    { expected: { ratingMax: null, ratingMin: 1.5 }, search: "?ratingMin=1.5" },
    { expected: { ratingMax: 1.5, ratingMin: null }, search: "?ratingMax=1.5" },
    { expected: { ratingMax: 10, ratingMin: 0.5 }, search: "?ratingMin=0.5&ratingMax=10" },
  ])("keeps the half-step rating in $search", ({ expected, search }) => {
    expect(stateFrom(search)).toMatchObject(expected);
  });

  it.each(["?ratingMin=20", "?ratingMin=1.3", "?ratingMin=0"])(
    "drops the off-scale rating in %s",
    (search) => {
      expect(stateFrom(search).ratingMin).toBeNull();
    },
  );

  it.each(["?ratingMax=20", "?ratingMax=1.3"])("drops the off-scale rating in %s", (search) => {
    expect(stateFrom(search).ratingMax).toBeNull();
  });
});

describe("countActiveReadingQueueFilters", () => {
  it("counts a rating range once", () => {
    expect(countActiveReadingQueueFilters(stateFrom("?ratingMin=3&ratingMax=8"))).toBe(1);
  });

  it("does not count an inverted rating range", () => {
    expect(countActiveReadingQueueFilters(stateFrom("?ratingMin=8&ratingMax=3"))).toBe(0);
  });

  it("does not count the search", () => {
    expect(countActiveReadingQueueFilters(stateFrom("?q=Дюна&format=paper,ebook"))).toBe(1);
  });
});
