import type { BookView, BulkActionResult, OwnershipStatus, ReadingStatus } from "@app/shared";
import type { MutateOptions, QueryClient } from "@tanstack/react-query";

import {
  BookDeletionResultSchema,
  BookViewSchema,
  BulkActionResultSchema,
  BulkBookDeleteResultSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { assertCurrentSession, captureSession } from "@/lib/auth-bridge";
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
import type { BookChange } from "./book-change-families";
import type { BookFavorite } from "./book-favorite-views";

import { restoreFailureOf } from "../model/book-delete";
import { bookChangeEffects } from "./book-change-effects";
import {
  cancelBookFavoriteReads,
  patchBookFavorite,
  revertBookFavorite,
} from "./book-favorite-views";
import { bookWriteKeys, pendingBookWrites } from "./book-write-keys";
import { queueWriteKeys } from "./reading-queue-write-keys";

const RESTORE_BATCH_SIZE = 4;

type FavoriteContext = { patched: ReturnType<typeof patchBookFavorite> };

export function useBulkAddTags() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { bookIds: readonly string[]; tags: string[] }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerTags({ bookIds: [...input.bookIds], tags: input.tags }),
      ),
    mutationKey: bookWriteKeys.all,
    onSettled: (result, _error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "tagged", queryClient, result });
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
    mutationKey: bookWriteKeys.all,
    onSettled: (result, _error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "listed", queryClient, result });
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
    mutationKey: queueWriteKeys.all,
    onSettled: (result) => {
      if (!mayHaveChanged(result)) {
        void bookChangeEffects.queueWriteFailed(queryClient);
        return;
      }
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
    mutationKey: bookWriteKeys.all,
    onSettled: (result, _error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "statusChanged", queryClient, result });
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
    mutationKey: bookWriteKeys.all,
    onSettled: (result, _error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "readingChanged", queryClient, result });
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
    mutationKey: bookWriteKeys.all,
    onSettled: (result, _error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "favorited", queryClient, result });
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

  const mutation = useMutation<BookView, Error, BookFavorite, FavoriteContext>({
    mutationFn: async ({ id, isFavorite }) =>
      BookViewSchema.parse(await booksControllerUpdate(id, { isFavorite })),
    mutationKey: bookWriteKeys.favorite,
    onError: (error, { id }, context) => {
      if (classifyMutationError(error).kind === "unknown") return;
      if (pendingBookWrites(queryClient, { bookId: id }).length > 1) return;
      revertBookFavorite(context?.patched ?? []);
    },
    onMutate: async (change) => {
      const scope = captureSession();
      await cancelBookFavoriteReads(queryClient, change.id);
      assertCurrentSession(scope);
      return { patched: patchBookFavorite(queryClient, change) };
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: bookWriteKeys.favorite }) > 1) return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["favorited"] });
    },
    onSuccess: ({ isFavorite }, { id }) => {
      if (pendingBookWrites(queryClient, { bookId: id }).length > 1) return;
      patchBookFavorite(queryClient, { id, isFavorite });
    },
  });

  function isBookPending(bookId: string): boolean {
    const mutationKey = bookWriteKeys.favorite;
    return pendingBookWrites(queryClient, { bookId, mutationKey }).length > 0;
  }

  function mutate(
    change: BookFavorite,
    options?: MutateOptions<BookView, Error, BookFavorite, FavoriteContext>,
  ): void {
    if (isBookPending(change.id)) return;
    mutation.mutate(change, options);
  }

  return { ...mutation, isBookPending, mutate };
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

function settleBulkWrite({
  bookIds,
  change,
  queryClient,
  result,
}: {
  bookIds: readonly string[];
  change: BookChange;
  queryClient: QueryClient;
  result: BulkActionResult | undefined;
}): void {
  if (mayHaveChanged(result)) {
    void bookChangeEffects.booksChanged(queryClient, { changes: [change] });
    return;
  }
  for (const bookId of bookIds) void bookChangeEffects.bookWriteFailed(queryClient, { bookId });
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
  const scope = captureSession();
  const settled: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    assertCurrentSession(scope);
    settled.push(...(await Promise.all(items.slice(start, start + size).map(run))));
  }
  return settled;
}
