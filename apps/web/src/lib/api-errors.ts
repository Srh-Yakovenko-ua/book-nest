import type { ValueOf } from "@app/shared";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

import { SessionSupersededError } from "@/lib/auth-bridge";
import { ApiError, RequestTimeoutError } from "@/lib/http-client";

export const HTTP_STATUS = {
  badRequest: 400,
  conflict: 409,
  forbidden: 403,
  notFound: 404,
  requestTimeout: 408,
  tooManyRequests: 429,
  unauthorized: 401,
  unprocessableEntity: 422,
} as const;

const CLIENT_ERROR_STATUS = { first: 400, last: 499 } as const;

export type MutationErrorClass =
  { error: ApiError; kind: "rejected" } | { error: unknown; kind: "unknown" };

type HttpStatus = ValueOf<typeof HTTP_STATUS>;

export function applyFieldErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  err: unknown,
): boolean {
  if (!(err instanceof ApiError) || !err.fieldErrors?.length) return false;
  for (const fieldError of err.fieldErrors) {
    form.setError(fieldError.field as Path<T>, { message: fieldError.message });
  }
  return true;
}

export function applyMessageToFields<T extends FieldValues>(
  form: UseFormReturn<T>,
  fields: Path<T>[],
  message: string,
): void {
  for (const field of fields) {
    form.setError(field, { message });
  }
}

export function classifyMutationError(error: unknown): MutationErrorClass {
  if (error instanceof ApiError && isDefinitiveRejection(error.status)) {
    return { error, kind: "rejected" };
  }
  return { error, kind: "unknown" };
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof RequestTimeoutError || err instanceof SessionSupersededError) return fallback;
  if (err instanceof ApiError) {
    const first = err.fieldErrors?.[0]?.message;
    if (first) return first;
    if (err.message && !err.message.startsWith("HTTP ")) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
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
