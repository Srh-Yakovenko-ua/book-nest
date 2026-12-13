import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import { characterDetailsParsers } from "./character-details-query";

const BOOK_ID = "6e2a9c4d-1b3f-4d5e-8a7b-9c0d1e2f3a4b";

const loadHubLocation = createLoader(characterDetailsParsers);

describe("characterDetailsParsers.impressions", () => {
  it.each([
    { expected: "with", value: "true" },
    { expected: "with", value: "with" },
    { expected: "without", value: "without" },
    { expected: "all", value: "false" },
    { expected: "all", value: "all" },
  ])("reads $value as $expected", ({ expected, value }) => {
    expect(characterDetailsParsers.impressions.parse(value)).toBe(expected);
  });

  it.each(["maybe", ""])("does not read %j as a filter", (value) => {
    expect(characterDetailsParsers.impressions.parse(value)).toBeNull();
  });

  it("falls back to every book when the link carries an unknown filter", () => {
    expect(
      loadHubLocation(new URLSearchParams({ impressions: "maybe", tab: "books" })).impressions,
    ).toBe("all");
  });

  it.each(["with", "without"] as const)("writes %s into the link as it is", (value) => {
    expect(characterDetailsParsers.impressions.serialize(value)).toBe(value);
  });

  it("reads the book, the search and the tab next to a legacy filter", () => {
    expect(
      loadHubLocation(
        new URLSearchParams({ bookId: BOOK_ID, impressions: "true", q: "меч", tab: "books" }),
      ),
    ).toMatchObject({ bookId: BOOK_ID, impressions: "with", q: "меч", tab: "books" });
  });
});
