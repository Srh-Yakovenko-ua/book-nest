import type { EditBookGuardKey, Nullable, UpdateBookInput } from "@app/shared";

import {
  BOOK_EDIT_ERROR_CODES,
  BookEditConflictDetailsSchema,
  resolveEditGuardKeys,
} from "@app/shared";

import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

export type BookEditConflict = {
  guardKeys: EditBookGuardKey[];
  review: "failed" | "loading" | "ready";
};

export function bookEditConflictKeys({
  error,
  request,
}: {
  error: unknown;
  request: UpdateBookInput;
}): Nullable<EditBookGuardKey[]> {
  if (!isBookEditConflict(error)) return null;
  const details = BookEditConflictDetailsSchema.safeParse(error.details);
  return details.success ? details.data.conflictKeys : resolveEditGuardKeys(request);
}

export function isBookEditConflict(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status === HTTP_STATUS.conflict &&
    error.code === BOOK_EDIT_ERROR_CODES.conflict
  );
}

export function outdatedBookEdit(): ApiError {
  return new ApiError(
    HTTP_STATUS.conflict,
    "The book changed after this page was shown",
    undefined,
    BOOK_EDIT_ERROR_CODES.conflict,
  );
}
