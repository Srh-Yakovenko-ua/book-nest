import type { BookView, MarkBoughtInput, WantToBuyInput } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import { BookViewSchema, STORE_LINK_ERROR_CODES } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { isApiErrorCode } from "@/lib/api-errors";
import {
  bookOwnershipControllerMarkBought,
  bookOwnershipControllerMarkOwned,
  bookOwnershipControllerRemoveFromWishlist,
  bookOwnershipControllerRemoveOwned,
  bookOwnershipControllerWantToBuy,
} from "@/shared/api/generated/endpoints/books/books";

import { bookChangeEffects } from "./book-change-effects";
import { refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";
import { useBookMutationSync, useBookWriteFailure } from "./use-book-mutation-sync";

export function useMarkBought() {
  const queryClient = useQueryClient();
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: { id: string; payload: MarkBoughtInput }): Promise<BookView> =>
      BookViewSchema.parse(await bookOwnershipControllerMarkBought(input.id, input.payload)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => {
      refreshWishlistIfOutdated({ error, queryClient });
      bookWriteFailed({ error, id });
    },
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useMarkOwned() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (id: string): Promise<BookView> =>
      BookViewSchema.parse(await bookOwnershipControllerMarkOwned(id)),
    mutationKey: bookWriteKeys.all,
    onError: (error, id) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useRemoveFromWishlist() {
  const queryClient = useQueryClient();
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (id: string): Promise<BookView> =>
      BookViewSchema.parse(await bookOwnershipControllerRemoveFromWishlist(id)),
    mutationKey: bookWriteKeys.all,
    onError: (error, id) => {
      refreshWishlistIfOutdated({ error, queryClient });
      bookWriteFailed({ error, id });
    },
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useRemoveOwned() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (id: string): Promise<BookView> =>
      BookViewSchema.parse(await bookOwnershipControllerRemoveOwned(id)),
    mutationKey: bookWriteKeys.all,
    onError: (error, id) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useWantToBuy() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: { id: string; payload: WantToBuyInput }): Promise<BookView> =>
      BookViewSchema.parse(await bookOwnershipControllerWantToBuy(input.id, input.payload)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

function refreshWishlistIfOutdated({
  error,
  queryClient,
}: {
  error: unknown;
  queryClient: QueryClient;
}) {
  if (!isApiErrorCode(error, STORE_LINK_ERROR_CODES.NOT_IN_WISHLIST)) return;
  void bookChangeEffects.booksChanged(queryClient, { changes: ["wishlistOutdated"] });
}
