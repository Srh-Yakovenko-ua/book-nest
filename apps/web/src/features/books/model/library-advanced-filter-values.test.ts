import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { LibraryQueryState } from "./library-query";

import {
  countLibraryAdvancedFilters,
  libraryAdvancedFilterValuesOf,
} from "./library-advanced-filter-values";
import { libraryQueryParsers } from "./library-query";

const loadLibraryQuery = createLoader(libraryQueryParsers);

function stateFrom(search: string): LibraryQueryState {
  return loadLibraryQuery(new URLSearchParams(search));
}

describe("countLibraryAdvancedFilters", () => {
  it("counts nothing for an empty URL", () => {
    expect(countLibraryAdvancedFilters(stateFrom(""))).toBe(0);
  });

  it("leaves the fields of an active quick preset out of the badge", () => {
    expect(countLibraryAdvancedFilters(stateFrom("?status=finished&format=paper"))).toBe(1);
  });

  it("counts the status once it no longer matches a quick preset", () => {
    expect(countLibraryAdvancedFilters(stateFrom("?status=finished,reading&format=paper"))).toBe(2);
  });

  it("counts a group once however many values it holds", () => {
    expect(countLibraryAdvancedFilters(stateFrom("?format=paper,ebook,audiobook"))).toBe(1);
  });

  it.each(["?yearMin=2000", "?yearMax=2020", "?yearMin=2000&yearMax=2020"])(
    "counts the year range %s once",
    (search) => {
      expect(countLibraryAdvancedFilters(stateFrom(search))).toBe(1);
    },
  );

  it("does not count search, sort or view", () => {
    expect(countLibraryAdvancedFilters(stateFrom("?q=Дюна&sort=title_asc&view=list"))).toBe(0);
  });

  it("does not count an inverted rating range", () => {
    expect(countLibraryAdvancedFilters(stateFrom("?ratingMin=8&ratingMax=3"))).toBe(0);
  });
});

describe("libraryAdvancedFilterValuesOf", () => {
  it("reads an inverted rating range as any rating", () => {
    expect(libraryAdvancedFilterValuesOf(stateFrom("?ratingMin=8&ratingMax=3"))).toMatchObject({
      ratingMax: null,
      ratingMin: null,
    });
  });

  it("keeps a rating range that runs forward", () => {
    expect(libraryAdvancedFilterValuesOf(stateFrom("?ratingMin=3&ratingMax=8"))).toMatchObject({
      ratingMax: 8,
      ratingMin: 3,
    });
  });

  it("keeps an inverted year range so the panel can show its error", () => {
    expect(libraryAdvancedFilterValuesOf(stateFrom("?yearMin=2020&yearMax=2000"))).toMatchObject({
      yearMax: 2000,
      yearMin: 2020,
    });
  });
});
