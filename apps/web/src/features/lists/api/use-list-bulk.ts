import type { BulkActionResult, NewListInput } from "@app/shared";

import { BulkActionResultSchema } from "@app/shared";
import { useMutation } from "@tanstack/react-query";

import {
  bulkBooksControllerFavorite,
  bulkBooksControllerLists,
  bulkBooksControllerReadingQueue,
} from "@/shared/api/generated/endpoints/books/books";

import { useListCacheInvalidation } from "./use-list-cache";

export function useBulkAddListBooksToLists(listId: string) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    mutationFn: async (input: {
      bookIds: string[];
      listIds: string[];
      newLists: NewListInput[];
    }): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerLists(input)),
    onSuccess: cache.booksChanged,
  });
}

export function useBulkAddListBooksToQueue(listId: string) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    mutationFn: async (bookIds: string[]): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerReadingQueue({ bookIds })),
    onSuccess: cache.queueChanged,
  });
}

export function useBulkSetListBooksFavorite(listId: string) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    mutationFn: async (input: {
      bookIds: string[];
      isFavorite: boolean;
    }): Promise<BulkActionResult> =>
      BulkActionResultSchema.parse(await bulkBooksControllerFavorite(input)),
    onSuccess: cache.favoriteChanged,
  });
}
