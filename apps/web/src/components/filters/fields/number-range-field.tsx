"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import type { RangeValue } from "@/lib/filters/range-validation";

import { Input } from "@/components/ui/input";
import { blockNegativeNumberKeys } from "@/lib/block-negative-number-keys";
import { parseRangeNumber } from "@/lib/filters/range-validation";

import type { RangeBoundKey } from "./range-field-shell";

import { rangeBoundAria, RangeFieldShell, rangeIssue } from "./range-field-shell";

type NumberRangeFieldProps = {
  disabled?: boolean;
  id?: string;
  max?: number;
  maxLabel?: string;
  min?: number;
  minLabel?: string;
  onChange: (value: RangeValue<number>) => void;
  step?: number;
  unit?: string;
  value: RangeValue<number>;
};

type RawRange = Record<RangeBoundKey, string>;

export function NumberRangeField({
  disabled,
  id,
  max,
  maxLabel,
  min,
  minLabel,
  onChange,
  step,
  unit,
  value,
}: NumberRangeFieldProps) {
  const t = useTranslations("common.filters");
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const errorId = `${baseId}-error`;
  const [raw, setRaw] = useState<RawRange>(() => rawRangeOf(value));
  const [published, setPublished] = useState(value);
  const issue = disabled ? null : rangeIssue({ invalidMessage: "invalidNumber", range: value });
  const boundLabels: Record<RangeBoundKey, string> = {
    from: minLabel ?? t("rangeFrom"),
    to: maxLabel ?? t("rangeTo"),
  };
  const placeholders: Record<RangeBoundKey, string> = {
    from: t("rangeFrom"),
    to: t("rangeTo"),
  };

  if (!isSameRange(published, value)) {
    setPublished(value);
    setRaw(rawRangeOf(value));
  }

  function handleChange({ bound, text }: { bound: RangeBoundKey; text: string }) {
    const nextRaw = { ...raw, [bound]: text };
    const next = {
      from: parseRangeNumber({ max, min, raw: nextRaw.from, step }),
      to: parseRangeNumber({ max, min, raw: nextRaw.to, step }),
    };
    setRaw(nextRaw);
    setPublished(next);
    onChange(next);
  }

  function renderBound(bound: RangeBoundKey) {
    const aria = rangeBoundAria({ bound, errorId, issue });

    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          aria-describedby={aria.describedBy}
          aria-invalid={aria.invalid ? true : undefined}
          aria-label={boundLabels[bound]}
          autoComplete="off"
          className="max-sm:h-11"
          disabled={disabled}
          id={`${baseId}-${bound}`}
          inputMode={step === undefined || Number.isInteger(step) ? "numeric" : "decimal"}
          onChange={(event) => handleChange({ bound, text: event.target.value })}
          onKeyDown={min !== undefined && min >= 0 ? blockNegativeNumberKeys : undefined}
          placeholder={placeholders[bound]}
          type="text"
          value={raw[bound]}
        />
        {unit === undefined ? null : (
          <span className="shrink-0 text-sm text-muted-foreground">{unit}</span>
        )}
      </div>
    );
  }

  return (
    <RangeFieldShell errorId={errorId} issue={issue}>
      <div className="grid grid-cols-2 gap-2.5">
        {renderBound("from")}
        {renderBound("to")}
      </div>
    </RangeFieldShell>
  );
}

function isSameRange(left: RangeValue<number>, right: RangeValue<number>): boolean {
  return Object.is(left.from, right.from) && Object.is(left.to, right.to);
}

function rawBoundOf(bound: Nullable<number>): string {
  return bound === null || !Number.isFinite(bound) ? "" : String(bound);
}

function rawRangeOf(value: RangeValue<number>): RawRange {
  return { from: rawBoundOf(value.from), to: rawBoundOf(value.to) };
}
