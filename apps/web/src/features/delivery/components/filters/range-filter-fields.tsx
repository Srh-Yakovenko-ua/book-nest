"use client";

import { useTranslations } from "next-intl";

import type { RangeValue } from "@/lib/filters/range-validation";

import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { FilterSection } from "@/components/filters/filter-section";

type BookCountFilterFieldProps = {
  description: string;
  onChange: (next: RangeValue<number>) => void;
  value: RangeValue<number>;
};

type OrderDateFilterFieldProps = {
  onChange: (next: RangeValue<string>) => void;
  value: RangeValue<string>;
};

const BOOK_COUNT_BOUNDS = { min: 0 } as const;

export function BookCountFilterField({ description, onChange, value }: BookCountFilterFieldProps) {
  const t = useTranslations("delivery.advancedFilters");
  const label = t("sections.booksCount");

  return (
    <FilterSection description={description} title={label}>
      <NumberRangeField
        maxLabel={t("booksCount.max")}
        min={BOOK_COUNT_BOUNDS.min}
        minLabel={t("booksCount.min")}
        onChange={onChange}
        value={value}
      />
    </FilterSection>
  );
}

export function OrderDateFilterField({ onChange, value }: OrderDateFilterFieldProps) {
  const t = useTranslations("delivery.advancedFilters.sections");
  const label = t("orderDate");

  return (
    <FilterSection title={label}>
      <DateRangeField onChange={onChange} value={value} />
    </FilterSection>
  );
}
