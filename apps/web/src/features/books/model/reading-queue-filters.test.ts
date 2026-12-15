import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { ReadingQueueQueryState } from "./reading-queue-query";

import { toQueueFilterState } from "./reading-queue-filters";
import { readingQueueQueryParsers } from "./reading-queue-query";

const loadReadingQueueQuery = createLoader(readingQueueQueryParsers);

function stateFrom(search: string): ReadingQueueQueryState {
  return loadReadingQueueQuery(new URLSearchParams(search));
}

describe("toQueueFilterState", () => {
  it("reads an inverted rating range as any rating", () => {
    expect(toQueueFilterState(stateFrom("?ratingMin=8&ratingMax=3"))).toMatchObject({
      ratingMax: null,
      ratingMin: null,
    });
  });

  it("keeps a rating range that runs forward", () => {
    expect(toQueueFilterState(stateFrom("?ratingMin=1.5&ratingMax=8"))).toMatchObject({
      ratingMax: 8,
      ratingMin: 1.5,
    });
  });

  it("keeps an inverted pages range so the panel can show its error", () => {
    expect(toQueueFilterState(stateFrom("?pagesMin=500&pagesMax=100"))).toMatchObject({
      pagesMax: 100,
      pagesMin: 500,
    });
  });
});
