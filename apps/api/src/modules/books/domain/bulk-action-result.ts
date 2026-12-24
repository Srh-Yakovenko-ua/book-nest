import type {
  BulkActionDetailCode,
  BulkActionItemResult,
  BulkActionReasonCode,
  BulkActionResult,
} from "@app/shared";

import type { BulkOwnershipSkipReason } from "./bulk-ownership-decision.js";
import type { BulkReadingSkipReason } from "./bulk-reading-decision.js";

export type BulkActionSkip = {
  detailCode?: BulkActionDetailCode;
  reasonCode: BulkActionReasonCode;
};

export type BulkSkipReason = BulkOwnershipSkipReason | BulkReadingSkipReason;

type BulkActionOutcomeInput = {
  changedBookIds: readonly string[];
  requestedBookIds: readonly string[];
  skipByBookId: ReadonlyMap<string, BulkActionSkip>;
};

type BulkBlockingSkipReason = Exclude<BulkSkipReason, "same-status">;

const UNAVAILABLE_SKIP: BulkActionSkip = { reasonCode: "unavailable" };

const DETAIL_CODE_BY_SKIP_REASON: Record<BulkBlockingSkipReason, BulkActionDetailCode> = {
  "active-loan": "active_loan",
  "active-order": "active_order",
  "ambiguous-cycle": "ambiguous_cycle",
  "cycle-not-started": "cycle_not_started",
  "protected-loss": "protected_loss",
  "purchase-info-at-risk": "purchase_info_at_risk",
  "source-changed": "source_changed",
  "source-not-allowed": "source_not_allowed",
};

export function buildBulkActionResult({
  changedBookIds,
  requestedBookIds,
  skipByBookId,
}: BulkActionOutcomeInput): BulkActionResult {
  const changed = new Set(changedBookIds);

  return {
    affected: changed.size,
    items: [...new Set(requestedBookIds)].map((bookId): BulkActionItemResult =>
      changed.has(bookId)
        ? { bookId, outcome: "succeeded" }
        : { bookId, outcome: "skipped", ...(skipByBookId.get(bookId) ?? UNAVAILABLE_SKIP) },
    ),
  };
}

export function skipForBooks({
  bookIds,
  skip,
}: {
  bookIds: readonly string[];
  skip: BulkActionSkip;
}): Map<string, BulkActionSkip> {
  return new Map(bookIds.map((bookId) => [bookId, skip]));
}

export function toBulkDetailCode(reason: BulkBlockingSkipReason): BulkActionDetailCode {
  return DETAIL_CODE_BY_SKIP_REASON[reason];
}

export function toBulkSkip(reason: BulkSkipReason): BulkActionSkip {
  return reason === "same-status"
    ? { reasonCode: "already_set" }
    : { detailCode: toBulkDetailCode(reason), reasonCode: "not_eligible" };
}
