"use client";

import type { LoanHistoryDetailView, Nullable } from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { isAfter, isBefore, parseISO } from "date-fns";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DateField } from "@/components/date-field";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { useProfileTimeZone } from "@/features/settings";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import { ISO_DAY, todayIsoDay } from "@/lib/iso-day";

import { useLoanCorrection } from "../../model/use-loan-correction";
import { LoanCorrectionForm } from "./loan-correction-form";

type ReturnedDateMessages = {
  beforeLoanDate: string;
  inFuture: string;
  required: string;
};

type ReturnedDateValues = { returnedDate: string };

const FIELD_IDS = {
  error: "loan-history-returned-date-error",
  input: "loan-history-returned-date",
} as const;

export function ReturnedDateForm({
  loan,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { loan: LoanHistoryDetailView }) {
  const t = useTranslations("loans.history.correctDate");
  const tForm = useTranslations("common.form.errors");
  const today = todayIsoDay(useProfileTimeZone());
  const [baseline, setBaseline] = useState(loan.returnedDate);
  const correction = useLoanCorrection({
    loanId: loan.id,
    messages: { error: t("error"), success: t("success") },
    onDone,
  });

  const form = useForm<ReturnedDateValues>({
    defaultValues: { returnedDate: baseline },
    mode: "onTouched",
    resolver: zodResolver(
      buildReturnedDateSchema({
        loanDate: loan.loanDate,
        messages: {
          beforeLoanDate: t("beforeLoanDate"),
          inFuture: t("inFuture"),
          required: t("required"),
        },
        today,
      }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
  } = form;
  const returnedDate = useWatch({ control, name: "returnedDate" });

  function save(values: ReturnedDateValues) {
    correction.correct({
      isSaved: (saved) => saved.returnedDate === values.returnedDate,
      mapFieldErrors: (error) =>
        applyMappedFieldErrors({
          error,
          form,
          targetOf: ({ field }) =>
            field === "returnedDate" ? { message: tForm("invalidValue"), path: field } : null,
        }).isFullyHandled,
      onLaterInput: () => setBaseline(values.returnedDate),
      payload: values,
      readInput: () => getValues(),
    });
  }

  return (
    <LoanCorrectionForm
      correction={correction}
      isDirty={returnedDate !== baseline}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={() => void handleSubmit(save)()}
      submitCount={submitCount}
    >
      <div className="flex flex-col gap-2">
        <FormFieldLabel htmlFor={FIELD_IDS.input} requirement="required">
          {t("label")}
        </FormFieldLabel>
        <Controller
          control={control}
          name="returnedDate"
          render={({ field }) => (
            <DateField
              ariaLabel={t("label")}
              className="h-11 sm:h-10"
              describedBy={errors.returnedDate ? FIELD_IDS.error : undefined}
              id={FIELD_IDS.input}
              invalid={errors.returnedDate !== undefined}
              onChange={(next) => field.onChange(next ?? "")}
              required
              today={today}
              value={field.value}
            />
          )}
        />
        <FieldError error={errors.returnedDate} id={FIELD_IDS.error} />
      </div>
    </LoanCorrectionForm>
  );
}

function buildReturnedDateSchema({
  loanDate,
  messages,
  today,
}: {
  loanDate: Nullable<string>;
  messages: ReturnedDateMessages;
  today: string;
}) {
  return z.object({
    returnedDate: z
      .string()
      .refine((value) => ISO_DAY.pattern.test(value), messages.required)
      .refine((value) => !isAfter(parseISO(value), parseISO(today)), messages.inFuture)
      .refine(
        (value) => loanDate === null || !isBefore(parseISO(value), parseISO(loanDate)),
        messages.beforeLoanDate,
      ),
  });
}
