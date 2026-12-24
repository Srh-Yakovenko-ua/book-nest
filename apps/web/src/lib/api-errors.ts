import type { Nullable, ValueOf } from "@app/shared";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

import { ApiError, type FieldError } from "@/lib/http-client";

export const HTTP_STATUS = {
  badRequest: 400,
  conflict: 409,
  forbidden: 403,
  locked: 423,
  notFound: 404,
  requestTimeout: 408,
  tooManyRequests: 429,
  unauthorized: 401,
  unprocessableEntity: 422,
} as const;

const CLIENT_ERROR_STATUS = { first: 400, last: 499 } as const;

export type FieldErrorTarget<T extends FieldValues> = { message: string; path: Path<T> };

export type MutationErrorClass =
  { error: ApiError; kind: "rejected" } | { error: unknown; kind: "unknown" };

type HttpStatus = ValueOf<typeof HTTP_STATUS>;

export function applyMappedFieldErrors<T extends FieldValues>({
  error,
  form,
  targetOf,
}: {
  error: unknown;
  form: Pick<UseFormReturn<T>, "setError">;
  targetOf: (fieldError: FieldError) => Nullable<FieldErrorTarget<T>>;
}): { isFullyHandled: boolean } {
  const fieldErrors = error instanceof ApiError ? (error.fieldErrors ?? []) : [];
  let isFullyHandled = fieldErrors.length > 0;

  for (const fieldError of fieldErrors) {
    const target = targetOf(fieldError);
    if (target === null) {
      isFullyHandled = false;
      continue;
    }
    form.setError(target.path, { message: target.message, type: "server" });
  }

  return { isFullyHandled };
}

export function classifyMutationError(error: unknown): MutationErrorClass {
  if (error instanceof ApiError && isDefinitiveRejection(error.status)) {
    return { error, kind: "rejected" };
  }
  return { error, kind: "unknown" };
}

export function isApiErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}

export function isApiErrorStatus(error: unknown, status: HttpStatus): boolean {
  return error instanceof ApiError && error.status === status;
}

function isDefinitiveRejection(status: number): boolean {
  if (status === HTTP_STATUS.requestTimeout) return false;
  return status >= CLIENT_ERROR_STATUS.first && status <= CLIENT_ERROR_STATUS.last;
}
