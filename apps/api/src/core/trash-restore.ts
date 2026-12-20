import type { Nullable } from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { isEqual, parseISO } from "date-fns";

import { ConflictError, type HttpError, NotFoundError } from "./exceptions/errors.js";

type TrashRestoreState = Nullable<{ deletedAt: Nullable<Date>; isParentActive: boolean }>;

const TRASH_RESTORE_MESSAGES = {
  alreadyActive: "This item is already active",
  parentInactive: "Restore the item this one belongs to first",
  stale: "This item was deleted again after that deletion",
  unavailable: "This item is no longer in the trash",
} as const;

export function parseRestoreGeneration(expectedDeletedAt: string | undefined): Date | undefined {
  return expectedDeletedAt === undefined ? undefined : parseISO(expectedDeletedAt);
}

export function toRestoreMissError({
  expectedDeletedAt,
  state,
}: {
  expectedDeletedAt: Date;
  state: TrashRestoreState;
}): HttpError {
  if (state === null) {
    return new NotFoundError(TRASH_RESTORE_MESSAGES.unavailable, {
      code: TRASH_RESTORE_ERROR_CODES.unavailable,
    });
  }
  if (state.deletedAt === null) {
    return new ConflictError(TRASH_RESTORE_MESSAGES.alreadyActive, {
      code: TRASH_RESTORE_ERROR_CODES.alreadyActive,
    });
  }
  if (!state.isParentActive && isEqual(state.deletedAt, expectedDeletedAt)) {
    return new ConflictError(TRASH_RESTORE_MESSAGES.parentInactive, {
      code: TRASH_RESTORE_ERROR_CODES.parentInactive,
    });
  }
  return new ConflictError(TRASH_RESTORE_MESSAGES.stale, {
    code: TRASH_RESTORE_ERROR_CODES.stale,
  });
}
