import type { BulkRestoreItemResult } from "@app/shared";

import { BOOK_SERIES_PART_NUMBER_TAKEN_CODE, TRASH_RESTORE_ERROR_CODES } from "@app/shared";

import { HttpError } from "../../../core/exceptions/errors.js";
import { isWriteConflictError } from "../../../core/prisma-errors.js";

export function toRestoreFailure({
  bookId,
  error,
  isCommitAttempted,
}: {
  bookId: string;
  error: unknown;
  isCommitAttempted: boolean;
}): BulkRestoreItemResult {
  if (error instanceof HttpError) {
    return toRefusedRestore({ bookId, code: error.code });
  }
  return isCommitAttempted && !isWriteConflictError(error)
    ? { bookId, status: "unknown" }
    : { bookId, status: "failed" };
}

function toRefusedRestore({
  bookId,
  code,
}: {
  bookId: string;
  code: string | undefined;
}): BulkRestoreItemResult {
  switch (code) {
    case BOOK_SERIES_PART_NUMBER_TAKEN_CODE:
      return { bookId, reason: "part_number_taken", status: "blocked" };
    case TRASH_RESTORE_ERROR_CODES.alreadyActive:
      return { bookId, status: "already_active" };
    case TRASH_RESTORE_ERROR_CODES.stale:
      return { bookId, status: "stale_version" };
    case TRASH_RESTORE_ERROR_CODES.unavailable:
      return { bookId, status: "unavailable" };
    default:
      return { bookId, status: "failed" };
  }
}
