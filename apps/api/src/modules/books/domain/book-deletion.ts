import type {
  BookDeleteBlockReason,
  BookDeleteEligibility,
  BookDeleteItemResult,
} from "@app/shared";

import { BookDeleteBlockReasonSchema } from "@app/shared";

import type { TrashStamp } from "../../../core/trash-retention.js";

export type BookDeletionObligations = {
  hasActiveLoan: boolean;
  hasActiveOrderItem: boolean;
};

export type BookDeletionSnapshot =
  (BookDeletionObligations & { id: string; state: "active" }) | { id: string; state: "trashed" };

export type TrashedBookStamp = TrashStamp & { id: string };

type BookDeletionDecision =
  | { outcome: "blocked"; reasons: BookDeleteBlockReason[] }
  | { outcome: "eligible" }
  | { outcome: "unavailable" };

export function collectDeleteBlockReasons({
  hasActiveLoan,
  hasActiveOrderItem,
}: BookDeletionObligations): BookDeleteBlockReason[] {
  const reasons: BookDeleteBlockReason[] = [];
  if (hasActiveLoan) {
    reasons.push(BookDeleteBlockReasonSchema.enum.active_loan);
  }
  if (hasActiveOrderItem) {
    reasons.push(BookDeleteBlockReasonSchema.enum.active_delivery);
  }
  return reasons;
}

export function selectDeletableBookIds(snapshots: BookDeletionSnapshot[]): string[] {
  return snapshots
    .filter((snapshot) => decideBookDeletion(snapshot).outcome === "eligible")
    .map((snapshot) => snapshot.id);
}

export function toBookDeleteEligibility({
  bookId,
  snapshot,
}: {
  bookId: string;
  snapshot: BookDeletionSnapshot | undefined;
}): BookDeleteEligibility {
  const decision = decideBookDeletion(snapshot);
  if (decision.outcome === "blocked") {
    return { bookId, reasons: decision.reasons, status: "blocked" };
  }
  return { bookId, status: decision.outcome };
}

export function toBookDeleteItemResult({
  bookId,
  snapshot,
  trashed,
}: {
  bookId: string;
  snapshot: BookDeletionSnapshot | undefined;
  trashed: TrashedBookStamp | undefined;
}): BookDeleteItemResult {
  if (trashed !== undefined) {
    return {
      bookId,
      deletedAt: trashed.deletedAt.toISOString(),
      purgeAt: trashed.purgeAt.toISOString(),
      status: "deleted",
    };
  }
  if (snapshot?.state === "trashed") {
    return { bookId, status: "already_trashed" };
  }

  const decision = decideBookDeletion(snapshot);
  if (decision.outcome === "blocked") {
    return { bookId, reasons: decision.reasons, status: "blocked" };
  }
  return { bookId, status: "unavailable" };
}

function decideBookDeletion(snapshot: BookDeletionSnapshot | undefined): BookDeletionDecision {
  if (snapshot === undefined || snapshot.state === "trashed") {
    return { outcome: "unavailable" };
  }

  const reasons = collectDeleteBlockReasons(snapshot);
  if (reasons.length > 0) {
    return { outcome: "blocked", reasons };
  }
  return { outcome: "eligible" };
}
