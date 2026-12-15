import { isValid } from "date-fns";
import { describe, expect, it } from "vitest";

import {
  isInvertedRange,
  isRangeBoundInvalid,
  isRangeValid,
  parseRangeDay,
  parseRangeNumber,
  validRangeOrAny,
} from "./range-validation";

const DAY = {
  early: new Date("2024-03-01T00:00:00"),
  invalid: new Date("not a day"),
  late: new Date("2024-03-15T00:00:00"),
} as const;

describe("parseRangeNumber", () => {
  it.each(["", "   "])("reads %j as an empty bound", (raw) => {
    expect(parseRangeNumber({ raw })).toBeNull();
  });

  it("reads 0 as the number zero", () => {
    expect(parseRangeNumber({ raw: "0" })).toBe(0);
  });

  it("reads a whole number surrounded by spaces", () => {
    expect(parseRangeNumber({ raw: " 42 " })).toBe(42);
  });

  it.each(["abc", "12abc", "Infinity", "NaN"])("reads %j as an invalid bound", (raw) => {
    expect(parseRangeNumber({ raw })).toBeNaN();
  });

  it("rejects a value below min", () => {
    expect(parseRangeNumber({ min: 1, raw: "0" })).toBeNaN();
  });

  it("rejects a value above max", () => {
    expect(parseRangeNumber({ max: 5, raw: "6" })).toBeNaN();
  });

  it("accepts values equal to min and max", () => {
    expect(parseRangeNumber({ max: 5, min: 1, raw: "1" })).toBe(1);
    expect(parseRangeNumber({ max: 5, min: 1, raw: "5" })).toBe(5);
  });

  it.each(["1.5", "1,5"])("rejects the fraction %j with an integer step", (raw) => {
    expect(parseRangeNumber({ raw, step: 1 })).toBeNaN();
  });

  it.each(["1.5", "1,5"])("reads the fraction %j as 1.5 with a fractional step", (raw) => {
    expect(parseRangeNumber({ raw, step: 0.5 })).toBe(1.5);
  });
});

describe("parseRangeDay", () => {
  it("reads a yyyy-MM-dd string as that local day", () => {
    expect(parseRangeDay("2024-03-15")).toStrictEqual(DAY.late);
  });

  it.each(["not-a-day", "2024-13-01", "15.03.2024"])("reads %j as an invalid date", (raw) => {
    const parsed = parseRangeDay(raw);

    expect(parsed).toBeInstanceOf(Date);
    expect(isValid(parsed)).toBe(false);
  });

  it.each(["", "   ", null, undefined])("reads %j as an empty bound", (raw) => {
    expect(parseRangeDay(raw)).toBeNull();
  });
});

describe("isRangeValid", () => {
  it("accepts a range with both bounds empty", () => {
    expect(isRangeValid({ from: null, to: null })).toBe(true);
  });

  it.each([
    { from: 10, to: null },
    { from: null, to: 10 },
  ])("accepts the one-sided number range $from to $to", (range) => {
    expect(isRangeValid(range)).toBe(true);
  });

  it("accepts a one-sided date range", () => {
    expect(isRangeValid({ from: DAY.early, to: null })).toBe(true);
  });

  it("accepts equal number bounds", () => {
    expect(isRangeValid({ from: 7, to: 7 })).toBe(true);
  });

  it("accepts equal date bounds", () => {
    expect(isRangeValid({ from: DAY.late, to: new Date("2024-03-15T00:00:00") })).toBe(true);
  });

  it("rejects a number range whose start is after its end", () => {
    expect(isRangeValid({ from: 10, to: 5 })).toBe(false);
  });

  it("rejects a date range whose start is after its end", () => {
    expect(isRangeValid({ from: DAY.late, to: DAY.early })).toBe(false);
  });

  it.each([
    { from: Number.NaN, to: 5 },
    { from: 1, to: Number.NaN },
    { from: Number.NaN, to: null },
  ])("rejects the number range $from to $to", (range) => {
    expect(isRangeValid(range)).toBe(false);
  });

  it.each([
    { range: { from: DAY.invalid, to: DAY.late }, side: "start" },
    { range: { from: DAY.early, to: DAY.invalid }, side: "end" },
    { range: { from: null, to: DAY.invalid }, side: "only" },
  ])("rejects a date range with an invalid $side bound", ({ range }) => {
    expect(isRangeValid(range)).toBe(false);
  });

  it("treats a 0 end as a bound, not as empty", () => {
    expect(isRangeValid({ from: 5, to: 0 })).toBe(false);
  });

  it("treats a 0 start as a bound, not as empty", () => {
    expect(isRangeValid({ from: 0, to: -3 })).toBe(false);
  });
});

describe("isRangeBoundInvalid", () => {
  it.each([null, undefined, 0, -3, DAY.early])("accepts the bound %s", (bound) => {
    expect(isRangeBoundInvalid(bound)).toBe(false);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, DAY.invalid])("rejects the bound %s", (bound) => {
    expect(isRangeBoundInvalid(bound)).toBe(true);
  });
});

describe("isInvertedRange", () => {
  it("reports a number range whose start is after its end", () => {
    expect(isInvertedRange({ from: 9, to: 2 })).toBe(true);
  });

  it("reports a date range whose start is after its end", () => {
    expect(isInvertedRange({ from: DAY.late, to: DAY.early })).toBe(true);
  });

  it.each([
    { from: 2, to: 9 },
    { from: 9, to: 9 },
    { from: 9, to: null },
  ])("does not report the number range $from to $to", (range) => {
    expect(isInvertedRange(range)).toBe(false);
  });
});

describe("validRangeOrAny", () => {
  it.each([
    { from: 2, to: 9 },
    { from: 4, to: 4 },
    { from: null, to: 0 },
    { from: 0, to: null },
    { from: null, to: null },
  ])("keeps the valid range $from to $to as it is", (range) => {
    expect(validRangeOrAny(range)).toEqual(range);
  });

  it.each([
    { from: 9, to: 2 },
    { from: 5, to: 0 },
    { from: Number.NaN, to: 5 },
    { from: 1, to: Number.NaN },
  ])("reads the invalid range $from to $to as any", (range) => {
    expect(validRangeOrAny(range)).toEqual({ from: null, to: null });
  });
});
