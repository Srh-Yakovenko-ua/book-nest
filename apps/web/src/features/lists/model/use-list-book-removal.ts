"use client";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  reserveTransientRecovery,
} from "@/lib/recovery-feedback";

import { useRemoveBooksFromList } from "../api/use-list-membership";
import { useListRemovalFeedback } from "./use-list-removal-feedback";

export function useListBookRemoval(listId: string) {
  const removeBooks = useRemoveBooksFromList(listId);
  const feedback = useListRemovalFeedback(listId);

  async function remove({
    bookIds,
    title,
  }: {
    bookIds: readonly string[];
    title?: string;
  }): Promise<void> {
    const requestedIds = [...new Set(bookIds)];
    const session = captureFeedbackSession();
    const reservation = reserveTransientRecovery(session);
    if (reservation === null) {
      feedback.announceCapacityReached();
      return;
    }
    try {
      const result = await removeBooks.mutateAsync(requestedIds);
      if (!isFeedbackSessionCurrent(session)) return;
      feedback.announceRemoval({ report: { requestedIds, result, title }, reservation, session });
    } catch (error) {
      if (!isFeedbackSessionCurrent(session)) return;
      if (classifyMutationError(error).kind === "unknown") {
        feedback.announceRemovalUnknown(session);
        return;
      }
      feedback.announceRemovalFailed();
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
