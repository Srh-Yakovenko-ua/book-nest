"use client";

import { classifyMutationError } from "@/lib/api-errors";

import { useRemoveBooksFromList } from "../api/use-list-membership";
import { useListRemovalFeedback } from "./use-list-removal-feedback";

export type ListRemovalSettlement =
  { kind: "rejected" } | { kind: "settled"; resolvedIds: readonly string[] } | { kind: "unknown" };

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
    try {
      const result = await removeBooks.mutateAsync(requestedIds);
      feedback.announceRemoval({ requestedIds, result, title });
      const alreadyAbsentIds = result.unchanged
        .filter((item) => item.reason === "already_absent")
        .map((item) => item.bookId);
      return {
        kind: "settled",
        resolvedIds: [...result.removedItems.map((item) => item.bookId), ...alreadyAbsentIds],
      };
    } catch (error) {
      if (classifyMutationError(error).kind === "unknown") {
        feedback.announceRemovalUnknown();
        return { kind: "unknown" };
      }
      feedback.announceRemovalFailed();
      return { kind: "rejected" };
    }
  }

  return {
    isPending: removeBooks.isPending,
    pendingBookIds: removeBooks.isPending ? removeBooks.variables : [],
    remove,
  };
}
