import { describe, expect, it } from "vitest";

import type { CharacterHubLayout } from "./use-character-hub-layout";

import { toCharacterHubLayout } from "./use-character-hub-layout";

const FIRST_MEASURE_CASES: { expected: CharacterHubLayout; width: number }[] = [
  { expected: "narrow", width: 900 },
  { expected: "narrow", width: 959 },
  { expected: "wide", width: 960 },
  { expected: "wide", width: 1366 },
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

  it.each<{ expected: CharacterHubLayout; width: number }>([
    { expected: "wide", width: 1151 },
    { expected: "wide", width: 959 },
    { expected: "wide", width: 936 },
    { expected: "narrow", width: 935 },
    { expected: "narrow", width: 900 },
  ])("moves from wide to $expected at $width px", ({ expected, width }) => {
    expect(toCharacterHubLayout(width, "wide")).toBe(expected);
  });
});
