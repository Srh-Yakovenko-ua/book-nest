import { READING_QUEUE_ERROR_CODES } from "@app/shared";

import { classifyMutationError, HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

type QueueAddFailure = "alreadyQueued" | "closedStatus" | "failed";

export const QUEUE_ADD_FAILURE_KEYS = {
  alreadyQueued: "duplicateToast",
  closedStatus: "closedToast",
  failed: "errorToast",
} as const satisfies Record<QueueAddFailure, string>;

export type QueueReturnFailure = "stale" | "unknown" | QueueAddFailure;

export function isStaleQueueStart(error: unknown): boolean {
  return error instanceof ApiError && error.code === READING_QUEUE_ERROR_CODES.STALE_START;
}

export function queueAddFailure(error: unknown): QueueAddFailure {
  if (!(error instanceof ApiError)) return "failed";
  switch (error.code) {
    case READING_QUEUE_ERROR_CODES.ALREADY_QUEUED:
      return "alreadyQueued";
    case READING_QUEUE_ERROR_CODES.CLOSED_STATUS:
      return "closedStatus";
    case undefined:
      return error.status === HTTP_STATUS.conflict ? "alreadyQueued" : "failed";
    default:
      return "failed";
  }
}

export function queueReturnFailure(error: unknown): QueueReturnFailure {
  const failure = classifyMutationError(error);
  if (failure.kind === "unknown") return "unknown";
  if (failure.error.code === READING_QUEUE_ERROR_CODES.RETURN_STALE) return "stale";
  return queueAddFailure(failure.error);
}
