import type { Nullable } from "@app/shared";

import { isAfter, isValid, parse } from "date-fns";

import { ISO_DAY } from "@/lib/iso-day";

export type RangeValue<TValue> = { from: Nullable<TValue>; to: Nullable<TValue> };

type RangeBound<TValue> = Nullable<TValue> | undefined;

type RangeBounds<TValue> = { from?: RangeBound<TValue>; to?: RangeBound<TValue> };

type RangeInput = RangeBounds<Date> | RangeBounds<number>;

type RangeNumberInput = {
  max?: number;
  min?: number;
  raw: string;
  step?: number;
};

const RANGE_NUMBER_PATTERN = {
  decimal: /^-?\d+(?:[.,]\d+)?$/,
  integer: /^-?\d+$/,
} as const;

export function isInvertedRange({ from, to }: RangeInput): boolean {
  if (from instanceof Date && to instanceof Date) {
    return isValid(from) && isValid(to) && isAfter(from, to);
  }
  if (typeof from === "number" && typeof to === "number") return from > to;
  return false;
}

export function isRangeBoundInvalid(bound: RangeBound<Date> | RangeBound<number>): boolean {
  if (bound === null || bound === undefined) return false;
  if (bound instanceof Date) return !isValid(bound);
  return !Number.isFinite(bound);
}

export function isRangeValid(range: RangeInput): boolean {
  if (isRangeBoundInvalid(range.from) || isRangeBoundInvalid(range.to)) return false;
  return !isInvertedRange(range);
}

export function parseRangeDay(raw: RangeBound<string>): Nullable<Date> {
  if (raw === null || raw === undefined || raw.trim() === "") return null;
  return parse(raw.trim(), ISO_DAY.format, new Date());
}

export function parseRangeNumber({ max, min, raw, step }: RangeNumberInput): Nullable<number> {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const pattern =
    step === undefined || Number.isInteger(step)
      ? RANGE_NUMBER_PATTERN.integer
      : RANGE_NUMBER_PATTERN.decimal;
  if (!pattern.test(trimmed)) return Number.NaN;
  const parsed = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(parsed)) return Number.NaN;
  if (min !== undefined && parsed < min) return Number.NaN;
  if (max !== undefined && parsed > max) return Number.NaN;
  return parsed;
}

export function validRangeOrAny(range: RangeValue<number>): RangeValue<number> {
  return isRangeValid(range) ? range : { from: null, to: null };
}
