"use client";

import type { LoanDirection } from "@app/shared";

import { LOAN_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller } from "react-hook-form";

import { DateField } from "@/components/date-field";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import type { LoanFormApi } from "../model/use-loan-form";

type LoanTermsFieldsProps = {
  direction: LoanDirection;
  form: LoanFormApi;
  isLoanDateRequired: boolean;
  today: string;
};

const DATE_CONTROL = "h-11 sm:h-10";

const RETURN_DATE_DEPENDENCY = { deps: "expectedReturnDate" } as const;

export function LoanTermsFields({
  direction,
  form,
  isLoanDateRequired,
  today,
}: LoanTermsFieldsProps) {
  const t = useTranslations("books.details.loan");
  const id = useId();
  const ids = {
    loanDate: `${id}-loan-date`,
    loanDateError: `${id}-loan-date-error`,
    note: `${id}-note`,
    noteCounter: `${id}-note-counter`,
    noteError: `${id}-note-error`,
    remind: `${id}-remind`,
    returnDate: `${id}-return-date`,
    returnDateError: `${id}-return-date-error`,
  };
  const {
    control,
    formState: { errors },
  } = form;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <FormFieldLabel
            htmlFor={ids.loanDate}
            requirement={isLoanDateRequired ? "required" : "optional"}
          >
            {t(`${direction}.loanDate`)}
          </FormFieldLabel>
          <Controller
            control={control}
            name="loanDate"
            render={({ field }) => (
              <DateField
                ariaLabel={t(`${direction}.loanDate`)}
                className={DATE_CONTROL}
                describedBy={errors.loanDate ? ids.loanDateError : undefined}
                id={ids.loanDate}
                invalid={errors.loanDate !== undefined}
                onChange={(next) => field.onChange(next ?? "")}
                placeholder={t("fields.datePlaceholder")}
                required={isLoanDateRequired}
                today={today}
                value={field.value}
              />
            )}
            rules={RETURN_DATE_DEPENDENCY}
          />
          <FieldError error={errors.loanDate} id={ids.loanDateError} />
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <FormFieldLabel htmlFor={ids.returnDate} requirement="optional">
            {t("fields.returnDate")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="expectedReturnDate"
            render={({ field }) => (
              <DateField
                allowFuture
                ariaLabel={t("fields.returnDate")}
                className={DATE_CONTROL}
                describedBy={errors.expectedReturnDate ? ids.returnDateError : undefined}
                id={ids.returnDate}
                invalid={errors.expectedReturnDate !== undefined}
                onChange={(next) => field.onChange(next ?? "")}
                placeholder={t("fields.datePlaceholder")}
                today={today}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.expectedReturnDate} id={ids.returnDateError} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={ids.note} requirement="optional">
          {t("fields.note")}
        </FormFieldLabel>
        <Controller
          control={control}
          name="note"
          render={({ field }) => (
            <>
              <Textarea
                aria-describedby={
                  errors.note ? `${ids.noteError} ${ids.noteCounter}` : ids.noteCounter
                }
                aria-invalid={errors.note !== undefined}
                id={ids.note}
                maxLength={LOAN_INPUT_LIMITS.noteMax}
                onBlur={field.onBlur}
                onChange={field.onChange}
                placeholder={t("fields.notePlaceholder")}
                value={field.value}
              />
              <div className="flex items-center justify-between gap-2">
                <FieldError error={errors.note} id={ids.noteError} />
                <span
                  className="ml-auto text-xs text-muted-foreground tabular-nums"
                  id={ids.noteCounter}
                >
                  {field.value.length}/{LOAN_INPUT_LIMITS.noteMax}
                </span>
              </div>
            </>
          )}
        />
      </div>

      <Controller
        control={control}
        name="remindToReturn"
        render={({ field }) => (
          <label
            className="flex cursor-pointer items-center justify-between gap-3 max-sm:min-h-11"
            htmlFor={ids.remind}
          >
            <span className="text-sm text-foreground">{t("fields.remindToReturn")}</span>
            <Switch checked={field.value} id={ids.remind} onCheckedChange={field.onChange} />
          </label>
        )}
        rules={RETURN_DATE_DEPENDENCY}
      />
    </>
  );
}
