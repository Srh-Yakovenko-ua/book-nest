import type { Nullable, ReadingLossField, ReadingStatus } from "@app/shared";

import {
  READING_STATUS_ERROR_CODES,
  ReadingLossFieldSchema,
  UNREAD_READING_STATUSES,
} from "@app/shared";

import type { ReadingChangePatch } from "../infrastructure/books.repository.js";

import { ConflictError } from "../../../core/exceptions/errors.js";

const UNCONFIRMED_LOSS_MESSAGE =
  "This reading status change clears a saved rating or impression that was not confirmed";

const UNREAD_TARGET_STATUSES: ReadonlySet<ReadingStatus> = new Set(UNREAD_READING_STATUSES);

export type ProtectedReadingValues = {
  impression: Nullable<string>;
  rating: Nullable<number>;
};

export type RequestedReadingValues = {
  impression?: Nullable<string>;
  rating?: Nullable<number>;
};

export function assertLossesConfirmed({
  confirmed,
  losses,
}: {
  confirmed: readonly ReadingLossField[];
  losses: readonly ReadingLossField[];
}): void {
  const unconfirmedLosses = listUnconfirmedLosses({ confirmed, losses });
  if (unconfirmedLosses.length === 0) {
    return;
  }
  throw new ConflictError(UNCONFIRMED_LOSS_MESSAGE, {
    code: READING_STATUS_ERROR_CODES.UNCONFIRMED_LOSS,
    details: { unconfirmedLosses },
  });
}

export function listReadingLosses({
  existing,
  patch,
  requested,
}: {
  existing: Nullable<ProtectedReadingValues>;
  patch: ReadingChangePatch;
  requested: RequestedReadingValues;
}): ReadingLossField[] {
  if (existing === null) {
    return [];
  }

  const targetStatus = patch.book?.readingStatus;
  const resetsToUnread = targetStatus !== undefined && UNREAD_TARGET_STATUSES.has(targetStatus);

  return ReadingLossFieldSchema.options.filter((field) => {
    if (existing[field] === null || patch.progress[field] !== null) {
      return false;
    }
    if (resetsToUnread) {
      return true;
    }
    return requested[field] !== null;
  });
}

export function listUnconfirmedLosses({
  confirmed,
  losses,
}: {
  confirmed: readonly ReadingLossField[];
  losses: readonly ReadingLossField[];
}): ReadingLossField[] {
  const confirmedFields = new Set(confirmed);
  return losses.filter((field) => !confirmedFields.has(field));
}
