"use client";

import type { FieldValues, Resolver } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";

import {
  type FieldIssueMessages,
  type FieldMessageOverrides,
  localizeIssue,
} from "@/lib/localized-issue";

export function useFieldIssueMessages(): FieldIssueMessages {
  const t = useTranslations("common.form");

  return {
    dateInvalid: t("errors.dateInvalid"),
    html: t("errors.html"),
    invalid: t("errors.invalidValue"),
    required: t("errors.required"),
    tooLarge: (max) => t("errors.tooLarge", { max }),
    tooLong: (max) => t("errors.tooLong", { max }),
    tooMany: (max) => t("errors.tooMany", { max }),
    tooShort: (min) => t("errors.tooShort", { min }),
    tooSmall: (min) => t("errors.tooSmall", { min }),
    wholeNumber: t("errors.wholeNumber"),
  };
}

export function useLocalizedResolver<Input extends FieldValues, Output>(
  schema: z.ZodType<Output, Input>,
  overrides: FieldMessageOverrides = {},
): Resolver<Input, unknown, Output> {
  const messages = useFieldIssueMessages();

  const localized = z.custom<Input>().transform((values, context): Output => {
    const parsed = schema.safeParse(values);
    if (parsed.success) return parsed.data;
    for (const issue of parsed.error.issues) {
      context.addIssue({
        code: "custom",
        message: localizeIssue({ issue, messages, overrides, values }),
        path: [...issue.path],
      });
    }
    return z.NEVER;
  });

  return zodResolver(localized);
}
