"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { RangeValue } from "@/lib/filters/range-validation";

import { isInvertedRange, isRangeBoundInvalid } from "@/lib/filters/range-validation";

export type RangeBoundKey = "from" | "to";

export type RangeIssue = {
  bounds: readonly RangeBoundKey[];
  message: RangeIssueMessage;
};

type RangeFieldShellProps = {
  children: ReactNode;
  errorId: string;
  issue: Nullable<RangeIssue>;
};

type RangeIssueInput = {
  invalidMessage: Exclude<RangeIssueMessage, "rangeError">;
  range: RangeValue<Date> | RangeValue<number>;
};

type RangeIssueMessage = "invalidDate" | "invalidNumber" | "rangeError";

const RANGE_BOUND_KEYS = ["from", "to"] as const satisfies readonly RangeBoundKey[];

export function rangeBoundAria({
  bound,
  errorId,
  issue,
}: {
  bound: RangeBoundKey;
  errorId: string;
  issue: Nullable<RangeIssue>;
}): { describedBy: string | undefined; invalid: boolean } {
  const invalid = issue?.bounds.includes(bound) === true;
  return { describedBy: invalid ? errorId : undefined, invalid };
}

export function RangeFieldShell({ children, errorId, issue }: RangeFieldShellProps) {
  const t = useTranslations("common.filters");

  return (
    <div>
      <div className="flex flex-col gap-1.5">{children}</div>
      <div aria-live="polite">
        {issue === null ? null : (
          <p className="mt-1.5 text-xs text-destructive" id={errorId}>
            {t(issue.message)}
          </p>
        )}
      </div>
    </div>
  );
}

export function rangeIssue({ invalidMessage, range }: RangeIssueInput): Nullable<RangeIssue> {
  const invalidBounds = RANGE_BOUND_KEYS.filter((bound) => isRangeBoundInvalid(range[bound]));
  if (invalidBounds.length > 0) return { bounds: invalidBounds, message: invalidMessage };
  if (isInvertedRange(range)) return { bounds: RANGE_BOUND_KEYS, message: "rangeError" };
  return null;
}
