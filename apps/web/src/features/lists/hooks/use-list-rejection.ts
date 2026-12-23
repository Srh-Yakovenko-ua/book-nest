"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { ListFormApi } from "../components/list-form";

export function useListRejection() {
  const t = useTranslations("lists.manage.errors");
  const tForm = useTranslations("common.form.errors");

  return function explainRejection(error: unknown, form: ListFormApi): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.conflict)) {
      form.setError("name", { message: t("duplicate"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        if (field === "name") return { message: tForm("invalidValue"), path: "name" };
        if (field === "description") return { message: tForm("htmlDescription"), path: field };
        return null;
      },
    });
    return isFullyHandled ? null : tForm("fallback");
  };
}
