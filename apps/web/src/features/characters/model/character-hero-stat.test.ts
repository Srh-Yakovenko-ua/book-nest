import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { HeroStatValue } from "./character-hero-stat";

import { heroStatValueOf } from "./character-hero-stat";

describe("heroStatValueOf", () => {
  it.each<{ count: Nullable<number>; expected: HeroStatValue; isError: boolean }>([
    { count: 0, expected: { count: 0, kind: "count" }, isError: false },
    { count: 7, expected: { count: 7, kind: "count" }, isError: false },
    { count: 3, expected: { count: 3, kind: "count" }, isError: true },
    { count: null, expected: { kind: "loading" }, isError: false },
    { count: null, expected: { kind: "error" }, isError: true },
  ])(
    "shows $expected.kind for count $count and isError $isError",
    ({ count, expected, isError }) => {
      expect(heroStatValueOf({ count, isError })).toEqual(expected);
    },
  );
});
