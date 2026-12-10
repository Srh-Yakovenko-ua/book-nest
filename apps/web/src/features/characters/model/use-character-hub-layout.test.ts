import { describe, expect, it } from "vitest";

import type { CharacterDetailsTab } from "./character-routes";
import type { CharacterHubLayout } from "./use-character-hub-layout";

import { showsCharacterRail, toCharacterHubLayout } from "./use-character-hub-layout";

const FIRST_MEASURE_CASES: { expected: CharacterHubLayout; width: number }[] = [
  { expected: "narrow", width: 959 },
  { expected: "medium", width: 960 },
  { expected: "medium", width: 1151 },
  { expected: "wide", width: 1152 },
];

describe("toCharacterHubLayout", () => {
  it.each(FIRST_MEASURE_CASES)("starts at $expected for $width px", ({ expected, width }) => {
    expect(toCharacterHubLayout(width)).toBe(expected);
  });

  it.each(FIRST_MEASURE_CASES)(
    "moves from narrow to $expected at $width px without a margin",
    ({ expected, width }) => {
      expect(toCharacterHubLayout(width, "narrow")).toBe(expected);
    },
  );

  it.each<{ expected: CharacterHubLayout; previous: CharacterHubLayout; width: number }>([
    { expected: "wide", previous: "wide", width: 1128 },
    { expected: "medium", previous: "wide", width: 1127 },
    { expected: "narrow", previous: "wide", width: 959 },
    { expected: "narrow", previous: "wide", width: 900 },
    { expected: "medium", previous: "medium", width: 936 },
    { expected: "narrow", previous: "medium", width: 935 },
    { expected: "medium", previous: "medium", width: 1151 },
    { expected: "wide", previous: "medium", width: 1152 },
  ])("moves from $previous to $expected at $width px", ({ expected, previous, width }) => {
    expect(toCharacterHubLayout(width, previous)).toBe(expected);
  });
});

describe("showsCharacterRail", () => {
  it.each<{ layout: CharacterHubLayout; shows: boolean; tab: CharacterDetailsTab }>([
    { layout: "wide", shows: true, tab: "overview" },
    { layout: "wide", shows: true, tab: "facts" },
    { layout: "wide", shows: true, tab: "relationships" },
    { layout: "medium", shows: true, tab: "overview" },
    { layout: "medium", shows: false, tab: "facts" },
    { layout: "medium", shows: false, tab: "relationships" },
    { layout: "narrow", shows: false, tab: "overview" },
    { layout: "narrow", shows: false, tab: "facts" },
    { layout: "narrow", shows: false, tab: "relationships" },
  ])("on the $layout layout and the $tab tab returns $shows", ({ layout, shows, tab }) => {
    expect(showsCharacterRail({ layout, tab })).toBe(shows);
  });
});
