"use client";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  reserveTransientRecovery,
} from "@/lib/recovery-feedback";

import { useRemoveBooksFromList } from "../api/use-list-membership";
import { useListRemovalFeedback } from "./use-list-removal-feedback";

export type ListRemovalSettlement =
  | { kind: "rejected" }
  | { kind: "sessionEnded" }
  | { kind: "settled"; resolvedIds: readonly string[] }
  | { kind: "unknown" };

export function useListBookRemoval(listId: string) {
  const removeBooks = useRemoveBooksFromList(listId);
  const feedback = useListRemovalFeedback(listId);

  async function remove({
    bookIds,
    title,
  }: {
    bookIds: readonly string[];
    title?: string;
  }): Promise<ListRemovalSettlement> {
    const requestedIds = [...new Set(bookIds)];
    const session = captureFeedbackSession();
    const reservation = reserveTransientRecovery(session);
    if (reservation === null) {
      feedback.announceCapacityReached();
      return { kind: "rejected" };
    }
    try {
      const result = await removeBooks.mutateAsync(requestedIds);
      if (!isFeedbackSessionCurrent(session)) return { kind: "sessionEnded" };
      feedback.announceRemoval({ report: { requestedIds, result, title }, reservation, session });
      const alreadyAbsentIds = result.unchanged
        .filter((item) => item.reason === "already_absent")
        .map((item) => item.bookId);
      return {
        kind: "settled",
        resolvedIds: [...result.removedItems.map((item) => item.bookId), ...alreadyAbsentIds],
      };
    } catch (error) {
      if (!isFeedbackSessionCurrent(session)) return { kind: "sessionEnded" };
      if (classifyMutationError(error).kind === "unknown") {
        feedback.announceRemovalUnknown(session);
        return { kind: "unknown" };
      }
      feedback.announceRemovalFailed();
      return { kind: "rejected" };
    } finally {
      reservation.release();
    }
  }

  return {
    isPending: removeBooks.isPending,
    pendingBookIds: removeBooks.isPending ? removeBooks.variables : [],
    remove,
  };
}
