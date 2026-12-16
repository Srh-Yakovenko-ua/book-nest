import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { SeriesQueryState } from "./series-query";

import {
  countActiveSeriesFilters,
  SERIES_SORT_DEFAULT,
  SERIES_SORT_OPTIONS,
} from "./series-derive";
import {
  SERIES_SORT_PARAM_VALUES,
  seriesQueryParsers,
  toSeriesAdvancedFilters,
} from "./series-query";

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

  it("carries the cycle status and the reading state into the panel", () => {
    const filters = toSeriesAdvancedFilters(stateFrom("?status=completed&reading=in_progress"));

    expect(filters).toMatchObject({ reading: "in_progress", status: "completed" });
  });
});

describe("series sort", () => {
  it("offers exactly the sort values the URL accepts", () => {
    expect(new Set(SERIES_SORT_OPTIONS)).toEqual(new Set(SERIES_SORT_PARAM_VALUES));
  });

  it("reads every offered sort back from the URL", () => {
    const readBack = SERIES_SORT_OPTIONS.map((sort) => stateFrom(`?sort=${sort}`).sort);

    expect(readBack).toEqual([...SERIES_SORT_OPTIONS]);
  });

  it("marks the sort the URL falls back to as the default", () => {
    expect(stateFrom("").sort).toBe(SERIES_SORT_DEFAULT);
  });
});
