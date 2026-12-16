"use client";

import { addYears, getYear } from "date-fns";
import { useTranslations } from "next-intl";

import type { RangeValue } from "@/lib/filters/range-validation";

import { YearRangeField } from "@/components/filters/fields/calendar-range-fields";
import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { FilterSection } from "@/components/filters/filter-section";
import { Slider } from "@/components/ui/slider";

type RangeFilterFieldProps = {
  label: string;
  onChange: (next: RangeValue<number>) => void;
  value: RangeValue<number>;
};

const BOOK_RANGE_BOUNDS = {
  pages: { min: 0 },
  rating: { max: 10, min: 0.5, step: 0.5 },
  year: { min: 1000 },
} as const;

export function PageCountFilterField({ label, onChange, value }: RangeFilterFieldProps) {
  const t = useTranslations("books.library.filters.range");

  return (
    <FilterSection title={label}>
      <NumberRangeField
        maxLabel={t("pagesMax")}
        min={BOOK_RANGE_BOUNDS.pages.min}
        minLabel={t("pagesMin")}
        onChange={onChange}
        value={value}
      />
    </FilterSection>
  );
}

export function PublicationYearFilterField({ label, onChange, value }: RangeFilterFieldProps) {
  const t = useTranslations("books.library.filters");

  return (
    <FilterSection title={label}>
      <YearRangeField
        max={getYear(addYears(new Date(), 1))}
        maxLabel={t("range.yearMax")}
        min={BOOK_RANGE_BOUNDS.year.min}
        minLabel={t("range.yearMin")}
        onChange={onChange}
        pickerLabels={{
          clear: t("yearPicker.clear"),
          next: t("yearPicker.next"),
          prev: t("yearPicker.prev"),
        }}
        value={value}
      />
    </FilterSection>
  );
}

export function RatingFilterField({ label, onChange, value }: RangeFilterFieldProps) {
  const t = useTranslations("books.library.filters.rating");
  const { max, min, step } = BOOK_RANGE_BOUNDS.rating;
  const low = value.from ?? min;
  const high = value.to ?? max;
  const isAnyRating = low <= min && high >= max;

  return (
    <FilterSection title={label}>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-muted-foreground tabular-nums">
          {isAnyRating ? t("any") : `${low} – ${high}`}
        </p>
        <Slider
          className="max-sm:py-5"
          max={max}
          min={min}
          onValueChange={([nextLow = min, nextHigh = max]) =>
            onChange({
              from: nextLow <= min ? null : nextLow,
              to: nextHigh >= max ? null : nextHigh,
            })
          }
          step={step}
          thumbLabels={[t("minLabel"), t("maxLabel")]}
          value={[low, high]}
        />
      </div>
    </FilterSection>
  );
}
