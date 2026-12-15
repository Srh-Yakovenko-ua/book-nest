import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import { countActiveDimensions, filterFieldsDimension } from "./count-active-dimensions";

type CatalogFilters = {
  authors: string[];
  genres: string[];
  quickPreset: string;
  scope: string;
  search: string;
  sort: string;
  yearFrom: Nullable<number>;
  yearTo: Nullable<number>;
};

const DEFAULT_FILTERS: CatalogFilters = {
  authors: [],
  genres: [],
  quickPreset: "all",
  scope: "library",
  search: "",
  sort: "title",
  yearFrom: null,
  yearTo: null,
};

const CATALOG_DIMENSIONS = [
  filterFieldsDimension<CatalogFilters>({ id: "authors", keys: ["authors"] }),
  filterFieldsDimension<CatalogFilters>({ id: "genres", keys: ["genres"] }),
  filterFieldsDimension<CatalogFilters>({ id: "year", keys: ["yearFrom", "yearTo"] }),
];

describe("countActiveDimensions", () => {
  it("counts three authors, two genres and a range with both bounds as three", () => {
    const values = {
      ...DEFAULT_FILTERS,
      authors: ["herbert", "le-guin", "banks"],
      genres: ["sf", "fantasy"],
      yearFrom: 1960,
      yearTo: 1990,
    };

    expect(countActiveDimensions(values, DEFAULT_FILTERS, CATALOG_DIMENSIONS)).toBe(3);
  });

  it("counts both bounds of a range as one dimension", () => {
    const values = { ...DEFAULT_FILTERS, yearFrom: 1960, yearTo: 1990 };

    expect(countActiveDimensions(values, DEFAULT_FILTERS, CATALOG_DIMENSIONS)).toBe(1);
  });

  it.each([
    { range: { yearFrom: 1960, yearTo: null }, side: "lower" },
    { range: { yearFrom: null, yearTo: 1990 }, side: "upper" },
  ])("counts a range with only the $side bound as one dimension", ({ range }) => {
    const values = { ...DEFAULT_FILTERS, ...range };

    expect(countActiveDimensions(values, DEFAULT_FILTERS, CATALOG_DIMENSIONS)).toBe(1);
  });

  it("counts values equal to non-empty defaults as inactive", () => {
    const defaults = { ...DEFAULT_FILTERS, authors: ["herbert"], genres: ["sf"], yearFrom: 1960 };
    const values = { ...DEFAULT_FILTERS, authors: ["herbert"], genres: ["sf"], yearFrom: 1960 };

    expect(countActiveDimensions(values, defaults, CATALOG_DIMENSIONS)).toBe(0);
  });

  it("counts a field cleared away from its non-empty default as active", () => {
    const defaults = { ...DEFAULT_FILTERS, authors: ["herbert"] };

    expect(countActiveDimensions(DEFAULT_FILTERS, defaults, CATALOG_DIMENSIONS)).toBe(1);
  });

  it("counts an array equal to its default as a set as inactive", () => {
    const defaults = { ...DEFAULT_FILTERS, genres: ["sf", "fantasy"] };
    const values = { ...DEFAULT_FILTERS, genres: ["fantasy", "sf"] };

    expect(countActiveDimensions(values, defaults, CATALOG_DIMENSIONS)).toBe(0);
  });

  it("never counts search, sort, quick preset or scope", () => {
    const values = {
      ...DEFAULT_FILTERS,
      quickPreset: "unread",
      scope: "wishlist",
      search: "dune",
      sort: "year",
    };

    expect(countActiveDimensions(values, DEFAULT_FILTERS, CATALOG_DIMENSIONS)).toBe(0);
  });

  it("returns zero without dimensions", () => {
    const values = { ...DEFAULT_FILTERS, authors: ["herbert"], yearFrom: 1960 };

    expect(countActiveDimensions(values, DEFAULT_FILTERS, [])).toBe(0);
  });
});

describe("filterFieldsDimension", () => {
  const yearDimension = filterFieldsDimension<CatalogFilters>({
    id: "year",
    keys: ["yearFrom", "yearTo"],
  });

  it("is active when one listed key differs from its default", () => {
    const values = { ...DEFAULT_FILTERS, yearTo: 1990 };

    expect(yearDimension.isActive(values, DEFAULT_FILTERS)).toBe(true);
  });

  it("is inactive when only keys outside its list differ", () => {
    const values = { ...DEFAULT_FILTERS, authors: ["herbert"], search: "dune" };

    expect(yearDimension.isActive(values, DEFAULT_FILTERS)).toBe(false);
  });
});
