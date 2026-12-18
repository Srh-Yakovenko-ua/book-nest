"use client";

import type { Control, FieldErrors } from "react-hook-form";

import { useTranslations } from "next-intl";
import { Controller } from "react-hook-form";

import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";

import type { ReadingResetPlan, ReadingStatusFormValues } from "../model/reading-status-form";

type ReadingResetConsequencesProps = {
  control: Control<ReadingStatusFormValues>;
  errors: FieldErrors<ReadingStatusFormValues>;
  plan: ReadingResetPlan;
};

export function ReadingResetConsequences({ control, errors, plan }: ReadingResetConsequencesProps) {
  const t = useTranslations("books.details.reading.statusDialog.reset");

  if (plan.clearedFields.length === 0 && plan.savedPage === null) return null;

  return (
    <div className="flex flex-col gap-3 rounded-md border border-warning/40 bg-warning/10 p-3.5">
      {plan.clearedFields.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-foreground" id="status-reset-cleared">
            {t("cleared")}
          </p>
          <ul
            aria-labelledby="status-reset-cleared"
            className="list-disc pl-5 text-sm text-foreground"
          >
            {plan.clearedFields.map((field) => (
              <li key={field}>{t(`fields.${field}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {plan.savedPage === null ? null : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-foreground">{t("currentPage", { page: plan.savedPage })}</p>
          <Controller
            control={control}
            name="resetPage"
            render={({ field }) => (
              <label
                className="flex cursor-pointer items-center gap-2.5"
                htmlFor="status-reset-page"
              >
                <Checkbox
                  checked={field.value}
                  id="status-reset-page"
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
                <span className="text-sm text-foreground">{t("resetPage")}</span>
              </label>
            )}
          />
        </div>
      )}

      {plan.losses.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <Controller
            control={control}
            name="confirmLoss"
            render={({ field }) => (
              <label
                className="flex cursor-pointer items-start gap-2.5"
                htmlFor="status-confirm-loss"
              >
                <Checkbox
                  aria-describedby={errors.confirmLoss ? "status-confirm-loss-error" : undefined}
                  aria-invalid={errors.confirmLoss !== undefined}
                  aria-required
                  checked={field.value}
                  className="mt-0.5"
                  id="status-confirm-loss"
                  onBlur={field.onBlur}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  ref={field.ref}
                />
                <span className="text-sm font-medium text-foreground">{t("confirmLoss")}</span>
              </label>
            )}
          />
          <FieldError error={errors.confirmLoss} id="status-confirm-loss-error" />
        </div>
      ) : null}
    </div>
  );
}
