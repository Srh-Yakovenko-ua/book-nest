import type {
  ListBookRestorePosition,
  ListReturnRejectionReason,
  RejectedListReturn,
} from "@app/shared";

import { isAfter } from "date-fns";

import { assertNever } from "../../../core/assert-never.js";

export type StoredReturnMarker = {
  bookId: string;
  expiresAt: Date;
  position: number;
  tokenHash: string;
};

type ClassifyReturnItemsInput = ReturnItemContext & {
  items: ReturnRequestItem[];
};

type ReturnItemContext = {
  markerByBookId: ReadonlyMap<string, StoredReturnMarker>;
  memberBookIds: ReadonlySet<string>;
  now: Date;
  ownedBookIds: ReadonlySet<string>;
};

type ReturnItemOutcome =
  | { kind: "alreadyPresent" }
  | { kind: "candidate"; position: number }
  | { kind: "rejected"; reason: ListReturnRejectionReason };

type ReturnItemsPlan = {
  alreadyPresentBookIds: string[];
  candidates: ListBookRestorePosition[];
  rejected: RejectedListReturn[];
};

type ReturnRequestItem = {
  bookId: string;
  tokenHash: string;
};

export function classifyReturnItems({
  items,
  ...context
}: ClassifyReturnItemsInput): ReturnItemsPlan {
  const plan: ReturnItemsPlan = { alreadyPresentBookIds: [], candidates: [], rejected: [] };

  for (const item of items) {
    const outcome = classifyReturnItem({ ...context, item });
    switch (outcome.kind) {
      case "alreadyPresent":
        plan.alreadyPresentBookIds.push(item.bookId);
        break;
      case "candidate":
        plan.candidates.push({ bookId: item.bookId, position: outcome.position });
        break;
      case "rejected":
        plan.rejected.push({ bookId: item.bookId, reason: outcome.reason });
        break;
      default:
        assertNever(outcome);
    }
  }

  return plan;
}

function classifyReturnItem({
  item,
  markerByBookId,
  memberBookIds,
  now,
  ownedBookIds,
}: ReturnItemContext & { item: ReturnRequestItem }): ReturnItemOutcome {
  if (!ownedBookIds.has(item.bookId)) {
    return { kind: "rejected", reason: "unavailable" };
  }
  if (memberBookIds.has(item.bookId)) {
    return { kind: "alreadyPresent" };
  }

  const marker = markerByBookId.get(item.bookId);
  if (marker === undefined) {
    return { kind: "rejected", reason: "consumed" };
  }
  if (marker.tokenHash !== item.tokenHash) {
    return { kind: "rejected", reason: "stale" };
  }
  if (!isAfter(marker.expiresAt, now)) {
    return { kind: "rejected", reason: "expired" };
  }

  return { kind: "candidate", position: marker.position };
}
