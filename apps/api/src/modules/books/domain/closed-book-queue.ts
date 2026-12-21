import { READING_QUEUE_ERROR_CODES } from "@app/shared";

import { ConflictError } from "../../../core/exceptions/errors.js";

const CLOSED_BOOK_QUEUE_MESSAGE =
  "A finished or abandoned book cannot be added to the reading queue";

export function closedBookQueueError(): ConflictError {
  return new ConflictError(CLOSED_BOOK_QUEUE_MESSAGE, {
    code: READING_QUEUE_ERROR_CODES.CLOSED_STATUS,
  });
}
