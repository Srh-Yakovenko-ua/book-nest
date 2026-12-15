import type { RangeValue } from "@/lib/filters/range-validation";

import { isInvertedDayRange, isStorableDay } from "@/lib/filter-chips";
import { isRangeValid, parseRangeDay } from "@/lib/filters/range-validation";

export function isLoanDayRangeApplied({ from, to }: RangeValue<string>): boolean {
  return (isStorableDay(from) || isStorableDay(to)) && !isInvertedDayRange(from, to);
}

export function isLoanDayRangeValid({ from, to }: RangeValue<string>): boolean {
  return isRangeValid({ from: parseRangeDay(from), to: parseRangeDay(to) });
}
