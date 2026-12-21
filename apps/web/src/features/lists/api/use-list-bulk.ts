import type { BulkActionResult, NewListInput } from "@app/shared";

import { BulkActionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { bookWriteKeys } from "@/features/books/api/book-write-keys";
import { queueWriteKeys } from "@/features/books/api/reading-queue-write-keys";
import { classifyMutationError } from "@/lib/api-errors";
import {
  bulkBooksControllerFavorite,
  bulkBooksControllerLists,
  bulkBooksControllerReadingQueue,
} from "@/shared/api/generated/endpoints/books/books";

import { useListCacheInvalidation } from "./use-list-cache";

export function useBulkAddListBooksToLists(listId: string) {
  const cache = useListCacheInvalidation(listId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      bookIds: string[];
      listIds: string[];
      newLists: NewListInput[];
    }): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerLists(input)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { bookIds }) => {
      if (mayHaveCommitted(error)) {
        cache.booksChanged();
        return;
      }
      for (const bookId of bookIds) void bookChangeEffects.bookWriteFailed(queryClient, { bookId });
    },
    onSuccess: cache.booksChanged,
  });
}

export function useBulkAddListBooksToQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (bookIds: string[]): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerReadingQueue({ bookIds })),
    mutationKey: queueWriteKeys.all,
    onError: (error) => {
      if (mayHaveCommitted(error)) {
        void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged" });
        return;
      }
      void bookChangeEffects.queueWriteFailed(queryClient);
    },
    onSuccess: () => {
      void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged" });
    },
  });
}

export function useBulkSetListBooksFavorite(listId: string) {
  const cache = useListCacheInvalidation(listId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      bookIds: string[];
      isFavorite: boolean;
    }): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerFavorite(input)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { bookIds }) => {
      if (mayHaveCommitted(error)) {
        cache.favoriteChanged();
        return;
      }
      for (const bookId of bookIds) void bookChangeEffects.bookWriteFailed(queryClient, { bookId });
    },
    onSuccess: cache.favoriteChanged,
  });
}

function mayHaveCommitted(error: unknown): boolean {
  return classifyMutationError(error).kind === "unknown";
}
