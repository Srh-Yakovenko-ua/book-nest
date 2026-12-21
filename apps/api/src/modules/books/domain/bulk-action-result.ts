import type { BulkActionItemResult, BulkActionReasonCode, BulkActionResult } from "@app/shared";

import type { BulkOwnershipSkipReason } from "./bulk-ownership-decision.js";
import type { BulkReadingSkipReason } from "./bulk-reading-decision.js";

type BulkActionOutcomeInput = {
  changedBookIds: readonly string[];
  requestedBookIds: readonly string[];
  skipReasonByBookId: ReadonlyMap<string, BulkActionReasonCode>;
};

export function buildBulkActionResult({
  changedBookIds,
  requestedBookIds,
  skipReasonByBookId,
}: BulkActionOutcomeInput): BulkActionResult {
  const changed = new Set(changedBookIds);

  return {
    affected: changed.size,
    items: [...new Set(requestedBookIds)].map((bookId): BulkActionItemResult =>
      changed.has(bookId)
        ? { bookId, outcome: "succeeded" }
        : {
            bookId,
            outcome: "skipped",
            reasonCode: skipReasonByBookId.get(bookId) ?? "unavailable",
          },
    ),
  };
}

export function skipReasonForBooks({
  bookIds,
  reasonCode,
}: {
  bookIds: readonly string[];
  reasonCode: BulkActionReasonCode;
}): Map<string, BulkActionReasonCode> {
  return new Map(bookIds.map((bookId) => [bookId, reasonCode]));
}

export function toBulkReasonCode(
  reason: BulkOwnershipSkipReason | BulkReadingSkipReason,
): BulkActionReasonCode {
  return reason === "same-status" ? "already_set" : "not_eligible";
}
