import type { BulkOwnershipStatusInput, BulkOwnershipTarget, OwnershipStatus } from "@app/shared";

import { bulkOwnershipSourceAllowed } from "@app/shared";

import type { OwnershipChangePatch } from "../infrastructure/books.repository.js";

import { assertNever } from "../../../core/assert-never.js";
import { computeOwnershipChange } from "./ownership-transition.js";

export type BulkOwnershipDecision =
  | { kind: BulkOwnershipTransitionKind; outcome: "apply"; patch: OwnershipChangePatch }
  | { outcome: "skip"; reason: BulkOwnershipSkipReason };

export type BulkOwnershipSkipReason =
  | "active-loan"
  | "active-order"
  | "purchase-info-at-risk"
  | "same-status"
  | "source-changed"
  | "source-not-allowed";

export type BulkOwnershipSnapshot = {
  hasActiveLoan: boolean;
  hasActiveOrderItem: boolean;
  hasPurchaseInfo: boolean;
  ownershipStatus: OwnershipStatus;
};

export type BulkOwnershipTransitionKind =
  "mark-owned" | "remove-from-wishlist" | "remove-owned" | "want-to-buy";

export function decideBulkOwnershipChange({
  expectedSource,
  now,
  snapshot,
  target,
}: {
  expectedSource?: BulkOwnershipStatusInput["expectedSource"];
  now: Date;
  snapshot: BulkOwnershipSnapshot;
  target: BulkOwnershipTarget;
}): BulkOwnershipDecision {
  const current = snapshot.ownershipStatus;
  if (expectedSource !== undefined && current !== expectedSource) {
    return { outcome: "skip", reason: "source-changed" };
  }
  if (current === target) {
    return { outcome: "skip", reason: "same-status" };
  }
  if (!bulkOwnershipSourceAllowed({ current, target })) {
    return { outcome: "skip", reason: "source-not-allowed" };
  }
  if (snapshot.hasActiveLoan) {
    return { outcome: "skip", reason: "active-loan" };
  }
  if (snapshot.hasActiveOrderItem) {
    return { outcome: "skip", reason: "active-order" };
  }

  const kind = bulkTransitionKind({ current, target });
  const patch = computeOwnershipChange({ current, kind, now });
  if (patch.purchaseInfo === "delete" && snapshot.hasPurchaseInfo) {
    return { outcome: "skip", reason: "purchase-info-at-risk" };
  }
  return { kind, outcome: "apply", patch };
}

function bulkTransitionKind({
  current,
  target,
}: {
  current: OwnershipStatus;
  target: BulkOwnershipTarget;
}): BulkOwnershipTransitionKind {
  switch (target) {
    case "none":
      return current === "owned" ? "remove-owned" : "remove-from-wishlist";
    case "owned":
      return "mark-owned";
    case "want_to_buy":
      return "want-to-buy";
    default:
      return assertNever(target);
  }
}
