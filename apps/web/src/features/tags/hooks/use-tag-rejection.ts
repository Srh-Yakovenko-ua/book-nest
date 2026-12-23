"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { TagFormApi } from "../components/tag-form";

import { isDuplicateTagNameError } from "../model/tag-form";

export function useTagRejection() {
  const t = useTranslations("tags.errors");
  const tForm = useTranslations("common.form.errors");

  return function explainRejection(error: unknown, form: TagFormApi): Nullable<string> {
    if (isDuplicateTagNameError(error)) {
      form.setError("name", { message: t("duplicate"), type: "server" });
      return null;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        if (field === "name") return { message: tForm("invalidValue"), path: field };
        if (field === "description") return { message: tForm("htmlDescription"), path: field };
        return null;
      },
    });
    return isFullyHandled ? null : tForm("fallback");
  };
}
