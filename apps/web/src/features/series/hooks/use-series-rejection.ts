"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { SeriesFormApi } from "@/features/books";

import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

export function useSeriesRejection() {
  const t = useTranslations("series.editDialog");
  const tForm = useTranslations("common.form.errors");

  return function explainRejection(error: unknown, form: SeriesFormApi): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.conflict)) {
      form.setError("name", { message: t("duplicate"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.unprocessableEntity)) {
      form.setError("totalBooks", { message: t("totalBooksTooLow"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        switch (field) {
          case "authors":
          case "genres":
          case "name":
          case "totalBooks":
            return { message: tForm("invalidValue"), path: field };
          case "description":
            return { message: tForm("htmlDescription"), path: field };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : tForm("fallback");
  };
}
