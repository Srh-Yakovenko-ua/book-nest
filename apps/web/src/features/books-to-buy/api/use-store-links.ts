import type {
  AddedBookStoreLinkView,
  BookStoreLinkView,
  CreateBookStoreLinkRequest,
  DeletedBookStoreLinkView,
  UpdateBookStoreLinkInput,
} from "@app/shared";

import {
  AddedBookStoreLinkViewSchema,
  BookStoreLinkViewSchema,
  DeletedBookStoreLinkViewSchema,
  STORE_LINK_ERROR_CODES,
} from "@app/shared";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { classifyMutationError, isApiErrorCode } from "@/lib/api-errors";
import {
  bookStoreLinkControllerAddLink,
  bookStoreLinkControllerDeleteLink,
  bookStoreLinkControllerEditLink,
} from "@/shared/api/generated/endpoints/books/books";

import { storeLinkChangeEffects } from "./store-link-change-effects";

const DELETE_STORE_LINK = {
  mutationKey: ["store-links", "delete"],
  variablesSchema: z.object({ bookId: z.string(), linkId: z.string() }),
} as const;

type DeleteStoreLinkVariables = z.infer<typeof DELETE_STORE_LINK.variablesSchema>;

export function useAddStoreLink() {
  const queryClient = useQueryClient();
  const sync = useStoreLinksSync();

  return useMutation({
    mutationFn: async (input: {
      bookId: string;
      payload: CreateBookStoreLinkRequest;
    }): Promise<AddedBookStoreLinkView> =>
      AddedBookStoreLinkViewSchema.parse(
        await bookStoreLinkControllerAddLink(input.bookId, input.payload),
      ),
    onError: (error, input) => {
      if (!isUncertainStoreLinkWrite(error)) return;
      void storeLinkChangeEffects.storeLinksChanged(queryClient, { bookId: input.bookId });
    },
    onSuccess: (_link, { bookId }) => sync(bookId),
  });
}

export function useDeleteStoreLink() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: DeleteStoreLinkVariables): Promise<DeletedBookStoreLinkView> =>
      DeletedBookStoreLinkViewSchema.parse(
        await bookStoreLinkControllerDeleteLink(input.bookId, input.linkId),
      ),
    mutationKey: DELETE_STORE_LINK.mutationKey,
    onError: (error, input) => {
      if (!isUncertainStoreLinkWrite(error)) return;
      void storeLinkChangeEffects.storeLinksChanged(queryClient, { bookId: input.bookId });
    },
    onSuccess: (_result, input) =>
      storeLinkChangeEffects.storeLinksChanged(queryClient, { bookId: input.bookId }),
  });
}

export function useEditStoreLink() {
  const sync = useStoreLinksSync();

  return useMutation({
    mutationFn: async (input: {
      bookId: string;
      linkId: string;
      payload: UpdateBookStoreLinkInput;
    }): Promise<BookStoreLinkView> =>
      BookStoreLinkViewSchema.parse(
        await bookStoreLinkControllerEditLink(input.bookId, input.linkId, input.payload),
      ),
    onSuccess: (_link, { bookId }) => sync(bookId),
  });
}

export function usePendingStoreLinkDeleteIds(): string[] {
  const pendingIds = useMutationState({
    filters: { mutationKey: DELETE_STORE_LINK.mutationKey, status: "pending" },
    select: (mutation) =>
      DELETE_STORE_LINK.variablesSchema.safeParse(mutation.state.variables).data?.linkId,
  });
  return pendingIds.filter((id) => id !== undefined);
}

export function useStoreLinksSync() {
  const queryClient = useQueryClient();

  return (bookId: string) => {
    void storeLinkChangeEffects.storeLinksChanged(queryClient, { bookId });
  };
}

function isUncertainStoreLinkWrite(error: Error): boolean {
  return (
    classifyMutationError(error).kind === "unknown" ||
    isApiErrorCode(error, STORE_LINK_ERROR_CODES.RETURN_STALE)
  );
}
