import { describe, expect, it } from "vitest";

import type { GraphPersonMapSearchCandidate } from "./graph-person-map-search";

import { toGraphPersonMapSearchResults } from "./graph-person-map-search";

const WALDER_CANDIDATES = [
  makeCandidate("Walder Rivers"),
  makeCandidate("Black Walder Rivers"),
  makeCandidate("Hodor"),
  makeCandidate("Walder"),
  makeCandidate("Little Walder Frey"),
  makeCandidate("Walder Frey"),
];

function makeCandidate(name: string, id = name): GraphPersonMapSearchCandidate {
  return { hop: 1, id, isRoot: false, name };
}

function searchNames(query: string): string[] {
  const results = toGraphPersonMapSearchResults({ candidates: WALDER_CANDIDATES, query });
  return results.map(({ name }) => name);
}

describe("toGraphPersonMapSearchResults", () => {
  it("finds a name from a padded upper-case query", () => {
    const results = toGraphPersonMapSearchResults({
      candidates: [makeCandidate("Aemon Targaryen"), makeCandidate("Naerys Targaryen")],
      query: "  NAERYS  ",
    });

    expect(results.map(({ name }) => name)).toEqual(["Naerys Targaryen"]);
  });

  it("finds a full name typed with extra spaces between its words", () => {
    const results = toGraphPersonMapSearchResults({
      candidates: [makeCandidate("Aemon Targaryen"), makeCandidate("Naerys Targaryen")],
      query: "naerys    targaryen",
    });

    expect(results.map(({ name }) => name)).toEqual(["Naerys Targaryen"]);
  });

  it.each([
    { name: "Éowyn", query: "eowyn" },
    { name: "Eowyn", query: "Éowyn" },
  ])("finds the name $name from the query $query whatever its diacritics", ({ name, query }) => {
    const results = toGraphPersonMapSearchResults({
      candidates: [makeCandidate("Faramir"), makeCandidate(name)],
      query,
    });

    expect(results.map((result) => result.name)).toEqual([name]);
  });

  it("ranks the exact name, then a name start, then a word start, then a name that only holds the query", () => {
    const results = toGraphPersonMapSearchResults({
      candidates: [
        makeCandidate("Alfrey"),
        makeCandidate("Alys Frey"),
        makeCandidate("Freyan Stone"),
        makeCandidate("Frey"),
      ],
      query: "frey",
    });

    expect(results.map(({ name }) => name)).toEqual([
      "Frey",
      "Freyan Stone",
      "Alys Frey",
      "Alfrey",
    ]);
  });

  it("puts the exact name ahead of a longer match that sorts before it in name order", () => {
    const results = toGraphPersonMapSearchResults({
      candidates: [makeCandidate("Walder  Frey Stone"), makeCandidate("Walder Frey")],
      query: "walder frey",
    });

    expect(results.map(({ name }) => name)).toEqual(["Walder Frey", "Walder  Frey Stone"]);
  });

  it("puts the exact name first, then the names that start with the query, then the names that hold it", () => {
    expect(searchNames("walder")).toEqual([
      "Walder",
      "Walder Frey",
      "Walder Rivers",
      "Black Walder Rivers",
      "Little Walder Frey",
    ]);
  });

  it("orders the matches of one rank by name, then by id", () => {
    const results = toGraphPersonMapSearchResults({
      candidates: [
        makeCandidate("Aegon Targaryen", "id-3"),
        makeCandidate("Aegon Targaryen", "id-1"),
        makeCandidate("Aegon Blackfyre", "id-2"),
      ],
      query: "aegon",
    });

    expect(results.map(({ id }) => id)).toEqual(["id-2", "id-1", "id-3"]);
  });

  it.each(["", "   "])("returns every candidate in name order for the query %j", (query) => {
    expect(searchNames(query)).toEqual([
      "Black Walder Rivers",
      "Hodor",
      "Little Walder Frey",
      "Walder",
      "Walder Frey",
      "Walder Rivers",
    ]);
  });

  it("returns nothing for a misspelt query instead of guessing the name", () => {
    expect(searchNames("waldre")).toEqual([]);
  });

  it("returns the matches with the fields they carry beyond the searched ones", () => {
    const hodor = { ...makeCandidate("Hodor"), portrait: "hodor.jpg" };

    expect(toGraphPersonMapSearchResults({ candidates: [hodor], query: "hod" })).toEqual([hodor]);
  });
});
