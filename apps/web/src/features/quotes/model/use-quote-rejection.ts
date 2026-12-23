"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { QuoteFormApi } from "./quote-form";

const SERVER_CHECKED_FIELDS = ["chapter", "comment", "page", "text"] as const;

export function useQuoteRejection() {
  const t = useTranslations("quotes.dialog.errors");
  const tFormErrors = useTranslations("common.form.errors");

  return function explainRejection({
    error,
    form,
  }: {
    error: unknown;
    form: QuoteFormApi;
  }): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tFormErrors("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        const path = SERVER_CHECKED_FIELDS.find((name) => name === field);
        return path === undefined ? null : { message: tFormErrors("invalidValue"), path };
      },
    });
    return isFullyHandled ? null : t("generic");
  };
}
