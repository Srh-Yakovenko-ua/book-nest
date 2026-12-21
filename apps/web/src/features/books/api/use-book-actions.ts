import type {
  BookDetailsView,
  BulkActionResult,
  OwnershipStatus,
  ReadingStatus,
} from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import {
  BookDeletionResultSchema,
  BookViewSchema,
  BulkActionResultSchema,
  BulkBookDeleteResultSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { resetRelationshipReaderViews } from "@/features/character-relationships/api/relationship-mutation-effects";
import { classifyMutationError } from "@/lib/api-errors";
import {
  booksControllerDelete,
  booksControllerRestore,
  booksControllerUpdate,
  bulkBooksControllerDelete,
  bulkBooksControllerFavorite,
  bulkBooksControllerLists,
  bulkBooksControllerOwnershipStatus,
  bulkBooksControllerReadingQueue,
  bulkBooksControllerReadingStatus,
  bulkBooksControllerTags,
} from "@/shared/api/generated/endpoints/books/books";

import type { DeletedBookReceipt, RestoreOutcome } from "../model/book-delete";
import type { ListDraft } from "../model/book-organization-fields";
import type { LibraryBooksPage } from "./use-books";

import { restoreFailureOf } from "../model/book-delete";
import { bookChangeEffects } from "./book-change-effects";
import { bookKeys, matchesBookDetail } from "./book-keys";

const RESTORE_BATCH_SIZE = 4;

type FavoriteChange = { id: string; isFavorite: boolean };

type FavoriteContext = {
  previous: { isFavorite: boolean; queryKey: QueryKey }[];
};

export function useBulkAddTags() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { bookIds: readonly string[]; tags: string[] }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerTags({ bookIds: [...input.bookIds], tags: input.tags }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["tagged"] });
    },
  });
}

export function useBulkAddToList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      bookIds: readonly string[];
      listIds: string[];
      newLists: ListDraft[];
    }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerLists({
          bookIds: [...input.bookIds],
          listIds: input.listIds,
          newLists: input.newLists,
        }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listed"] });
    },
  });
}

export function useBulkAddToReadingQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (bookIds: readonly string[]) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerReadingQueue({ bookIds: [...bookIds] }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged" });
    },
  });
}

export function useBulkDeleteBooks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (bookIds: readonly string[]) =>
      BulkBookDeleteResultSchema.parse(await bulkBooksControllerDelete({ bookIds: [...bookIds] })),
    onSettled: (result, error) => {
      if (result === undefined) {
        reconcileUnknownRemoval({ error, queryClient });
        return;
      }
      const removedIds = result.items.flatMap((item) =>
        item.status === "deleted" || item.status === "already_trashed" ? [item.bookId] : [],
      );
      if (removedIds.length > 0) void bookChangeEffects.booksRemoved(queryClient, removedIds);
    },
  });
}

export function useBulkOwnershipStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { bookIds: readonly string[]; ownershipStatus: OwnershipStatus }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerOwnershipStatus({
          bookIds: [...input.bookIds],
          ownershipStatus: input.ownershipStatus,
        }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["statusChanged"] });
    },
  });
}

export function useBulkReadingStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { bookIds: readonly string[]; readingStatus: ReadingStatus }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerReadingStatus({
          bookIds: [...input.bookIds],
          readingStatus: input.readingStatus,
        }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["statusChanged"] });
      void resetRelationshipReaderViews(queryClient);
      void bookChangeEffects.readerSourcesChanged(queryClient);
    },
  });
}

export function useBulkSetFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { bookIds: readonly string[]; isFavorite: boolean }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerFavorite({
          bookIds: [...input.bookIds],
          isFavorite: input.isFavorite,
        }),
      ),
    onSettled: (result) => {
      if (!mayHaveChanged(result)) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["favorited"] });
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) =>
      BookDeletionResultSchema.parse(await booksControllerDelete(id)),
    onSettled: (result, error) => {
      if (result === undefined) {
        reconcileUnknownRemoval({ error, queryClient });
        return;
      }
      void bookChangeEffects.booksRemoved(queryClient, [result.bookId]);
    },
  });
}

export function useRestoreBooks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (receipts: readonly DeletedBookReceipt[]) =>
      settleInBatches({ items: receipts, run: restoreBook, size: RESTORE_BATCH_SIZE }),
    onSettled: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["restored"] });
    },
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();

  return useMutation<unknown, Error, FavoriteChange, FavoriteContext>({
    mutationFn: ({ id, isFavorite }) => booksControllerUpdate(id, { isFavorite }),
    onError: (_error, { id }, context) => {
      for (const { isFavorite, queryKey } of context?.previous ?? []) {
        queryClient.setQueryData<InfiniteData<LibraryBooksPage>>(queryKey, (data) =>
          withBookFavorite(data, { id, isFavorite }),
        );
      }
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: bookKeys.lists });
      const previous = queryClient
        .getQueriesData<InfiniteData<LibraryBooksPage>>({ queryKey: bookKeys.lists })
        .flatMap(([queryKey, data]) => {
          const listed = data?.pages
            .flatMap((page) => page.items)
            .find((book) => book.id === change.id);
          return listed === undefined ? [] : [{ isFavorite: listed.isFavorite, queryKey }];
        });
      queryClient.setQueriesData<InfiniteData<LibraryBooksPage>>(
        { queryKey: bookKeys.lists },
        (data) => withBookFavorite(data, change),
      );
      return { previous };
    },
    onSettled: (_data, _error, { id }) => {
      void bookChangeEffects.booksChanged(queryClient, {
        changes: ["favorited"],
        keep: [matchesBookDetail(id)],
      });
    },
    onSuccess: (_data, { id, isFavorite }) => {
      const detailKey = bookKeys.detail(id);
      const cached = queryClient.getQueryData<BookDetailsView>(detailKey);
      if (cached !== undefined) {
        queryClient.setQueryData<BookDetailsView>(detailKey, { ...cached, isFavorite });
      }
    },
  });
}

function mayHaveChanged(result: BulkActionResult | undefined): boolean {
  return result === undefined || result.affected > 0;
}

function reconcileUnknownRemoval({
  error,
  queryClient,
}: {
  error: unknown;
  queryClient: QueryClient;
}) {
  if (classifyMutationError(error).kind === "rejected") return;
  void bookChangeEffects.booksChanged(queryClient, { changes: ["removed"] });
}

async function restoreBook({ bookId, deletedAt }: DeletedBookReceipt): Promise<RestoreOutcome> {
  try {
    BookViewSchema.parse(await booksControllerRestore(bookId, { expectedDeletedAt: deletedAt }));
    return "restored";
  } catch (error) {
    return restoreFailureOf(error);
  }
}

async function settleInBatches<T, R>({
  items,
  run,
  size,
}: {
  items: readonly T[];
  run: (item: T) => Promise<R>;
  size: number;
}): Promise<R[]> {
  const settled: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    settled.push(...(await Promise.all(items.slice(start, start + size).map(run))));
  }
  return settled;
}

function withBookFavorite(
  data: InfiniteData<LibraryBooksPage> | undefined,
  { id, isFavorite }: FavoriteChange,
): InfiniteData<LibraryBooksPage> | undefined {
  if (data === undefined) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((book) => (book.id === id ? { ...book, isFavorite } : book)),
    })),
  };
}
