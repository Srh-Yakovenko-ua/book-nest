"use client";

import type { UseFormReturn } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import { useLocalizedResolver } from "@/hooks/use-localized-resolver";

import type { LoanFormValues } from "./loan-form";

import { buildLoanFormSchema } from "./loan-form";

export type LoanFormApi = UseFormReturn<LoanFormValues, unknown, LoanFormValues>;

export function useLoanForm({
  defaults,
  isLoanDateRequired,
  today,
}: {
  defaults: LoanFormValues;
  isLoanDateRequired: boolean;
  today: string;
}): LoanFormApi {
  const t = useTranslations("books.details.loan.errors");
  const tContact = useTranslations("loans.contactPicker");

  return useForm<LoanFormValues, unknown, LoanFormValues>({
    defaultValues: defaults,
    mode: "onTouched",
    resolver: useLocalizedResolver(buildLoanFormSchema({ isLoanDateRequired, today }), {
      expectedReturnDate: { invalid: t("returnBeforeLoan"), required: t("reminderNeedsDate") },
      loanContactId: { required: tContact("required") },
      loanDate: { invalid: t("loanDateFuture"), required: t("dateInvalid") },
    }),
    shouldFocusError: false,
  });
}
