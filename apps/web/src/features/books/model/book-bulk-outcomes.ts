import type {
  BookDeleteEligibility,
  BulkActionItemResult,
  BulkActionResult,
  BulkBookDeleteResult,
  BulkStatusPreviewItem,
  RemoveBooksFromListResult,
} from "@app/shared";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkWriteOutcome } from "@/components/bulk-selection/use-bulk-operation";

import { assertNever } from "@/lib/assert-never";

import { notDeletedReasonsOf } from "./book-delete";

export function deletePreviewExclusions(items: readonly BookDeleteEligibility[]): BulkItemResult[] {
  return items.flatMap((item): BulkItemResult[] => {
    switch (item.status) {
      case "blocked":
        return [
          {
            id: item.bookId,
            outcome: "skipped",
            proof: "response",
            reason: notDeletedReasonsOf(item)[0],
          },
        ];
      case "eligible":
        return [];
      case "unavailable":
        return [{ id: item.bookId, outcome: "unavailable", proof: "response" }];
      default:
        return assertNever(item);
    }
  });
}

export function outcomeOfDelete(result: BulkBookDeleteResult): BulkWriteOutcome {
  return {
    items: result.items.map((item): BulkItemResult => {
      switch (item.status) {
        case "already_trashed":
          return { id: item.bookId, outcome: "already", proof: "response" };
        case "blocked":
          return {
            id: item.bookId,
            outcome: "skipped",
            proof: "response",
            reason: notDeletedReasonsOf(item)[0],
          };
        case "deleted":
          return { id: item.bookId, outcome: "changed", proof: "response" };
        case "unavailable":
          return { id: item.bookId, outcome: "unavailable", proof: "response" };
        default:
          return assertNever(item);
      }
    }),
    reference: result,
  };
}

export function outcomeOfListRemoval(result: RemoveBooksFromListResult): BulkWriteOutcome {
  return {
    items: [
      ...result.removedItems.map(({ bookId }): BulkItemResult => ({
        id: bookId,
        outcome: "changed",
        proof: "response",
      })),
      ...result.unchanged.map(({ bookId, reason }): BulkItemResult => ({
        id: bookId,
        outcome: reason === "already_absent" ? "already" : "unavailable",
        proof: "response",
      })),
    ],
    reference: result,
  };
}

export function outcomeOfWrite(result: BulkActionResult): BulkWriteOutcome {
  return { items: (result.items ?? []).map(toItemResult), reference: result };
}

export function statusPreviewExclusions(items: readonly BulkStatusPreviewItem[]): BulkItemResult[] {
  return items.flatMap((item): BulkItemResult[] => {
    switch (item.status) {
      case "already":
        return [{ id: item.bookId, outcome: "already", proof: "response" }];
      case "blocked":
        return [
          { id: item.bookId, outcome: "skipped", proof: "response", reason: item.detailCode },
        ];
      case "ready":
        return [];
      case "unavailable":
        return [{ id: item.bookId, outcome: "unavailable", proof: "response" }];
      default:
        return assertNever(item);
    }
  });
}

function toItemResult({
  bookId,
  detailCode,
  outcome,
  reasonCode,
}: BulkActionItemResult): BulkItemResult {
  if (outcome === "succeeded") return { id: bookId, outcome: "changed", proof: "response" };
  if (outcome === "unknown") return { id: bookId, outcome: "unknown", proof: "unconfirmed" };
  if (reasonCode === "already_set") return { id: bookId, outcome: "already", proof: "response" };
  if (reasonCode === "unavailable") {
    return { id: bookId, outcome: "unavailable", proof: "response" };
  }
  if (outcome === "skipped" || reasonCode === "not_eligible") {
    return { id: bookId, outcome: "skipped", proof: "response", reason: detailCode };
  }
  return {
    id: bookId,
    isRetryable: true,
    outcome: "failed",
    proof: "response",
    reason: detailCode,
  };
}
