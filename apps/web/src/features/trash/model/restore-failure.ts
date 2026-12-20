import {
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  TIMELINE_ERROR_CODES,
  TRASH_RESTORE_ERROR_CODES,
} from "@app/shared";

import { classifyMutationError, HTTP_STATUS } from "@/lib/api-errors";

export type TrashRestoreFailure =
  | { kind: "alreadyActive" }
  | { kind: "conflict"; reason: "name" | "seriesSlot" }
  | { kind: "parentInactive" }
  | { kind: "rejected" }
  | { kind: "stale" }
  | { kind: "unavailable" }
  | { kind: "unknown" };

export type TrashRowFailure = Extract<
  TrashRestoreFailure,
  { kind: "conflict" | "parentInactive" | "rejected" | "stale" }
>;

export class TrashRestoreTargetError extends Error {
  constructor() {
    super("Trash item has no restorable parent locator");
    this.name = "TrashRestoreTargetError";
  }
}

const RESTORE_FAILURE_BY_CODE = new Map<string, TrashRestoreFailure>([
  [BOOK_SERIES_PART_NUMBER_TAKEN_CODE, { kind: "conflict", reason: "seriesSlot" }],
  [TIMELINE_ERROR_CODES.duplicateName, { kind: "conflict", reason: "name" }],
  [TRASH_RESTORE_ERROR_CODES.alreadyActive, { kind: "alreadyActive" }],
  [TRASH_RESTORE_ERROR_CODES.nameConflict, { kind: "conflict", reason: "name" }],
  [TRASH_RESTORE_ERROR_CODES.parentInactive, { kind: "parentInactive" }],
  [TRASH_RESTORE_ERROR_CODES.stale, { kind: "stale" }],
  [TRASH_RESTORE_ERROR_CODES.unavailable, { kind: "unavailable" }],
]);

export function classifyRestoreFailure(error: unknown): TrashRestoreFailure {
  if (error instanceof TrashRestoreTargetError) return { kind: "rejected" };

  const classified = classifyMutationError(error);
  if (classified.kind === "unknown") return { kind: "unknown" };

  const { code, status } = classified.error;
  const known = code === undefined ? undefined : RESTORE_FAILURE_BY_CODE.get(code);
  if (known !== undefined) return known;
  if (status === HTTP_STATUS.notFound) return { kind: "unavailable" };
  return { kind: "rejected" };
}
