import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { SeriesQueryState } from "./series-query";

import { countActiveSeriesFilters } from "./series-derive";
import { seriesQueryParsers, toSeriesAdvancedFilters } from "./series-query";

const loadSeriesQuery = createLoader(seriesQueryParsers);

function stateFrom(search: string): SeriesQueryState {
  return loadSeriesQuery(new URLSearchParams(search));
}

describe("toSeriesAdvancedFilters", () => {
  it("reads an inverted progress range as any progress", () => {
    expect(toSeriesAdvancedFilters(stateFrom("?progressMin=80&progressMax=20"))).toMatchObject({
      progressMax: null,
      progressMin: null,
    });
  });

  it("keeps a progress range that runs forward", () => {
    expect(toSeriesAdvancedFilters(stateFrom("?progressMin=20&progressMax=80"))).toMatchObject({
      progressMax: 80,
      progressMin: 20,
    });
  });

  it("keeps an inverted books range so the panel can show its error", () => {
    expect(toSeriesAdvancedFilters(stateFrom("?booksMin=9&booksMax=2"))).toMatchObject({
      booksMax: 2,
      booksMin: 9,
    });
  });

  it("leaves an inverted progress range off the badge", () => {
    const filters = toSeriesAdvancedFilters(stateFrom("?progressMin=80&progressMax=20"));

    expect(countActiveSeriesFilters(filters)).toBe(0);
  });
});
