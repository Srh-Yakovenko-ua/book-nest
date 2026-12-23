"use client";

import type { Nullable, ReadingLossField, ReadingProgressView } from "@app/shared";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

import { READING_FORM_LIMITS } from "../model/reading-status-form";

export type ReadingLossConflict = {
  losses: readonly ReadingLossField[];
  phase: "failed" | "loading" | "ready";
};

type ReadingLossConflictNoticeProps = {
  conflict: ReadingLossConflict;
  onRetry: () => void;
  progress: Nullable<ReadingProgressView>;
};

export function ReadingLossConflictNotice({
  conflict,
  onRetry,
  progress,
}: ReadingLossConflictNoticeProps) {
  const t = useTranslations("books.details.reading.statusDialog");
  const tForm = useTranslations("common.form.errors");
  const tConflict = useTranslations("books.editConflict");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const regionRef = useRef<HTMLDivElement>(null);
  const { losses, phase } = conflict;

  useEffect(() => {
    if (phase === "ready") regionRef.current?.focus();
  }, [phase]);

  function currentValue(field: ReadingLossField): string {
    const value = progress?.[field] ?? null;
    if (value === null) return tConflict("emptyValue");
    if (typeof value === "string") return value;
    return tCommon("ratingValueText", { max: READING_FORM_LIMITS.rating, value });
  }

  return (
    <div
      className="flex flex-col items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      ref={regionRef}
      tabIndex={-1}
    >
      <p role="alert">{tForm("conflict")}</p>
      {phase === "ready" ? (
        <>
          <p>
            {t("conflict.refreshed", {
              fields: format.list(
                losses.map((field) => t(`conflict.fields.${field}`)),
                { type: "conjunction" },
              ),
            })}
          </p>
          <dl className="flex w-full flex-col gap-1">
            {losses.map((field) => (
              <div key={field}>
                <dt className="text-xs text-muted-foreground">
                  {t(`reset.fields.${field}`)}. {tConflict("currentValue")}
                </dt>
                <dd className="line-clamp-6 break-words whitespace-pre-wrap">
                  {currentValue(field)}
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          {phase === "failed" ? <p role="alert">{tForm("refetch")}</p> : null}
          <Button
            className="h-auto min-h-11 whitespace-normal sm:min-h-8"
            loading={phase === "loading"}
            onClick={onRetry}
            size="sm"
            type="button"
            variant="secondary"
          >
            {t("conflict.refresh")}
          </Button>
        </>
      )}
    </div>
  );
}
