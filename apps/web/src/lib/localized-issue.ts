import type { z } from "zod";

import { noHtmlTags } from "@app/shared";

export type FieldIssueMessages = {
  dateInvalid: string;
  html: string;
  invalid: string;
  required: string;
  tooLarge: (max: number) => string;
  tooLong: (max: number) => string;
  tooMany: (max: number) => string;
  tooShort: (min: number) => string;
  tooSmall: (min: number) => string;
  wholeNumber: string;
};

export type FieldMessageOverrides = Record<string, { invalid?: string; required?: string }>;

type Issue = z.core.$ZodIssue;

export function localizeIssue({
  issue,
  messages,
  overrides,
  values,
}: {
  issue: Issue;
  messages: FieldIssueMessages;
  overrides: FieldMessageOverrides;
  values: unknown;
}): string {
  const override = overrides[issue.path.join(".")];
  const value = valueAt(values, issue.path);
  if (isBlank(value)) return override?.required ?? override?.invalid ?? messages.required;
  if (typeof value === "string" && !noHtmlTags(value)) return messages.html;
  return limitMessage(issue, messages) ?? override?.invalid ?? messages.invalid;
}

function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  return Array.isArray(value) && value.length === 0;
}

function limitMessage(issue: Issue, messages: FieldIssueMessages): string | undefined {
  switch (issue.code) {
    case "invalid_format":
      return issue.format === "date" ? messages.dateInvalid : undefined;
    case "invalid_type":
      return issue.expected === "int" ? messages.wholeNumber : undefined;
    case "too_big": {
      const max = Number(issue.maximum);
      if (issue.origin === "string") return messages.tooLong(max);
      if (issue.origin === "array") return messages.tooMany(max);
      return issue.origin === "date" ? messages.dateInvalid : messages.tooLarge(max);
    }
    case "too_small": {
      const min = Number(issue.minimum);
      if (issue.origin === "string") return messages.tooShort(min);
      return issue.origin === "number" ? messages.tooSmall(min) : undefined;
    }
    default:
      return undefined;
  }
}

function valueAt(values: unknown, path: readonly PropertyKey[]): unknown {
  return path.reduce<unknown>(
    (current, key) =>
      typeof current === "object" && current !== null ? Reflect.get(current, key) : undefined,
    values,
  );
}
