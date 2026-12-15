"use client";

import type { RangeValue } from "@/lib/filters/range-validation";

import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";

type LoanDayRangeFilterFieldProps = {
  allowFuture?: boolean;
  description?: string;
  id: string;
  label: string;
  onChange: (next: RangeValue<string>) => void;
  value: RangeValue<string>;
};

export function LoanDayRangeFilterField({
  allowFuture,
  description,
  id,
  label,
  onChange,
  value,
}: LoanDayRangeFilterFieldProps) {
  return (
    <FilterSection description={description} title={label}>
      <DateRangeField allowFuture={allowFuture} id={id} onChange={onChange} value={value} />
    </FilterSection>
  );
}
