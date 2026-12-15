import { describe, expect, it } from "vitest";

import { areFilterValuesEqual, isSameFilterValue } from "./filter-equality";

describe("isSameFilterValue", () => {
  it("treats arrays with the same items in another order as equal", () => {
    const picked = ["herbert", "le-guin", "banks"];
    const fromUrl = ["banks", "herbert", "le-guin"];

    expect(isSameFilterValue(picked, fromUrl)).toBe(true);
  });

  it("treats arrays of different lengths as different", () => {
    expect(isSameFilterValue(["herbert", "banks"], ["herbert", "banks", "le-guin"])).toBe(false);
  });

  it("treats arrays of the same length with different items as different", () => {
    expect(isSameFilterValue(["herbert", "le-guin"], ["herbert", "banks"])).toBe(false);
  });

  it("treats two empty arrays as equal", () => {
    expect(isSameFilterValue([], [])).toBe(true);
  });

  it("treats two Date objects at the same instant as equal", () => {
    const utc = new Date("2024-03-15T10:00:00Z");
    const kyiv = new Date("2024-03-15T12:00:00+02:00");

    expect(isSameFilterValue(utc, kyiv)).toBe(true);
  });

  it("treats two Date objects at different instants as different", () => {
    const earlier = new Date("2024-03-15T10:00:00Z");
    const later = new Date("2024-03-15T10:00:01Z");

    expect(isSameFilterValue(earlier, later)).toBe(false);
  });

  it("does not treat a Date as equal to its ISO string", () => {
    const instant = new Date("2024-03-15T10:00:00Z");

    expect(isSameFilterValue(instant, "2024-03-15T10:00:00.000Z")).toBe(false);
  });

  it.each([
    { left: 1, right: "1" },
    { left: 0, right: false },
    { left: "", right: false },
    { left: "true", right: true },
    { left: 1, right: 2 },
    { left: "fantasy", right: "Fantasy" },
  ])("treats $left and $right as different primitives", ({ left, right }) => {
    expect(isSameFilterValue(left, right)).toBe(false);
  });

  it("treats the same primitive as equal", () => {
    expect(isSameFilterValue(3, 3)).toBe(true);
    expect(isSameFilterValue("fantasy", "fantasy")).toBe(true);
    expect(isSameFilterValue(true, true)).toBe(true);
  });

  it("treats null and undefined as different", () => {
    expect(isSameFilterValue(null, undefined)).toBe(false);
  });

  it("treats an empty array and undefined as different", () => {
    expect(isSameFilterValue([], undefined)).toBe(false);
  });
});

describe("areFilterValuesEqual", () => {
  it("treats id lists in another order as equal", () => {
    const left = { authors: ["herbert", "banks"], sort: "title" };
    const right = { authors: ["banks", "herbert"], sort: "title" };

    expect(areFilterValuesEqual(left, right)).toBe(true);
  });

  it("treats records that differ in one key as different", () => {
    const left = { authors: ["herbert"], sort: "title" };
    const right = { authors: ["herbert"], sort: "year" };

    expect(areFilterValuesEqual(left, right)).toBe(false);
  });

  it("compares nested plain objects key by key", () => {
    const left = { pages: { from: 100, ids: ["a", "b"], to: 300 } };
    const right = { pages: { from: 100, ids: ["b", "a"], to: 300 } };

    expect(areFilterValuesEqual(left, right)).toBe(true);
  });

  it("treats nested plain objects with a different value as different", () => {
    const left = { pages: { from: 100, to: 300 } };
    const right = { pages: { from: 100, to: 400 } };

    expect(areFilterValuesEqual(left, right)).toBe(false);
  });

  it("compares Date values inside records by instant", () => {
    const left = { readFrom: new Date("2024-03-15T10:00:00Z") };
    const right = { readFrom: new Date("2024-03-15T12:00:00+02:00") };

    expect(areFilterValuesEqual(left, right)).toBe(true);
  });

  it("treats a key holding null as different from the same key holding undefined", () => {
    expect(areFilterValuesEqual({ seriesId: null }, { seriesId: undefined })).toBe(false);
  });

  it("treats a key holding null as different from a missing key", () => {
    expect(areFilterValuesEqual({ seriesId: null }, {})).toBe(false);
  });

  it("treats a key holding undefined as equal to a missing key", () => {
    expect(areFilterValuesEqual({ seriesId: undefined }, {})).toBe(true);
  });

  it("treats a key present on one side only as different", () => {
    expect(areFilterValuesEqual({ sort: "title" }, { search: "", sort: "title" })).toBe(false);
  });
});
