"use client";

import type { Nullable } from "@app/shared";

import { LOAN_SCHEDULE_MESSAGES } from "@app/shared";
import { useTranslations } from "next-intl";

import type { FieldErrorTarget } from "@/lib/api-errors";
import type { FieldError } from "@/lib/http-client";

import { applyMappedFieldErrors } from "@/lib/api-errors";

import type { LoanFormValues } from "./loan-form";
import type { LoanFormApi } from "./use-loan-form";

import { toLoanErrorKey } from "./loan-error";

export function useLoanRejection() {
  const t = useTranslations("books.details.loan.errors");
  const tForm = useTranslations("common.form.errors");

  function scheduleMessage(message: string): string {
    switch (message) {
      case LOAN_SCHEDULE_MESSAGES.reminderNeedsReturnDate:
        return t("reminderNeedsDate");
      case LOAN_SCHEDULE_MESSAGES.returnBeforeLoan:
        return t("returnBeforeLoan");
      default:
        return t("dateInvalid");
    }
  }

  function targetOf({ field, message }: FieldError): Nullable<FieldErrorTarget<LoanFormValues>> {
    switch (field) {
      case "expectedReturnDate":
        return { message: scheduleMessage(message), path: field };
      case "loanDate":
        return { message: t("loanDateFuture"), path: field };
      case "note":
        return { message: tForm("invalidValue"), path: field };
      default:
        return null;
    }
  }

  return function explainRejection({
    error,
    form,
    isContactFixed,
  }: {
    error: unknown;
    form: LoanFormApi;
    isContactFixed: boolean;
  }): Nullable<string> {
    const errorKey = toLoanErrorKey(error);
    const isContactProblem = errorKey === "contactArchived" || errorKey === "contactNotFound";
    if (isContactProblem && !isContactFixed) {
      form.setError("loanContactId", { message: t(errorKey), type: "server" });
      return null;
    }
    if (errorKey !== "generic") return t(errorKey);
    const { isFullyHandled } = applyMappedFieldErrors({ error, form, targetOf });
    return isFullyHandled ? null : t("generic");
  };
}
