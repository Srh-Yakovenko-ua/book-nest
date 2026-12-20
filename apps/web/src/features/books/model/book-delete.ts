import type {
  BookDeleteBlockReason,
  BookDeleteEligibility,
  BookDeleteItemResult,
  BulkBookDeleteResult,
  Nullable,
} from "@app/shared";

import {
  BOOK_DELETE_ERROR_CODES,
  BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
  BookDeleteBlockedDetailsSchema,
  TRASH_RESTORE_ERROR_CODES,
} from "@app/shared";

import type { ApiError } from "@/lib/http-client";

import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";

export type BookDeleteConsent = {
  eligibleIds: readonly string[];
  preview: readonly BookDeleteEligibility[];
};

export type BulkDeleteOutcome = "rejected" | "settled" | "unknown";

export type BulkDeleteReport = {
  deleted: readonly DeletedBookReceipt[];
  notDeleted: number;
  reasons: readonly NotDeletedReason[];
  settledIds: readonly string[];
  total: number;
};

export type DeletedBookReceipt = { bookId: string; deletedAt: string };

export type NotDeletedReason = "activeDelivery" | "activeLoan" | "alreadyTrashed" | "unavailable";

export type RestoreOutcome =
  | "alreadyActive"
  | "rejected"
  | "restored"
  | "seriesNumberTaken"
  | "stale"
  | "unavailable"
  | "unknown";

export type RestoreTally = Record<RestoreGroup, number>;

type RestoreGroup = "alreadyActive" | "failed" | "restored" | "unknown";

const RESTORE_GROUP = {
  alreadyActive: "alreadyActive",
  rejected: "failed",
  restored: "restored",
  seriesNumberTaken: "failed",
  stale: "failed",
  unavailable: "failed",
  unknown: "unknown",
} as const satisfies Record<RestoreOutcome, RestoreGroup>;

const NOT_DELETED_REASON_ORDER = [
  "activeLoan",
  "activeDelivery",
  "unavailable",
  "alreadyTrashed",
] as const satisfies readonly NotDeletedReason[];

const BLOCK_REASON = {
  active_delivery: "activeDelivery",
  active_loan: "activeLoan",
} as const satisfies Record<BookDeleteBlockReason, NotDeletedReason>;

export function bulkDeleteReport({
  consent,
  result,
}: {
  consent: BookDeleteConsent;
  result: BulkBookDeleteResult;
}): BulkDeleteReport {
  const deleted = result.items.flatMap((item) =>
    item.status === "deleted" ? [{ bookId: item.bookId, deletedAt: item.deletedAt }] : [],
  );
  const settledIds = result.items.flatMap((item) =>
    item.status === "deleted" || item.status === "already_trashed" ? [item.bookId] : [],
  );
  const excluded = consent.preview.filter((item) => item.status !== "eligible");
  const found = new Set([...excluded, ...result.items].flatMap(notDeletedReasonsOf));
  const total = consent.preview.length;

  return {
    deleted,
    notDeleted: total - deleted.length,
    reasons: NOT_DELETED_REASON_ORDER.filter((reason) => found.has(reason)),
    settledIds,
    total,
  };
}

export function deleteBlockReasonsOf(error: ApiError): Nullable<readonly BookDeleteBlockReason[]> {
  if (error.code !== BOOK_DELETE_ERROR_CODES.blocked) return null;
  const details = BookDeleteBlockedDetailsSchema.safeParse(error.details);
  return details.success ? details.data.reasons : [];
}

export function eligibleBookIds(items: readonly BookDeleteEligibility[]): string[] {
  return items.flatMap((item) => (item.status === "eligible" ? [item.bookId] : []));
}

export function notDeletedReasonsOf(
  item: BookDeleteEligibility | BookDeleteItemResult,
): NotDeletedReason[] {
  switch (item.status) {
    case "already_trashed":
      return ["alreadyTrashed"];
    case "blocked":
      return item.reasons.map((reason) => BLOCK_REASON[reason]);
    case "deleted":
    case "eligible":
      return [];
    case "unavailable":
      return ["unavailable"];
    default:
      return assertNever(item);
  }
}

export function restoreFailureOf(error: unknown): RestoreOutcome {
  const failure = classifyMutationError(error);
  if (failure.kind === "unknown") return "unknown";
  switch (failure.error.code) {
    case BOOK_SERIES_PART_NUMBER_TAKEN_CODE:
      return "seriesNumberTaken";
    case TRASH_RESTORE_ERROR_CODES.alreadyActive:
      return "alreadyActive";
    case TRASH_RESTORE_ERROR_CODES.stale:
      return "stale";
    case TRASH_RESTORE_ERROR_CODES.unavailable:
      return "unavailable";
    default:
      return "rejected";
  }
}

export function restoreTally(outcomes: readonly RestoreOutcome[]): RestoreTally {
  const tally: RestoreTally = { alreadyActive: 0, failed: 0, restored: 0, unknown: 0 };
  for (const outcome of outcomes) tally[RESTORE_GROUP[outcome]] += 1;
  return tally;
}
