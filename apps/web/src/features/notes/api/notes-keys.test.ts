import { hashKey } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { notesKeys } from "./notes-keys";

const ORDERED = ["0b7e8f3a-5c2d-4e1f-9a6b-1c2d3e4f5a6b", "7d9c2e41-3b8a-4f6c-8e2d-5a1b9c0d7e3f"];
const REVERSED = [...ORDERED].reverse();

describe("notesKeys", () => {
  it.each([
    { other: { author: REVERSED }, params: { author: ORDERED } },
    { other: { book: REVERSED }, params: { book: ORDERED } },
    { other: { character: REVERSED }, params: { character: ORDERED } },
    { other: { genre: REVERSED }, params: { genre: ORDERED } },
    { other: { series: REVERSED }, params: { series: ORDERED } },
  ])("gives the facets one key for $params in any order", ({ other, params }) => {
    expect(notesKeys.archiveFacets("books", other)).toEqual(
      notesKeys.archiveFacets("books", params),
    );
  });

  it("keeps a missing set apart from an empty one", () => {
    expect(hashKey(notesKeys.archiveFacets("books", {}))).not.toBe(
      hashKey(notesKeys.archiveFacets("books", { book: [] })),
    );
  });

  it("gives the series overview one key for the same series in any order", () => {
    expect(notesKeys.seriesOverview(REVERSED)).toEqual(notesKeys.seriesOverview(ORDERED));
  });
});
