import type {
  BookRestoreReceipt,
  BookView,
  BulkActionResult,
  OwnershipStatus,
  ReadingStatus,
} from "@app/shared";
import type { MutateOptions, QueryClient } from "@tanstack/react-query";

import {
  BOOK_RESTORE_LIMITS,
  BookDeletionResultSchema,
  BookViewSchema,
  BulkActionResultSchema,
  BulkBookDeleteResultSchema,
  BulkRestoreResultSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";

import {
  partitionResults,
  resultsOf,
  unknownResult,
} from "@/components/bulk-selection/operation-model";
import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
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
  bulkBooksControllerRestore,
  bulkBooksControllerTags,
} from "@/shared/api/generated/endpoints/books/books";

import type { DeletedBookReceipt, RestoreOutcome } from "../model/book-delete";
import type { ListDraft } from "../model/book-organization-fields";
import type { BookChange } from "./book-change-families";
import type { BookFavorite } from "./book-favorite-views";

import { restoreFailureOf, restoreItemResult } from "../model/book-delete";
import { bookChangeEffects } from "./book-change-effects";
import {
  cancelBookFavoriteReads,
  patchBookFavorite,
  revertBookFavorite,
} from "./book-favorite-views";
import { BULK_WRITE, refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys, pendingBookWrites } from "./book-write-keys";
import { queueWriteKeys } from "./reading-queue-write-keys";

type BulkBooksInput = { bookIds: readonly string[]; sourceListId?: string };

type FavoriteContext = { patched: ReturnType<typeof patchBookFavorite> };

export function useBulkAddTags() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: { bookIds: readonly string[]; tags: string[] }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerTags({ bookIds: [...input.bookIds], tags: input.tags }),
      ),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "tagged", error, queryClient, result });
    },
  });
}

export function useBulkAddToList() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: BulkBooksInput & { listIds: string[]; newLists: ListDraft[] }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerLists({
          bookIds: [...input.bookIds],
          listIds: input.listIds,
          newLists: input.newLists,
          sourceListId: input.sourceListId,
        }),
      ),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "listed", error, queryClient, result });
    },
  });
}

export function useBulkAddToReadingQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async ({ bookIds, sourceListId }: BulkBooksInput) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerReadingQueue({ bookIds: [...bookIds], sourceListId }),
      ),
    mutationKey: queueWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error) => {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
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
    meta: BULK_WRITE,
    mutationFn: async (bookIds: readonly string[]) =>
      BulkBookDeleteResultSchema.parse(await bulkBooksControllerDelete({ bookIds: [...bookIds] })),
    mutationKey: bookWriteKeys.presence,
    onMutate: refuseConflictingWrite,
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
    meta: BULK_WRITE,
    mutationFn: async (input: {
      bookIds: readonly string[];
      expectedSource?: "none";
      ownershipStatus: OwnershipStatus;
    }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerOwnershipStatus({
          bookIds: [...input.bookIds],
          expectedSource: input.expectedSource,
          ownershipStatus: input.ownershipStatus,
        }),
      ),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "statusChanged", error, queryClient, result });
    },
  });
}

export function useBulkReadingStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: { bookIds: readonly string[]; readingStatus: ReadingStatus }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerReadingStatus({
          bookIds: [...input.bookIds],
          readingStatus: input.readingStatus,
        }),
      ),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "readingChanged", error, queryClient, result });
    },
  });
}

export function useBulkSetFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: BulkBooksInput & { isFavorite: boolean }) =>
      BulkActionResultSchema.parse(
        await bulkBooksControllerFavorite({
          bookIds: [...input.bookIds],
          isFavorite: input.isFavorite,
          sourceListId: input.sourceListId,
        }),
      ),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error, { bookIds }) => {
      settleBulkWrite({ bookIds, change: "favorited", error, queryClient, result });
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) =>
      BookDeletionResultSchema.parse(await booksControllerDelete(id)),
    mutationKey: bookWriteKeys.presence,
    onMutate: refuseConflictingWrite,
    onSettled: (result, error) => {
      if (result === undefined) {
        reconcileUnknownRemoval({ error, queryClient });
        return;
      }
      void bookChangeEffects.booksRemoved(queryClient, [result.bookId]);
    },
  });
}

export function useRestoreBook() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: restoreBook,
    mutationKey: bookWriteKeys.presence,
    onMutate: refuseConflictingWrite,
    onSettled: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["restored"] });
    },
  });
}

export function useRestoreBooks() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: restoreInChunks,
    mutationKey: bookWriteKeys.presence,
    onMutate: refuseConflictingWrite,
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
    onMutate: async (change, context) => {
      refuseConflictingWrite(change, context);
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
  return (
    result === undefined ||
    result.affected > 0 ||
    result.items?.some(({ reasonCode }) => reasonCode === "unavailable") === true
  );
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

async function restoreChunk(
  receipts: readonly BookRestoreReceipt[],
): Promise<{ isInterrupted: boolean; items: BulkItemResult[] }> {
  const bookIds = receipts.map(({ bookId }) => bookId);
  try {
    const { items } = BulkRestoreResultSchema.parse(
      await bulkBooksControllerRestore({ receipts: [...receipts] }),
    );
    return {
      isInterrupted: false,
      items: partitionResults({ items: items.map(restoreItemResult), requestedIds: bookIds }),
    };
  } catch (error) {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      return { isInterrupted: true, items: bookIds.map((bookId) => unknownResult(bookId)) };
    }
    return {
      isInterrupted: true,
      items: resultsOf(bookIds, {
        isRetryable: failure.error.status === HTTP_STATUS.tooManyRequests,
        outcome: "failed",
        proof: "response",
      }),
    };
  }
}

async function restoreInChunks(receipts: readonly BookRestoreReceipt[]): Promise<BulkItemResult[]> {
  const scope = captureSession();
  const settled: BulkItemResult[] = [];
  for (let start = 0; start < receipts.length; start += BOOK_RESTORE_LIMITS.transportMax) {
    const end = start + BOOK_RESTORE_LIMITS.transportMax;
    const { isInterrupted, items } = await restoreChunk(receipts.slice(start, end));
    assertCurrentSession(scope);
    settled.push(...items);
    if (isInterrupted) {
      const waitingIds = receipts.slice(end).map(({ bookId }) => bookId);
      const notAttempted = resultsOf(waitingIds, {
        isRetryable: true,
        outcome: "failed",
        proof: "not-attempted",
      });
      return [...settled, ...notAttempted];
    }
  }
  return settled;
}

function settleBulkWrite({
  bookIds,
  change,
  error,
  queryClient,
  result,
}: {
  bookIds: readonly string[];
  change: BookChange;
  error: unknown;
  queryClient: QueryClient;
  result: BulkActionResult | undefined;
}): void {
  if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
  if (mayHaveChanged(result)) {
    void bookChangeEffects.booksChanged(queryClient, { changes: [change] });
    return;
  }
  for (const bookId of bookIds) void bookChangeEffects.bookWriteFailed(queryClient, { bookId });
}
