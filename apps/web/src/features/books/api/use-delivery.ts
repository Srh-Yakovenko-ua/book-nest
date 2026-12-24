import type {
  BookView,
  CancelDeliveryInput,
  CreateDeliveryInput,
  DeliveryView,
  UpdateDeliveryInput,
} from "@app/shared";

import { BookViewSchema, DeliveryViewSchema } from "@app/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  bookDeliveryControllerCancel,
  bookDeliveryControllerCreate,
  bookDeliveryControllerListHistory,
  bookDeliveryControllerReceive,
  bookDeliveryControllerUpdate,
} from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";
import { refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";
import { useBookMutationSync, useBookWriteFailure } from "./use-book-mutation-sync";

export function useCancelDelivery() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: {
      deliveryId: string;
      id: string;
      payload: CancelDeliveryInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(
        await bookDeliveryControllerCancel(input.id, input.deliveryId, input.payload),
      ),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useCreateDelivery() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: { id: string; payload: CreateDeliveryInput }): Promise<BookView> =>
      BookViewSchema.parse(await bookDeliveryControllerCreate(input.id, input.payload)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useDeliveryHistory(id: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryFn: async ({ signal }): Promise<DeliveryView[]> =>
      z.array(DeliveryViewSchema).parse(await bookDeliveryControllerListHistory(id, { signal })),
    queryKey: bookKeys.deliveryHistory(id),
  });
}

export function useReceiveDelivery() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: { deliveryId: string; id: string }): Promise<BookView> =>
      BookViewSchema.parse(await bookDeliveryControllerReceive(input.id, input.deliveryId, {})),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useUpdateDelivery() {
  const sync = useBookMutationSync();
  const bookWriteFailed = useBookWriteFailure();

  return useMutation({
    mutationFn: async (input: {
      deliveryId: string;
      id: string;
      payload: UpdateDeliveryInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(
        await bookDeliveryControllerUpdate(input.id, input.deliveryId, input.payload),
      ),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}
