"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type { RangeValue } from "@/lib/filters/range-validation";

import { DateField } from "@/components/date-field";
import { YearPicker } from "@/components/ui/year-picker";
import { parseRangeDay } from "@/lib/filters/range-validation";

import { rangeBoundAria, RangeFieldShell, rangeIssue } from "./range-field-shell";

type DateRangeFieldProps = {
  allowFuture?: boolean;
  id?: string;
  maxLabel?: string;
  minLabel?: string;
  onChange: (value: RangeValue<string>) => void;
  today?: string;
  value: RangeValue<string>;
};

type YearPickerLabels = {
  clear: string;
  next: string;
  prev: string;
};

type YearRangeFieldProps = {
  id?: string;
  max: number;
  maxLabel?: string;
  min: number;
  minLabel?: string;
  onChange: (value: RangeValue<number>) => void;
  pickerLabels: YearPickerLabels;
  value: RangeValue<number>;
};

export function DateRangeField({
  allowFuture,
  id,
  maxLabel,
  minLabel,
  onChange,
  today,
  value,
}: DateRangeFieldProps) {
  const t = useTranslations("common.filters");
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const errorId = `${baseId}-error`;
  const issue = rangeIssue({
    invalidMessage: "invalidDate",
    range: { from: parseRangeDay(value.from), to: parseRangeDay(value.to) },
  });
  const fromAria = rangeBoundAria({ bound: "from", errorId, issue });
  const toAria = rangeBoundAria({ bound: "to", errorId, issue });

  return (
    <RangeFieldShell errorId={errorId} issue={issue}>
      <div className="grid gap-2.5">
        <DateField
          allowFuture={allowFuture}
          ariaLabel={minLabel ?? t("rangeFrom")}
          className="h-9 text-sm max-sm:h-11"
          describedBy={fromAria.describedBy}
          id={`${baseId}-from`}
          invalid={fromAria.invalid}
          onChange={(from) => onChange({ ...value, from })}
          placeholder={t("rangeFrom")}
          today={today}
          value={value.from}
        />
        <DateField
          allowFuture={allowFuture}
          ariaLabel={maxLabel ?? t("rangeTo")}
          className="h-9 text-sm max-sm:h-11"
          describedBy={toAria.describedBy}
          id={`${baseId}-to`}
          invalid={toAria.invalid}
          onChange={(to) => onChange({ ...value, to })}
          placeholder={t("rangeTo")}
          today={today}
          value={value.to}
        />
      </div>
    </RangeFieldShell>
  );
}

export function YearRangeField({
  id,
  max,
  maxLabel,
  min,
  minLabel,
  onChange,
  pickerLabels,
  value,
}: YearRangeFieldProps) {
  const t = useTranslations("common.filters");
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const errorId = `${baseId}-error`;
  const issue = rangeIssue({ invalidMessage: "invalidNumber", range: value });
  const fromAria = rangeBoundAria({ bound: "from", errorId, issue });
  const toAria = rangeBoundAria({ bound: "to", errorId, issue });

  return (
    <RangeFieldShell errorId={errorId} issue={issue}>
      <div className="grid grid-cols-2 gap-2.5">
        <YearPicker
          ariaLabel={minLabel ?? t("rangeFrom")}
          className="max-sm:h-11"
          clearLabel={pickerLabels.clear}
          describedBy={fromAria.describedBy}
          id={`${baseId}-from`}
          invalid={fromAria.invalid}
          max={finiteOr({ bound: value.to, fallback: max })}
          min={min}
          nextLabel={pickerLabels.next}
          onChange={(from) => onChange({ ...value, from })}
          placeholder={t("rangeFrom")}
          prevLabel={pickerLabels.prev}
          value={value.from}
        />
        <YearPicker
          ariaLabel={maxLabel ?? t("rangeTo")}
          className="max-sm:h-11"
          clearLabel={pickerLabels.clear}
          describedBy={toAria.describedBy}
          id={`${baseId}-to`}
          invalid={toAria.invalid}
          max={max}
          min={finiteOr({ bound: value.from, fallback: min })}
          nextLabel={pickerLabels.next}
          onChange={(to) => onChange({ ...value, to })}
          placeholder={t("rangeTo")}
          prevLabel={pickerLabels.prev}
          value={value.to}
        />
      </div>
    </RangeFieldShell>
  );
}

function finiteOr({ bound, fallback }: { bound: Nullable<number>; fallback: number }): number {
  return bound !== null && Number.isFinite(bound) ? bound : fallback;
}
