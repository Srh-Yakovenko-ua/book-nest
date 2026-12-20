"use client";

import type { Nullable, TrashParentLocator, TrashParentType } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { TrashRowFailure } from "../model/restore-failure";

const FAILURE_TONE = {
  error: "bg-error-soft text-error",
  info: "bg-info-soft text-info",
} as const;

type TrashRowFailureNoticeProps = {
  failure: TrashRowFailure;
  onShowParent: (type: TrashParentType) => void;
  parent: Nullable<TrashParentLocator>;
};

export function TrashRowFailureNotice({
  failure,
  onShowParent,
  parent,
}: TrashRowFailureNoticeProps) {
  const t = useTranslations("trash.rowFailure");
  const { message, tone } = describeFailure();
  const parentToShow = failure.kind === "parentInactive" ? parent?.type : undefined;

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between",
        FAILURE_TONE[tone],
      )}
      role="alert"
    >
      <p className="flex min-w-0 items-start gap-2">
        <UiIcon aria-hidden className="mt-0.5 shrink-0" name="alert-circle" size={16} />
        <span className="min-w-0">{message}</span>
      </p>
      {parentToShow === undefined ? null : (
        <Button
          className="w-full sm:w-auto"
          onClick={() => onShowParent(parentToShow)}
          size="sm"
          variant="outline"
        >
          {t(`showParent.${parentToShow}`)}
        </Button>
      )}
    </div>
  );

  function describeFailure(): { message: string; tone: keyof typeof FAILURE_TONE } {
    switch (failure.kind) {
      case "conflict":
        return { message: t(`conflict.${failure.reason}`), tone: "error" };
      case "parentInactive":
        return { message: t(`parentInactive.${parent?.type ?? "unknown"}`), tone: "error" };
      case "rejected":
        return { message: t("rejected"), tone: "error" };
      case "stale":
        return { message: t("stale"), tone: "info" };
      default:
        return assertNever(failure);
    }
  }
}
